"""Reviewed game estimates. Source observations are never overwritten.

All constants below are game-model choices, not measured search counts.
The legacy builder remains reproducible; this layer logs every changed price.
"""
import hashlib
import math
import statistics


def month_index(date):
    year, month = map(int, date[:7].split('-'))
    return (year - 1998) * 12 + month - 1


def month_name(index):
    return f'{1998 + index // 12}-{index % 12 + 1:02d}'


def variation(name, month):
    # Bounded, non-compounding and independent of start date / game seed.
    raw = hashlib.sha256(f'price-history-v1|{name}|{month}'.encode()).digest()
    return 1 + (int.from_bytes(raw[:4], 'big') / (2**32 - 1) - .5) * .10


def pure_model(source, anchors=None):
    """Recreate the author model BEFORE observed sources overwrite its indices."""
    anchors = anchors if anchors is not None else source['anchors']
    long_names = {'стим','ютуб','вконтакте','одноклассники','айфон','роблокс','лига легенд',
                  'майнкрафт','твич','телеграм','дота 2','гта 5','дискорд','фортнайт',
                  'геншин','нейросеть','чатгпт','вайбкодинг','фонк','кринж','вайб'}
    import re
    years = [int(y) for y in re.findall(r'(?<!\d)(?:19|20)\d{2}(?!\d)', source['period'])]
    first = min(years) if years else 2003
    seed = int(hashlib.sha256(source['query'].encode()).hexdigest()[:8], 16)
    values = []
    for i in range(348):
        base = 2.
        if source['query'] in long_names:
            age = i - ((first - 1998) * 12 + 5)
            base = .2 if age < 0 else min(65, age * .6 + 5)
        value = base
        for anchor in anchors:
            distance = i - month_index(anchor['date'])
            width = anchor['width'] * (1 if distance < 0 else 1.8)
            value += anchor['strength'] * math.exp(-.5 * (distance / width)**2)
        if source['query'] in {'черемша', 'сочи', 'тату'}:
            value += 4 * (1 + math.sin((i % 12 + 1 - 3) * math.pi / 6))
        value *= 1 + .04 * math.sin(i * 1.73 + seed) + .025 * math.sin(i * .49 + seed)
        values.append(max(.01, value))
    return values


def project(history, end, method):
    """Forecast strictly from history <= its last month; no Google input."""
    last = max(history)
    recent = [max(3, history[m]) for m in range(max(min(history), last - 5), last + 1)]
    slopes = [math.log(recent[j] / recent[i]) / (j-i)
              for i in range(len(recent)) for j in range(i+1, len(recent))]
    slope = max(-math.log(1.25), min(math.log(1.25), statistics.median(slopes) if slopes else 0))
    result = {}
    for m in range(last+1, end+1):
        h = m - last
        if method == 'seasonal':
            ratios = []
            for years in (1, 2, 3):
                base, target = last-years*12, m-years*12
                if base in history and target in history and history[base] >= 20 and history[target] >= 20:
                    ratios.append(history[target] / history[base])
            ratio = statistics.median(ratios) if len(ratios) >= 2 else 1
            value = max(3, history[last]) * ratio
        elif method == 'damped-trend':
            value = max(3, history[last]) * math.exp(slope * sum(.5**k for k in range(1, h+1)))
        elif method == 'last-value':
            value = max(3, history[last])
        else:
            raise ValueError(method)
        result[m] = round(max(3, value), 2)
    return result


def smape(prediction, actual):
    return statistics.mean(2 * abs(prediction[m] - actual[m]) /
                           max(6, prediction[m] + actual[m]) for m in prediction)


def select_projection(history, before=None):
    # All validation targets precede the production cutoff (or holdout year).
    methods = ['last-value', 'damped-trend', 'seasonal']
    losses = {method: [] for method in methods}
    cutoff = min(max(history), before if before is not None else max(history))
    for year in range(2021, 2027):
        origin, end = month_index(f'{year}-09'), month_index(f'{year}-12')
        if end > cutoff or not all(m in history for m in range(origin-35, end+1)):
            continue
        train = {m: v for m, v in history.items() if m <= origin}
        if sum(train[m] > 0 for m in range(origin-11, origin+1)) < 6:
            continue
        for method in methods:
            losses[method].append(smape(project(train, end, method), history))
    scores = {m: statistics.mean(v) for m, v in losses.items() if v}
    # Require an improvement, not a tie, before extrapolating seasonality/trend.
    best = min(scores, key=scores.get) if scores else 'damped-trend'
    if scores and scores[best] >= scores['last-value'] * .95:
        best = 'last-value'
    return best, scores


def revise_prices(assets, atlas, listing_rules, rules):
    journal, projections = [], []
    for asset, source in zip(assets, atlas['assets']):
        prices = asset['prices']
        previous = prices.copy()
        background = previous.copy()
        reasons = {}
        ws = {month_index(d): float(v) for d, v, _ in source['wordstat']}
        gt = {month_index(d): (.5 if v == '<1' else v) for d, v in source['google']}
        born = asset['born']
        quarantined = {month_index(p['month']) for p in rules.get('spike_review', [])
                       if p['name']==asset['name'] and p['decision']=='estimate-unrepeated-isolated-point'}
        for j in quarantined:
            # A second sample failed to reproduce an isolated measurement.
            # Keep the raw row; exclude it only as a game-price anchor.
            assert 72 < j < 239 and gt[j-1] == 0 and gt[j+1] == 0
            gt[j] = 0
            background[j] = math.sqrt(previous[j-1]*previous[j+1])
        rule = listing_rules.get(source['query'].replace('ё', 'е'), {})
        early = rule.get('early_prices', {})
        def put(m, value, reason):
            prices[m] = round(max(3, value), 2)
            reasons[m] = reason

        # A censored Google zero is an estimate, never an exact price repeated
        # for years. A short gap between positive samples uses a log bridge.
        # Longer gaps retain a low background; no compounding random walk.
        first_positive = next((m for m in range(max(72, born), 240) if gt[m] > 0), 240)
        m = max(72, born)
        while m < 240:
            if gt[m] > 0:
                m += 1
                continue
            start = m
            while m < 240 and gt[m] == 0:
                m += 1
            end = m
            bridge = end-start <= 3 and start > max(72, born) and end < 240
            for j in range(start, end):
                if bridge:
                    weight = (j-start+1)/(end-start+1)
                    value = math.exp(math.log(prices[start-1])*(1-weight) + math.log(prices[end])*weight)
                    put(j, value*variation(asset['name'], j), 'google-censored-short-gap')
                else:
                    # Existing 2016–17 calibration is retained at the Wordstat
                    # handover; do not introduce a new scale discontinuity.
                    base = background[j]
                    wobble = variation(asset['name'], j) if j != 239 else 1
                    put(j, base*wobble, 'google-censored-background')

        for date, value in source['google']:
            j = month_index(date)
            if value == '<1' and max(72, born) <= j < 240:
                put(j, previous[j]*(variation(asset['name'], j) if j != 239 else 1), 'google-below-one-background')

        for j in quarantined:
            reasons[j] = 'google-unrepeated-isolated-estimate'

        if born < 72:
            historical = rules['historical'].get(asset['name'])
            if historical:
                model = pure_model(source, historical['anchors'])
                # January 2004 is a MODEL value in this denominator, never GT.
                for j in range(born, 72):
                    put(j, prices[72]*model[j]/model[72], 'historical-model-calibration')
            elif early.get('pre_google_flat'):
                # These explicit early estimates contain no measured shape.
                # Keep a modest bounded background until the measured era.
                base = prices[72]
                for j in range(born, 72):
                    put(j, base*variation(asset['name'], j)/variation(asset['name'], 72), 'pre-google-background')
            else:
                # Preserve the emergency fix's existing reconstructed shape,
                # updating only its anchor if the estimated January changed.
                for j in range(born, 72):
                    put(j, previous[j]*prices[72]/previous[72], 'pre-google-estimated-anchor')

        # Long unobserved introductions may begin at a modest quote. Join the
        # existing scale gradually across the WHOLE unknown interval, never
        # by cutting a high background to 50 immediately before a real sample.
        # Already established 1998 assets retain their historical reconstruction.
        if (born >= 72 or early.get('pre_google_flat')) and first_positive-born >= 24:
            end = first_positive-1
            start_price = prices[born]
            if start_price > 50:
                for j in range(born, end+1):
                    t = (j-born)/(end-born)
                    weight = 1 - (3*t*t - 2*t*t*t)
                    put(j, prices[j]*math.exp(math.log(50/start_price)*weight), 'early-context-low-entry')

        # Positive Wordstat observations, even sharp real spikes, are immutable.
        # For observed zero, a tiny game-only quote avoids an untradeable asset.
        for j, count in ws.items():
            if j < born or count != 0:
                continue
            nearby = [v for k,v in ws.items() if v > 0 and abs(k-j) <= 24]
            base = min(7.5, min(nearby)/2 if nearby else 7.5)
            base = max(3.3, base)
            put(j, base*variation(asset['name'], j), 'wordstat-zero-game-floor')

        eligible_ws = {j:v for j,v in ws.items() if j >= born}
        method, scores = select_projection(eligible_ws)
        forecast = project(eligible_ws, 347, method)
        for j, value in forecast.items():
            put(j, value, 'wordstat-only-projection')
        projections.append(dict(name=asset['name'],last_observation=month_name(max(ws)),method=method,
                                training_smape=scores,estimated=[dict(month=month_name(j),price=v) for j,v in forecast.items()]))
        for j in quarantined:
            reasons[j] = 'google-unrepeated-isolated-estimate'
        changes = [dict(month=month_name(j),previous=previous[j],price=prices[j],kind=reasons[j])
                   for j in sorted(reasons) if prices[j] != previous[j]]
        journal.append(dict(name=asset['name'],corrections=changes))
    return journal, projections

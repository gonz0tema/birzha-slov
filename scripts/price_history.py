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


def project(history, end, method, name=''):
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
        elif method == 'gentle-continuation':
            # Only replace a flat fallback. Existing seasonal forecasts stay
            # intact; a September event peak must still fall in October.
            tail = recent[-3:]
            direction = math.log(tail[-1]/tail[0]) / max(1, len(tail)-1)
            direction = max(-math.log(1.25), min(math.log(1.25), direction))
            drift = max(math.log(.82), min(math.log(1.18),
                        direction * sum(.5**k for k in range(1, h+1))))
            noise = min(.015, abs(drift)/2) if drift else .015
            jitter = (variation(name, m)-1)/.05*noise
            value = max(3.06, max(3, history[last])*math.exp(drift)) * math.exp(jitter)
            previous = result.get(m-1, max(3, history[last]))
            value = max(previous*.9, min(previous*1.1, value))
            # Keep tiny estimated quotes moving after cent rounding too.
            if round(value, 2) == previous:
                value += .01 if variation(name, m) >= 1 or value <= 3.01 else -.01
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


def google_history(source, born, quarantined):
    """A relative-interest shape in GAME units, not reconstructed query counts.

    One fixed multiplier joins the whole Google era to January 2018. Unlike
    the old two-year taper it cannot create a trend in a constant index. A
    censored anchor is explicitly an assumption and is recorded in the audit.
    """
    observed = {month_index(d): (.5 if v == '<1' else v) for d, v in source['google']}
    for m in quarantined:
        assert 72 < m < 239 and observed[m-1] == 0 and observed[m+1] == 0
    gt = {m: (0 if m in quarantined else v) for m, v in observed.items()}
    values, reasons = {}, {}
    for m in range(max(72, born), 241):
        index = gt[m]
        reason = 'google-fixed-game-scale'
        if index <= .5:
            index = .5 * variation(source['name'], m)
            reason = 'google-censored-background'
        elif gt.get(m-1) == index or gt.get(m+1) == index:
            # Only repeated rounded indices: <=5%, strictly inside a half-point
            # rounding bin. This is bounded game texture, not new observation.
            offset = (variation(source['name'], m)-1)/.05
            index += -.45*(offset+1)/2 if index == 100 else min(.45, index*.05)*offset
            reason = 'google-rounded-plateau-estimate'
        values[m], reasons[m] = index, reason

    # Do not infer years of growth between admission and the first observation.
    # Only short internal gaps can borrow the two nearby measured endpoints.
    m = max(72, born)
    while m < 240:
        if gt[m] != 0:
            m += 1
            continue
        start = m
        while m < 240 and gt[m] == 0:
            m += 1
        if m-start <= 3 and start > max(72, born) and gt[m] > 0:
            for j in range(start, m):
                weight = (j-start+1)/(m-start+1)
                values[j] = math.exp(math.log(values[start-1])*(1-weight) + math.log(values[m])*weight)
                values[j] = min(100, values[j] * variation(source['name'], j))
                reasons[j] = 'google-censored-short-gap'
    for m in quarantined:
        if m >= born:
            reasons[m] = 'google-unrepeated-isolated-estimate'

    ws = {month_index(d): float(v) for d, v, _ in source['wordstat']}
    anchor = max(.5, gt[240])
    scale = max(3, ws[240]) / anchor
    overlap = [ws[m]/v for m,v in gt.items() if m in ws and v >= 1 and ws[m] > 0]
    calibration = dict(method='fixed-2018-game-scale', month='2018-01',
                       wordstat=ws[240], google=observed[240], assumed_index=anchor,
                       factor=scale, censored_anchor=gt[240] < 1,
                       positive_overlap_months=len(overlap),
                       overlap_median_factor=statistics.median(overlap) if overlap else None,
                       limitation='Game scale only; Google relative interest does not identify historical Yandex counts.')
    return values, reasons, calibration


def reviewed_history(prices, born, name, review):
    """Apply only explicitly reviewed intervals; knots are game estimates.

    A null knot retains the incoming quote. Relative knots use one fixed
    endpoint scale, never a yearly multiplier or a Google-to-Yandex conversion.
    """
    original = prices.copy()
    reasons = {}
    last = born
    for segment in review['segments']:
        anchor = month_index(segment['anchor'])
        knots = [(month_index(date), original[month_index(date)] if value is None
                  else original[anchor] * value)
                 for date, value in segment['knots']]
        assert born <= last <= knots[0][0] < knots[-1][0] < 240, name
        assert anchor == knots[-1][0] and segment['knots'][-1][1] is None
        assert all(math.isfinite(v) and v > 0 for _, v in knots), name
        assert all(a[0] < b[0] for a, b in zip(knots, knots[1:])), name
        first, last = knots[0][0], knots[-1][0]
        for (start, left), (end, right) in zip(knots, knots[1:]):
            for m in range(start, end):
                t = (m-start)/(end-start)
                value = math.exp(math.log(left)*(1-t) + math.log(right)*t)
                # Non-compounding texture fades out at unchanged boundaries.
                weight = min(1, (last-m)/3)
                if segment['knots'][0][1] is None:
                    weight = min(weight, (m-first)/3)
                value *= 1 + (variation(name, m)-1) * weight
                prices[m] = round(max(3, value), 2)
                reasons[m] = 'reviewed-' + segment['kind']
        assert prices[last] == original[last], name
    return reasons


def revise_prices(assets, atlas, listing_rules, rules, refinements=None, reviews=None):
    journal, projections = [], []
    for asset, source in zip(assets, atlas['assets']):
        prices = asset['prices']
        previous = prices.copy()
        reasons = {}
        ws = {month_index(d): float(v) for d, v, _ in source['wordstat']}
        born = asset['born']
        quarantined = {month_index(p['month']) for p in rules.get('spike_review', [])
                       if p['name']==asset['name'] and p['decision']=='estimate-unrepeated-isolated-point'}
        rule = listing_rules.get(source['query'].replace('ё', 'е'), {})
        early = rule.get('early_prices', {})
        def put(m, value, reason):
            prices[m] = round(max(3, value), 2)
            reasons[m] = reason

        calibration = None
        if born < 240:
            if refinements and asset['name'] in refinements:
                indices, kinds, calibration = refinements[asset['name']]
                kinds = kinds.copy()
            else:
                indices, kinds, calibration = google_history(source, born, quarantined)
            start = born if calibration.get('reconstruction') else max(72, born)
            for j in range(start, 240):
                value = indices[j] * calibration['factor']
                # Avoid a technical flat line at the game floor as well.
                if value < 3.3:
                    value = 3.3 * variation(asset['name'], j)
                    kinds[j] = 'google-game-floor'
                put(j, value, kinds[j])

        if born < 72 and not (calibration and calibration.get('reconstruction')):
            historical = rules['historical'].get(asset['name'])
            if historical:
                model = pure_model(source, historical['anchors'])
                for j in range(born, 72):
                    put(j, prices[72]*model[j]/model[72], 'historical-model-calibration')
            elif early.get('pre_google_flat'):
                # No evidence for a rising introduction: a stable, bounded
                # background, on the same scale as the adjoining estimate.
                base = prices[72]
                for j in range(born, 72):
                    put(j, base*variation(asset['name'], j)/variation(asset['name'], 72), 'pre-google-background')
            else:
                for j in range(born, 72):
                    put(j, previous[j]*prices[72]/previous[72], 'pre-google-estimated-anchor')

        # Positive Wordstat observations, even sharp real spikes, are immutable.
        for j, count in ws.items():
            if j < born or count != 0:
                continue
            nearby = [v for k,v in ws.items() if v > 0 and abs(k-j) <= 24]
            base = max(3.3, min(7.5, min(nearby)/2 if nearby else 7.5))
            put(j, base*variation(asset['name'], j), 'wordstat-zero-game-floor')

        eligible_ws = {j:v for j,v in ws.items() if j >= born}
        selected_method, scores = select_projection(eligible_ws)
        method = 'gentle-continuation' if selected_method == 'last-value' else selected_method
        forecast = project(eligible_ws, 347, method, asset['name'])
        for j, value in forecast.items():
            put(j, value, 'wordstat-only-projection')
        review = (reviews or {}).get(asset['name'])
        if review:
            reasons.update(reviewed_history(prices, born, asset['name'], review))
        projections.append(dict(name=asset['name'],last_observation=month_name(max(ws)),method=method,
                                selected_method=selected_method,training_smape=scores,
                                estimated=[dict(month=month_name(j),price=v) for j,v in forecast.items()]))
        changes = [dict(month=month_name(j),previous=previous[j],price=prices[j],kind=reasons[j])
                   for j in sorted(reasons) if prices[j] != previous[j]]
        journal.append(dict(name=asset['name'],calibration=calibration,corrections=changes))
        if review:
            journal[-1]['reviewed_history'] = review
    return journal, projections

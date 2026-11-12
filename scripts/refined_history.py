"""Rebuild weak histories from archived, overlapping Google CSV exports.

Indices describe relative Google interest. Every scale below is a game-model
choice, never a conversion into historical Yandex search counts.
"""
import csv
import hashlib
import json
import math
import statistics as stats

from price_history import month_index, month_name, variation


def relative_error(a, b):
    return 2 * abs(a - b) / (a + b)


def fit_scale(left, right):
    """Median multiplier left/right, preferring well-resolved index bins."""
    common = [m for m in left if left[m] >= 2 and right.get(m, 0) >= 2]
    if len(common) < 6:
        common = [m for m in left if left[m] >= 1 and right.get(m, 0) >= 1]
    if len(common) < 3:
        return None
    factor = stats.median(left[m] / right[m] for m in common)
    error = stats.median(relative_error(left[m], right[m] * factor) for m in common)
    return dict(factor=factor, months=len(common), median_smape=error)


def repeat_pair(first, second):
    """Keep concordant positive bins; zeros/<1 remain unmeasured, not peaks."""
    fit = fit_scale(first, second)
    if fit is None:
        return {}, {}, dict(status='insufficient-repeat', positive_months=0)
    factor = fit['factor']
    values, precision, rejected = {}, {}, []
    for m in sorted(first.keys() | second.keys()):
        a, b = first.get(m), second.get(m)
        if a is None or b is None:
            # Only the outer boundary of the shifted pair has one sample.
            value = a if b is None else b * factor
            if value >= 1:
                values[m], precision[m] = value, 0
            continue
        if a >= 1 and b >= 1:
            # Half-bin rounding error plus a 20% sampling tolerance.
            if abs(a - b * factor) <= .5 * (1 + factor) + .2 * max(a, b * factor):
                values[m] = math.sqrt(a * b * factor)
                precision[m] = min(a, b)
                continue
        if max(a, b) >= 1:
            rejected.append(month_name(m))
    return values, precision, dict(status='paired', **fit,
                                  positive_months=len(values), rejected_months=rejected)


def wordstat_scale(values, ws):
    train = [m for m in values if 240 <= m < 252 and ws.get(m, 0) > 0]
    period = '2018'
    if len(train) < 6:
        train = [m for m in values if 240 <= m < 264 and ws.get(m, 0) > 0]
        period = '2018–2019 (sparse overlap)'
    if len(train) < 3:
        return None
    factor = stats.median(ws[m] / values[m] for m in train)
    holdout = [m for m in values if 252 <= m < 264 and m not in train and ws.get(m, 0) > 0]
    return dict(factor=factor, months=len(train), period=period,
                median_smape=stats.median(relative_error(values[m] * factor, ws[m]) for m in train),
                holdout_months=len(holdout),
                holdout_smape=stats.mean(relative_error(values[m] * factor, ws[m]) for m in holdout) if holdout else None)


def load_refinements(root, atlas, rules_path='data/history-23-rules.json',
                     manifest_path='data/history-23-sources/manifest.json'):
    rules = json.loads((root / rules_path).read_text())
    manifest = json.loads((root / manifest_path).read_text())
    sources = {s['name']: s for s in atlas['assets']}
    refinements, audit = {}, []
    for rule in rules['assets']:
        name, query, born = rule['name'], rule['query'], month_index(rule['listed'])
        source = sources[name]
        ws = {month_index(d): v for d, v, _ in source['wordstat']}
        files = sorted([r for r in manifest if r['name'] == name], key=lambda r: r['start'])
        windows = []
        for a, b in zip(files[::2], files[1::2]):
            assert a['query'] == b['query'] == query
            assert month_index(b['start']) == month_index(a['start']) + 1
            samples = []
            for entry in (a, b):
                raw = (root / entry['file']).read_bytes()
                assert hashlib.sha256(raw).hexdigest() == entry['sha256'], entry['file']
                rows = list(csv.reader(raw.decode('utf-8-sig').splitlines()))
                assert rows[2][0] == 'Месяц'
                column = rows[2].index(query + ': (Россия)')
                samples.append({month_index(row[0]): .5 if row[column] == '<1' else int(row[column])
                                for row in rows[3:] if row[0]})
            values, precision, repeat = repeat_pair(*samples)
            windows.append(dict(start=a['start'], end=b['end'], files=[a['file'], b['file']],
                                values=values, precision=precision, repeat=repeat,
                                calibration=wordstat_scale(values, ws)))
        assert len(files) % 2 == 0

        # Start with the best-resolved Wordstat overlap; the same constant
        # applies throughout each window. No time-varying handover ramp.
        candidates = [w for w in windows if w['calibration']]
        if candidates:
            anchor = max(candidates, key=lambda w: (w['calibration']['months'] >= 6,
                         w['calibration']['holdout_months'] >= 6,
                         stats.median(w['precision'][m] for m in w['values'] if 240 <= m < 264)))
            anchor['factor'] = anchor['calibration']['factor']
            anchor['connection'] = dict(method='wordstat-median', **anchor['calibration'])
        else:
            anchor = None

        # Connect windows by several observed shared months. A single peak
        # cannot identify a stable handover multiplier.
        recent = next((w for w in windows if w['start'] == '2014-01'), None)
        assumed = False
        background = max(3.3, stats.median(ws[m] for m in range(240, 252)))
        while True:
            links = []
            for target in windows:
                if 'factor' in target:
                    continue
                for parent in windows:
                    if 'factor' not in parent:
                        continue
                    fit = fit_scale(parent['values'], target['values'])
                    if fit and fit['median_smape'] <= .5:
                        links.append((fit['months'], -fit['median_smape'], target, parent, fit))
            if not links:
                if recent is not None and 'factor' not in recent and recent['values']:
                    # Censored overlap cannot determine a multiplier. One
                    # full bin at the median Wordstat level is an explicit
                    # conservative game assumption, not a measured scale.
                    recent['factor'] = background
                    recent['connection'] = dict(method='assumed-one-bin-scale', months=12,
                                                 factor=background, limitation='No reliable positive overlap; game scale only.')
                    assumed = True
                    continue
                break
            _, _, target, parent, fit = max(links, key=lambda x: x[:2])
            target['factor'] = parent['factor'] * fit['factor']
            target['connection'] = dict(method='overlap-median', parent=parent['start'], **fit)

        # Reviewed editorial exception: a shared, dated peak can supply a
        # plausible GAME scale even when statistical overlap is too sparse.
        for estimate in rule.get('estimated_links', []):
            target = next(w for w in windows if w['start'] == estimate['window'])
            parent = next(w for w in windows if w['start'] == estimate['parent'])
            m = month_index(estimate['month'])
            assert 'factor' not in target and parent['values'][m] > 0 and target['values'][m] > 0
            target['factor'] = parent['factor'] * parent['values'][m] / target['values'][m]
            target['connection'] = dict(method='reviewed-peak-scale-estimate', **estimate,
                                        factor=target['factor'], months=1)

        # Google zero is not zero Yandex searches. Unknown months use one
        # bounded level, capped by both the quietest Wordstat month in 2018
        # and the lowest fitted positive historical point. This avoids jumps
        # just because a differently normalized window begins. No growth ramp.
        measured = [v * w['factor'] for w in windows if 'factor' in w
                    for m,v in w['values'].items() if max(born,72) <= m < 240]
        if windows:
            background = max(3.3, min([ws[m] for m in range(240,252) if ws[m] > 0] + measured))

        values, kinds, origins = {}, {}, {}
        for m in range(max(72, born), 240):
            available = [w for w in windows if 'factor' in w and m in w['values']]
            if available:
                # Prefer finer bins, hence less rounding error. No blending
                # toward a future peak or toward the source boundary.
                w = max(available, key=lambda w: w['precision'][m])
                values[m] = w['values'][m] * w['factor']
                origins[m] = w['start']
                kinds[m] = 'refined-google-observation' if w['precision'][m] else 'refined-google-window-edge'
                if w['connection']['method'] == 'reviewed-peak-scale-estimate':
                    kinds[m] = 'refined-peak-scale-estimate'
            else:
                values[m] = background * variation(name, m)
                kinds[m] = 'refined-censored-background'

        # A dated editorial reconstruction can cover the unobserved start.
        # Knot heights are game estimates, scaled once to the first usable
        # observation; no positive Google or Wordstat point is overwritten.
        reconstruction = rule.get('reconstruction')
        if reconstruction:
            knots = [(month_index(p['month']), p['relative']) for p in reconstruction['knots']]
            join = month_index(reconstruction['before'])
            assert knots[0][0] == born and knots[-1] == (join, 1)
            assert all(a[0] < b[0] and a[1] > 0 for a,b in zip(knots,knots[1:]))
            assert kinds[join].startswith('refined-google')
            scale = values[join]
            for (start,left),(end,right) in zip(knots,knots[1:]):
                for m in range(start,end):
                    assert m < 72 or kinds[m] == 'refined-censored-background', (name,m)
                    t = (m-start)/(end-start)
                    level = math.exp(math.log(left)*(1-t) + math.log(right)*t)
                    values[m] = scale * level * variation(name,m)/variation(name,join)
                    kinds[m] = 'refined-historical-reconstruction'

        # Public events support timing only. The pulse height and width are
        # explicitly authored estimates, never invented observations.
        event = rule.get('event_estimate')
        if event:
            for m in values:
                if kinds[m] == 'refined-censored-background':
                    distance = (m-month_index(event['month'])) / event['width_months']
                    values[m] *= 1 + event['amplitude'] * math.exp(-.5*distance**2)
                    kinds[m] = 'refined-event-wave-estimate'

        # Interpolate only short internal holes, never an unknown introduction.
        m = max(72, born)
        while m < 240:
            if kinds[m] != 'refined-censored-background':
                m += 1
                continue
            start = m
            while m < 240 and kinds[m] == 'refined-censored-background':
                m += 1
            if start > max(72, born) and m < 240 and m-start <= 3:
                for j in range(start, m):
                    t = (j-start+1)/(m-start+1)
                    values[j] = math.exp(math.log(values[start-1])*(1-t) + math.log(values[m])*t) * variation(name, j)
                    kinds[j] = 'refined-short-gap-estimate'

        for m in values:
            if kinds[m].startswith('refined-google') and any(
                    values.get(k) == values[m] for k in (m-1, m+1)):
                w = next(w for w in windows if w['start'] == origins[m])
                values[m] += min(.45*w['factor'], .05*values[m]) * (variation(name,m)-1)/.05
                kinds[m] = 'refined-rounded-bin-estimate'
            if values[m] < 3.3:
                values[m] = 3.3 * variation(name, m)
                kinds[m] = 'refined-game-floor'

        calibration = dict(method='paired-window-game-scale', factor=1,
                           query=query, wordstat_query=source['wordstatQuery'],
                           censored_anchor=anchor is None or assumed, assumed_scale=assumed,
                           background=background,
                           anchor_window=anchor['start'] if anchor else None,
                           limitation='Relative Google history in game units, not historical Yandex query counts.')
        if reconstruction:
            calibration['reconstruction'] = reconstruction
        refinements[name] = (values, kinds, calibration)
        audit.append(dict(name=name, query=query, listed=rule['listed'], calibration=calibration,
                          windows=[{k:v for k,v in w.items() if k not in ('values','precision')} for w in windows],
                          points=[dict(month=month_name(m), price=round(values[m],2), kind=kinds[m],
                                       window=origins.get(m)) for m in sorted(values)]))
        if event:
            audit[-1]['event_estimate'] = event
    return refinements, audit

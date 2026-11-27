"""Regressions for source boundaries, censored quotes and Wordstat forecasts."""
import copy
import json
import math
from pathlib import Path
import sys
import unittest
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from price_history import month_index, pure_model, project, revise_prices, select_projection, google_history
from refined_history import load_refinements
ROOT = Path(__file__).resolve().parents[2]


def read(name):
    return json.loads((ROOT / 'data' / name).read_text())


class PriceHistoryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.atlas = read('chart-series.json')
        data = read('game-data.json')
        cls.assets = [copy.deepcopy(a) for a in data['assets'] if a['id'] < len(cls.atlas['assets'])]
        listings = {a['name']:a['listed'] for a in read('listing-review-180.json')['assets']}
        for id, prices in data['retiredPrices'].items():
            name = cls.atlas['assets'][int(id)]['name']
            listed = listings[name]
            cls.assets.append(dict(id=int(id), name=name, listed=listed,
                                   born=month_index(listed), prices=prices))
        cls.assets.sort(key=lambda a:a['id'])
        cls.refinements, cls.refined_audit = load_refinements(ROOT, cls.atlas)
        tech, _ = load_refinements(ROOT, cls.atlas, 'data/early-tech-rules.json', 'data/early-tech-sources/manifest.json')
        cls.refinements.update(tech)
        games, _ = load_refinements(ROOT, cls.atlas, 'data/early-games-rules.json', 'data/early-games-sources/manifest.json')
        cls.refinements.update(games)
        cls.rules = read('price-history-rules.json')
        cls.rules['spike_review'] = read('google-spike-review.json')['points']
        cls.reviews = {r['name']: r for r in read('history-complete-rules.json')['assets']}
        cls.reviewed_months = {name: {m for s in r['segments']
                                     for m in range(month_index(s['knots'][0][0]),
                                                    month_index(s['knots'][-1][0]))}
                              for name, r in cls.reviews.items()}
        cls.decisions = {a['name'].lower().replace('ё','е').split(' (')[0]:a
                         for a in read('game-listing-overrides.json')}
        cls.previous = copy.deepcopy(cls.assets)
        for a, row in zip(cls.previous, read('price-history-audit.json')):
            for point in row['corrections']:
                assert a['prices'][month_index(point['month'])] == point['price']
                a['prices'][month_index(point['month'])] = point['previous']

    def test_positive_wordstat_counts_and_google_shape_preserved(self):
        for asset, old, source, row in zip(self.assets, self.previous, self.atlas['assets'], read('price-history-audit.json')):
            for date, count, _ in source['wordstat']:
                if count > 0:
                    self.assertEqual(asset['prices'][month_index(date)], max(3, count), (asset['name'], date))
            calibration = row['calibration']
            if not calibration or asset['name'] in self.refinements:
                continue
            gt = dict(source['google'])
            for date, index in source['google']:
                m = month_index(date)
                if m in self.reviewed_months.get(asset['name'], set()):
                    continue  # Explicit replacements have source/shape checks in test_history_complete.
                if not max(72,asset['born']) <= m < 240 or not isinstance(index,int) or index <= 0:
                    continue
                excluded = any(p['name']==asset['name'] and p['month']==date and p['decision']=='estimate-unrepeated-isolated-point' for p in self.rules['spike_review'])
                if excluded:
                    continue
                estimate = asset['prices'][m]/calibration['factor']
                repeated = any(gt.get(self.atlas['months'][k])==index for k in (m-1,m+1))
                bound = min(.45,index*.05) if repeated else 0
                self.assertAlmostEqual(estimate,index,delta=bound+.011/calibration['factor'],msg=(asset['name'],date))

    def test_constant_google_index_cannot_create_a_source_handover_trend(self):
        source = dict(name='Calibration regression', google=[[f'{y}-{m:02d}',7] for y in range(2004,2019) for m in range(1,13)],
                      wordstat=[['2018-01',700,0.01]])
        indices, _, calibration = google_history(source,72,set())
        self.assertEqual(calibration['factor'],100)
        values = [indices[m]*calibration['factor'] for m in range(72,240)]
        self.assertTrue(all(665<=v<=735 for v in values))
        self.assertGreater(len(set(values)),160)
        self.assertTrue(any(b<a for a,b in zip(values,values[1:])))
        self.assertTrue(any(b>a for a,b in zip(values,values[1:])))
        self.assertFalse(calibration['censored_anchor'])
        source['google'] = [[d,100] for d,_ in source['google']]
        peaks,_,_ = google_history(source,72,set())
        self.assertTrue(all(99.55<=v<=100 for v in peaks.values()))

    def test_unknown_introduction_is_not_pulled_toward_a_future_peak(self):
        source = copy.deepcopy(next(s for s in self.atlas['assets'] if s['name']=='Дима Билан'))
        values,_,_=google_history(source,55,set())
        changed = copy.deepcopy(source)
        changed['google'] = [[d,100 if d=='2005-03' else v] for d,v in source['google']]
        other,_,_=google_history(changed,55,set())
        self.assertEqual([values[m] for m in range(72,86)],[other[m] for m in range(72,86)])
        self.assertTrue(all(.475<=values[m]<=.525 for m in range(72,86)))

    def test_every_spike_decision_is_explicit_and_reproducible(self):
        points=self.rules['spike_review']
        self.assertEqual(len(points),78)
        self.assertEqual(len({(p['name'],p['month']) for p in points}),78)
        self.assertEqual(sum(p['decision']=='estimate-unrepeated-isolated-point' for p in points),37)
        for p in points:
            source=next(s for s in self.atlas['assets'] if s['name']==p['name'])
            self.assertEqual(dict(source['google'])[p['month']],p['original_index'])
            if p['decision']=='retain-dated-event':
                self.assertTrue(p['event'] and p['event_sources'])
            if p['decision']=='estimate-unrepeated-isolated-point':
                self.assertEqual(p['recheck_index'],0)
                a=next(a for a in self.assets if a['name']==p['name'])
                if a['name'] in self.refinements:
                    # This historical decision describes the old query and
                    # sample. Fresh pairs have their own source-level tests.
                    continue
                m=month_index(p['month'])
                if m in self.reviewed_months.get(a['name'], set()):
                    continue
                # Removing an unreliable anchor must remove the isolated spike,
                # not necessarily lower its value below an unreliable sample.
                self.assertLessEqual(a['prices'][m],max(a['prices'][m-1],a['prices'][m+1])*1.12)

    def test_eight_seams_follow_pure_model(self):
        for asset, source in zip(self.assets, self.atlas['assets']):
            if asset['name'] not in self.rules['historical']:
                continue
            if {71,72} & self.reviewed_months.get(asset['name'], set()):
                self.assertLess(max(asset['prices'][71]/asset['prices'][72], asset['prices'][72]/asset['prices'][71]), 1.5)
                continue
            model = pure_model(source, self.rules['historical'][asset['name']]['anchors'])
            expected = asset['prices'][72] * model[71] / model[72]
            self.assertAlmostEqual(asset['prices'][71], expected, delta=.011, msg=asset['name'])
            self.assertLess(max(asset['prices'][71]/asset['prices'][72], asset['prices'][72]/asset['prices'][71]), 1.5)

    def test_pure_model_reproduces_uncontaminated_history(self):
        # Independent original model stored before observations begin.
        for source in self.atlas['assets']:
            model = pure_model(source)
            normalized = [round(v/max(model)*100, 2) for v in model]
            self.assertEqual(normalized[:72], source['model'][:72], source['name'])

    def test_all_quotes_finite_and_no_new_large_discontinuities(self):
        for asset, old in zip(self.assets, self.previous):
            self.assertEqual(len(asset['prices']), 348)
            self.assertTrue(all(math.isfinite(v) and v >= 3 for v in asset['prices']))
            for j in range(asset['born']+1, 348):
                if asset['name'] in self.refinements and j < 240:
                    continue
                # A documented launch can legitimately grow faster than 5x.
                launches = self.reviews.get(asset['name'], {}).get('events', [])
                if any(month_index(e['month']) == j and e['source'] and e['reason'] for e in launches):
                    continue
                before = max(old['prices'][j]/old['prices'][j-1], old['prices'][j-1]/old['prices'][j])
                after = max(asset['prices'][j]/asset['prices'][j-1], asset['prices'][j-1]/asset['prices'][j])
                self.assertFalse(after > 5 and after > before*2, (asset['name'],j,before,after))

    def test_counter_strike_has_reviewed_early_development(self):
        cs = next(a for a in self.assets if a['name']=='Контр-Страйк')
        values = cs['prices'][cs['born']:72]
        self.assertGreater(len(set(values)), 50)
        self.assertGreater(cs['prices'][month_index('2000-11')], values[0]*10)
        self.assertGreater(cs['prices'][month_index('2002-09')], cs['prices'][month_index('2000-11')])
        self.assertLess(max(cs['prices'][71:73])/min(cs['prices'][71:73]), 1.5)

    def test_no_six_month_plateaus_in_tradable_prices(self):
        for asset in self.assets:
            for j in range(asset['born'],343):
                self.assertGreater(len(set(asset['prices'][j:j+6])),1,(asset['name'],j))

    def test_no_long_monotone_runs_in_unknown_introductions(self):
        for row, asset in zip(read('price-history-audit.json'),self.assets):
            self.assertFalse(any(p['kind']=='early-context-low-entry' for p in row['corrections']))
        for name, end in [('Дима Билан',86),('Стим',107),('Роблокс',170)]:
            a=next(a for a in self.assets if a['name']==name)
            run=1
            for m in range(a['born']+1,end):
                run=run+1 if a['prices'][m]>a['prices'][m-1] else 1
                self.assertLess(run,12,(name,m))

    def test_wordstat_period_independent_of_all_google_and_model_values(self):
        changed = copy.deepcopy(self.atlas)
        # Full positive Wordstat history and all estimates after its end must
        # remain identical even when both alternative sources are perturbed.
        for source in changed['assets']:
            source['google'] = [[d, 100-v if isinstance(v,int) else 90] for d,v in source['google']]
            source['model'] = [999]*348
        rebuilt = copy.deepcopy(self.previous)
        no_spikes = {**self.rules, 'spike_review': []}
        revise_prices(rebuilt, changed, self.decisions, no_spikes, self.refinements)
        for a,b in zip(self.assets,rebuilt):
            self.assertEqual(a['prices'][240:],b['prices'][240:],a['name'])

    def test_no_model_changes_before_admission_or_to_wordstat_counts(self):
        for asset, source in zip(self.assets,self.atlas['assets']):
            self.assertEqual(asset['born'],month_index(asset['listed']))
            self.assertEqual(asset['prices'][:asset['born']],self.previous[asset['id']]['prices'][:asset['born']])
        self.assertEqual(next(a for a in self.assets if a['name']=='Черемша')['listed'],'2025-01')

    def test_forecast_uses_only_supplied_past(self):
        history={i:100*(1.02**(i-240)) for i in range(240,333)}
        for method in ['last-value','damped-trend','seasonal','gentle-continuation']:
            prediction=project(history,335,method)
            self.assertEqual(set(prediction),{333,334,335})
            self.assertTrue(all(0<v<10000 for v in prediction.values()))
        six=next(a for a in self.assets if a['name']=='Сикс-севен')
        self.assertTrue(all(200000<v<350000 for v in six['prices'][345:]))

    def test_reproducible_build_and_complete_change_journal(self):
        rebuilt=copy.deepcopy(self.previous)
        journal, projections=revise_prices(rebuilt,self.atlas,self.decisions,self.rules,self.refinements,self.reviews)
        self.assertEqual(rebuilt,self.assets)
        self.assertEqual(journal,read('price-history-audit.json'))
        self.assertEqual(projections,read('price-projections.json'))


if __name__=='__main__':
    unittest.main()

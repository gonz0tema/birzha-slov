"""Regressions for source boundaries, censored quotes and Wordstat forecasts."""
import copy
import json
import math
from pathlib import Path
import sys
import unittest
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from price_history import month_index, pure_model, project, revise_prices, select_projection
ROOT = Path(__file__).resolve().parents[2]


def read(name):
    return json.loads((ROOT / 'data' / name).read_text())


class PriceHistoryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.atlas = read('chart-series.json')
        cls.assets = read('game-data.json')['assets']
        cls.rules = read('price-history-rules.json')
        cls.rules['spike_review'] = read('google-spike-review.json')['points']
        cls.decisions = {a['name'].lower().replace('ё','е').split(' (')[0]:a
                         for a in read('game-listing-overrides.json')}
        cls.previous = copy.deepcopy(cls.assets)
        for a, row in zip(cls.previous, read('price-history-audit.json')):
            for point in row['corrections']:
                assert a['prices'][month_index(point['month'])] == point['price']
                a['prices'][month_index(point['month'])] = point['previous']

    def test_all_positive_observations_preserved(self):
        for asset, old, source in zip(self.assets, self.previous, self.atlas['assets']):
            for date, count, _ in source['wordstat']:
                if count > 0:
                    self.assertEqual(asset['prices'][month_index(date)], max(3, count), (asset['name'], date))
            for date, index in source['google']:
                if '2004-01' <= date < '2018-01' and isinstance(index, int) and index > 0:
                    m = month_index(date)
                    excluded = any(p['name']==asset['name'] and p['month']==date and p['decision']=='estimate-unrepeated-isolated-point' for p in self.rules['spike_review'])
                    if not excluded:
                        self.assertEqual(asset['prices'][m], old['prices'][m], (asset['name'], date))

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
                m=month_index(p['month'])
                # Removing an unreliable anchor must remove the isolated spike,
                # not necessarily lower its value below an unreliable sample.
                self.assertLessEqual(a['prices'][m],max(a['prices'][m-1],a['prices'][m+1])*1.12)

    def test_eight_seams_follow_pure_model(self):
        for asset, source in zip(self.assets, self.atlas['assets']):
            if asset['name'] not in self.rules['historical']:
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
                before = max(old['prices'][j]/old['prices'][j-1], old['prices'][j-1]/old['prices'][j])
                after = max(asset['prices'][j]/asset['prices'][j-1], asset['prices'][j-1]/asset['prices'][j])
                self.assertFalse(after > 5 and after > before*2, (asset['name'],j,before,after))

    def test_low_background_moves_without_compounding(self):
        cs = next(a for a in self.assets if a['name']=='Контр-Страйк')
        # Long low-history interval, not fabricated exponential growth.
        values = cs['prices'][cs['born']:120]
        self.assertGreater(len(set(values)), 80)
        self.assertLess(max(values)/min(values), 1.25)
        self.assertLess(max(values), 60)

    def test_no_unexplained_six_month_plateaus(self):
        for asset, source in zip(self.assets, self.atlas['assets']):
            gt = dict(source['google'])
            for j in range(asset['born'], 343):
                if len(set(asset['prices'][j:j+6])) == 1:
                    observed = [gt.get(self.atlas['months'][k]) for k in range(j,j+6)]
                    self.assertTrue(all(isinstance(v,int) and v>0 for v in observed), (asset['name'], j))
                    self.assertEqual(len(set(observed)),1)

    def test_wordstat_period_independent_of_all_google_and_model_values(self):
        changed = copy.deepcopy(self.atlas)
        # Full positive Wordstat history and all estimates after its end must
        # remain identical even when both alternative sources are perturbed.
        for source in changed['assets']:
            source['google'] = [[d, 100-v if isinstance(v,int) else 90] for d,v in source['google']]
            source['model'] = [999]*348
        rebuilt = copy.deepcopy(self.previous)
        no_spikes = {**self.rules, 'spike_review': []}
        revise_prices(rebuilt, changed, self.decisions, no_spikes)
        for a,b in zip(self.assets,rebuilt):
            self.assertEqual(a['prices'][240:],b['prices'][240:],a['name'])

    def test_no_model_changes_before_admission_or_to_wordstat_counts(self):
        for asset, source in zip(self.assets,self.atlas['assets']):
            self.assertEqual(asset['born'],month_index(asset['listed']))
            self.assertEqual(asset['prices'][:asset['born']],self.previous[asset['id']]['prices'][:asset['born']])
        self.assertEqual(next(a for a in self.assets if a['name']=='Черемша')['listed'],'2025-01')

    def test_forecast_uses_only_supplied_past(self):
        history={i:100*(1.02**(i-240)) for i in range(240,333)}
        for method in ['last-value','damped-trend','seasonal']:
            prediction=project(history,335,method)
            self.assertEqual(set(prediction),{333,334,335})
            self.assertTrue(all(0<v<10000 for v in prediction.values()))
        six=next(a for a in self.assets if a['name']=='Сикс-севен')
        self.assertTrue(all(200000<v<350000 for v in six['prices'][345:]))

    def test_reproducible_build_and_complete_change_journal(self):
        rebuilt=copy.deepcopy(self.previous)
        journal, projections=revise_prices(rebuilt,self.atlas,self.decisions,self.rules)
        self.assertEqual(rebuilt,self.assets)
        self.assertEqual(journal,read('price-history-audit.json'))
        self.assertEqual(projections,read('price-projections.json'))


if __name__=='__main__':
    unittest.main()

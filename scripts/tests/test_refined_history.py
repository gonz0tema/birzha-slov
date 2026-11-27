"""Observable guarantees for the 23-query rebuild and its archived evidence."""
import hashlib
import json
import math
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts'))
from price_history import month_index
from refined_history import fit_scale, load_refinements, repeat_pair, wordstat_scale


from archived_market import remaining_news, catalog_documents, with_current_copy


def read(path):
    return json.loads((ROOT / path).read_text())


class RefinedHistoryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.atlas = read('data/chart-series.json')
        cls.data = read('data/game-data.json')
        cls.refinements, cls.audit = load_refinements(ROOT, cls.atlas)

    def test_archived_original_sources_unchanged(self):
        manifest = read('reports/history-23-2026-11-12/source-manifest.json')
        self.assertEqual(len(manifest), 403)
        for path, digest in manifest.items():
            if path in catalog_documents:
                continue  # Active catalogue index changed; cards are checked separately.
            self.assertEqual(hashlib.sha256((ROOT / path).read_bytes()).hexdigest(), digest, path)

    def test_only_23_early_histories_change_and_observed_wordstat_is_identical(self):
        before = with_current_copy(read('reports/history-23-2026-11-12/before-game-data.json'))
        later_rebuilds = {a['name'] for a in read('data/early-tech-rules.json')['assets']}
        later_rebuilds.update(a['name'] for a in read('data/early-games-rules.json')['assets'])
        later_rebuilds.update(a['name'] for a in read('data/history-complete-rules.json')['assets'])
        self.assertEqual(len(self.refinements), 23)
        current = {a['id']: a for a in self.data['assets']}
        retired = self.data['retiredPrices']
        for b in before['assets']:
            if str(b['id']) in retired:
                continue
            a = current[b['id']]
            self.assertEqual({k:v for k,v in a.items() if k!='prices'},
                             {k:v for k,v in b.items() if k!='prices'}, a['name'])
            self.assertEqual(a['prices'][:a['born']], b['prices'][:a['born']])
            self.assertEqual(a['prices'][240:345], b['prices'][240:345], a['name'])
            if a['name'] not in self.refinements and a['name'] not in later_rebuilds:
                self.assertEqual(a['prices'][:345], b['prices'][:345], a['name'])
        self.assertEqual(self.data['news'], remaining_news(before))
        # Annual-review copy evolves independently of this price regression;
        # its current source/build consistency is covered by test_game.cjs.

    def test_pickmi_is_the_original_broad_query(self):
        row = next(r for r in self.audit if r['name']=='Пикми')
        self.assertEqual(row['query'], 'пикми')
        self.assertEqual(row['calibration']['wordstat_query'], 'пикми')
        self.assertTrue(all('пикми девушка' not in (ROOT / f).read_text()
                            for w in row['windows'] for f in w['files']))

    def test_several_months_determine_scale_not_one_zero_or_outlier(self):
        left = {i:20 for i in range(12)}
        right = {i:2 for i in range(12)}
        left[0], left[1] = 0, 2000
        self.assertEqual(fit_scale(left,right)['factor'],10)
        self.assertIsNone(fit_scale({1:50,2:0},{1:5,2:0}))

    def test_unrepeated_spike_is_rejected_without_losing_repeated_peak(self):
        a = {i:5 for i in range(12)}
        b = {i:10 for i in range(12)}
        a[4], b[4], a[8], b[8] = 100, 0, 40, 80
        values,_,audit=repeat_pair(a,b)
        self.assertNotIn(4,values)
        self.assertEqual(values[8],40)
        self.assertIn('1998-05',audit['rejected_months'])

    def test_holdout_does_not_change_calibration(self):
        indices = {m:10+m%12 for m in range(240,264)}
        ws = {m:v*100 for m,v in indices.items()}
        first = wordstat_scale(indices,ws)
        for m in range(252,264):
            ws[m] *= 10
        changed = wordstat_scale(indices,ws)
        self.assertEqual(first['factor'],changed['factor'])
        self.assertEqual(first['holdout_months'],12)
        self.assertEqual(first['holdout_smape'],0)
        self.assertGreater(changed['holdout_smape'],1)

    def test_unknown_background_is_bounded_not_a_growth_ramp(self):
        for row in self.audit:
            base=row['calibration']['background']
            for p in row['points']:
                if p['kind']=='refined-censored-background':
                    self.assertLessEqual(abs(p['price']/base-1),.051,(row['name'],p))

    def test_large_jumps_are_supported_by_observations_or_dated_models(self):
        for row in self.audit:
            points=row['points']
            for a,b in zip(points,points[1:]):
                if max(a['price']/b['price'],b['price']/a['price']) <= 5:
                    continue
                self.assertTrue(any(p['kind'] in ('refined-google-observation',
                    'refined-google-window-edge','refined-rounded-bin-estimate',
                    'refined-peak-scale-estimate') for p in (a,b)),(row['name'],a,b))

    def test_no_large_artificial_january_2018_seam(self):
        for a in self.data['assets']:
            if a['name'] in self.refinements:
                self.assertLess(max(a['prices'][239]/a['prices'][240],a['prices'][240]/a['prices'][239]),3,a['name'])

    def test_derived_evidence_is_reproducible_and_complete(self):
        self.assertEqual(self.audit,read('data/history-23-audit.json'))
        for row in self.audit:
            self.assertEqual(len(row['points']),240-max(72,month_index(row['listed'])))
            self.assertTrue(all(math.isfinite(p['price']) and p['price']>0 for p in row['points']))


if __name__=='__main__':
    unittest.main()

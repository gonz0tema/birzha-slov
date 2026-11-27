"""Historical shape and immutable-source checks for the second early-history batch."""
import hashlib
import json
from pathlib import Path
import statistics
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts'))
from price_history import month_index as month
from refined_history import load_refinements


from archived_market import assets_by_name, catalog_documents, remaining_news, with_current_copy


def read(path):
    return json.loads((ROOT / path).read_text())


class EarlyGamesTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = read('data/game-data.json')
        cls.before = with_current_copy(read('reports/early-games-2026-11-12/before-game-data.json'))
        cls.assets = assets_by_name(cls.data, cls.before)
        cls.rules = read('data/early-games-rules.json')['assets']
        cls.names = {a['name'] for a in cls.rules}
        cls.refinements, cls.audit = load_refinements(ROOT, read('data/chart-series.json'),
            'data/early-games-rules.json', 'data/early-games-sources/manifest.json')

    def test_archived_and_new_sources_are_intact(self):
        sources = read('reports/early-games-2026-11-12/source-manifest.json')
        self.assertEqual(len(sources), 523)
        exports = read('reports/early-games-2026-11-12/source-checks.json')['new_export_files']
        self.assertEqual(len(exports), 8)
        for path, digest in (sources | exports).items():
            if path in catalog_documents:
                continue
            self.assertEqual(hashlib.sha256((ROOT/path).read_bytes()).hexdigest(), digest, path)

    def test_only_four_authorized_histories_change(self):
        self.assertEqual(self.names, {'ГТА 3','Морровинд','Виндоус 98','Симс'})
        later_rebuilds = {a['name'] for a in read('data/history-complete-rules.json')['assets']}
        for b in self.before['assets']:
            a = self.assets[b['name']]
            self.assertEqual({k:v for k,v in a.items() if k!='prices'},
                             {k:v for k,v in b.items() if k!='prices'})
            self.assertEqual(a['prices'][:a['born']], b['prices'][:a['born']])
            self.assertEqual(a['prices'][240:], b['prices'][240:], a['name'])
            if a['name'] not in self.names | later_rebuilds:
                self.assertEqual(a, b, a['name'])
            elif a['name'] in self.names:
                self.assertNotEqual(a['prices'], b['prices'])
        self.assertEqual(self.data['news'], remaining_news(self.before))
        self.assertEqual(self.data['reviews'], self.before['reviews'])
        for id, prices in self.before['retiredPrices'].items():
            self.assertEqual(self.data['retiredPrices'][id], prices)

    def test_windows_have_repeat_and_overlap_evidence(self):
        for row in self.audit:
            self.assertFalse(row['calibration']['assumed_scale'])
            for w in row['windows']:
                self.assertEqual(w['repeat']['status'], 'paired')
                self.assertGreaterEqual(w['repeat']['months'], 60)
                self.assertLess(w['repeat']['median_smape'], .1)
                self.assertGreaterEqual(w['connection']['months'], 6)
                if w['calibration']:
                    self.assertEqual(w['calibration']['holdout_months'], 12)
                    self.assertLess(w['calibration']['holdout_smape'], .35)

    def test_no_background_cliffs_or_multiyear_flat_sections(self):
        for name in self.names:
            a = self.assets[name]; p = a['prices']
            for m in range(a['born']+1, 241):
                self.assertLess(max(p[m]/p[m-1], p[m-1]/p[m]), 3, (name,m))
            for m in range(a['born'], 217):
                self.assertGreater(max(p[m:m+24])/min(p[m:m+24]), 1.2, (name,m))

    def test_gta_has_console_and_pc_launch_waves(self):
        p = self.assets['ГТА 3']['prices']
        self.assertGreater(p[month('2001-10')], p[month('2001-08')]*3)
        self.assertGreater(p[month('2002-05')], p[month('2002-02')]*2)
        self.assertGreater(p[month('2004-01')], p[month('2002-07')]*.5)

    def test_morrowind_has_release_and_expansion_life(self):
        p = self.assets['Морровинд']['prices']
        self.assertGreater(p[month('2002-06')], p[month('2002-02')]*5)
        self.assertGreater(p[month('2002-11')], p[month('2002-08')]*1.3)
        self.assertGreater(p[month('2003-06')], p[month('2003-02')]*1.3)
        self.assertGreater(statistics.median(p[72:96]), statistics.median(p[156:180])*2)

    def test_windows_has_launch_second_edition_and_later_decline(self):
        p = self.assets['Виндоус 98']['prices']
        self.assertGreater(p[month('1998-07')], p[month('1998-03')]*4)
        self.assertGreater(p[month('1999-06')], p[month('1999-05')]*1.3)
        self.assertGreater(statistics.median(p[24:36]), statistics.median(p[60:72])*1.5)
        old = next(a for a in self.before['assets'] if a['name']=='Виндоус 98')
        self.assertEqual(p[72:], old['prices'][72:])

    def test_sims_has_launch_sustained_success_and_sequel(self):
        p = self.assets['Симс']['prices']
        self.assertGreater(p[month('2000-02')], p[month('1999-11')]*4)
        self.assertGreater(statistics.median(p[36:72]), statistics.median(p[24:36])*1.5)
        self.assertGreater(p[month('2004-09')], p[month('2004-06')]*2)
        self.assertGreater(p[month('2004-10')], p[month('2004-09')]*.6)

    def test_reconstruction_is_explicit_and_reproducible(self):
        self.assertEqual(self.audit, read('data/early-games-audit.json'))
        for row, rule in zip(self.audit, self.rules):
            reconstruction = rule['reconstruction']; join = month(reconstruction['before'])
            self.assertTrue(reconstruction['basis'] and reconstruction['events'])
            points = {month(p['month']):p for p in row['points']}
            self.assertEqual(set(points), set(range(month(rule['listed']),240)))
            self.assertTrue(all(points[m]['kind']=='refined-historical-reconstruction'
                                for m in range(month(rule['listed']),join)))
            values, _, _ = self.refinements[row['name']]
            for m, point in points.items():
                self.assertEqual(round(values[m],2), point['price'])
                self.assertEqual(point['price'], self.assets[row['name']]['prices'][m])

    def test_selected_queries_match_the_archived_columns(self):
        selected = {r['name']:r['query'] for r in self.rules}
        self.assertEqual(selected, {'ГТА 3':'GTA 3','Морровинд':'Morrowind',
                                    'Виндоус 98':'Windows 98','Симс':'sims'})
        for r in read('data/early-games-sources/manifest.json'):
            self.assertEqual(r['query'], selected[r['name']])
        self.assertTrue(all(r['query_reason'] for r in self.rules))


if __name__ == '__main__':
    unittest.main()

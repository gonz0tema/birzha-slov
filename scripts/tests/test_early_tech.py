"""Historical shape regressions and source preservation for PS2, WoW and iPod."""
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


class EarlyTechTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = read('data/game-data.json')
        cls.before = with_current_copy(read('reports/early-tech-2026-11-12/before-game-data.json'))
        cls.assets = assets_by_name(cls.data, cls.before)
        cls.rules = read('data/early-tech-rules.json')['assets']
        cls.names = {a['name'] for a in cls.rules}
        cls.refinements, cls.audit = load_refinements(ROOT, read('data/chart-series.json'),
            'data/early-tech-rules.json', 'data/early-tech-sources/manifest.json')

    def test_raw_sources_unchanged_and_new_exports_intact(self):
        manifest = read('reports/early-tech-2026-11-12/source-manifest.json')
        self.assertEqual(len(manifest), 515)
        for path,digest in manifest.items():
            if path in catalog_documents:
                continue
            self.assertEqual(hashlib.sha256((ROOT/path).read_bytes()).hexdigest(),digest,path)
        for entry in read('data/early-tech-sources/manifest.json'):
            self.assertEqual(hashlib.sha256((ROOT/entry['file']).read_bytes()).hexdigest(),entry['sha256'])
        exports=read('reports/early-tech-2026-11-12/source-checks.json')['new_export_files']
        self.assertEqual(len(exports),7)
        for path,digest in exports.items():
            self.assertEqual(hashlib.sha256((ROOT/path).read_bytes()).hexdigest(),digest,path)

    def test_only_three_early_histories_changed(self):
        self.assertEqual(self.names, {'Плейстейшен 2','Ворлд оф Варкрафт','Айпод'})
        later_rebuilds = {a['name'] for a in read('data/early-games-rules.json')['assets']}
        later_rebuilds.update(a['name'] for a in read('data/history-complete-rules.json')['assets'])
        for b in self.before['assets']:
            a = self.assets[b['name']]
            self.assertEqual({k:v for k,v in a.items() if k!='prices'},
                             {k:v for k,v in b.items() if k!='prices'})
            self.assertEqual(a['prices'][:a['born']],b['prices'][:a['born']])
            self.assertEqual(a['prices'][240:],b['prices'][240:],a['name'])
            if a['name'] not in self.names | later_rebuilds:
                self.assertEqual(a,b,a['name'])
            elif a['name'] in self.names:
                self.assertNotEqual(a['prices'],b['prices'])
        self.assertEqual(self.data['news'], remaining_news(self.before))
        self.assertEqual(self.data['reviews'], self.before['reviews'])
        for id, prices in self.before['retiredPrices'].items():
            self.assertEqual(self.data['retiredPrices'][id], prices)

    def test_windows_are_connected_and_holdout_is_usable(self):
        for row in self.audit:
            self.assertFalse(row['calibration']['assumed_scale'])
            for w in row['windows']:
                self.assertEqual(w['repeat']['status'],'paired')
                self.assertGreaterEqual(w['repeat']['months'],60)
                self.assertLess(w['repeat']['median_smape'],.1)
                self.assertIn('factor',w)
                if w['calibration']:
                    self.assertEqual(w['calibration']['holdout_months'],12)
                    self.assertLess(w['calibration']['holdout_smape'],.35)

    def test_no_background_cliffs_or_long_flat_early_sections(self):
        for name in self.names:
            a=self.assets[name];p=a['prices']
            for m in range(a['born']+1,241):
                self.assertLess(max(p[m]/p[m-1],p[m-1]/p[m]),3,(name,m))
            for m in range(a['born'],240-23):
                part=p[m:m+24]
                self.assertGreater(max(part)/min(part),1.2,(name,m))

    def test_ps2_has_launch_wave_and_early_life(self):
        p=self.assets['Плейстейшен 2']['prices']
        self.assertGreater(p[month('2000-03')],p[month('2000-02')]*1.5)
        self.assertGreater(p[month('2000-11')],p[month('2000-07')]*1.3)
        self.assertGreater(statistics.median(p[24:72]),statistics.median(p[156:168]))

    def test_wow_russian_launch_does_not_vanish_next_month(self):
        p=self.assets['Ворлд оф Варкрафт']['prices']
        july,august,september=[p[month(m)] for m in ['2008-07','2008-08','2008-09']]
        self.assertGreater(august,july)
        self.assertGreater(september,august*.5)
        self.assertGreater(statistics.median(p[84:96]),statistics.median(p[60:72])*3)

    def test_ipod_growth_is_not_a_single_october_2005_spike(self):
        p=self.assets['Айпод']['prices']
        self.assertGreater(statistics.median(p[96:108]),statistics.median(p[60:72])*3)
        self.assertGreater(p[month('2005-11')],p[month('2005-10')]*.7)
        self.assertGreater(statistics.median(p[108:120]),statistics.median(p[228:240])*5)

    def test_reconstruction_is_explicit_and_reproducible(self):
        self.assertEqual(self.audit,read('data/early-tech-audit.json'))
        for row in self.audit:
            rule=next(r for r in self.rules if r['name']==row['name'])
            reconstruction=rule['reconstruction'];join=month(reconstruction['before'])
            self.assertTrue(reconstruction['basis'] and reconstruction['events'])
            points={month(p['month']):p for p in row['points']}
            self.assertEqual(set(points),set(range(month(rule['listed']),240)))
            self.assertTrue(all(points[m]['kind']=='refined-historical-reconstruction'
                                for m in range(month(rule['listed']),join)))
            values,kinds,_=self.refinements[row['name']]
            for m,p in points.items():
                self.assertEqual(round(values[m],2),p['price'])


if __name__ == '__main__':
    unittest.main()

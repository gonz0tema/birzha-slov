"""Preserve source facts while explicitly estimating two early histories and flat tails."""
import hashlib
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts'))
from price_history import month_index, project


from archived_market import assets_by_name, catalog_documents, remaining_news, with_current_copy


def read(path):
    return json.loads((ROOT / path).read_text())


class HistoryFinishTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.before = with_current_copy(read('reports/history-finish-2026-11-12/before-game-data.json'))
        cls.data = read('data/game-data.json')
        cls.old = {a['id']:a for a in cls.before['assets']}
        cls.assets = assets_by_name(cls.data, cls.before)
        cls.projections = {a['name']:a for a in read('data/price-projections.json')}

    def test_all_original_sources_remain_identical(self):
        manifest = read('reports/history-finish-2026-11-12/source-manifest.json')
        self.assertEqual(len(manifest),515)
        for path, digest in manifest.items():
            if path in catalog_documents:
                continue
            self.assertEqual(hashlib.sha256((ROOT/path).read_bytes()).hexdigest(),digest,path)

    def test_changes_stay_within_authorized_months_and_words(self):
        later_rebuilds = {a['name'] for a in read('data/early-tech-rules.json')['assets']}
        later_rebuilds.update(a['name'] for a in read('data/early-games-rules.json')['assets'])
        later_rebuilds.update(a['name'] for a in read('data/history-complete-rules.json')['assets'])
        self.assertEqual(self.data['news'],remaining_news(self.before))
        self.assertEqual(self.data['reviews'],self.before['reviews'])
        for b in self.before['assets']:
            a = self.assets[b['name']]
            self.assertEqual({k:v for k,v in a.items() if k!='prices'},
                             {k:v for k,v in b.items() if k!='prices'})
            self.assertEqual(a['prices'][:a['born']],b['prices'][:a['born']])
            self.assertEqual(a['prices'][240:345],b['prices'][240:345],a['name'])
            if a['name'] not in {'Евро-2020','Хоббихорсинг'} | later_rebuilds:
                self.assertEqual(a['prices'][:345],b['prices'][:345],a['name'])
            if self.projections[a['name']]['selected_method']!='last-value':
                self.assertEqual(a['prices'][345:],b['prices'][345:],a['name'])

    def test_final_fallback_has_small_nonflat_changes(self):
        updated=0
        for name in self.projections:
            if name not in self.assets:  # Retired listings
                continue
            a = self.assets[name]
            self.assertGreater(len(set(a['prices'][345:])),1,a['name'])
            if self.projections[a['name']]['method']!='gentle-continuation':
                continue
            updated+=1
            base=a['prices'][344]
            recent=a['prices'][342]
            if base>recent:self.assertGreater(a['prices'][347],base,a['name'])
            if base<recent:self.assertLess(a['prices'][347],base,a['name'])
            for m in range(345,348):
                self.assertLessEqual(abs(a['prices'][m]/base-1),.201,a['name'])
                self.assertLessEqual(abs(a['prices'][m]/a['prices'][m-1]-1),.101,a['name'])
        self.assertEqual(updated,57)

    def test_continuation_follows_recent_direction_and_is_reproducible(self):
        for factor in [.8,.98,1,1.02,1.25]:
            history={m:1000*factor**m for m in range(6)}
            for name in ['alpha','beta','gamma']:
                prediction=project(history,8,'gentle-continuation',name)
                self.assertEqual(prediction,project(history,8,'gentle-continuation',name))
                self.assertEqual(set(prediction),{6,7,8})
                if factor<1:self.assertLess(prediction[8],history[5])
                if factor>1:self.assertGreater(prediction[8],history[5])
        # An older rising half-year must not outweigh the latest clear fall.
        history=dict(enumerate([100,200,300,300,200,100]))
        self.assertLess(project(history,8,'gentle-continuation','fall')[8],100)
        for last in [0,3,3.01,5]:
            values=project({i:last for i in range(6)},8,'gentle-continuation','floor')
            self.assertTrue(all(v>=3 for v in values.values()))
            self.assertGreater(len(set(values.values())),1)

    def test_euro_restores_early_waves_without_moving_the_main_peak(self):
        a=self.assets['Евро-2020'];p=a['prices']
        june,july,september=map(month_index,['2012-06','2012-07','2014-09'])
        self.assertGreater(p[june],p[june-1]*2)
        self.assertGreater(p[july],p[july+1]*2)
        self.assertLess(p[june],p[september])
        self.assertEqual(p[september],self.old[a['id']]['prices'][september])
        row=next(a for a in read('data/history-23-audit.json') if a['name']=='Евро-2020')
        link=next(w for w in row['windows'] if w['start']=='2008-01')['connection']
        self.assertEqual(link['method'],'reviewed-peak-scale-estimate')
        self.assertEqual(link['months'],1)

    def test_hobbyhorsing_small_spring_wave_is_labelled_as_estimate(self):
        p=self.assets['Хоббихорсинг']['prices']
        start,peak,end=map(month_index,['2017-03','2017-05','2017-12'])
        self.assertEqual(max(range(start,end+1),key=lambda m:p[m]),peak)
        self.assertGreater(p[peak],2*p[end])
        self.assertLess(p[peak],1000)
        row=next(a for a in read('data/history-23-audit.json') if a['name']=='Хоббихорсинг')
        self.assertEqual(row['windows'],[])
        self.assertTrue(all(p['kind']=='refined-event-wave-estimate' for p in row['points']))
        self.assertIn('event_estimate',row)


if __name__=='__main__':
    unittest.main()

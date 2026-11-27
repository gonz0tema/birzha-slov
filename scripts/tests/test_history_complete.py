"""Close the 178-chart review without rewriting observations or other assets."""
import csv
import datetime
import hashlib
import json
import math
from pathlib import Path
import statistics
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts'))
from price_history import month_index as month, reviewed_history


from archived_market import assets_by_name, catalog_documents, remaining_news, with_current_copy


def read(path):
    return json.loads((ROOT / path).read_text())


class CompleteHistoryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = read('data/game-data.json')
        cls.before = with_current_copy(read('reports/history-complete-2026-11-12/before-game-data.json'))
        cls.assets = assets_by_name(cls.data, cls.before)
        cls.old = {a['name']: a for a in cls.before['assets']}
        cls.rules = read('data/history-complete-rules.json')
        cls.reviewed = {r['name']: r for r in cls.rules['assets']}
        cls.scope = read('reports/history-complete-2026-11-12/scope.json')

    def test_every_review_item_has_a_closed_decision(self):
        decisions = self.rules['decisions']
        self.assertEqual(len(decisions), 41)
        self.assertEqual({d['name'] for d in decisions},
                         {a['name'] for k in ('issue', 'check', 'meaning') for a in self.scope[k]})
        self.assertEqual(sum(d['decision']=='reconstructed' for d in decisions), 33)
        self.assertEqual(sum(d['decision']=='accepted-unchanged' for d in decisions), 2)
        self.assertEqual(sum(d['decision']=='accepted-broad-query' for d in decisions), 6)
        for d in decisions:
            self.assertTrue(d['reason'])
        self.assertTrue({a['name'] for a in self.scope['issue']} <= self.reviewed.keys())

    def test_all_137_protected_histories_and_eight_accepted_ones_are_identical(self):
        self.assertEqual(len(self.scope['ok']), 137)
        unchanged = {a['name'] for a in self.scope['ok'] + self.scope['meaning']}
        unchanged.update({'Авито', 'Дзюба'})
        self.assertEqual(len(unchanged), 145)
        for name in unchanged:
            self.assertEqual(self.assets[name], self.old[name], name)

    def test_all_536_previous_sources_and_39_new_exports_are_intact(self):
        original = read('reports/history-complete-2026-11-12/source-manifest.json')
        exports = read('data/history-complete-sources/manifest.json')
        self.assertEqual(len(original), 536)
        self.assertEqual(len(exports), 39)
        for path, digest in original.items():
            if path in catalog_documents:
                continue
            self.assertEqual(hashlib.sha256((ROOT / path).read_bytes()).hexdigest(), digest, path)
        for entry in exports:
            self.assertEqual(hashlib.sha256((ROOT / entry['file']).read_bytes()).hexdigest(), entry['sha256'])

    def test_only_declared_intervals_change_and_later_prices_are_identical(self):
        for name, old in self.old.items():
            a = self.assets[name]
            self.assertEqual({k:v for k,v in a.items() if k!='prices'},
                             {k:v for k,v in old.items() if k!='prices'})
            allowed = {m for s in self.reviewed.get(name, {}).get('segments', [])
                       for m in range(month(s['knots'][0][0]), month(s['knots'][-1][0]))}
            changed = {i for i,(x,y) in enumerate(zip(a['prices'],old['prices'])) if x!=y}
            self.assertTrue(changed <= allowed, name)
            self.assertEqual(bool(changed), name in self.reviewed, name)
            self.assertEqual(a['prices'][:a['born']], old['prices'][:a['born']])
            self.assertEqual(a['prices'][240:], old['prices'][240:], name)
            self.assertTrue(all(math.isfinite(v) and v>=3 for v in a['prices']))
        self.assertEqual(self.data['news'], remaining_news(self.before))
        self.assertEqual(self.data['reviews'], self.before['reviews'])
        for id, prices in self.before['retiredPrices'].items():
            self.assertEqual(self.data['retiredPrices'][id], prices)

    def test_control_shapes_are_traceable_to_unmodified_csv_columns(self):
        for rule in self.reviewed.values():
            for s in rule['segments']:
                control = s.get('control_shape')
                if not control:
                    continue
                rows = list(csv.reader((ROOT / control['file']).read_text(encoding='utf-8-sig').splitlines()))
                col = rows[2].index(control['query'] + ': (Россия)')
                values = {}
                for row in rows[3:]:
                    if not row:
                        continue
                    value = .5 if row[col]=='<1' else float(row[col])
                    if rows[2][0]=='Месяц':
                        dates = [row[0]]
                    else:
                        start = datetime.date.fromisoformat(row[0])
                        dates = [(start+datetime.timedelta(days=i)).strftime('%Y-%m') for i in range(7)]
                    for date in dates:
                        values.setdefault(date, []).append(value)
                values = {d:round(statistics.mean(v),5) for d,v in values.items()}
                self.assertGreaterEqual(values[s['anchor']], 1)
                knots = dict(s['knots'])
                for date in control['months']:
                    self.assertGreaterEqual(values[date], 1)
                    self.assertAlmostEqual(knots[date], values[date]/values[s['anchor']], delta=.000001)
                    # Fixed scale and at most 5% game texture, not a growth ramp.
                    p = self.assets[rule['name']]['prices']
                    expected = p[month(s['anchor'])] * knots[date]
                    self.assertAlmostEqual(p[month(date)], expected, delta=expected*.051+.01)

    def test_former_source_cliffs_are_removed(self):
        examples = {'Тамагочи':'2007-03','Пейджер':'2007-02','Титаник':'2004-02',
                    'Аська':'2004-02','Алсу':'2004-10','За стеклом':'2007-01',
                    'Последний герой':'2004-10','Фабрика звёзд':'2004-04',
                    'Флешмоб':'2007-11','Дом-2':'2004-08','АДСЛ':'2007-04',
                    'Плейстейшен 3':'2008-12','Дима Билан':'2005-03',
                    'Сергей Лазарев':'2005-12','Дюна':'2006-01'}
        for name, date in examples.items():
            p = self.assets[name]['prices']; m = month(date)
            self.assertLess(max(p[m]/p[m-1], p[m-1]/p[m]), 3, (name,date))

    def test_releases_and_first_years_are_visible(self):
        for name, before, after, gain in [('Контр-Страйк','1999-03','2000-11',10),
                ('Виндоус ХП','2001-08','2001-12',4),('Стим','2003-07','2003-09',3),
                ('Плейстейшен 3','2006-06','2006-11',2),('Чатрулетка','2009-12','2010-03',10),
                ('Ютуб','2006-02','2007-01',5),('Роблокс','2010-03','2012-03',5),
                ('Майнкрафт','2010-03','2011-03',5),('Твич','2011-06','2012-12',3)]:
            p = self.assets[name]['prices']
            self.assertGreater(p[month(after)], p[month(before)]*gain, name)

    def test_sustained_early_interest_replaces_single_boom_and_collapse(self):
        p = self.assets['Мп3']['prices']
        self.assertGreater(statistics.median(p[48:60]), max(p[36:48])*.7)
        p = self.assets['ЖЖ (Живой журнал)']['prices']
        self.assertGreater(statistics.median(p[60:72]), statistics.median(p[36:48])*3)
        p = self.assets['Гарри Поттер']['prices']
        self.assertGreater(statistics.median(p[60:72]), max(p[48:60])*.35)
        p = self.assets['Пейджер']['prices']
        self.assertGreater(statistics.median(p[:12]), statistics.median(p[108:120])*3)

    def test_early_television_seasons_are_visible_without_a_2004_cliff(self):
        p = self.assets['Фабрика звёзд']['prices']
        self.assertGreater(p[month('2002-12')], p[month('2003-02')]*2)
        self.assertGreater(p[month('2003-06')], p[month('2003-07')]*2)
        self.assertGreater(p[month('2003-12')], p[month('2003-07')]*2)
        self.assertLess(max(p[71:73])/min(p[71:73]), 1.2)
        for name in ('За стеклом', 'Последний герой'):
            p = self.assets[name]['prices']
            self.assertGreater(p[month('2001-11')], p[month('2001-10')]*5)

    def test_early_sports_wave_does_not_replace_real_later_peaks(self):
        p = self.assets['Акинфеев']['prices']
        self.assertGreater(p[month('2005-05')], p[month('2005-01')]*1.5)
        self.assertLess(p[month('2005-05')], p[month('2008-06')]/5)
        for name, start in [('Аршавин','2008-01'),('Акинфеев','2008-04'),
                            ('Дима Билан','2006-01'),('Сергей Лазарев','2006-01')]:
            self.assertEqual(self.assets[name]['prices'][month(start):], self.old[name]['prices'][month(start):])

    def test_reviewed_intervals_are_reproducible_and_keep_boundaries(self):
        for name, rule in self.reviewed.items():
            a = self.old[name]; prices = a['prices'].copy()
            reviewed_history(prices, a['born'], name, rule)
            self.assertEqual(prices, self.assets[name]['prices'], name)
            for s in rule['segments']:
                end = month(s['knots'][-1][0])
                self.assertEqual(prices[end], a['prices'][end])
                self.assertLess(max(prices[end]/prices[end-1],prices[end-1]/prices[end]), 3, name)

    def test_review_cannot_overwrite_wordstat(self):
        bad = {'segments':[{'anchor':'2018-01','kind':'invalid',
                            'knots':[['2017-12',.5],['2018-01',None]]}]}
        with self.assertRaises(AssertionError):
            reviewed_history([100]*348, 0, 'invalid', bad)


if __name__ == '__main__':
    unittest.main()

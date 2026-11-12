"""Archive CSVs exported through the visible Google Trends interface."""
import csv
import calendar
import hashlib
import json
from pathlib import Path
import sys
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'data/history-23-sources'
rules = json.loads((ROOT / 'data/history-23-rules.json').read_text())
names = {r['query']: r['name'] for r in rules['assets']}
manifest_path = OUT / 'manifest.json'
manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else []
for arg in sys.argv[1:]:
    src = Path(arg)
    raw = src.read_bytes()
    rows = list(csv.reader(raw.decode('utf-8-sig').splitlines()))
    assert rows[0] == ['Категория: Все категории']
    assert rows[2][0] == 'Месяц' and len(rows[2]) == 2, rows[2]
    query, region = rows[2][1].rsplit(': ', 1)
    assert region == '(Россия)' and query in names, rows[2]
    points = [r for r in rows[3:] if r]
    assert points and all(len(r) == 2 and (r[1] == '<1' or 0 <= int(r[1]) <= 100) for r in points)
    digest = hashlib.sha256(raw).hexdigest()
    path = OUT / (digest[:20] + '.csv')
    if not path.exists():
        path.write_bytes(raw)
    if not any(m.get('download') == src.name for m in manifest):
        year, month = map(int, points[-1][0].split('-'))
        end = f'{year}-{month:02d}-{calendar.monthrange(year, month)[1]:02d}'
        url = 'https://trends.google.com/trends/explore?' + urlencode({
            'date': points[0][0] + '-01 ' + end, 'geo': 'RU', 'q': query})
        manifest.append(dict(name=names[query], query=query, region='RU', category=0,
                             search='web', collected='2026-11-12', download=src.name,
                             start=points[0][0], end=points[-1][0], months=len(points),
                             sha256=digest, file=str(path.relative_to(ROOT)), url=url))
    print(names[query], points[0][0], points[-1][0], len(points), digest[:10])
manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')

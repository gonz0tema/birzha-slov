#!/usr/bin/env python3
"""Verify the completed offline snapshot against both sources and the HTML payload."""
import hashlib
import json
import math
import re
from pathlib import Path
from collect_wordstat import normalize_response

root = Path(__file__).resolve().parents[1]
data = root / 'data'
atlas = json.loads((data / 'chart-series.json').read_text())
records = {}
for path in (data / 'wordstat').glob('*.json'):
    record = json.loads(path.read_text())
    if isinstance(record, dict) and 'query' in record:
        assert record['query'] not in records, 'Duplicate Wordstat query'
        records[record['query']] = record
        assert normalize_response(record.get('raw_response', record['data'])) == record['data']
        expected_hash = hashlib.sha256(json.dumps(record['request'], sort_keys=True).encode()).hexdigest()[:16]
        assert path.stem == expected_hash, 'Cache key does not match request'
        if record.get('collection_method') == 'web_csv':
            assert hashlib.sha256((root / record['source_file']).read_bytes()).hexdigest() == record['source_sha256']
            assert 'Россия, все устройства' in record['source_header']

assert len(atlas['assets']) == len(records) == 180
assert len(atlas['months']) == len(set(atlas['months'])) == 348
assert {a['query'] for a in atlas['assets']} == set(records)
assert atlas['wordstatCount'] == atlas['googleCount'] == 180
expected_ws_months = [m for m in atlas['months'] if '2018-01' <= m <= '2026-09']
for asset in atlas['assets']:
    assert len(asset['model']) == len(asset['provenance']) == 348
    assert all(math.isfinite(v) and 0 <= v <= 100 for v in asset['model'])
    assert [r[0] for r in asset['wordstat']] == expected_ws_months
    assert len(asset['google']) == 275
    assert len({r[0] for r in asset['google']}) == 275
    assert asset['google'][0][0] == '2004-01' and asset['google'][-1][0] == '2026-11'
    raw = records[asset['query']]['data']['results']
    assert asset['wordstat'] == [[r['date'][:7], int(r['count']), r['share']] for r in raw]
    ws = {r[0]: r[1] for r in asset['wordstat']}
    gt = {r[0]: r[1] for r in asset['google']}
    for date, value, source in zip(atlas['months'], asset['model'], asset['provenance']):
        if date in ws:
            assert source == 'wordstat'
            assert value == (round(ws[date] / max(ws.values()) * 100, 2) if max(ws.values()) else 0)
        elif date in gt:
            assert source == 'google' and value == (0.5 if gt[date] == '<1' else gt[date])
        else:
            assert source == 'model'

manifest = json.loads((data / 'google-trends/manifest.json').read_text())
assert len(manifest) == 180
for entry in manifest:
    for file in entry['files']:
        assert hashlib.sha256((data / 'google-trends' / file['file']).read_bytes()).hexdigest() == file['sha256']

html = (root / 'word-charts-1998-2026.html').read_text()
embedded = re.search(r'<script id="data" type="application/json">(.*?)</script>', html, re.S).group(1)
assert json.loads(embedded) == atlas
print('PASS: 180 words; 18,900 Wordstat points; 49,500 Google Trends points; 62,640 chart points; raw caches, source priority, CSV hashes and embedded HTML agree.')

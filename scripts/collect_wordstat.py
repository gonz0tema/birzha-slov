#!/usr/bin/env python3
"""Prepare or execute a bounded Wordstat collection. No requests without --execute."""
import argparse, datetime, hashlib, json, math, os, time, urllib.request, urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ENDPOINT = 'https://searchapi.api.cloud.yandex.net/v2/wordstat/dynamics'
WORDSTAT_QUERIES = {'милан — кортина': 'милан кортина'}

def normalize_response(data):
    """Decode proto3 defaults; an absent series is not a series of zeroes.

    Schema: github.com/yandex-cloud/cloudapi/blob/master/yandex/cloud/searchapi/v2/wordstat_service.proto
    ProtoJSON omits default-valued count/share and empty repeated results.
    Keep raw_response in the cache so every normalization is auditable.
    """
    if not isinstance(data, dict) or set(data) - {'results'}:
        raise ValueError('Unexpected response fields')
    rows = data.get('results', [])
    if not isinstance(rows, list):
        raise ValueError('Results must be an array')
    normalized = []
    dates = set()
    for row in rows:
        if not isinstance(row, dict) or not isinstance(row.get('date'), str):
            raise ValueError('Missing date')
        datetime.datetime.fromisoformat(row['date'].replace('Z', '+00:00'))
        count, share = row.get('count', '0'), row.get('share', 0)
        if isinstance(count, bool) or str(int(count)) != str(count) or int(count) < 0:
            raise ValueError('Invalid count')
        if isinstance(share, bool) or not math.isfinite(float(share)) or float(share) < 0:
            raise ValueError('Invalid share')
        if row['date'] in dates:
            raise ValueError('Duplicate date')
        dates.add(row['date'])
        normalized.append(dict(row, count=str(count), share=share))
    return {'results': normalized}

def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--folder-id')
    ap.add_argument('--region', required=True, help='Region ID from GetRegionsTree; Russia: verify before collection')
    ap.add_argument('--from-date', default='2018-01-01')
    ap.add_argument('--to-date', default='2026-10-31')
    ap.add_argument('--limit', type=int, default=90, help='Maximum calls this run; default quota is 100/hour across consumers')
    ap.add_argument('--execute', action='store_true')
    args = ap.parse_args()
    if not 1 <= args.limit <= 90:
        ap.error('--limit must be 1–90')
    start, end = map(datetime.date.fromisoformat, (args.from_date, args.to_date))
    if start.day != 1 or (end + datetime.timedelta(days=1)).day != 1 or end < start:
        ap.error('Use whole months: first and last day, in chronological order')
    text = (ROOT/'trend-words-1998-2026.md').read_text()
    catalog = text.split('## Слова с несколькими значениями')[0]
    words = [line.split('|')[1].strip().lower().split(' (')[0] for line in catalog.splitlines()
             if line.startswith('| ') and not line.startswith('| Слово')]
    assert len(words) == len(set(words)), 'Duplicate queries'
    out = ROOT/'data'/'wordstat'
    out.mkdir(parents=True, exist_ok=True)
    jobs = []
    for word in words:
        body = dict(phrase=WORDSTAT_QUERIES.get(word, word), period='PERIOD_MONTHLY', fromDate=args.from_date+'T00:00:00Z',
                    toDate=args.to_date+'T23:59:59Z', regions=[args.region], devices=['DEVICE_ALL'])
        ident = hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()[:16]
        path = out/(ident+'.json')
        if not path.exists():
            jobs.append((word, body, path))
    print(f'Queries in catalog: {len(words)}; remaining: {len(jobs)}; this run: {min(args.limit,len(jobs))}')
    print(f'Estimated run price: {min(args.limit,len(jobs))*0.02:.2f} RUB (tariff checked 2026-11-05)')
    if not args.execute:
        print('Preparation only. No API calls made.')
        return
    key = os.environ.get('SLOVO_WORDSTAT_API_KEY')
    if not key or not args.folder_id:
        ap.error('Execution requires SLOVO_WORDSTAT_API_KEY in the process environment and --folder-id')
    # Persist attempted calls so a restart cannot silently exceed the hourly budget.
    ledger = out/'attempts.json'
    attempts = json.loads(ledger.read_text()) if ledger.exists() else []
    for word, body, path in jobs[:args.limit]:
        now = time.time()
        attempts = [t for t in attempts if now-t < 3600]
        if len(attempts) >= 98:
            print('Local hourly budget reached. Resume after one hour; cached results will be skipped.')
            break
        attempts.append(now)
        ledger.write_text(json.dumps(attempts))
        request_body = dict(body, folderId=args.folder_id)
        request = urllib.request.Request(ENDPOINT, json.dumps(request_body).encode(),
                  {'Content-Type':'application/json', 'Authorization':'Api-Key '+key}, method='POST')
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                data = json.load(response)
        except urllib.error.HTTPError as exc:
            print(f'HTTP {exc.code}; collection stopped. Response and credentials are not logged.')
            return 1
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError):
            print('Network or response error; collection stopped. Retry manually after checking status.')
            return 1
        raw_response = data
        try:
            data = normalize_response(data)
        except (ValueError, TypeError, OverflowError):
            print('Unexpected response structure; collection stopped.')
            return 1
        results = data['results']
        record = {'query':word, 'request':body, 'source':ENDPOINT,
                  'retrieved_at':datetime.datetime.now(datetime.timezone.utc).isoformat(),
                  'data':data, 'raw_response':raw_response,
                  'status':'empty' if not results else 'observed'}
        temp = path.with_suffix('.tmp')
        temp.write_text(json.dumps(record, ensure_ascii=False, indent=2))
        temp.replace(path)
        print(f'{body["phrase"]}: {len(results)} points saved')
        time.sleep(0.2)

if __name__ == '__main__':
    raise SystemExit(main())

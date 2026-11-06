"""Offline regression checks: omitted protobuf defaults and failed request handling."""
import importlib.util
import io
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('collector', Path(__file__).parents[1] / 'collect_wordstat.py')
collector = importlib.util.module_from_spec(spec)
spec.loader.exec_module(collector)


class WordstatTests(unittest.TestCase):
    def test_omitted_defaults_are_zero_but_missing_series_is_empty(self):
        self.assertEqual(collector.normalize_response({}), {'results': []})
        row = collector.normalize_response({'results': [{'date': '2021-01-01T00:00:00Z'}]})['results'][0]
        self.assertEqual((row['count'], row['share']), ('0', 0))

    def test_rejects_malformed_data(self):
        for data in ({'error': 'failure'}, {'results': None}, {'results': [{}]},
                     {'results': [{'date': 'invalid', 'count': '1', 'share': 0}]},
                     {'results': [{'date': '2021-01-01', 'count': '-1'}]}):
            with self.subTest(data=data), self.assertRaises(ValueError):
                collector.normalize_response(data)

    def run_collection(self, response):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'trend-words-1998-2026.md').write_text('| слово | 2021 | повод | ссылка |\n| другое | 2021 | повод | ссылка |')
            argv = ['collector', '--region', '225', '--folder-id', 'test', '--execute']
            with patch.object(collector, 'ROOT', root), patch('sys.argv', argv), \
                 patch.dict(os.environ, {'SLOVO_WORDSTAT_API_KEY': 'offline-test'}), \
                 patch.object(collector.urllib.request, 'urlopen', return_value=io.BytesIO(json.dumps(response).encode())) as request, \
                 patch('sys.stdout', new_callable=io.StringIO):
                result = collector.main()
            records = [json.loads(p.read_text()) for p in (root / 'data/wordstat').glob('*.json') if p.name != 'attempts.json']
            return result, request.call_count, records

    def test_invalid_response_stops_before_next_word_and_returns_failure(self):
        result, calls, records = self.run_collection({'error': 'bad schema'})
        self.assertEqual((result, calls, records), (1, 1, []))

    def test_all_cached_real_responses_remain_unchanged(self):
        for path in (Path(__file__).parents[2] / 'data/wordstat').glob('*.json'):
            record = json.loads(path.read_text())
            if isinstance(record, dict) and 'data' in record:
                self.assertEqual(collector.normalize_response(record['data']), record['data'])


if __name__ == '__main__':
    unittest.main()

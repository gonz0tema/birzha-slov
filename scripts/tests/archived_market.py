"""Compare historical price snapshots across later changes to the playable catalog."""

import json
from pathlib import Path

approved_copy = json.loads(Path(__file__).with_name('approved-copy-2026-11-27.json').read_text())


def assets_by_name(current, archived):
    assets = {a['name']: a for a in current['assets']}
    for old in archived['assets']:
        prices = current['retiredPrices'].get(str(old['id']))
        if prices is not None:
            assets[old['name']] = {**old, 'prices': prices}
    return assets


def with_current_copy(archived):
    description = approved_copy['commonDescription']
    return {
        **archived,
        'assets': [{**a, 'desc': description['after']} if a['desc'] == description['before'] else a
                   for a in archived['assets']],
        'reviews': [{**r, **approved_copy['reviews'].get(str(r['year']), {})}
                    for r in archived['reviews']],
        'news': [{**n, **approved_copy['news'].get(n['uid'], {})}
                 for n in archived['news']],
    }


def remaining_news(archived):
    return [n for n in archived['news'] if n['uid'] != 'N073']


# These editorial documents track the current catalog. Historical CSVs and
# numerical inputs still have to match the original manifests byte for byte.
catalog_documents = {'news-1998-2026.md', 'trend-words-1998-2026.md'}

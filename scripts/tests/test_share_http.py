"""Public preview contract. Pass the game base URL; creates one synthetic result."""
import json
import struct
import sys
from html.parser import HTMLParser
from urllib.error import HTTPError
from urllib.request import Request, urlopen

base = sys.argv[1].rstrip('/') + '/'
payload = {'done': True, 'startM': 312, 'm': 324, 'endReason': 'cashout',
           'hardcore': False, 'total': 127527.92, 'series': [100000, 110000, 127527.92]}


def fetch(url, method='GET', body=None):
    headers = {'User-Agent': 'TelegramBot (like TwitterBot)'}
    if body is not None:
        headers.update({'Content-Type': 'application/json', 'Origin': 'null'})
    with urlopen(Request(url, data=body, method=method, headers=headers), timeout=15) as response:
        return response.headers, response.read()


def post(static):
    _, data = fetch(base + 'share.php' + ('?static=1' if static else ''), 'POST', json.dumps(payload).encode())
    return json.loads(data)


class Meta(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags = {}

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'meta':
            self.tags[attrs.get('property', attrs.get('name'))] = attrs.get('content')


result = post(True)
assert post(True) == result, 'stable duplicate URL'
assert result['url'].startswith(base + 'share-preview/') and result['url'].endswith('.html')
assert result['image'] == result['url'].replace('.html', '.png')
headers, html = fetch(result['url'])
assert headers.get_content_type() == 'text/html'
meta = Meta()
meta.feed(html.decode('utf-8'))
assert meta.tags['og:url'] == result['url']
assert meta.tags['og:image'] == meta.tags['twitter:image'] == result['image']
assert meta.tags['twitter:card'] == 'summary_large_image'
assert '27 528 ₽' in meta.tags['og:title'] and 'на словах' in meta.tags['og:title']
for url in [result['image'], base + 'share-preview/cover.png']:
    headers, png = fetch(url)
    assert headers.get_content_type() == 'image/png'
    assert png.startswith(b'\x89PNG\r\n\x1a\n')
    assert struct.unpack('>II', png[16:24]) == (1200, 630)
    head, empty = fetch(url, 'HEAD')
    assert not empty and int(head['Content-Length']) == len(png), 'correct HEAD length'
old = post(False)
assert old['url'].split('id=')[1] == result['url'].rsplit('/', 1)[1][:-5]
_, old_html = fetch(old['url'])
old_meta = Meta()
old_meta.feed(old_html.decode('utf-8'))
assert old_meta.tags['og:image'] == result['image'], 'legacy links point to static image'
_, legacy_png = fetch(old['image'])
head, empty = fetch(old['image'], 'HEAD')
assert not empty and int(head['Content-Length']) == len(legacy_png)
for name in ['index.php', result['url'].rsplit('/', 1)[1].replace('.html', '.php')]:
    try:
        fetch(base + 'share-store/' + name)
        raise AssertionError('private storage is publicly readable')
    except HTTPError as error:
        assert error.code in (403, 404)
print('PASS: public static OG/Twitter, PNG 1200x630, GET/HEAD, deduplication, legacy API and URLs.')
print(result['url'])

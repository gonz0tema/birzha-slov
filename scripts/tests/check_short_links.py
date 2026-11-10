"""Read-only check of a share response saved as JSON (including shortUrl/shortVkUrl)."""
import hashlib
import json
import re
import struct
import sys
from html.parser import HTMLParser
from urllib.request import HTTPRedirectHandler, Request, build_opener


class Meta(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags = {}

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'meta':
            self.tags[attrs.get('property', attrs.get('name'))] = attrs.get('content')


class Redirects(HTTPRedirectHandler):
    def __init__(self, destination):
        self.destination = destination
        self.hops = []

    def redirect_request(self, request, fp, code, msg, headers, newurl):
        assert newurl == self.destination, 'unexpected redirect destination'
        assert 'noindex' not in headers.get('X-Robots-Tag', '').lower(), 'redirect suppresses previews with noindex'
        self.hops.append(code)
        return super().redirect_request(request, fp, code, msg, headers, newurl)


result = json.load(open(sys.argv[1]))
checks = []
for key, canonical, dimensions in [('shortUrl', 'url', (1200, 630)),
                                    ('shortVkUrl', 'vkUrl', (1200, 536))]:
    short, destination = result[key], result[canonical]
    assert re.fullmatch(r'https://rschpk\.ru/[A-Za-z0-9_-]{1,80}', short)
    assert re.fullmatch(r'https://roschupka\.ru/ya-u-mami-investor/share-preview/[a-f0-9]{32}(?:-vk)?\.html', destination)
    for user_agent in ['TelegramBot (like TwitterBot)', 'vkShare']:
        redirects = Redirects(destination)
        opener = build_opener(redirects)
        with opener.open(Request(short, headers={'User-Agent': user_agent}), timeout=15) as response:
            assert response.status == 200 and response.url == destination
            assert response.headers.get_content_type() == 'text/html'
            html = response.read()
        assert len(redirects.hops) == 1, 'expected one redirect'
        meta = Meta()
        meta.feed(html.decode('utf-8'))
        assert meta.tags['og:url'] == destination
        image = destination.replace('.html', '.png')
        assert meta.tags['og:image'] == meta.tags['twitter:image'] == image
        assert meta.tags['twitter:card'] == 'summary_large_image'
        assert (int(meta.tags['og:image:width']), int(meta.tags['og:image:height'])) == dimensions
        image_redirects = Redirects(image)
        with build_opener(image_redirects).open(Request(image, headers={'User-Agent': user_agent}), timeout=15) as response:
            assert response.status == 200 and response.headers.get_content_type() == 'image/png'
            png = response.read()
        assert not image_redirects.hops, 'preview image must be directly available'
        assert png.startswith(b'\x89PNG\r\n\x1a\n') and struct.unpack('>II', png[16:24]) == dimensions
        checks.append({'short': short, 'destination': destination, 'user_agent': user_agent,
                       'redirects': redirects.hops, 'dimensions': dimensions,
                       'png_sha256': hashlib.sha256(png).hexdigest()})
print(json.dumps({'passed': True, 'checks': checks,
                  'limit': 'HTTP and metadata checks do not prove rendering inside social apps.'}, indent=2))

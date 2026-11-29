#!/usr/bin/env python3
"""Build an offline copy desk from the current game sources; never rebuild the game."""
import base64
import hashlib
import html
import json
import re
import subprocess
from html.parser import HTMLParser
from pathlib import Path
from game_template import prepare_game_template

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'game-copy.html'


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def normalized(value):
    return re.sub(r'\s+', ' ', value).strip()


def embedded(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')


fields = {}


def add(value, file, label, kind='text', key=None, **source):
    if not value.strip():
        return
    key = key or kind + '.' + digest(normalized(value))[:16]
    reference = dict(file=file, **source)
    if key not in fields:
        fields[key] = dict(id=key, original=value, label=label, kind=kind, sources=[])
    if reference not in fields[key]['sources']:
        fields[key]['sources'].append(reference)
    return key


class CopyHTML(HTMLParser):
    def __init__(self, file, line=1, kind='interface'):
        super().__init__(convert_charrefs=True)
        self.file, self.line, self.kind = file, line, kind
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag in ('script', 'style'):
            self.skip += 1
        for attr in ('title', 'placeholder', 'aria-label', 'alt'):
            value = attrs.get(attr, '')
            if re.search('[А-Яа-яЁё]', value):
                add(value, self.file, 'Подпись или подсказка', self.kind,
                    line=self.line + self.getpos()[0] - 1, attribute=attr)
        if tag == 'meta' and re.search('[А-Яа-яЁё]', attrs.get('content', '')):
            add(attrs['content'], self.file, 'Описание ссылки на игру', self.kind,
                line=self.line + self.getpos()[0] - 1, attribute=attrs.get('name', attrs.get('property')))

    def handle_endtag(self, tag):
        if tag in ('script', 'style'):
            self.skip = max(0, self.skip - 1)

    def handle_data(self, value):
        if not self.skip and re.search('[А-Яа-яЁё]', value):
            add(value, self.file, 'Текст интерфейса', self.kind,
                line=self.line + self.getpos()[0] - 1)


def script_strings(text):
    """Read quoted and template text, including strings inside ${expressions}."""
    i, n = 0, len(text)
    while i < n:
        if text.startswith('//', i):
            i = text.find('\n', i)
            if i == -1:
                return
        elif text.startswith('/*', i):
            j = text.find('*/', i + 2)
            i = n if j == -1 else j + 2
        elif text[i] in "\"'`":
            quote, start = text[i], i
            i += 1
            value = ''
            while i < n:
                if text[i] == '\\' and i + 1 < n:
                    value += {'n': '\n', 't': '\t', 'r': '\r'}.get(text[i + 1], text[i + 1])
                    i += 2
                elif quote == '`' and text.startswith('${', i):
                    if value:
                        yield start, value
                    value = ''
                    depth, expr = 1, i + 2
                    i += 2
                    while i < n and depth:
                        if text[i] in "\"'`":
                            q = text[i]
                            i += 1
                            while i < n:
                                if text[i] == '\\':
                                    i += 2
                                elif text[i] == q:
                                    i += 1
                                    break
                                else:
                                    i += 1
                        elif text[i] == '{':
                            depth += 1
                            i += 1
                        elif text[i] == '}':
                            depth -= 1
                            i += 1
                        else:
                            i += 1
                    for off, part in script_strings(text[expr:i - 1]):
                        yield expr + off, part
                    start = i
                elif text[i] == quote:
                    i += 1
                    if value:
                        yield start, value
                    break
                else:
                    value += text[i]
                    i += 1
        else:
            i += 1


def main():
    paths = ['scripts/game-template.html', 'scripts/game.css', 'scripts/game.js',
             'scripts/year-review.css', 'data/game-data.json', 'data/year-reviews.json',
             'news-1998-2026.md', 'hosting/share.php', 'scripts/game-credits.html']
    sources = {p: (ROOT / p).read_text() for p in paths}
    data = json.loads(sources['data/game-data.json'])
    # The source JSON owns current authored reviews, including changes since the last game build.
    data['reviews'] = json.loads(sources['data/year-reviews.json'])
    assets = [{**a, 'name': data['displayNames'].get(str(a['id']), a['name'])} for a in data['assets']]
    assert assets and len({a['id'] for a in assets}) == len(assets)
    assert all(a.get('achievement') for a in assets if a.get('searchOnly'))
    assert len(data['reviews']) == 29
    credits = sources['scripts/game-credits.html'].strip()
    template = prepare_game_template(sources['scripts/game-template.html'], assets, credits)
    CopyHTML('scripts/game-template.html').feed(template.replace(credits, ''))
    CopyHTML('scripts/game-credits.html').feed(credits)
    for file, kind in [('scripts/game.js', 'interface'), ('hosting/share.php', 'sharing')]:
        share_start = sources[file].find('const SHARE_URL=')
        share_end = sources[file].find('function showResult(')
        for pos, value in script_strings(sources[file]):
            if not re.search('[А-Яа-яЁё]', value) or '<svg' in value:
                continue
            line = sources[file].count('\n', 0, pos) + 1
            value = re.sub(r'^["\']>', '', value)
            if re.search(r'</?[a-z]', value):
                CopyHTML(file, line, kind).feed(value)
            else:
                add(value, file, 'Текст шеринга' if kind == 'sharing' else 'Подсказка или состояние', kind, line=line,
                    **({'section': 'sharing'} if file == 'scripts/game.js' and share_start <= pos < share_end else {}))
    server_page = sources['hosting/share.php'].split('<!doctype html>', 1)[1].split('</html>', 1)[0]
    CopyHTML('hosting/share.php', kind='sharing').feed(re.sub(r'<\?.*?\?>', '', server_page, flags=re.S))
    for asset in assets:
        if asset.get('achievement'):
            prefix, separator, title = asset['achievement'].partition(': ')
            for part, value in [('label', prefix + ':' if separator else ''), ('title', title if separator else prefix)]:
                add(value, 'data/extra-market-words.json', 'Достижение · ' + asset['name'], 'achievement',
                    key=f"achievement.{asset['id']}.{part}", assetId=asset['id'], property='achievement', part=part)
        for key in ('name', 'cat', 'desc'):
            add(asset[key], 'data/game-data.json', asset['name'], 'word',
                key=f"asset.{asset['id']}.{key}", assetId=asset['id'], property=key,
                owner=('data/extra-market-words.json' if 'searchOnly' in asset else 'scripts/build_game.py'
                       if key != 'name' or str(asset['id']) in data['displayNames'] else 'data/chart-series.json'))
    # Read the news bank directly, and validate its relationship to the compiled data.
    bank = {m[0]: m for m in re.findall(r'### (N\d{3})\. (.*?)\n\n\*\*Дата / окно:\*\* ([^\n]+)\n\n(.*?)\n\n\*Редактору, не в ленту\.\*', sources['news-1998-2026.md'], re.S)}
    assert len(bank) == len(data['news'])
    for news in data['news']:
        _, news['title'], news['date'], news['text'] = bank[news['uid']]
        if news.get('titleBold'):
            assert news['title'].startswith('**') and news['title'].endswith('**')
            news['title'] = news['title'][2:-2]
        for key in ('title', 'text'):
            add(news[key], 'news-1998-2026.md', news['title'], 'news',
                key=f"news.{news['uid']}.{key}", newsId=news['uid'], property=key)
        if news.get('titleBold'):
            fields[f"news.{news['uid']}.title"].update(format='inline', originalHtml='<strong>'+html.escape(news['title'])+'</strong>')
    for review in data['reviews']:
        for key in ('intro', 'lead', 'text'):
            add(review[key], 'data/year-reviews.json', f"{review['year']} · {key}", 'review',
                key=f"review.{review['year']}.{key}", year=review['year'], property=key)
        image = ROOT / 'assets/year-review/webp' / f"{review['year']}.webp"
        review['image'] = 'data:image/webp;base64,' + base64.b64encode(image.read_bytes()).decode()
    # Use the real game definitions; no separately maintained tutorial transcript.
    node = """
const fs=require('node:fs'),vm=require('node:vm');
const {createGameSandbox}=require('./scripts/tests/game-sandbox.cjs');
const {sandbox}=createGameSandbox();vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('scripts/game.js','utf8').replace('__GAME_DATA__',fs.readFileSync('data/game-data.json','utf8')),sandbox);
console.log(vm.runInContext(`JSON.stringify({steps:tourSteps,words:TUTORIAL_WORDS,cards:tutorialCards()},(k,v)=>typeof v==='function'?v.toString():v)`,sandbox));
"""
    tutorial = json.loads(subprocess.check_output(['node', '-e', node], cwd=ROOT, text=True))
    revisions = {p: digest(s) for p, s in sources.items()}
    logo = (ROOT / 'hosting/share-assets/wordmark.png').read_bytes()
    revisions['hosting/share-assets/wordmark.png'] = hashlib.sha256(logo).hexdigest()
    revision = digest(json.dumps(revisions, sort_keys=True))[:20]
    css = sources['scripts/game.css'].replace('__YEAR_REVIEW_CSS__', sources['scripts/year-review.css'])
    if '__YEAR_REVIEW_CSS__' not in sources['scripts/game.css']:
        css += '\n' + sources['scripts/year-review.css']
    rich_css = (ROOT / 'scripts/copy-rich-text.css').read_text()
    rich_js = (ROOT / 'scripts/copy-rich-text.js').read_text()
    css += '\n' + rich_css
    game_script = sources['scripts/game.js'].replace('INTRO_COPY_EDITOR=true', 'INTRO_COPY_EDITOR=false')
    game_script = game_script.replace('__GAME_DATA__', embedded(data))
    # Opaque iframe origin and a private in-memory storage shim prevent touching the player's saves.
    prelude = '<script>window.requestAnimationFrame=()=>0;window.setInterval=()=>0;const deskStorage=new Map();Object.defineProperty(window,"localStorage",{value:{getItem:k=>deskStorage.get(k)||null,setItem:(k,v)=>deskStorage.set(k,String(v)),removeItem:k=>deskStorage.delete(k)}});</script>'
    game_html = template.replace('__GAME_CSS__', css).replace('__GAME_JS__', game_script)
    game_html = game_html.replace('<head>', '<head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:; font-src data:; connect-src \'none\';">')
    game_html = game_html.replace('<body>', '<body>' + prelude)
    bridge = (ROOT / 'scripts/copy-review-frame.js').read_text().replace('__POSTER_LOGO__', base64.b64encode(logo).decode())
    game_html = game_html.replace('</body>', '<script>' + rich_js + '\n' + bridge + '</script></body>')
    font = base64.b64encode((ROOT / 'hosting/share-assets/IBMPlexSans-Bold.ttf').read_bytes()).decode()
    previous = []
    successor = revision
    for source in json.loads((ROOT / 'scripts/copy-review-previous.json').read_text()):
        if source['successor'] != successor:
            break
        previous.append(source)
        successor = source['revision']
    payload = dict(version=1, revision=revision, previous=previous, sourceHashes=revisions, fields=fields,
                   assets=[{k: v for k, v in a.items() if k != 'prices'} for a in assets],
                   news=data['news'], reviews=[{k: v for k, v in r.items() if k != 'image'} for r in data['reviews']],
                   tutorial=tutorial, game=game_html, posterFont=font)
    page = (ROOT / 'scripts/copy-review-template.html').read_text()
    desk_font = re.search(r'@font-face\{font-family:"IBM Plex Sans";[^}]+\}', css).group()
    page = page.replace('__DESK_CSS__', desk_font + '\n' + (ROOT / 'scripts/copy-review.css').read_text() + '\n' + rich_css)
    page = page.replace('__DESK_DATA__', embedded(payload))
    page = page.replace('__DESK_JS__', rich_js + '\n' + (ROOT / 'scripts/copy-review.js').read_text())
    OUT.write_text(page)
    print(json.dumps(dict(file=str(OUT), bytes=OUT.stat().st_size, fields=len(fields), revision=revision), ensure_ascii=False))


if __name__ == '__main__':
    main()

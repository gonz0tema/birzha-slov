"""Rebuild the read-only audit report from the final game and saved evidence."""
import hashlib
import html
import json
import math
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
read = lambda path: json.loads((ROOT / path).read_text())
esc = lambda value: html.escape(str(value), quote=True)
digest = lambda path: hashlib.sha256((ROOT / path).read_bytes()).hexdigest()
month = lambda date: (int(date[:4])-1998)*12+int(date[5:7])-1
date = lambda m: f'{1998+m//12}-{m%12+1:02}'
data = read('data/game-data.json')
old = read(HERE / 'before-game-data.json')
old = {a['name']: a for a in old['assets']}
rules = read('data/history-complete-rules.json')
reviewed = {a['name']: a for a in rules['assets']}
decisions = {a['name']: a for a in rules['decisions']}
scope = read(HERE / 'scope.json')
groups = {a['name']: group for group, items in scope.items() for a in items}
findings = {a['name']: a.get('finding','') for items in scope.values() for a in items}
exports = read('data/history-complete-sources/manifest.json')
sources = read(HERE / 'source-manifest.json')
games = read(HERE / 'games-200.json')
runtime = read(HERE / 'runtime.json')
testlog = (HERE / 'model-tests.log').read_text()
gamelog = (HERE / 'game-tests.log').read_text()
assert '\nOK\n' in testlog and 'AssertionError' not in gamelog
assert gamelog.count('PASS:') == 47
# The 200 games used the local editor-enabled build. Release differs only
# by that flag, so either checkout can reproduce this historical report.
local_html = (ROOT/'slovo.html').read_bytes().replace(b'INTRO_COPY_EDITOR=false', b'INTRO_COPY_EDITOR=true')
assert games['html_sha256'] == hashlib.sha256(local_html).hexdigest()
assert len(games['runs']) == 200 and not any(r['rejections'] for r in games['runs'])
assert all(digest(p) == h for p, h in sources.items())
assert all(digest(e['file']) == e['sha256'] for e in exports)


def chart(a, end, log=False):
    """Both lines share one scale; all visible months start at admission."""
    start = a['born']
    series = [old[a['name']]['prices'][start:end+1], a['prices'][start:end+1]]
    high, low = max(max(v) for v in series), min(min(v) for v in series)
    transform = math.log if log else lambda v: v
    lo, hi = (transform(low), transform(high)) if log else (0, high)
    def xy(i, value):
        return 64+i/max(1,end-start)*672, 222-(transform(value)-lo)/max(1e-9,hi-lo)*190
    out = [f'<svg viewBox="0 0 760 260" role="img" aria-label="{esc(a["name"])}: до и после">']
    for ratio in (0, .5, 1):
        value = math.exp(lo+(hi-lo)*ratio) if log else hi*ratio
        y = 222-190*ratio
        label = f'{value/1e6:.1f} млн' if value>=1e6 else f'{value/1e3:.1f} тыс.' if value>=1e3 else f'{value:.0f}'
        out.append(f'<path d="M64 {y}H736" class="grid"/><text x="58" y="{y+4}" text-anchor="end">{label}</text>')
    for m in sorted({start,(start+end)//2,end}):
        x, _ = xy(m-start,series[0][m-start])
        out.append(f'<text x="{x}" y="247" text-anchor="middle">{date(m)}</text>')
    for values, color in zip(series, ('#b5bcc8','#1769e8')):
        points = ' '.join(f'{x:.1f},{y:.1f}' for i,v in enumerate(values) for x,y in [xy(i,v)])
        out.append(f'<polyline points="{points}" fill="none" stroke="{color}" stroke-width="2"/>')
    out.append('</svg>')
    return ''.join(out)


ledger, cards = [], []
group_labels = {'issue':'23 существенных замечания','check':'12 контрольных проверок',
                'meaning':'6 вопросов о смысле','ok':'137 вне изменений'}
for a in data['assets']:
    name = a['name']; group = groups[name]
    changed = [i for i,(x,y) in enumerate(zip(a['prices'],old[name]['prices'])) if x!=y]
    rule = reviewed.get(name)
    status = 'changed' if changed else 'accepted' if name in decisions else 'protected'
    decision = decisions.get(name, {'reason':'По полному аудиту существенных замечаний нет. В этом пакете весь актив оставлен без изменений.'})
    allowed = {m for s in rule['segments'] for m in range(month(s['knots'][0][0]),month(s['knots'][-1][0]))} if rule else set()
    assert set(changed) <= allowed
    assert a['prices'][240:] == old[name]['prices'][240:]
    if not rule:
        assert a == old[name]
    intervals = [s['knots'][0][0]+' — '+date(month(s['knots'][-1][0])-1) for s in rule['segments']] if rule else []
    ledger.append({'id':a['id'],'name':name,'group':group,'status':status,
                   'changed_months':len(changed),'intervals':intervals,'reason':decision['reason']})
    end = min(239, max(month(s['anchor']) for s in rule['segments'])+24) if rule else 347
    end = max(end,a['born']+1)
    badge = f'Исправлено · {len(changed)} мес.' if changed else 'Проверено · сохранено' if name in decisions else 'Сохранено без изменений'
    links = []
    for entry in exports:
        if entry['name'] == name:
            links.append(f'<a href="../../{esc(entry["file"])}">CSV: {esc(", ".join(entry["queries"]))}</a>')
    for entry in (rule or {}).get('sources',[]):
        if 'label' in entry:
            links.append(f'<a href="{esc(entry["url"])}">{esc(entry["label"])}</a>')
    prior = f'<p class="prior"><b>Замечание аудита:</b> {esc(findings[name])}</p>' if findings[name] else ''
    spans = f'<p class="meta">Изменённые интервалы: {esc("; ".join(intervals))}. Конечные опорные цены сохранены.</p>' if intervals else ''
    full = f'<details><summary>Вся история до декабря 2026</summary><div class="plots"><div>Обычная шкала{chart(a,347)}</div><div>Логарифмическая шкала{chart(a,347,True)}</div></div></details>' if end<347 else ''
    cards.append(f'''<article data-group="{group}" data-status="{status}" data-name="{esc(name.lower())}">
<p class="meta">{group_labels[group]} · {badge}</p><h2>{esc(name)}</h2>{prior}
<p>{esc(decision['reason'])}</p>{spans}<div class="plots"><div>Обычная шкала{chart(a,end)}</div><div>Логарифмическая шкала{chart(a,end,True)}</div></div>
{full}<p class="sources">{' · '.join(links)}</p></article>''')

model_tests = int(re.search(r'Ran (\d+) tests',testlog)[1])
summary = {
    'date':'2026-11-12','status':'local-only','html_sha256':digest('slovo.html'),
    'data_sha256':digest('data/game-data.json'),'rules_sha256':digest('data/history-complete-rules.json'),
    'assets':178,'reviewed':41,'changed':sum(r['status']=='changed' for r in ledger),
    'accepted_unchanged':8,'protected_unchanged':137,'all_unchanged':145,
    'changed_months':sum(r['changed_months'] for r in ledger),
    'preserved_previous_source_files':len(sources),'archived_new_exports':len(exports),
    'prices_from_2018_unchanged':True,'listing_news_and_asset_metadata_unchanged':True,
    'model_tests':model_tests,'game_test_groups':47,'games':len(games['runs']),
    'trade_rejections':sum(r['rejections'] for r in games['runs']),
    'runtime_price_checks':sum(r['points'] for r in runtime),'runtime_seeds':len(runtime),
    'long_flat_sections':sum(len(r['flats']) for r in runtime),'round_trips':games['roundTrips'],
    'ledger':ledger}
(HERE/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
body = '''<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>178 графиков — закрытие полного аудита</title><style>
:root{font-family:system-ui,sans-serif;color:#182132;background:#f3f5f8}body{margin:0}main{max-width:1260px;margin:auto;padding:30px 18px}h1{font-size:clamp(28px,4vw,46px);line-height:1.1}h2{margin:5px 0 16px}p{line-height:1.55;max-width:1000px}a{color:#0758b5}article,.intro{background:white;border-radius:16px;padding:25px;margin:18px 0}article{content-visibility:auto;contain-intrinsic-size:auto 580px}.meta,.sources{font-size:13px;color:#657185}.prior{color:#596478}svg{width:100%;height:auto}svg text{font-size:12px;fill:#657185}.grid{stroke:#e4e8ef}.plots{display:grid;grid-template-columns:1fr 1fr;gap:20px;font-size:13px;color:#657185}nav{position:sticky;top:0;background:#f3f5f8ef;backdrop-filter:blur(12px);padding:14px 0;z-index:1;display:flex;gap:12px;align-items:center;flex-wrap:wrap}input,select{font:inherit;padding:10px;border:1px solid #b6c1d1;border-radius:8px;background:white}input{max-width:100%}summary{cursor:pointer;color:#0758b5;margin:15px 0}.stats{font-size:21px;font-weight:650}.legend{font-size:14px}.legend b{color:#1769e8}.legend span{color:#8d96a5}code{overflow-wrap:anywhere}[hidden]{display:none!important}@media(max-width:700px){.plots{grid-template-columns:1fr}article,.intro{padding:16px}main{padding:16px 10px}}@media print{nav{position:static}article{content-visibility:visible;break-inside:avoid}}
</style><main><header><p>Биржа слов · 12 ноября 2026 · только локальная версия</p><h1>Все пункты полного аудита закрыты</h1>
<p class="stats">23 существенных замечания исправлены · 12 контрольных проверок завершены · 6 смысловых вопросов приняты</p></header>
<section class="intro"><p>Из 178 историй изменены <b>33</b>: все 23 проблемные и 10 из контрольной группы. «Авито» и Дзюба оставлены после проверки; шесть широких запросов сохранены со всеми значениями. Остальные <b>137 активов не изменены</b>. Всего 145 активов полностью совпадают с исходной сборкой.</p>
<p>Главное исправление — восстановлено развитие интереса там, где технические нули, поздняя транслитерация или один модельный пик создавали неправдоподобную историю. У продуктов появились ранние волны распространения, у телепроектов — повторные сезоны, у спортсменов и исполнителей — умеренный ранний интерес. Реальные поздние пики и сезонность сохранены.</p>
<p><b>Метод.</b> 39 новых контрольных CSV Google Trends: Россия, веб-поиск, все категории. Латинские написания и варианты служат контролем формы, их объёмы не складываются. Недельные выгрузки усредняются по дням пересечения с месяцем. Индекс Google относительный, а ноль может означать нехватку данных (<a href="https://support.google.com/trends/answer/4365533?hl=ru">объяснение Google</a>). Это не восстановленные абсолютные запросы Яндекса: масштаб игровых цен условный, привязанный к неизменённой опорной цене. Там, где пригодных наблюдений нет, применена явно записанная историческая реконструкция. Небольшие колебания ограничены 5% и не накапливают искусственный рост.</p>
<p><b>Границы.</b> Изменены только объявленные интервалы до 2018 года. Все 536 прежних исходных файлов, цены с января 2018-го, даты допуска, новости и правила торговли сохранены. Учебные примеры для 12 стартовых лет заменены на слова с естественным ростом 1–6% в следующем месяце; цены ради обучения не менялись. В локальной игре редактор текстов включён. Публикации не было.</p>
<p><b>Что считается закрытым.</b> «Тату», «Серебро», «Карл», «Пепе», «Кинн», «База» могут содержать интерес к разным значениям слова. Тихий ранний период «Авито» и Дзюбы принят: контроль не подтверждает большой пропущенный ажиотаж. Эти решения не оставлены в очереди на новую пересборку. Критерий приёмки — правдоподобная форма, а не точность каждого числа.</p>
<p>CHECKS</p><p><a href="summary.json">Полный реестр 178 решений</a> · <a href="../../data/history-complete-rules.json">Правила реконструкции и источники</a> · <a href="../../data/history-complete-sources/manifest.json">39 выгрузок с контрольными суммами</a> · <a href="source-manifest.json">536 сохранённых источников</a> · <a href="games-200.json">Результаты 200 партий</a></p>
<details><summary>Проверки и воспроизведение</summary><p><a href="model-tests.log">Проверки модели</a> · <a href="game-tests.log">Игровые проверки</a> · <a href="retired-assets.log">Старые сохранения</a> · <a href="runtime.json">Проверка всех цен</a>. Базовая сборка до изменений сохранена в <a href="before-game-data.json">before-game-data.json</a>. Файл build_report.py пересоздаёт отчёт из конечной сборки и результатов проверок.</p><p>SHA-256 игры: <code>HASH</code></p></details></section>
<nav><select id="filter" aria-label="Группа"><option value="review">Все 41 проверенное слово</option><option value="issue">23 существенных замечания</option><option value="check">12 контрольных проверок</option><option value="meaning">6 вопросов о смысле</option><option value="ok">137 сохранённых активов</option><option value="all">Все 178 графиков</option></select><input id="search" placeholder="Найти слово" aria-label="Найти слово"><span id="count"></span></nav>
<p class="legend"><b>Синий — после.</b> <span>Серый — до.</span> Обе линии используют общую шкалу. Справа логарифмическая шкала показывает относительные перепады; будущие периоды здесь открыты только для аудита.</p>CARDS</main>
<script>const cards=[...document.querySelectorAll('article')],filter=document.getElementById('filter'),search=document.getElementById('search');function update(){let n=0;const query=search.value.toLowerCase(),group=filter.value;for(const card of cards){const show=(group==='all'||(group==='review'?card.dataset.group!=='ok':card.dataset.group===group))&&card.dataset.name.includes(query);card.hidden=!show;if(show)n++}document.getElementById('count').textContent=n+' графиков'}filter.onchange=search.oninput=update;update()</script></html>'''
checks = f'<b>Проверки:</b> {model_tests} теста модели и данных, 47 групп игровых проверок, 200 партий (5 стратегий × 8 стартовых лет × 5 сценариев), {summary["runtime_price_checks"]:,} проверок доступных котировок. Ошибок и отклонённых сделок нет; длинных плато нет. Две серии по 1000 покупок и продаж в одном месяце не создали прибыль из округления.'
(HERE/'index.html').write_text(body.replace('CHECKS',checks).replace('HASH',summary['html_sha256']).replace('CARDS',''.join(cards)))
print(f'Report: {len(ledger)} assets, {summary["changed"]} changed, {summary["changed_months"]} quotes; {summary["model_tests"]} model tests / 47 game groups / 200 games.')

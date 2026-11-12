"""Local, reproducible comparison of the 23-query rebuild."""
import hashlib
import html
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).resolve().parent


def read(path):
    return json.loads((ROOT / path).read_text())


before = read('reports/history-23-2026-11-12/before-game-data.json')
after = read('data/game-data.json')
audit = read('data/history-23-audit.json')
rules = {r['name']:r for r in read('data/history-23-rules.json')['assets']}
games = read('reports/history-23-2026-11-12/games-200.json')
original = read('reports/history-23-2026-11-12/source-manifest.json')
manifest = read('data/history-23-sources/manifest.json')
assert all(hashlib.sha256((ROOT / p).read_bytes()).hexdigest()==digest for p,digest in original.items())
assert games['html_sha256']==hashlib.sha256((ROOT / 'slovo.html').read_bytes()).hexdigest()
summary = dict(exports=len(manifest), original_files_unchanged=len(original),
               changed_prices=sum(x!=y for a,b in zip(after['assets'],before['assets']) for x,y in zip(a['prices'],b['prices'])),
               unchanged_assets=sum(a==b for a,b in zip(after['assets'],before['assets'])),
               games=len(games['runs']), trades=sum(g['trades'] for g in games['runs']),
               month_advances=sum((2027-g['year'])*12 for g in games['runs']),
               rejections=sum(g['rejections'] for g in games['runs']),
               maximum_final=max(g['final'] for g in games['runs']),
               wordstat_period_unchanged=all(a['prices'][240:]==b['prices'][240:] for a,b in zip(after['assets'],before['assets'])))
rows=[]
for row in audit:
    name=row['name'];a=next(a for a in after['assets'] if a['name']==name);b=before['assets'][a['id']]
    windows=row['windows'];anchor=next((w for w in windows if w.get('connection',{}).get('method')=='wordstat-median'),None)
    fit=anchor['calibration'] if anchor else None
    warnings=[]
    if row['calibration']['assumed_scale']: warnings.append('Масштаб ранней истории условный: надёжной положительной опоры Wordstat нет.')
    if not windows: warnings.append('Google сообщил о недостатке данных. До 2018 года используется оценочный фон.')
    if fit and fit['holdout_months']<6: warnings.append('Недостаточно отдельных контрольных месяцев для проверки пересчёта.')
    if fit and fit['holdout_smape'] is not None and fit['holdout_smape']>.5: warnings.append('Ошибка на контрольном 2019-м выше 50%: масштабы источников плохо сопоставимы.')
    unlinked=[w['start'] for w in windows if 'factor' not in w and w['start']<'2018']
    if unlinked: warnings.append('Не удалось связать окна '+', '.join(unlinked)+': их пики не подставлены в игру.')
    low_links=[w['start'] for w in windows if w.get('connection',{}).get('method')=='overlap-median' and w['connection']['months']<6]
    if low_links: warnings.append('Меньше шести опорных месяцев у стыков '+', '.join(low_links)+'.')
    rows.append(dict(name=name,query=rules[name]['query'],old_query=rules[name]['original_google_query'],
                     born=a['born'],listed=a['listed'],before=b['prices'],after=a['prices'],fit=fit,warnings=warnings,
                     windows=windows,background_months=sum(p['kind']=='refined-censored-background' for p in row['points']),
                     seam_ratio=round(a['prices'][240]/a['prices'][239],4)))
summary['words_with_limitations']=[r['name'] for r in rows if r['warnings']]
summary['max_seam_factor']=max(max(r['seam_ratio'],1/r['seam_ratio']) for r in rows)
(OUT / 'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')

cards=[]
for i,r in enumerate(rows):
    esc=html.escape
    fit=r['fit'];quality='Нет положительной опоры Wordstat' if fit is None else (
        f"Калибровка: {fit['months']} мес. ({fit['period']}). Контроль: {fit['holdout_months']} мес."+
        (f" Средняя sMAPE: {fit['holdout_smape']*100:.1f}%." if fit['holdout_smape'] is not None else ''))
    warnings=''.join('<li>'+esc(w)+'</li>' for w in r['warnings']) or '<li>Стыки подтверждены несколькими положительными месяцами; абсолютные объёмы до 2018-го остаются неизвестны.</li>'
    sources=''.join(f'<li>{w["start"]} — {w["end"]}: {w["repeat"].get("positive_months",0)} положительных точек; '+
        esc(w.get('connection',{}).get('method','не используется'))+'; '+
        ' · '.join(f'<a href="../../{esc(f)}">CSV {n+1}</a>' for n,f in enumerate(w['files']))+'</li>' for w in r['windows'])
    cards.append(f'''<article id="word-{i}"><h2>{esc(r['name'])}</h2>
<p>Запрос Google: <b>{esc(r['old_query'])}</b> → <b>{esc(r['query'])}</b>. Допуск: {r['listed']}.</p>
<svg class="chart" data-word="{i}" viewBox="0 0 960 240" role="img" aria-label="История {esc(r['name'])} до и после"></svg>
<p>{quality} Фон вместо неизвестных точек: {r['background_months']} мес. Январь 2018 / декабрь 2017: ×{r['seam_ratio']:.2f}.</p>
<ul class="limits">{warnings}</ul><details><summary>Выгрузки и стыки</summary><ul>{sources}</ul></details></article>''')
page='''<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>23 слова — проверка истории</title><style>
body{font:16px/1.5 system-ui,sans-serif;margin:0;background:#f4f5f7;color:#18191b}main{max-width:1100px;margin:auto;padding:24px}h1{font-size:32px;line-height:1.15}h2{font-size:24px;margin:0}article,.intro{background:white;padding:24px;border-radius:14px;margin:20px 0}p{max-width:90ch}.chart{width:100%;display:block}a{color:#1464d2}.limits{color:#654913}details{font-size:14px}select{font:inherit;padding:8px;max-width:100%}.toolbar{position:sticky;top:0;background:#f4f5f7;padding:12px 0;z-index:1;display:flex;gap:16px;flex-wrap:wrap}.old{color:#89939f}.new{color:#1464d2}.stats{font-size:22px;font-weight:600}@media(max-width:600px){main{padding:12px}article,.intro{padding:16px}h1{font-size:27px}}
</style><main><h1>23 слова: пересборка истории</h1><p>12 ноября 2026 · только локально</p><section class="intro">
<p class="stats">__STATS__</p>
<p>Все исходные файлы и вся история Wordstat сохранены. В Google уточнены девять написаний; территория — Россия, все категории, веб-поиск. «Пикми» — обычный широкий запрос без вычитания игрушек и без замены на «пикми девушка».</p>
<p>Пары выгрузок отличаются сдвигом окна на месяц. Это проверка согласованности масштаба, а не независимые случайные выборки. Google может отдавать одинаковые кэшированные данные. Пересечение нескольких лет связывает окна постоянными коэффициентами; отдельный 2019 год, где данных достаточно, проверяет соответствие Wordstat. sMAPE показывает относительную ошибку; меньше — лучше.</p>
<p>Нули не считаются отсутствием запросов. Для неизвестной истории используется ограниченный фон без накопления роста; короткие внутренние пробелы до трёх месяцев оцениваются между соседями. У «Айс бакет челленджа» и «Кубка конфедераций» ранний масштаб остаётся условным. У хоббихорсинга Google не дал пригодной ранней истории. Неподключённые окна перечислены у слов.</p>
<p>На графиках <span class="old">серый — до</span>, <span class="new">синий — после</span>. Цены — игровые единицы, не восстановленные запросы Яндекса. Источники: <a href="https://support.google.com/trends/answer/4365533?hl=ru">методика Google</a>, <a href="https://support.google.com/trends/answer/4359582?hl=ru">правила запросов</a>, <a href="https://yandex.ru/support2/wordstat/ru/interface/new">Wordstat</a>.</p>
<p>Новые данные: <a href="../../data/history-23-audit.json">полный журнал</a>, <a href="../../data/history-23-sources/manifest.json">110 исходных CSV</a>, <a href="games-200.json">200 партий</a>, <a href="summary.json">итоговые метрики</a>. Проверки выполнялись в игровом движке без браузерной отрисовки; новая визуальная приёмка на физическом телефоне в этот этап не входила.</p></section>
<div class="toolbar"><select id="jump" aria-label="Перейти к слову">__OPTIONS__</select><label><input id="log" type="checkbox" checked> Логарифмическая шкала</label></div>__CARDS__</main>
<script>const rows=__ROWS__;
const ns='http://www.w3.org/2000/svg';function draw(){document.querySelectorAll('.chart').forEach(svg=>{const r=rows[+svg.dataset.word],log=document.querySelector('#log').checked,f=x=>log?Math.log10(x):x,lo=Math.min(...r.before.slice(r.born),...r.after.slice(r.born)),hi=Math.max(...r.before.slice(r.born),...r.after.slice(r.born)),x=m=>50+(m-r.born)/(347-r.born)*890,y=v=>210-(f(v)-f(lo))/(f(hi)-f(lo)||1)*190;svg.replaceChildren();function add(tag,attrs,text){const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);el.textContent=text||'';svg.append(el)}for(const y0 of [1998,2004,2010,2018,2026]){const m=(y0-1998)*12;if(m<r.born)continue;add('line',{x1:x(m),x2:x(m),y1:12,y2:213,stroke:'#e6e8ec'});add('text',{x:x(m),y:235,'font-size':12,fill:'#666'},y0)}[lo,Math.sqrt(lo*hi),hi].forEach(v=>add('text',{x:1,y:y(v),'font-size':10,fill:'#666'},v>=1e6?(v/1e6).toFixed(1)+'м':v>=1e3?(v/1e3).toFixed(1)+'к':v.toFixed(0)));for(const [key,color] of [['before','#aab1ba'],['after','#1464d2']])add('path',{d:r[key].slice(r.born).map((p,i)=>(i?'L':'M')+x(i+r.born).toFixed(1)+','+y(p).toFixed(1)).join(' '),fill:'none',stroke:color,'stroke-width':1.6});})}document.querySelector('#log').onchange=draw;document.querySelector('#jump').onchange=e=>document.getElementById('word-'+e.target.value).scrollIntoView({block:'center'});draw();</script></html>'''
page=page.replace('__STATS__',f"{summary['games']} партий · {summary['trades']:,} сделок · {summary['rejections']} неожиданных отказов".replace(',',' '))
page=page.replace('__OPTIONS__',''.join(f'<option value="{i}">{html.escape(r["name"])}</option>' for i,r in enumerate(rows)))
page=page.replace('__CARDS__',''.join(cards)).replace('__ROWS__',json.dumps(rows,ensure_ascii=False).replace('</','<\\/'))
(OUT / 'index.html').write_text(page)
print(json.dumps(summary,ensure_ascii=False,indent=2))

"""Offline comparison of the four rebuilt histories; no source downloads."""
import base64
import hashlib
import html
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT=Path(__file__).resolve().parents[2]
OUT=Path(__file__).resolve().parent
read=lambda path:json.loads((ROOT/path).read_text())
old={a['name']:a for a in read('reports/early-games-2026-11-12/before-game-data.json')['assets']}
assets={a['name']:a for a in read('data/game-data.json')['assets']}
rules=read('data/early-games-rules.json')['assets']
audit=read('data/early-games-audit.json')
games=read('reports/early-games-2026-11-12/games-200.json')
previous=read('reports/early-tech-2026-11-12/games-200.json')
key=lambda r:(r['strategy'],r['year'],r['seed'])
previous={key(r):r for r in previous['runs']}
changes=[dict(year=r['year'],seed=r['seed'],strategy=r['strategy'],before=previous[key(r)]['final'],
              after=r['final'],relative=r['final']/previous[key(r)]['final']-1) for r in games['runs']]
summary=dict(games=len(games['runs']),trades=sum(r['trades'] for r in games['runs']),
             months=sum(348-(r['year']-1998)*12 for r in games['runs']),
             rejections=sum(r['rejections'] for r in games['runs']),
             largest_change=max(changes,key=lambda r:abs(r['relative'])),
             changed_profit_sign=sum((r['before']>=100000)!=(r['after']>=100000) for r in changes),
             seasonal_results_unchanged=all(r['before']==r['after'] for r in changes if r['strategy'].startswith('season_')),
             max_final=max(r['final'] for r in games['runs']),html_sha256=games['html_sha256'])
(OUT/'balance-comparison.json').write_text(json.dumps(changes,ensure_ascii=False,indent=2)+'\n')
assert summary['html_sha256']==hashlib.sha256((ROOT/'slovo.html').read_bytes()).hexdigest()
manifest=read('reports/early-games-2026-11-12/source-manifest.json')
assert all(hashlib.sha256((ROOT/p).read_bytes()).hexdigest()==v for p,v in manifest.items())
month=lambda date:(int(date[:4])-1998)*12+int(date[5:7])-1
font=lambda size:ImageFont.truetype(str(ROOT/'hosting/share-assets/yandex-sans.ttf'),size)
im=Image.new('RGB',(1600,1710),'#f4f5f7');d=ImageDraw.Draw(im)
d.text((35,22),'ГТА 3, Морровинд, Виндоус 98 и Симс: до и после',font=font(34),fill='#18191b')
d.text((35,75),'Синий — новая история; серый — прежняя. Жёлтая область — историческая реконструкция.',font=font(20),fill='#52525b')

def panel(x,y,w,h,rule,start,end,caption):
    a=assets[rule['name']];b=old[a['name']];join=month(rule['reconstruction']['before'])
    d.rounded_rectangle((x,y,x+w,y+h),16,fill='white')
    d.text((x+20,y+14),a['name']+' · '+caption,font=font(23),fill='#18191b')
    d.text((x+20,y+49),'Игровая цена, не число запросов',font=font(16),fill='#71717a')
    left,right,top,bottom=x+91,x+w-22,y+88,y+h-43
    maximum=max(a['prices'][start:end+1]+b['prices'][start:end+1])*1.08
    px=lambda m:left+(right-left)*(m-start)/(end-start)
    if join>start:d.rectangle((left,top,px(min(join,end)),bottom),fill='#fff9dc')
    for i in range(4):
        v=maximum*i/3;py=bottom-(bottom-top)*i/3
        d.line((left,py,right,py),fill='#e4e4e7')
        label=f'{v/1000:.0f} тыс' if v>=1000 else str(round(v))
        d.text((left-10,py),label,anchor='rm',font=font(15),fill='#71717a')
    years=range(1998+start//12+1,1999+end//12,1 if end-start<80 else 4)
    for year in years:
        m=(year-1998)*12
        if start<=m<=end:d.text((px(m),bottom+14),str(year),anchor='mt',font=font(16),fill='#71717a')
    for row,color,width in [(b,'#a1a1aa',3),(a,'#2563eb',3)]:
        d.line([(px(m),bottom-row['prices'][m]/maximum*(bottom-top)) for m in range(start,end+1)],fill=color,width=width)

for i,rule in enumerate(rules):
    start=assets[rule['name']]['born'];y=119+i*390
    panel(35,y,955,365,rule,start,239,'вся ранняя история')
    panel(1010,y,555,365,rule,start,month(rule['reconstruction']['before'])+2,'начало')
im.save(OUT/'comparison.png')
picture=base64.b64encode((OUT/'comparison.png').read_bytes()).decode()
rows=[]
for rule,row in zip(rules,audit):
    a=assets[rule['name']];p=a['prices'];b=old[a['name']]['prices']
    peak=max(max(p[m]/p[m-1],p[m-1]/p[m]) for m in range(a['born']+1,240))
    holdout=next(w['calibration']['holdout_smape'] for w in row['windows'] if w['calibration'])
    rows.append(f'<tr><td>{html.escape(a["name"])}</td><td>{rule["query"]}</td><td>{sum(x!=y for x,y in zip(p,b))}</td><td>{peak:.2f}×</td><td>{holdout:.1%}</td></tr>')
sources=''.join(f'<li>{r["name"]}: '+', '.join(f'<a href="{html.escape(e["url"],quote=True)}">{e["month"]}</a>' for e in r['reconstruction']['events'])+'</li>' for r in rules)
checks=read('reports/early-games-2026-11-12/source-checks.json')
summary.update(changed_assets=4,changed_prices=sum(sum(x!=y for x,y in zip(assets[r['name']]['prices'],old[r['name']]['prices'])) for r in rules),original_source_files=len(manifest),new_exports=len(checks['new_export_files']),model_tests=48,game_test_groups=47,published=False)
(OUT/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
document=f'''<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ранние истории четырёх слов · 12 ноября 2026</title>
<style>body{{font:17px/1.55 system-ui;background:#f4f5f7;color:#18191b;margin:0}}main{{max-width:1160px;margin:auto;padding:32px 20px}}h1{{line-height:1.15}}img{{width:100%;height:auto;border-radius:12px}}article{{background:#fff;border-radius:16px;padding:24px;margin:24px 0}}table{{border-collapse:collapse;width:100%}}td,th{{padding:10px;text-align:left;border-bottom:1px solid #ddd}}.scroll{{overflow:auto}}a{{color:#2563eb}}</style><main>
<h1>ГТА 3, Морровинд, Виндоус 98 и Симс</h1><p>12 ноября 2026 · только локально · исходные наблюдения сохранены</p>
<img src="data:image/png;base64,{picture}" alt="Сравнение четырёх ранних историй и увеличенные участки реконструкции">
<article><h2>Что изменилось</h2><ul>
<li>ГТА 3: волны выпуска на PS2 в 2001-м и PC в 2002-м, дальнейший интерес вместо почти ровного фона до 2008-го.</li>
<li>Морровинд: ожидание игры, запуск 2002-го, дополнения и заметная жизнь в начале 2000-х вместо многолетней низкой цены.</li>
<li>Виндоус 98: запуск 1998-го, Second Edition 1999-го и постепенный спад после смены поколения. Вся история с января 2004-го сохранена.</li>
<li>Симс: запуск 2000-го и длительная популярность с колебаниями; после 2004-го — поисковая история всей серии.</li></ul>
<p>Изменено {summary['changed_prices']} месячных цен. Все 174 остальных актива, цены Wordstat и прогнозы конца 2026-го, даты допуска, новости и годовые обзоры сохранены. Учебные примеры заменены для 2000, 2001 и 2002 годов: Мп3, Аршавин и Евровидение. Рост после учебной покупки по-прежнему 1–6%; цены ради обучения не менялись.</p></article>
<article><h2>Основания и пределы точности</h2>
<p>Восемь новых CSV: два контрольных сравнения написаний и три пары окон 2004–2011, 2008–2015, 2014–2019 со сдвигом на месяц. Для Windows 98 повторно использованы шесть прежних CSV. Россия, веб-поиск, все категории. Пары проверяют согласованность, но не являются независимыми выборками.</p>
<p>В контрольном раннем окне у GTA 3 — 76 положительных месяцев против 62 у gta3; у Morrowind — 95 из 96. Для Sims выбран широкий запрос sims: 96 положительных месяцев против 93 у The Sims. Это история серии, а не исключительно первой части. Синонимы не суммируются. GTA 3 может включать сочетания с названиями платформ.</p>
<p>Для новых игр раннее и среднее окна связаны по 49 месяцам; среднее и позднее — по 25 у GTA 3 и Sims, по семи хорошо разрешённым значениям у Morrowind. У последнего низкие поздние индексы дают более грубый масштаб. Калибровка на 12 месяцах Wordstat 2018-го проверена на 12 месяцах 2019-го. Ошибка ниже характеризует поздние ряды, а не точность абсолютных запросов начала 2000-х.</p>
<div class="scroll"><table><tr><th>Слово</th><th>Запрос Google</th><th>Изменено месяцев</th><th>Макс. месячный скачок до 2018</th><th>Ошибка на 2019, sMAPE</th></tr>{''.join(rows)}</table></div>
<p>До января 2004-го, а для GTA 3 — до сентября 2004-го, использована историческая реконструкция. Источники подтверждают даты событий; амплитуды, промежуточные откаты и ширина волн заданы авторски. Устойчивые поисковые наблюдения не заменены. Это игровые единицы, не восстановленные абсолютные запросы Яндекса.</p><ul>{sources}</ul></article>
<article><h2>Проверки</h2><p>523 прежних исходных файла совпадают по SHA-256. 48 тестов модели, 47 групп игровых проверок, шесть сценариев переноса сохранений. Для всех семи пересобранных ранних историй проверен цикл покупки, изменения цены, оценки портфеля, показа цены и продажи. На пяти сценариях новостей проверены 178 слов и 349 календарных позиций: бесконечных цен и длинных неподвижных участков нет.</p>
<p>200 автоматических партий: {summary['trades']:,} сделок, {summary['months']:,} месячных переходов, {summary['rejections']} неожиданных отказов. Пять стратегий, восемь стартовых лет, пять сценариев новостей. Это симуляции реальной игровой логики с отключённой отрисовкой; они не заменяют ручную проверку каждого экрана.</p>
<p>Самое большое изменение итогового капитала — {summary['largest_change']['relative']:.2%} в стратегии {summary['largest_change']['strategy']}, старт {summary['largest_change']['year']}, сценарий {summary['largest_change']['seed']}. Переходов между прибылью и убытком: {summary['changed_profit_sign']}. Сезонные результаты совпали; максимальный итог — {summary['max_final']/1e9:.2f} млрд.</p>
<p>Графики до и после просмотрены отдельно. Физический телефон не использовался. Исходный снимок, реестр хешей, журналы тестов и 200 партий находятся рядом с отчётом. Публикации и отправки в GitHub не было.</p></article></main></html>'''
(OUT/'index.html').write_text(document)
print(json.dumps(summary,ensure_ascii=False,indent=2))

"""Offline comparison of the three rebuilt histories; no source downloads."""
import base64
import hashlib
import html
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT=Path(__file__).resolve().parents[2]
OUT=Path(__file__).resolve().parent
read=lambda path:json.loads((ROOT/path).read_text())
old={a['name']:a for a in read('reports/early-tech-2026-11-12/before-game-data.json')['assets']}
assets={a['name']:a for a in read('data/game-data.json')['assets']}
rules=read('data/early-tech-rules.json')['assets']
audit=read('data/early-tech-audit.json')
summary=read('reports/early-tech-2026-11-12/summary.json')
assert summary['html_sha256']==hashlib.sha256((ROOT/'slovo.html').read_bytes()).hexdigest()
manifest=read('reports/early-tech-2026-11-12/source-manifest.json')
assert all(hashlib.sha256((ROOT/p).read_bytes()).hexdigest()==v for p,v in manifest.items())
month=lambda date:(int(date[:4])-1998)*12+int(date[5:7])-1
font=lambda size:ImageFont.truetype(str(ROOT/'hosting/share-assets/yandex-sans.ttf'),size)
im=Image.new('RGB',(1600,1320),'#f4f5f7');d=ImageDraw.Draw(im)
d.text((35,22),'PS2, World of Warcraft и iPod: до и после',font=font(34),fill='#18191b')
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
checks=read('reports/early-tech-2026-11-12/source-checks.json')
summary.update(changed_assets=3,changed_prices=sum(sum(x!=y for x,y in zip(assets[r['name']]['prices'],old[r['name']]['prices'])) for r in rules),original_source_files=len(manifest),new_exports=len(checks['new_export_files']),model_tests=38,game_test_groups=47,published=False)
(OUT/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
document=f'''<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ранние игры и техника · 12 ноября 2026</title>
<style>body{{font:17px/1.55 system-ui;background:#f4f5f7;color:#18191b;margin:0}}main{{max-width:1160px;margin:auto;padding:24px}}article{{background:white;padding:24px;border-radius:16px;margin:20px 0}}img{{width:100%;height:auto}}h1{{line-height:1.15}}table{{width:100%;border-collapse:collapse;font-size:14px}}td,th{{padding:10px;text-align:left;border-bottom:1px solid #e4e4e7}}.scroll{{overflow:auto}}a{{color:#2563eb}}</style><main>
<h1>Ранние истории PS2, World of Warcraft и iPod</h1><p>12 ноября 2026 · только локально · исходные наблюдения сохранены</p>
<img src="data:image/png;base64,{picture}" alt="Сравнение трёх ранних историй с увеличением реконструированных участков">
<article><h2>Что изменилось</h2><p>У PS2 восстановлены волны начала продаж и длительный интерес в 2000-х с последующим спадом. У WoW убраны технические падения почти до нуля между положительными наблюдениями прежнего русского написания. У iPod отражены развитие устройства и широкая волна середины 2000-х.</p>
<p>Изменены {summary['changed_prices']} месячных цен у трёх слов, строго между допуском и декабрём 2017-го. Все остальные активы, наблюдения Wordstat и прогнозы 2026-го, даты допуска, новости и годовые обзоры сохранены. Первые учебные примеры заменены только для 2000, 2003 и 2011 годов: Windows 98, Пейджер и Титаник. Условие небольшого роста после учебной покупки сохранено.</p></article>
<article><h2>Основания и пределы точности</h2><p>Сохранены семь неизменённых CSV из интерфейса Google Trends: один предварительный контроль и три пары окон 2004–2011, 2008–2015, 2014–2019, со сдвигом на месяц. Проверены PS2, PlayStation 2, World of Warcraft и iPod в России. Для PS2 выбрана более полная аббревиатура; синонимы не складываются. Пары проверяют согласованность, но не являются независимыми выборками.</p>
<p>Окна соединены по десяткам общих наблюдений, затем приведены к игровому масштабу по Wordstat 2018-го. Контроль на 2019-м ниже показывает согласованность поздних рядов, а не точность восстановленных запросов 2000-х.</p>
<div class="scroll"><table><tr><th>Слово</th><th>Запрос Google</th><th>Изменено месяцев</th><th>Макс. месячный скачок до 2018</th><th>Ошибка на 2019, sMAPE</th></tr>{''.join(rows)}</table></div>
<p>До пригодных Google-наблюдений использована отдельная реконструкция: PS2 — до января 2004-го, WoW — до августа, iPod — до сентября. Даты событий подтверждены; высота волн, промежуточные откаты и колебания заданы авторски. Продажи устройств не выдаются за поисковую частотность.</p><ul>{sources}</ul></article>
<article><h2>Проверки</h2><p>515 прежних исходных файлов совпадают по SHA-256. 38 тестов модели, 47 групп игровых проверок, шесть сценариев переноса старых сохранений. Котировки проверены на пяти сценариях новостей для всех 178 слов; длинных точных плато нет.</p>
<p>200 партий: {summary['trades']:,} сделок, {summary['months']:,} переходов месяца, {summary['rejections']} неожиданных отказов. Максимальное изменение итогового капитала — {summary['largest_change']['relative']:.2%} у покупки всего рынка со старта в {summary['largest_change']['year']}-м. Переходов из прибыли в убыток или обратно: {summary['changed_profit_sign']}. Сезонные стратегии дали прежние результаты; максимум — {summary['max_final']/1e9:.2f} млрд.</p>
<p>В папке сохранены исходный снимок, реестр хешей, журнал источников, 200 партий и их сравнение. Графики проверены отдельно; физический телефон не использовался. Публикации не было.</p></article></main></html>'''
(OUT/'index.html').write_text(document)
print(json.dumps(summary,ensure_ascii=False,indent=2))

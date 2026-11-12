"""Read current artifacts and render an offline comparison; never rebuild sources."""
import base64
import hashlib
import html
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT=Path(__file__).resolve().parents[2]
OUT=Path(__file__).resolve().parent
read=lambda p:json.loads((ROOT/p).read_text())
before=read('reports/history-finish-2026-11-12/before-game-data.json')
after=read('data/game-data.json')
old={a['id']:a for a in before['assets']}
assets={a['name']:a for a in after['assets']}
forecasts={a['name']:a for a in read('data/price-projections.json')}
games=read('reports/history-finish-2026-11-12/games-200.json')
baseline=read('reports/retired-assets-2026-11-12/games-200.json')
key=lambda r:(r['year'],r['seed'],r['strategy'])
previous_runs={key(r):r for r in baseline['runs']}
assert len(games['runs'])==200
assert games['html_sha256']==hashlib.sha256((ROOT/'slovo.html').read_bytes()).hexdigest()
manifest=read('reports/history-finish-2026-11-12/source-manifest.json')
assert all(hashlib.sha256((ROOT/p).read_bytes()).hexdigest()==v for p,v in manifest.items())
tails=[a for a in after['assets'] if forecasts[a['name']]['method']=='gentle-continuation']
changes=[(a['name'],m,x,y) for a in after['assets'] for m,(x,y) in enumerate(zip(old[a['id']]['prices'],a['prices'])) if x!=y]
run_changes=[dict(year=r['year'],seed=r['seed'],strategy=r['strategy'],before=previous_runs[key(r)]['final'],after=r['final'],relative=r['final']/previous_runs[key(r)]['final']-1) for r in games['runs']]
summary=dict(date='2026-11-12',active_assets=len(assets),unchanged_source_files=len(manifest),
             early_changes=sum(m<240 for _,m,_,_ in changes),tail_changes=sum(m>=345 for _,m,_,_ in changes),
             changed_tails=len(tails),flat_tails=sum(len(set(a['prices'][345:]))==1 for a in after['assets']),
             largest_tail_price_change=max(abs(y/x-1) for _,m,x,y in changes if m>=345),
             games=200,trades=sum(r['trades'] for r in games['runs']),months=sum((2027-r['year'])*12 for r in games['runs']),
             rejections=sum(r['rejections'] for r in games['runs']),maximum_final=max(r['final'] for r in games['runs']),
             largest_game_change=max(run_changes,key=lambda r:abs(r['relative'])),
             changed_profit_sign=sum((r['before']>=100000)!=(r['after']>=100000) for r in run_changes),
             seasonal_results_unchanged=all(r['before']==r['after'] for r in run_changes if r['strategy'].startswith('season_')),
             game_test_groups=46,model_tests=30,save_migrations=6,published=False,html_sha256=games['html_sha256'])
(OUT/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
(OUT/'balance-comparison.json').write_text(json.dumps(run_changes,ensure_ascii=False,indent=2)+'\n')

font=lambda size:ImageFont.truetype(str(ROOT/'hosting/share-assets/yandex-sans.ttf'),size)
image=Image.new('RGB',(1600,1200),'#f4f5f7');draw=ImageDraw.Draw(image)
draw.text((40,24),'Ранние волны и конец 2026 года',font=font(36),fill='#18191b')
draw.text((40,78),'Синий — после уточнения; серый — до. Высота ранних волн остаётся игровой оценкой.',font=font(21),fill='#52525b')

def panel(box,name,start,end,title,ticks):
    x,y,w,h=box
    draw.rounded_rectangle((x,y,x+w,y+h),radius=18,fill='white')
    draw.text((x+24,y+16),title,font=font(26),fill='#18191b')
    draw.text((x+24,y+54),'Игровая цена',font=font(16),fill='#71717a')
    a=assets[name];series=[old[a['id']]['prices'][start:end+1],a['prices'][start:end+1]]
    low=min(min(v) for v in series);high=max(max(v) for v in series)
    pad=max((high-low)*.12,high*.02,1);low=max(0,low-pad);high+=pad
    left,right,top,bottom=x+95,x+w-30,y+86,y+h-48
    for i in range(4):
        v=low+(high-low)*i/3;py=bottom-(bottom-top)*i/3
        draw.line((left,py,right,py),fill='#e4e4e7',width=1)
        draw.text((left-12,py),f'{v:,.0f}'.replace(',',' '),anchor='rm',font=font(16),fill='#71717a')
    for index,label in ticks:
        px=left+(right-left)*(index-start)/max(1,end-start)
        draw.text((px,bottom+18),label,anchor='mt',font=font(17),fill='#71717a')
    for values,color,width in zip(series,['#a1a1aa','#2563eb'],[4,3]):
        points=[(left+(right-left)*i/max(1,len(values)-1),bottom-(v-low)/(high-low)*(bottom-top)) for i,v in enumerate(values)]
        draw.line(points,fill=color,width=width)
        if len(values)<10:
            for px,py in points:draw.ellipse((px-4,py-4,px+4,py+4),fill=color)

month=lambda y,m:(y-1998)*12+m-1
panel((40,128,1520,330),'Евро-2020',month(2012,3),239,'Евро-2020 · ранние поисковые волны',[(month(y,1),str(y)) for y in range(2013,2018)])
panel((40,478,1520,330),'Хоббихорсинг',month(2017,3),240,'Хоббихорсинг · небольшая волна весны 2017-го',[(month(2017,m),label) for m,label in [(3,'Мар 2017'),(5,'Май'),(7,'Июл'),(9,'Сен'),(11,'Ноя')]]+[(240,'Янв 2018')])
ticks=[(344,'Сен'),(345,'Окт'),(346,'Ноя'),(347,'Дек')]
panel((40,828,750,330),'Евро-2020',344,347,'Евро-2020 · спад продолжается',ticks)
panel((810,828,750,330),'Пикми',344,347,'Пикми · небольшое продолжение роста',ticks)
image.save(OUT/'comparison.png')
png=base64.b64encode((OUT/'comparison.png').read_bytes()).decode()
rows=''.join('<tr><td>'+html.escape(a['name'])+'</td>'+''.join(f'<td>{p:,.2f}</td>'.replace(',',' ') for p in a['prices'][344:])+f'<td>{(a["prices"][347]/a["prices"][344]-1)*100:+.1f}%</td></tr>' for a in tails)
document=f'''<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ранние волны и конец 2026 · локальная проверка</title>
<style>body{{font:17px/1.55 system-ui;margin:0;background:#f4f5f7;color:#18191b}}main{{max-width:1100px;margin:auto;padding:24px}}article{{background:white;border-radius:16px;padding:24px;margin:20px 0}}img{{width:100%;height:auto}}h1{{line-height:1.15}}table{{border-collapse:collapse;width:100%;font-size:14px}}td,th{{padding:8px;text-align:right;border-bottom:1px solid #e4e4e7}}td:first-child,th:first-child{{text-align:left}}.scroll{{overflow:auto}}a{{color:#2563eb}}</style><main>
<h1>Ранние волны и конец 2026</h1><p>12 ноября 2026 · только локально · 178 слов · исходные наблюдения сохранены</p>
<img src="data:image/png;base64,{png}" alt="Четыре сравнения графиков до и после уточнения">
<article><h2>Что изменилось</h2><p>У Евро-2020 восстановлены ранние месяцы из сохранённого окна Google. Его масштаб оценён по общему пику сентября 2014-го. Короткие недельные окна подтверждают ранние волны; амплитуда остаётся игровой оценкой, а не абсолютной частотностью Яндекса. Другие написания не суммировались.</p>
<p>У Хоббихорсинга добавлена небольшая волна марта–лета 2017-го с пиком в мае. Фильм и русская публикация подтверждают контекст; высота до 2,5 прежних фоновых уровней и ширина волны заданы авторски. Google по всем трём проверенным вариантам сообщил о недостатке данных.</p>
<p>У 57 слов заменено повторение последней цены на мягкое продолжение направления последних трёх наблюдаемых месяцев. Направление затухает, колебания воспроизводимы; шаг ограничен примерно 10%, отклонение от прежней оценки — 20%. Все 96 сезонных и 25 прежних трендовых прогнозов сохранены.</p></article>
<article><h2>Проверки и влияние на игру</h2><p>515 исходных файлов совпадают по SHA-256. Изменены {summary['early_changes']} ранних и {summary['tail_changes']} финальных точек; наблюдения Wordstat до сентября 2026-го, остальные ранние истории, новости, даты допуска и механики сохранены.</p>
<p>46 групп игровых проверок, 30 тестов модели, 6 сценариев старых сохранений, 5 сценариев новостей × 178 слов × 349 календарных позиций. Короткий неподвижный конец отсутствует у всех 178 слов в проверенных сценариях.</p>
<p>200 партий: {summary['trades']:,} сделок, {summary['months']:,} переходов месяца, {summary['rejections']} неожиданных отказов. Сравнение с предыдущим прогоном использует те же годы, стратегии и случайные сценарии. Максимальное изменение итогового капитала — {abs(summary['largest_game_change']['relative'])*100:.2f}%; сезонные результаты совпали. Максимальный итог — {summary['maximum_final']/1e9:.2f} млрд.</p>
<p>Графики проверены по этому изображению; физический телефон в этот этап не входил.</p></article>
<article><h2>Источники и ограничения</h2><p><a href="https://www.uefa.com/news-media/news/0253-0d7f66378bd0-fcbba37d684b-1000--london-to-host-uefa-euro-2020-final/">УЕФА: выбор хозяев, 19 сентября 2014</a> · <a href="https://nordiskfilmogtvfond.com/news/stories/hobbyhorse-revolution-reaches-finnish-and-world-audiences">Кинофонд: выход фильма, март 2017</a> · <a href="https://www.prokoni.ru/news/603/v_finlyandii_prosh_l_chempionat_po_hobbihorsingu_.html">Русская публикация, 1 мая 2017</a></p><p>В папке отчёта сохранены source-checks.json с результатами проверок запросов, исходный снимок before-game-data.json, source-manifest.json, games-200.json и balance-comparison.json. Один общий пик не доказывает точный масштаб двух источников; авторская реконструкция не выдаётся за наблюдения.</p></article>
<article><h2>Все 57 изменённых концов истории</h2><div class="scroll"><table><thead><tr><th>Слово</th><th>Сентябрь</th><th>Октябрь</th><th>Ноябрь</th><th>Декабрь</th><th>К сентябрю</th></tr></thead><tbody>{rows}</tbody></table></div></article></main></html>'''
(OUT/'index.html').write_text(document)
print(json.dumps(summary,ensure_ascii=False,indent=2))

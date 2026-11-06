#!/usr/bin/env python3
"""Assemble the standalone game from the reviewed catalog, observations and news."""
import json, re, math, statistics, datetime, calendar
from pathlib import Path
R=Path(__file__).resolve().parents[1]
atlas=json.loads((R/'data/chart-series.json').read_text())
news=(R/'news-1998-2026.md').read_text()
def key(s): return s.lower().replace('ё','е').split(' (')[0].strip()
# Legacy month settings; reviewed context-specific decisions below take precedence.
# January fallback is a year-level approximation, never a verified release month.
listing={
'аська':'1998-01','евровидение':'1998-01','олимпиада':'1998-01','чемпионат мира по футболу':'1998-01','чемпионат мира по хоккею':'1998-01','мп3':'1998-01','гарри поттер':'1998-01',
'матрица':'1999-03','симс':'2000-02','плейстейшен 2':'2000-03','контр-страйк':'1999-06','алсу':'1998-09','жж':'1999-03','виндоус хп':'2001-08','айпод':'2001-10','стим':'2003-09','ютуб':'2005-02','вконтакте':'2006-10','одноклассники':'2006-03','айфон':'2007-01','роблокс':'2006-09','фейсбук':'2004-02','твиттер':'2006-07','авито':'2007-03','майнкрафт':'2009-05','биткоин':'2009-01','телеграм':'2013-08','дота 2':'2011-08','дискорд':'2015-05','покемон го':'2016-07','фортнайт':'2017-07','зум':'2013-01','амонг ас':'2018-06','геншин':'2020-09','плейстейшен 5':'2020-06','клабхаус':'2020-04','нфт':'2017-01','чатгпт':'2022-12','миджорни':'2022-07','чушпан':'2023-11','скибиди-туалет':'2023-02','барбенгеймер':'2023-06','тапать хомяка':'2024-03','чилл гай':'2024-09','дубайский шоколад':'2024-06','сикс-севен':'2025-08','панч':'2026-01','милан — кортина':'2025-10','бангаранга':'2026-03',
'тату':'1999-01','виндоус 98':'1998-06'}
reviewed=json.loads((R/'data/game-listing-overrides.json').read_text())
assert len({key(row['name']) for row in reviewed})==len(reviewed), 'Duplicate listing decision'
assert all(key(row['name']) in {key(a['name']) for a in atlas['assets']} for row in reviewed), 'Unknown listing asset'
assert all(re.fullmatch(r'(?:19|20)\d{2}-(?:0[1-9]|1[0-2])', row['listed']) and row['basis'] and row['sources'] for row in reviewed)
reviewed={key(row['name']):row for row in reviewed}
# Keep the research record and the actual admission calendar in agreement.
audit=json.loads((R/'data/listing-audit-116.json').read_text())['assets']
assert len(audit)==116 and len({key(row['name']) for row in audit})==116, 'Incomplete listing audit'
for row in audit:
 decision=reviewed[key(row['name'])]
 assert all(row[field]==decision[field] for field in ('listed','precision','basis','sources')), ('Audit/calendar mismatch',row['name'])
 assert row['evidence_month']==(row['evidence_date'][:7] if len(row['evidence_date'] or '')>=7 else None)
 assert row['evidence_month'] or row['precision'] in ('year','period','existing-wave'), ('Unproven listing month',row['name'])
def month(d): y,m=map(int,d.split('-')[:2]);return (y-1998)*12+m-1
assets=[]; seams=[]
for i,a in enumerate(atlas['assets']):
 k=key(a['name']); ys=re.findall(r'(?:19|20)\d{2}',a['period']); year=int(ys[0]) if ys else 2000
 date=reviewed[k]['listed'] if k in reviewed else listing.get(k,f'{year}-01')
 born=month(date); assert 0<=born<=347, (a['name'],date)
 gt={d:(.5 if v=='<1' else v) for d,v in a['google']}; ws={d:float(v) for d,v,_ in a['wordstat']}
 ratios=[ws[d]/v for d,v in gt.items() if d in ws and v>0 and ws[d]>0]
 scale=statistics.median(ratios) if ratios else 100
 # Use measured monthly shapes; align source scale on overlaps. A tapered log
 # correction anchors each handover to the same source's continuation value.
 values=[]
 for j,d in enumerate(atlas['months']):
  if d in ws: v=max(3,ws[d])
  elif d in gt:
   v=max(3,gt[d]*scale)
   if j<240:
    target=max(3,ws['2018-01']); predicted=max(3,gt['2018-01']*scale)
    v*=math.exp(math.log(target/predicted)*max(0,1-(239-j)/24))
   else:
    target=max(3,ws['2026-09']);predicted=max(3,gt['2026-09']*scale)
    v*=target/predicted
  else: v=0
  values.append(v)
 # Model only unavailable years; anchor it at the adjoining measured month.
 for j in range(72): values[j]=max(3,values[72]*max(.01,a['model'][j])/max(.01,a['model'][72]))
 values[347]=max(3,values[346]*max(.01,a['model'][347])/max(.01,a['model'][346]))
 assert all(math.isfinite(v) and v>=0 for v in values)
 assets.append(dict(id=i,name=a['name'],cat='Поисковый актив',born=born,listed=date,desc='Внимание меняется. Следите за лентой и историей спроса.',prices=[round(max(3,v),2) for v in values],query=a['query']))
 # Ratios at joins must reflect the adjoining source's own movement, not its scale.
 for j,expected in [(72,max(.01,a['model'][71])/max(.01,a['model'][72])),(240,max(3,gt['2017-12']*scale)/max(3,gt['2018-01']*scale)),(345,max(3,gt['2026-10']*scale)/max(3,gt['2026-09']*scale)),(347,max(.01,a['model'][347])/max(.01,a['model'][346]))]:
  actual=(values[j-1]/values[j] if j in (72,240) else values[j]/values[j-1]);seams.append(dict(word=a['name'],month=atlas['months'][j],ratio=actual,reference=expected))
lookup={key(a['name']):a['id'] for a in assets}
cards=[]
for m in re.finditer(r'### (N\d{3})\. (.*?)\n\n\*\*Дата / окно:\*\* ([^\n]+)\n\n(.*?)\n\n\*Редактору, не в ленту\.\* (.*?)(?=\n<a id=|\n## |\Z)',news,re.S):
 uid,title,date,body,editor=m.groups(); date=date.strip(); assert re.fullmatch(r'\d{4}(?:-\d{2}(?:-\d{2})?)?',date),date
 linked=re.search(r'Связанные активы:\*\* (.*?)\. ',editor); assert linked,uid
 words=linked.group(1); ids=[]
 if not words.startswith('нет'):
  for word in words.split(';') if ';' in words else words.split(', '):
   # Long names containing commas are matched directly below.
   if key(word) in lookup: ids.append(lookup[key(word)])
  for name,id in lookup.items():
   if name in key(words) and id not in ids: ids.append(id)
 # Day-precise news appears at the first monthly tick AFTER the date.
 # For unknown day/month, defer to the end of the stated window; display its real precision.
 parts=date.split('-'); y=int(parts[0]);mm=int(parts[1]) if len(parts)>1 else 12
 at=(y-1998)*12+mm-1+(1 if len(parts)<3 or int(parts[2])>1 else 0)
 fiction='**Вымысел.' in editor
 cards.append(dict(uid=uid,title=title,text=body.strip(),date=date,m=at,ids=ids,fiction=fiction,major=bool(ids)))
assert len(cards)==210,len(cards)
# 1998 background opens the feed; its authored month is an allowed placement window.
for c in cards:
 if c['fiction'] and not c['ids'] and c['date']=='1998-01': c['m']=0
payload=dict(assets=assets,news=cards)
(R/'data/game-data.json').write_text(json.dumps(payload,ensure_ascii=False,indent=2))
(R/'data/game-listings.json').write_text(json.dumps([dict(name=a['name'],listed=a['listed'],precision=reviewed[key(a['name'])]['precision'] if key(a['name']) in reviewed else ('legacy-month' if key(a['name']) in listing else 'year')) for a in assets],ensure_ascii=False,indent=2))
(R/'data/game-seams.json').write_text(json.dumps(seams,ensure_ascii=False,indent=2))
s=(R/'scripts/game-template.html').read_text();start=s.index('// Anchors:');end=s.index('let g, events=')
s=s[:start]+"const GAME_DATA="+json.dumps(payload,ensure_ascii=False,separators=(',',':')).replace('</','<\\/')+";\nconst assets=GAME_DATA.assets;\n"+s[end:]
s=s.replace("KEY='slovo-game-v1', RK='slovo-records-v1'","KEY='slovo-game-v2', RK='slovo-records-v2'")
start=s.index('function buildEvents()');end=s.index('function worth()')
s=s[:start]+'''let curves=[];
function buildEvents(){events=GAME_DATA.news.map(e=>({...e,effect:e.fiction&&e.ids.length?(hash(Number(e.uid.slice(1)))<.35?-.18:.22):0,duration:4})).sort((a,b)=>a.m-b.m||a.uid.localeCompare(b.uid));curves=assets.map(a=>a.prices.map((p,m)=>{let impact=0;for(const e of events){const dt=m-e.m;if(e.ids.includes(a.id)&&dt>=0&&dt<24)impact+=e.effect*Math.sin(Math.PI*Math.min(1,dt/24))*Math.exp(-dt/8)}return Math.max(3,Math.round(p*Math.exp(impact)*100)/100)}))}
function price(id,m=g.m){const a=assets[id];if(!a||m<a.born)return 0;return curves[id][Math.min(m,347)]}
'''+s[end:]
s=s.replace('function pick(id){selected=id;', 'function pick(id){if(!assets[id]||assets[id].born>g.m)return;selected=id;')
s=s.replace("g.m++;g.equity.push", "g.m++;let listed=assets.filter(a=>a.born===g.m);if(listed.length)toast('На рынке: '+listed.map(a=>a.name).join(', '));g.equity.push")
s=s.replace('Number.isSafeInteger(n)||n<1', 'Number.isFinite(n)||n<0.001').replace('Введите целое количество от 1 до 1 000 000 000','Введите количество от 0,001 до 1 000 000 000')
s=s.replace('Number.isSafeInteger(q)&&q>0','Number.isFinite(q)&&q>=0.001').replace('Введите целое положительное количество','Минимальное количество — 0,001')
s=s.replace('Math.floor(g.cash/price(selected))','Math.floor(g.cash/price(selected)*1000)/1000')
s=s.replace('min="1" step="1"','min="0.001" step="0.001"')
s=s.replace("const fmt=n=>Math.round(n).toLocaleString('ru-RU'),", "const units=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:3}), fmt=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:2}),")
s=s.replace('fmt(n))','units(n))').replace('fmt(g.hold[a.id].n)','units(g.hold[a.id].n)').replace('fmt(h.n)','units(h.n)')
s=s.replace("if(!h.n)delete", "if(h.n<1e-9)delete")
s=s.replace('<div class="chips">${e.ids.filter(id=>assets[id].born<=m).map(id=>`<button data-id="${id}">${assets[id].name} →</button>`).join(\'\')}</div>','')
s=s.replace("${monthNames[e.m%12]} ${1998+Math.floor(e.m/12)} · ${e.major?'СОБЫТИЕ':'НА РАДАРЕ'}", "${e.date.split('-').reverse().join('.')}")
s=s.replace('ЦЕНА / ЧИСЛО ЗАПРОСОВ','ЦЕНА / ИГРОВЫЕ ЕДИНИЦЫ')
s=s.replace('Цена слова равна его игровому числу запросов. Можно купить несколько единиц.', 'Цена следует за поисковым интересом. Слова появляются постепенно — всего их 180. Можно покупать доли от 0,001 единицы.')
s=s.replace('Все числовые ряды в этой автономной версии смоделированы, подключения к Wordstat нет.', 'Котировки используют Google Trends с 2004 года и Wordstat с 2018-го. Ранние годы и декабрь 2026-го реконструированы. Источники согласованы по масштабу; цены выражены в игровых единицах. Календарь появления слов — настройка игры. Вымышленные события добавляют небольшие временные колебания.')
s=s.replace('if(stored&&stored.v===1', 'if(stored&&stored.v===2').replace('g={v:1','g={v:2')
s=s.replace("buildEvents();$('continue').classList.remove", "buildEvents();reconcileListings();$('continue').classList.remove")
s=s.replace('function worth()', """function reconcileListings(){let refunded=0;for(const [id,h] of Object.entries(g.hold)){const a=assets[+id];if(a&&a.born>g.m){refunded+=h.n*curves[+id][Math.min(g.m,347)];delete g.hold[id]}}if(refunded){g.cash+=refunded;g.listingRefund=(g.listingRefund||0)+refunded;save()}}
function worth()""")
(R/'slovo.html').write_text(s)
print('Built game:',len(assets),'assets,',len(cards),'news;',sum(a['born']==0 for a in assets),'listed at start')

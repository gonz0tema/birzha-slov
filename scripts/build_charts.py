#!/usr/bin/env python3
"""Build a self-contained review atlas; observations remain separate from modeled points."""
from pathlib import Path
import json,re,math,hashlib,csv,io,datetime
ROOT=Path(__file__).resolve().parents[1]
text=(ROOT/'trend-words-1998-2026.md').read_text()
refs=dict(re.findall(r'^\[([^\]]+)\]: (\S+)',text,re.M))
raw={}
for path in (ROOT/'data'/'wordstat').glob('*.json'):
 r=json.loads(path.read_text())
 if isinstance(r,dict) and 'query' in r: raw[r['query']]=r
months=[f'{y}-{m:02}' for y in range(1998,2027) for m in range(1,13)]
google={}
for p in (ROOT/'data'/'google-trends').glob('*.csv'):
 rows=list(csv.reader(io.StringIO(p.read_text())))
 if len(rows)<4 or rows[2][0]!='Месяц': continue
 query=rows[2][1].split(':')[0]
 if query=='100500': query='+100500'
 if query=='о повезло повезло': query='о, повезло, повезло'
 points=[[r[0],('<1' if r[1].strip()=='<1' else int(r[1]))] for r in rows[3:] if len(r)>1 and re.fullmatch(r'\d{4}-\d{2}',r[0]) and r[0]<'2026-12']
 if points or query not in google: google[query]=points
# Event anchors are author choices, not measured monthly peaks. Amplitudes and widths are game design.
special={
 'дюна':[(1998,2,30,15),(2001,1,8,18),(2021,9,90,2),(2024,3,100,2)],
 'биткоин':[(2013,12,35,2),(2017,12,100,3),(2021,5,85,3),(2021,11,95,2),(2024,3,75,3)],
 'матрица':[(1999,10,100,4),(2003,5,95,2),(2003,11,90,2),(2021,12,80,2)],
 'тамагочи':[(1998,3,100,8),(2005,6,22,10),(2025,6,50,5),(2026,8,55,4)],
 'пейджер':[(1998,4,100,15),(2003,1,15,15)],
 'аська':[(2003,1,30,25),(2008,1,100,30),(2013,1,30,20),(2024,6,30,1)],
 'проблема 2000':[(1999,12,100,2)],
 'коронавирус':[(2020,3,100,2),(2020,11,70,3),(2021,6,50,3),(2022,2,35,2)],
 'самоизоляция':[(2020,4,100,1.5),(2020,11,30,2)],
 'локдаун':[(2020,4,100,2),(2021,11,45,2)],
 'спиннер':[(2017,6,100,2.5),(2018,6,12,2)],
 'тапать хомяка':[(2024,6,100,2),(2024,9,65,1)],
 'дубайский шоколад':[(2024,12,80,2),(2025,3,100,3)],
 'лабубу':[(2025,6,100,2.5),(2025,11,25,2)],
 'гарлем шейк':[(2013,3,100,1)],
 'айс бакет челлендж':[(2014,8,100,1)],
 'клабхаус':[(2021,2,100,1)],
 'нфт':[(2021,3,65,2),(2021,8,100,2),(2022,1,55,3)],
 'свиной грипп':[(2009,11,100,2)],
 'челябинский метеорит':[(2013,2,100,.6)],
 'поп-ит':[(2021,6,100,2)],'симпл-димпл':[(2021,6,100,2)],
 'амонг ас':[(2020,10,100,2)],
 'чатгпт':[(2023,2,65,2),(2024,1,70,7),(2025,6,100,10)],
 'нейросеть':[(2023,3,75,4),(2025,6,100,12)],
 'сочи':[(2014,2,100,1),(2021,7,55,4)],
 'черемша':[(2026,5,100,2)],'панч':[(2026,2,100,2)],
}
recurring={'евровидение':[(y,5,65 if y not in (2008,2009,2012,2016) else 100,0.6) for y in range(1998,2027) if y!=2020],
 'чемпионат мира по футболу':[(y,6 if y!=2022 else 12,100,1) for y in range(1998,2027,4)],
 'олимпиада':[(y,2,80,1) for y in range(1998,2027,4)]+[(y,8,90,1) for y in (2000,2004,2008,2012,2016,2021,2024)],
 'третье сентября':[(y,9,25+(y-1998)*2.6,.5) for y in range(1998,2027)],
 'егэ':[(y,5,50+(y-2001),.8) for y in range(2001,2027)],
 'чемпионат мира по хоккею':[(y,5,70,.7) for y in range(1998,2027) if y!=2020]}
long_names={'стим','ютуб','вконтакте','одноклассники','айфон','роблокс','лига легенд','майнкрафт','твич','телеграм','дота 2','гта 5','дискорд','фортнайт','геншин','нейросеть','чатгпт','вайбкодинг','фонк','кринж','вайб'}
assets=[]
for line in text.split('## Слова с несколькими значениями')[0].splitlines():
 if not line.startswith('| ') or line.startswith('| Слово'): continue
 name,period,reason,source=[c.strip() for c in line.split('|')[1:5]]
 query=name.lower().split(' (')[0]
 years=[int(y) for y in re.findall(r'(?<!\d)(?:19|20)\d{2}(?!\d)',period)]
 first=min(years) if years else 2003
 anchors=special.get(query,recurring.get(query))
 profile='несколько событий' if anchors else 'долгий тренд' if query in long_names else 'событийная волна'
 if anchors is None:
  anchors=[(y,6,100 if i==0 else 65,12 if query in long_names else 2.5) for i,y in enumerate(dict.fromkeys(years or [first]))]
 seed=int(hashlib.sha256(query.encode()).hexdigest()[:8],16)
 vals=[]
 for i,date in enumerate(months):
  y,m=map(int,date.split('-')); base=2.0
  if query in long_names:
   age=i-((first-1998)*12+5)
   base=0.2 if age<0 else min(65,age*.6+5)
  v=base
  for ay,am,a,w in anchors:
   d=i-((ay-1998)*12+am-1)
   width=w if d<0 else w*1.8
   v+=a*math.exp(-.5*(d/width)**2)
  if query in {'черемша','сочи','тату'}: v+=4*(1+math.sin((m-3)*math.pi/6))
  v*=1+.04*math.sin(i*1.73+seed)+.025*math.sin(i*.49+seed)
  vals.append(max(0,v))
 top=max(vals); model=[round(v/top*100,2) for v in vals]
 observed=[]
 wordstat_query=raw[query]['request']['phrase'] if query in raw else query
 if query in raw:
  observed=[[r['date'][:7],int(r['count']),r['share']] for r in raw[query]['data']['results']]
 gt=google.get(query,[])
 # The model uses measured shapes when present, scaled only within this term/source.
 provenance=['model']*348
 for series,kind in [(gt,'google'),([[r[0],r[1]] for r in observed],'wordstat')]:
  maximum=max([0.5 if r[1]=='<1' else r[1] for r in series] or [0])
  for d,v in series:
   if d in months and d<'2026-12':
    idx=months.index(d);model[idx]=(0.5 if v=='<1' else v) if kind=='google' else round(v/maximum*100,2) if maximum else 0;provenance[idx]=kind
 google_query='100500' if query=='+100500' else 'о повезло повезло' if query=='о, повезло, повезло' else query
 sources=[{'label':match[0],'url':refs[match[1]]} for match in re.findall(r'\[([^\]]+)\]\[([^\]]+)\]',source) if match[1] in refs]
 assets.append(dict(name=name,query=query,period=period,reason=reason.replace(' Подробнее — в разборе многозначных слов ниже.',''),profile=profile,model=model,provenance=provenance,wordstat=observed,wordstatQuery=wordstat_query,wordstatStatus=raw[query]['status'] if query in raw else 'pending',google=gt,googleQuery=google_query,googleStatus='available' if gt else 'insufficient_data',googleCensored=[r[0] for r in gt if r[1]=='<1'],sources=sources,anchors=[dict(date=f'{y}-{m:02}',strength=a,width=w) for y,m,a,w in anchors],
   wordstatUrl='https://wordstat.yandex.ru/?words='+__import__('urllib.parse',fromlist=['quote']).quote(wordstat_query),
   googleUrl='https://trends.google.com/trends/explore?date=all&geo=RU&q='+__import__('urllib.parse',fromlist=['quote']).quote(google_query)))
payload={'months':months,'assets':assets,'created':datetime.datetime.now(datetime.timezone.utc).isoformat(),'cutoff':'2026-11-06','partialMonths':['2026-11'],'wordstatCount':sum(bool(a['wordstat']) for a in assets),'googleCount':sum(bool(a['google']) for a in assets)}
(ROOT/'data'/'chart-series.json').write_text(json.dumps(payload,ensure_ascii=False,separators=(',',':')))
template=(ROOT/'scripts'/'chart-template.html').read_text()
(ROOT/'word-charts-1998-2026.html').write_text(template.replace('__PAYLOAD__',json.dumps(payload,ensure_ascii=False,separators=(',',':')).replace('</','<\\/')))
print(f'Built {len(assets)} charts; Wordstat: {payload["wordstatCount"]}; Google: {payload["googleCount"]}')

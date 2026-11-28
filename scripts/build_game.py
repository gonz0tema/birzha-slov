#!/usr/bin/env python3
"""Assemble the standalone game from the reviewed catalog, observations and news."""
import json, re, math, statistics, datetime, calendar, base64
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
full_review=json.loads((R/'data/listing-review-180.json').read_text())
assert len(full_review['assets'])==180 and not full_review['pending_candidates'], 'Incomplete full listing review'
full_review={key(row['name']):row for row in full_review['assets']}
assert len(full_review)==180, 'Duplicate full listing review asset'
# Keep the research record and the actual admission calendar in agreement.
audit=json.loads((R/'data/listing-audit-116.json').read_text())['assets']
assert len(audit)==116 and len({key(row['name']) for row in audit})==116, 'Incomplete listing audit'
for row in audit:
 decision=reviewed[key(row['name'])]
 assert all(row[field]==decision[field] for field in ('listed','precision','basis','sources')), ('Audit/calendar mismatch',row['name'])
 assert row['evidence_month']==(row['evidence_date'][:7] if len(row['evidence_date'] or '')>=7 else None)
 assert row['evidence_month'] or row['precision'] in ('year','period','existing-wave'), ('Unproven listing month',row['name'])
def month(d): y,m=map(int,d.split('-')[:2]);return (y-1998)*12+m-1
def google_price(value,j,gt,ws,scale):
 v=max(3,value*scale)
 if j<240:
  target=max(3,ws['2018-01']); predicted=max(3,gt['2018-01']*scale)
  v*=math.exp(math.log(target/predicted)*max(0,1-(239-j)/24))
 else:
  target=max(3,ws['2026-09']);predicted=max(3,gt['2026-09']*scale)
  v*=target/predicted
 return v
assets=[]; seams=[]; early_price_audit=[]
for i,a in enumerate(atlas['assets']):
 k=key(a['name']); ys=re.findall(r'(?:19|20)\d{2}',a['period']); year=int(ys[0]) if ys else 2000
 date=reviewed[k]['listed'] if k in reviewed else listing.get(k,f'{year}-01')
 assert full_review[k]['listed']==date and full_review[k]['basis'] and full_review[k]['sources'], ('Full review/calendar mismatch',a['name'])
 born=month(date); assert 0<=born<=347, (a['name'],date)
 gt={d:(.5 if v=='<1' else v) for d,v in a['google']}; ws={d:float(v) for d,v,_ in a['wordstat']}
 ratios=[ws[d]/v for d,v in gt.items() if d in ws and v>0 and ws[d]>0]
 scale=statistics.median(ratios) if ratios else 100
 # Use measured monthly shapes; align source scale on overlaps. A tapered log
 # correction anchors each handover to the same source's continuation value.
 values=[]
 for j,d in enumerate(atlas['months']):
  if d in ws: v=max(3,ws[d])
  elif d in gt: v=google_price(gt[d],j,gt,ws,scale)
  else: v=0
  values.append(v)
 # Model only unavailable years; anchor it at the adjoining measured month.
 for j in range(72): values[j]=max(3,values[72]*max(.01,a['model'][j])/max(.01,a['model'][72]))
 values[347]=max(3,values[346]*max(.01,a['model'][347])/max(.01,a['model'][346]))
 # Scoped game estimates for reviewed early history, not edits to source observations.
 # Trends zero is not a known price of 3. Use the existing <1 convention (0.5).
 early=reviewed.get(k,{}).get('early_prices')
 if early:
  end=month(early['before']);assert born<end<=347
  assert early['google_zero_index']==.5 and isinstance(early['pre_google_flat'],bool)
  if 'wordstat_zero_price' in early:
   assert math.isfinite(early['wordstat_zero_price']) and early['wordstat_zero_price']>0
  if early['pre_google_flat']:assert born<72<end and gt['2004-01']==0
  estimate_gt=gt.copy()
  # If the estimate reaches Wordstat, calibrate its zero to the same 0.5
  # convention at that boundary. Raw/positive observations keep their old scale.
  if born<240<=end and gt['2018-01']==0:
   assert gt['2017-12']==0
   estimate_gt['2018-01']=.5
  corrections=[]
  for j in range(born,end):
   d=atlas['months'][j];old=values[j]
   if j<72 and early['pre_google_flat']:
    values[j]=google_price(.5,72,estimate_gt,ws,scale);kind='pre-google-flat-model'
   elif d in ws and ws[d]==0 and 'wordstat_zero_price' in early:
    values[j]=early['wordstat_zero_price'];kind='wordstat-zero-estimate'
   elif d not in ws and gt.get(d)==0:
    values[j]=google_price(.5,j,estimate_gt,ws,scale);kind='google-zero-estimate'
   else:continue
   if round(max(3,old),2)==round(max(3,values[j]),2):continue
   corrections.append(dict(month=d,previous=round(max(3,old),2),price=round(max(3,values[j]),2),kind=kind))
  early_price_audit.append(dict(name=a['name'],start=date,before=early['before'],google_index=.5,corrections=corrections))
 assert all(math.isfinite(v) and v>=0 for v in values)
 assets.append(dict(id=i,name=a['name'],cat='Поисковый актив',born=born,listed=date,desc='Интерес к слову меняется вслед за новостями. Подсказки есть в ленте и на графике ниже.',prices=[round(max(3,v),2) for v in values],query=a['query']))
 # Ratios at joins must reflect the adjoining source's own movement, not its scale.
 for j,expected in [(72,max(.01,a['model'][71])/max(.01,a['model'][72])),(240,max(3,gt['2017-12']*scale)/max(3,gt['2018-01']*scale)),(345,max(3,gt['2026-10']*scale)/max(3,gt['2026-09']*scale)),(347,max(.01,a['model'][347])/max(.01,a['model'][346]))]:
  if early and early['pre_google_flat'] and j==72:expected=1
  if early and born<=239<end and gt['2017-12']==0 and j==240:
   expected=max(3,.5*scale)/max(3,estimate_gt['2018-01']*scale)
  # A Wordstat estimate can start at admission itself. The preceding hidden
  # Google point still anchors to the original Wordstat zero (the game floor).
  if early and born==240 and ws['2018-01']==0 and 'wordstat_zero_price' in early and j==240:
   expected*=3/max(3,early['wordstat_zero_price'])
  actual=(values[j-1]/values[j] if j in (72,240) else values[j]/values[j-1]);seams.append(dict(word=a['name'],month=atlas['months'][j],ratio=actual,reference=expected))
# Trading estimates for source zeros and the late-2026 source handover.
# Historical review journals above remain reproducible; this is a separate stage.
trading_audit=[]
for asset,source in zip(assets,atlas['assets']):
 gt={d:(.5 if v=='<1' else v) for d,v in source['google']}
 ws={d:float(v) for d,v,_ in source['wordstat']}
 ratios=[ws[d]/v for d,v in gt.items() if d in ws and v>0 and ws[d]>0]
 scale=statistics.median(ratios) if ratios else 100
 estimate_gt={d:(v if v>0 else .5) for d,v in gt.items()}
 corrections=[]
 def repair(j,value,reason):
  value=round(max(3,value),2);previous=asset['prices'][j]
  if value!=previous:
   asset['prices'][j]=value
   existing=next((c for c in corrections if c['month']==atlas['months'][j]),None)
   if existing:existing.update(price=value,kind=reason)
   else:corrections.append(dict(month=atlas['months'][j],previous=previous,price=value,kind=reason))
 for j in range(max(72,asset['born']),240):
  d=atlas['months'][j]
  if gt[d]==0:
   # Already reviewed early estimates are retained verbatim.
   rule=reviewed.get(key(asset['name']),{}).get('early_prices')
   if rule and j<month(rule['before']):continue
   repair(j,google_price(.5,j,estimate_gt,ws,scale),'google-zero-estimate')
 # Recalibrate positive Google observations too when the handover index
 # is unmeasured; the measured shape remains intact, only source scale changes.
 if gt['2018-01']==0:
  for j in range(max(72,asset['born']),240):
   d=atlas['months'][j]
   if gt[d]>0:repair(j,google_price(gt[d],j,estimate_gt,ws,scale),'google-zero-handover-scale')
 if asset['born']<72 and gt['2004-01']==0:
  rule=reviewed.get(key(asset['name']),{}).get('early_prices')
  if not (rule and rule['pre_google_flat']):
   anchor=asset['prices'][72]
   # Model[72] is the missing Google observation, not a modeled baseline.
   # Keep the reconstructed monthly shape and join its last month to the
   # estimated January price; a constant anchor erases six years of trading.
   baseline=max(.01,source['model'][71])
   for j in range(asset['born'],72):
    repair(j,anchor*max(.01,source['model'][j])/baseline,'pre-google-model-reanchored')
 # A zero denominator cannot define a source conversion ratio. Treat the
 # unmeasured index as 0.5 on BOTH sides, consistent with the <1 convention.
 if gt['2026-09']==0:
  for j in (345,346):
   repair(j,max(3,ws['2026-09'])*estimate_gt[atlas['months'][j]]/.5,'late-source-zero-anchor')
  repair(347,asset['prices'][346]*max(.01,source['model'][347])/max(.01,source['model'][346]),'december-from-repaired-anchor')
 # December is outside the observations: carry the last price forward rather
 # than amplifying ratios of arbitrary reconstruction indices.
 repair(347,asset['prices'][346],'december-last-observation')
 if corrections:trading_audit.append(dict(name=asset['name'],corrections=corrections))
(R/'data/trading-price-audit.json').write_text(json.dumps(trading_audit,ensure_ascii=False,indent=2)+'\n')
# Reviewed estimates are a separate, reversible layer over earlier audits.
from price_history import revise_prices
from refined_history import load_refinements
price_rules=json.loads((R/'data/price-history-rules.json').read_text())
price_rules['spike_review']=json.loads((R/'data/google-spike-review.json').read_text())['points']
refinements,refined_audit=load_refinements(R,atlas)
tech_refinements,tech_audit=load_refinements(R,atlas,'data/early-tech-rules.json','data/early-tech-sources/manifest.json')
refinements.update(tech_refinements)
games_refinements,games_audit=load_refinements(R,atlas,'data/early-games-rules.json','data/early-games-sources/manifest.json')
refinements.update(games_refinements)
history_review=json.loads((R/'data/history-complete-rules.json').read_text())
price_audit,projections=revise_prices(assets,atlas,reviewed,price_rules,refinements,
                                   {r['name']:r for r in history_review['assets']})
(R/'data/history-23-audit.json').write_text(json.dumps(refined_audit,ensure_ascii=False,indent=2)+'\n')
(R/'data/early-tech-audit.json').write_text(json.dumps(tech_audit,ensure_ascii=False,indent=2)+'\n')
(R/'data/early-games-audit.json').write_text(json.dumps(games_audit,ensure_ascii=False,indent=2)+'\n')
(R/'data/price-history-audit.json').write_text(json.dumps(price_audit,ensure_ascii=False,indent=2)+'\n')
(R/'data/price-projections.json').write_text(json.dumps(projections,ensure_ascii=False,indent=2)+'\n')
# Retain the historical handover ratios and expose the actual trading ratios.
for seam in seams:
 asset=next(a for a in assets if a['name']==seam['word']);j=month(seam['month'])
 seam['trading_ratio']=asset['prices'][j-1]/asset['prices'][j] if j in (72,240) else asset['prices'][j]/asset['prices'][j-1]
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
 bold_title=title.startswith('**') and title.endswith('**')
 card=dict(uid=uid,title=title[2:-2] if bold_title else title,text=body.strip(),date=date,m=at,ids=ids,fiction=fiction,major=bool(ids))
 if bold_title: card['titleBold']=True
 cards.append(card)
assert len(cards)==len({card['uid'] for card in cards})==209,len(cards)
# 1998 background opens the feed; its authored month is an allowed placement window.
for c in cards:
 if c['fiction'] and not c['ids'] and c['date']=='1998-01': c['m']=0
reviews=json.loads((R/'data/year-reviews.json').read_text())
assert [r['year'] for r in reviews]==list(range(1998,2027)), 'One review per playable year'
news_by_id={c['uid']:c for c in cards}
for review in reviews:
 assert review['lead'].strip() and review['sources'] and all(source['url'].startswith('https://') for source in review['sources'])
 assert review['text'] and review['intro'].strip() and 1<=len(review['news'])<=3
 assert all(uid in news_by_id and news_by_id[uid]['date'].startswith(str(review['year'])) for uid in review['news'])
# Keep source IDs stable for saved games and already published share cards.
# Retired quotes have no names/UI and only settle positions in older saves.
retirements=json.loads((R/'data/game-retirements.json').read_text())
retired_names={r['name'] for r in retirements}
retired_events={lookup[key(r['name'])]:r['legacyPriceEvent'] for r in retirements if 'legacyPriceEvent' in r}
assert retired_names <= {a['name'] for a in assets}
retired_prices={a['id']:a['prices'] for a in assets if a['name'] in retired_names}
assets=[a for a in assets if a['name'] not in retired_names]
cards=[c for c in cards if not retired_prices.keys() & set(c['ids'])]
assert all(uid in {c['uid'] for c in cards} for review in reviews for uid in review['news'])
extra_words=json.loads((R/'data/extra-market-words.json').read_text())
for word in extra_words:
 born=month(word['listed'])
 assert word['listed'] in atlas['months'] and len(word['prices'])==348-born, word['name']
 assert all(math.isfinite(p) and p>=3 for p in word['prices']), word['name']
 assert bool(word.get('achievement'))==word['searchOnly'], word['name']
 assets.append(dict(id=word['id'],name=word['name'],query=word['name'].lower(),cat='Поисковый актив',
                    desc='График показывает, как менялся интерес к слову.',listed=word['listed'],born=born,
                    prices=[0]*born+word['prices'],searchOnly=word['searchOnly']))
 if word['searchOnly']:
  assets[-1]['achievement']=word['achievement']
assert len({a['id'] for a in assets} | retired_prices.keys())==len(assets)+len(retired_prices)
assert len({key(a['name']) for a in assets})==len(assets)
# The original names are keys in the historical audits and observation sources.
display_names={
 'Гарольд, скрывающий боль':'Гарольд скрывающий боль',
 'ЖЖ (Живой журнал)':'ЖЖ',
 'Милан — Кортина':'Милан Кортина',
 'О, повезло, повезло':'О повезло повезло',
 'Чемпионат мира по футболу (ЧМ)':'ЧМ',
 'Это фиаско, братан':'Это фиаско братан',
}
assert display_names.keys() <= {a['name'] for a in assets}
names_by_id={a['id']:display_names[a['name']] for a in assets if a['name'] in display_names}
payload=dict(assets=assets,retiredPrices=retired_prices,retiredPriceEvents=retired_events,news=cards,reviews=reviews,displayNames=names_by_id)
(R/'data/game-data.json').write_text(json.dumps(payload,ensure_ascii=False,indent=2))
precision={key(a['name']):'approved-game-month' for a in extra_words}
precision.update({k:row['precision'] for k,row in reviewed.items()})
(R/'data/game-listings.json').write_text(json.dumps([dict(name=a['name'],listed=a['listed'],precision=precision.get(key(a['name']),'legacy-month' if key(a['name']) in listing else 'year')) for a in assets],ensure_ascii=False,indent=2))
(R/'data/game-seams.json').write_text(json.dumps(seams,ensure_ascii=False,indent=2))
(R/'data/early-price-audit.json').write_text(json.dumps(early_price_audit,ensure_ascii=False,indent=2)+'\n')
template=(R/'scripts/game-template.html').read_text()
template=template.replace('__GAME_CREDITS__',
    '<span class="game-credits"><span>(с) <a href="https://roschupka.ru/" target="_blank" rel="noopener">Артем Рощупка</a>, 2026</span>'
    '<a class="github-link" href="https://github.com/gonz0tema/slovo" target="_blank" rel="noopener" '
    'aria-label="Закрытый репозиторий игры на GitHub" title="Закрытый репозиторий игры на GitHub">'
    '<svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><use href="#github-mark"/></svg></a></span>')
template=template.replace('__PUBLIC_WORD_COUNT__',str(sum(not a.get('searchOnly') for a in assets)))
css=(R/'scripts/game.css').read_text()
script=(R/'scripts/game.js').read_text()
assert template.count('__GAME_CSS__')==1, 'Expected one game stylesheet placeholder'
assert template.count('__GAME_JS__')==1, 'Expected one game script placeholder'
assert css.count('__YEAR_REVIEW_CSS__')==1, 'Expected one annual review stylesheet placeholder'
review_css=(R/'scripts/year-review.css').read_text()
css=css.replace('__YEAR_REVIEW_CSS__',review_css)
gallery=(R/'scripts/year-reviews-template.html').read_text()
gallery=gallery.replace('__REVIEW_FONTS__','\n'.join(re.findall(r'@font-face\{font-family:"Yandex Sans Text";.*?\}',css)))
gallery=gallery.replace('__YEAR_REVIEW_CSS__',review_css).replace('__YEAR_REVIEWS__',json.dumps(reviews,ensure_ascii=False,separators=(',',':')).replace('</','<\\/'))
(R/'year-reviews.html').write_text(gallery)
assert script.count('__GAME_DATA__')==1, 'Expected exactly one game data placeholder'
# Keep annual artwork inside the standalone HTML; JSON data stays text-only.
for review in reviews:
 image=(R/'assets/year-review/webp'/f"{review['year']}.webp").read_bytes()
 assert image[:4]==b'RIFF' and image[8:12]==b'WEBP', 'Expected annual WebP artwork'
 review['image']='data:image/webp;base64,'+base64.b64encode(image).decode('ascii')
embedded=json.dumps(payload,ensure_ascii=False,separators=(',',':')).replace('</','<\\/')
s=template.replace('__GAME_CSS__',css).replace('__GAME_JS__',script.replace('__GAME_DATA__',embedded))
(R/'slovo.html').write_text(s)
print('Built game:',len(assets),'assets,',len(cards),'news;',sum(a['born']==0 for a in assets),'listed at start')

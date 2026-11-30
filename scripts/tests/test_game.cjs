const fs=require('fs'),vm=require('vm'),assert=require('assert');
const path=require('path');const root=path.resolve(__dirname,'../..');
const crypto=require('crypto');
const sha256=value=>crypto.createHash('sha256').update(value).digest('hex');
const fullReview=JSON.parse(fs.readFileSync(path.join(root,'data/listing-review-180.json'),'utf8'));
const listingDecisions=JSON.parse(fs.readFileSync(path.join(root,'data/game-listing-overrides.json'),'utf8'));
const fullEarlyListings=Object.fromEntries(fullReview.assets.filter(a=>a.listed!==a.previous_listed).map(a=>[a.name,a.listed]));
const html=fs.readFileSync(path.join(root,'slovo.html'),'utf8');
const editorEnabled=/INTRO_COPY_EDITOR=true/.test(html);
assert.equal(/INTRO_COPY_EDITOR=true/.test(fs.readFileSync(path.join(root,'scripts/game.js'),'utf8')),editorEnabled,'source and build editor flags match');
if(process.argv.includes('--release'))assert.equal(editorEnabled,false,'release must disable text editor');
const audit=JSON.parse(fs.readFileSync(path.join(root,'data/listing-audit-116.json'),'utf8')).assets;
const retirements=JSON.parse(fs.readFileSync(path.join(root,'data/game-retirements.json'),'utf8'));
const retiredNames=new Set(retirements.map(a=>a.name));
const calendar=JSON.parse(fs.readFileSync(path.join(root,'data/game-listings.json'),'utf8'));
assert.equal(audit.length,116);assert.equal(new Set(audit.map(a=>a.name)).size,116);
for(const a of audit){
 if(retiredNames.has(a.name))continue;
 const listing=calendar.find(b=>b.name===a.name);assert(listing,a.name);
 assert.equal(listing.listed,a.listed,a.name);assert.equal(listing.precision,a.precision,a.name);
 assert(a.sources.length&&a.sources.every(s=>s.startsWith('https://')),a.name+' sources');
 if(a.review_status==='month-unresolved')assert.equal(a.evidence_month,null,a.name+' unknown month');
}
assert.equal(audit.filter(a=>a.review_status==='month-unresolved').length,19);
assert.equal(audit.find(a=>a.name==='Бурмалда').evidence_period,'весна 2026; рейтинг за январь–июль');
console.log('PASS: 116 audit records agree with calendar; 19 unresolved months remain explicitly unknown.');
const seams=JSON.parse(fs.readFileSync(path.join(root,'data/game-seams.json'),'utf8'));assert.equal(seams.length,720);for(const join of seams)assert(Math.abs(join.ratio-join.reference)<1e-6,join.word+' '+join.month);
const earlyPrices=JSON.parse(fs.readFileSync(path.join(root,'data/early-price-audit.json'),'utf8'));
const sourceSeries=JSON.parse(fs.readFileSync(path.join(root,'data/chart-series.json'),'utf8'));
const currentData=JSON.parse(fs.readFileSync(path.join(root,'data/game-data.json'),'utf8'));
// Retired quotes remain checkable against the immutable source/audit history.
const builtAssets=currentData.assets.concat(Object.entries(currentData.retiredPrices).map(([id,prices])=>{
 const source=sourceSeries.assets[+id],listed=fullReview.assets[+id].listed;
 return {id:+id,name:source.name,listed,prices};
})).sort((a,b)=>a.id-b.id);
// Reverse the new explicit price model before checking earlier review journals.
const priceHistoryAudit=JSON.parse(fs.readFileSync(path.join(root,'data/price-history-audit.json'),'utf8'));
assert.equal(priceHistoryAudit.length,180);
for(const entry of priceHistoryAudit){const a=builtAssets.find(a=>a.name===entry.name);for(const p of entry.corrections){
 const m=(Number(p.month.slice(0,4))-1998)*12+Number(p.month.slice(5,7))-1;
 assert.equal(a.prices[m],p.price,'price-history correction matches build');
 assert(Number.isFinite(p.price)&&p.price>=3);a.prices[m]=p.previous;
}}
// Reconstruct the historical listing-review snapshot from the new, explicit
// trading audit. The old invariants still validate the complete prior review.
const tradingAudit=JSON.parse(fs.readFileSync(path.join(root,'data/trading-price-audit.json'),'utf8'));
for(const entry of tradingAudit){const a=builtAssets.find(a=>a.name===entry.name);for(const point of entry.corrections){
 const m=(Number(point.month.slice(0,4))-1998)*12+Number(point.month.slice(5,7))-1;
 assert.equal(a.prices[m],point.price,'new trading correction matches build');
 assert(Number.isFinite(point.price)&&point.price>=3);
 a.prices[m]=point.previous;
}}

assert.deepEqual(earlyPrices.map(a=>a.name).sort(),listingDecisions.filter(a=>a.early_prices).map(a=>a.name).sort());
assert.equal(fullReview.assets.length,180);assert.equal(new Set(fullReview.assets.map(a=>a.name)).size,180);
assert.equal(Object.keys(fullEarlyListings).length,61);assert.deepEqual(fullReview.pending_candidates,[]);
assert.equal(sha256(fs.readFileSync(path.join(root,'data/chart-series.json'))),fullReview.source_series_sha256,'raw observations unchanged');
const builtData=JSON.parse(fs.readFileSync(path.join(root,'data/game-data.json'),'utf8'));
const archivedNews=JSON.parse(fs.readFileSync(path.join(root,'reports/history-complete-2026-11-12/before-game-data.json'),'utf8')).news;
assert.equal(sha256(JSON.stringify(archivedNews)),fullReview.news_sha256);
const approvedNewsCopy=require('./approved-copy-2026-11-27.json').news;
const expectedNews=archivedNews.filter(n=>n.uid!=='N073').map(n=>({...n,...approvedNewsCopy[n.uid]}));
assert.deepEqual(builtData.news,expectedNews,'only retired news and approved copy differ');
const monthIndex=s=>(Number(s.slice(0,4))-1998)*12+Number(s.slice(5,7))-1;
for(const row of fullReview.assets){
 const a=builtAssets[row.id];assert.equal(a.name,row.name);assert.equal(a.listed,row.listed);
 assert(row.basis&&row.sources.length);assert(['moved-to-early-context','already-early-context','context-origin','at-game-start'].includes(row.review_status));
 assert(row.listed<=row.previous_listed,'no later admission: '+row.name);
 const start=row.early_prices?monthIndex(row.listed):0,end=row.early_prices?monthIndex(row.early_prices.before):0;
 const unaffected=a.prices.map((p,i)=>i>=start&&i<end?null:i+':'+p.toFixed(2)).filter(p=>p!==null).join('\n');
 assert.equal(sha256(unaffected),row.unchanged_price_sha256,row.name+' prices outside reviewed interval unchanged');
 // Restore only this review's logged corrections; this must reproduce the
 // entire pre-review curve, catching any unlogged edits inside the window too.
 const restored=a.prices.slice();
 if(row.early_prices){
  const entry=earlyPrices.find(e=>e.name===row.name);
  for(const p of entry.corrections)restored[monthIndex(p.month)]=p.previous;
 }
 assert.equal(sha256(restored.map((p,i)=>i+':'+p.toFixed(2)).join('\n')),row.baseline_price_sha256,row.name+' every price edit logged');
}
for(const entry of earlyPrices){
 const rule=listingDecisions.find(a=>a.name===entry.name).early_prices;
 const asset=builtAssets.find(a=>a.name===entry.name),source=sourceSeries.assets.find(a=>a.name===entry.name),google=new Map(source.google),wordstat=new Map(source.wordstat.map(a=>[a[0],a[1]]));
 for(const point of entry.corrections){
  assert(point.month>=entry.start&&point.month<entry.before,entry.name+' bounded early correction');
  if(point.kind==='wordstat-zero-estimate'){
   assert.strictEqual(wordstat.get(point.month),0);assert.equal(point.previous,3);assert.equal(point.price,Math.max(3,rule.wordstat_zero_price));
  }else{
   assert(!wordstat.has(point.month),'Wordstat cannot be changed by Google/model estimates');
   if(point.kind==='google-zero-estimate')assert.strictEqual(google.get(point.month),0,'positive and <1 observations must not be changed');
   else {assert.equal(point.kind,'pre-google-flat-model');assert(rule.pre_google_flat);assert(point.month<'2004-01');}
  }
  assert.notEqual(point.previous,point.price,'audit lists actual price changes');
  assert(point.price>3);assert.equal(asset.prices[sourceSeries.months.indexOf(point.month)],point.price);
 }
}
assert.equal(earlyPrices.find(a=>a.name==='Литл Биг').corrections.length,1);
assert.equal(earlyPrices.find(a=>a.name==='Нинтендо Свитч').corrections.length,2);
for(const name of ['Аршавин','Акинфеев','Дима Билан','Сергей Лазарев','Виндоус ХП','Ворлд оф Варкрафт']){
 const prices=builtAssets.find(a=>a.name===name).prices;
 assert.equal(prices[71],prices[72],name+' no reconstructed/Google cliff in January 2004');
}
const personCorrections={'Акинфеев':58,'Дзюба':45,'Дима Билан':33,'Сергей Лазарев':39,'Джамала':17,'Бурановские бабушки':15};
for(const [name,count] of Object.entries(personCorrections))assert.equal(earlyPrices.find(a=>a.name===name).corrections.length,count,name);
const techCorrections={'Виндоус ХП':158,'Плейстейшен 3':58,'ГТА 4':22,'Ворлд оф Варкрафт':107,'Фортнайт':64};
for(const [name,count] of Object.entries(techCorrections)){
 const entry=earlyPrices.find(a=>a.name===name),asset=builtAssets.find(a=>a.name===name);
 assert.equal(entry.corrections.length,count,name);
 const end=sourceSeries.months.indexOf(entry.before);
 assert(asset.prices.slice(asset.born,end).every(p=>p>3),name+' no technical floor in reviewed early history');
}
for(const name of ['Плейстейшен 3','Ворлд оф Варкрафт']){
 const entry=earlyPrices.find(a=>a.name===name),google=new Map(sourceSeries.assets.find(a=>a.name===name).google);
 assert(!sourceSeries.months.filter(m=>m>=entry.before&&m<'2018-01').some(m=>google.get(m)===0),name+' no zero cliff after reviewed window');
}
assert.equal(earlyPrices.find(a=>a.name==='Виндоус ХП').before,'2018-01','XP correction stops before Wordstat');
const xpPrices=builtAssets.find(a=>a.name==='Виндоус ХП').prices;
assert.equal(xpPrices[239],xpPrices[240],'estimated XP zero joins first Wordstat observation without a scale cliff');
const euroPrices=builtAssets.find(a=>a.name==='Евро-2020').prices;
assert.equal(earlyPrices.find(a=>a.name==='Евро-2020').corrections.length,68);
assert.equal(euroPrices[239],euroPrices[240],'Euro estimated zero joins first Wordstat observation without a cliff');
const milanEstimate=earlyPrices.find(a=>a.name==='Милан — Кортина');
assert.equal(milanEstimate.corrections.length,24);assert(milanEstimate.corrections.every(p=>p.kind==='wordstat-zero-estimate'));
const milanPositive=sourceSeries.assets.find(a=>a.name==='Милан — Кортина').wordstat.filter(([m,v])=>m>=milanEstimate.start&&m<milanEstimate.before&&v>0);
assert.equal(Math.min(...milanPositive.map(p=>p[1]))/2,7.5,'Milan game floor is half smallest positive early observation');
assert.equal(builtAssets.find(a=>a.name==='Милан — Кортина').prices[sourceSeries.months.indexOf('2019-06')],113,'host election observation preserved');
const dimplEstimate=earlyPrices.find(a=>a.name==='Симпл-димпл'),dimplAsset=builtAssets.find(a=>a.name==='Симпл-димпл');
assert.equal(dimplEstimate.corrections.length,32);assert(dimplEstimate.corrections.every(p=>p.kind==='wordstat-zero-estimate'&&p.month>='2018-02'&&p.month<'2020-10'));
const dimplPositive=sourceSeries.assets.find(a=>a.name==='Симпл-димпл').wordstat.filter(([m,v])=>m>=dimplEstimate.start&&m<dimplEstimate.before&&v>0);
assert.equal(Math.min(...dimplPositive.map(p=>p[1]))/2,7.5,'Dimpl game floor is half smallest positive early observation');
for(const [m,v] of dimplPositive)assert.equal(dimplAsset.prices[sourceSeries.months.indexOf(m)],v,'Dimpl positive Wordstat month preserved');
assert(!earlyPrices.some(a=>a.name==='Поп-ит'),'Pop It needs no estimated price changes');
// Preserve every positive Wordstat point, including newly opened intervals.
for(const source of sourceSeries.assets){
 const a=builtAssets.find(a=>a.name===source.name);
 for(const [m,v] of source.wordstat)if(v>0)assert.equal(a.prices[monthIndex(m)],Math.max(3,v),a.name+' positive Wordstat '+m);
}
for(const row of listingDecisions.filter(a=>a.early_prices?.pre_google_flat)){
 const prices=builtAssets.find(a=>a.name===row.name).prices;
 assert.equal(prices[71],prices[72],row.name+' continuous reconstructed/Google boundary');
}
const pikmiPrices=builtAssets.find(a=>a.name==='Пикми').prices;
assert.equal(pikmiPrices[239],pikmiPrices[240],'Pikmi zero estimate joins positive Wordstat without a scale cliff');
const chillEstimate=earlyPrices.find(a=>a.name==='Чилл гай');
assert.equal(chillEstimate.corrections.length,0,'estimate 2.5 stays under game floor 3, rather than inventing demand above first positive 5');
assert.equal(builtAssets.find(a=>a.name==='Чилл гай').prices[monthIndex('2024-09')],5,'first positive Chill Guy observation retained');
console.log('PASS: full 180-word review, 61 earlier dates, archived news hash and current approved copy, bounded price changes and positive Wordstat observations, reconstructed/source joins.');
const code=html.split('<script>')[1].split('</script>')[0];
const {createGameSandbox}=require('./game-sandbox.cjs');
const {sandbox,storage,element}=createGameSandbox({assert,fullEarlyListings});
vm.createContext(sandbox);vm.runInContext(code,sandbox);
vm.runInContext(`
$('startyear').value='2020';$('startyear').oninput();assert.equal(chosenStartYear(),2020);assert.equal($('startyearvalue').textContent,2020);assert.equal($('startnote').textContent,GAME_DATA.reviews.find(r=>r.year===2020).intro);assert.equal($('start').textContent,'Начать с 2020 года →');assert.equal($('playtime').textContent,'Игра займет 1 час 24 минуты на скорости x1');$('startyear').value='1998';$('startyear').oninput();
assert.equal($('playtime').textContent,'Игра займет 5 часов 48 минут на скорости x1');
if(INTRO_COPY_EDITOR){introCopy['start-note']='Сейчас 1998 год. Моя подпись.';introCopy.start='Начать с 1998года→';$('startyear').value='2026';updateStartYear();assert.equal($('startnote').textContent,GAME_DATA.reviews.find(r=>r.year===2026).intro);assert.equal($('start').textContent,'Начать с 2026 года →');assert.equal($('playtime').textContent,'Игра займет 12 минут на скорости x1');delete introCopy['start-note'];delete introCopy.start;$('startyear').value='1998';updateStartYear()}
for(let y=1998;y<=2026;y++){$('startyear').value=String(y);updateStartYear();assert.equal($('startnote').textContent,GAME_DATA.reviews.find(r=>r.year===y).intro);assert(!$('startnote').textContent.includes('Сейчас '));assert(!$('playtime').textContent.includes('без пауз'))}
assert.equal(new Set(GAME_DATA.reviews.map(r=>r.intro)).size,29);
assert.equal(($('startnotesizer').innerHTML.match(/<p>/g)||[]).length,29);if(INTRO_COPY_EDITOR){introCopy['start-note-2000']='<img src=x> & длинная заметка';renderStartNoteSizer();assert($('startnotesizer').innerHTML.includes('&lt;img src=x&gt; &amp; длинная заметка'));assert(!$('startnotesizer').innerHTML.includes('<img'));delete introCopy['start-note-2000'];renderStartNoteSizer()}
if(INTRO_COPY_EDITOR){introCopy['start-note-1998']='Мой текст для первого года.';$('startyear').value='1998';updateStartYear();assert.equal($('startnote').textContent,'Мой текст для первого года.');$('startyear').value='2001';updateStartYear();assert.equal($('startnote').textContent,GAME_DATA.reviews.find(r=>r.year===2001).intro);delete introCopy['start-note-1998']}$('startyear').value='1998';updateStartYear();
assert.equal(assets.length,183);assert.equal(events.length,209);
assert.equal(assets.filter(a=>a.born===0).length,15);
assert(events.filter(e=>!e.ids.length).length===38);
assert(!events.some(e=>e.title.includes('Новая волна интереса:')));
for(const a of assets){assert.equal(a.prices.length,348);assert(a.prices.slice(a.born).every(p=>Number.isFinite(p)&&p>=3));}
const future=assets.find(a=>a.name==='Чатгпт');pick(future.id);assert.equal(selected,0);assert.equal(price(future.id),0);
const fraction=Math.min(.5,Math.floor(g.cash/price(0)*1000)/1000);assert(fraction>=.001);$('qty').value=String(fraction);const cash=g.cash;trade(false);assert.equal(g.hold[0].n,fraction);trade(true);assert(Math.abs(g.cash-cash)<1e-6);assert(!g.hold[0]);
$('qty').value='0';trade(false);assert.equal(g.cash,cash);
assert(!$('feed').innerHTML.includes('chips'));assert(!$('assetmeta').textContent.includes('2024'));
for(let i=0;i<TOTAL;i++){advance();if(g.pendingEpoch)resolveEpoch(false);assert(Number.isFinite(worth()));assert(g.cash>=0);}
assert(g.done);assert.equal(g.m,348);assert.equal(assets.filter(a=>a.born<=g.m).length,183);assert(events.every(e=>e.m<=g.m));
const finalCash=g.cash;trade(false);assert.equal(g.cash,finalCash);assert.equal(read(KEY,null),null);assert.equal(read(RK,[]).length,1);
reset();assert.equal(g.m,0);assert.equal(g.cash,INITIAL);assert.equal(Object.keys(g.hold).length,0);
// Exercise the actual animation loop with a simulated clock, without real waits.
let clock=0;const frames=n=>{for(let i=0;i<n;i++){clock+=250;loop(clock)}};
speed=1;frames(239);assert.equal(g.m,0);frames(1);assert.equal(g.m,1);
setRunning(false);frames(240);assert.equal(g.m,1);
setRunning(true);clock=0;speed=4;frames(59);assert.equal(g.m,1);frames(1);assert.equal(g.m,2);
setGameSpeed(.25);assert.equal(speed,4);
setGameSpeed(16);frames(14);assert.equal(g.m,2);frames(1);assert.equal(g.m,3);
document.hidden=true;frames(240);assert.equal(g.m,3);document.hidden=false;
speed=1;reset();
// Every selected year starts with its own capital and only already-listed words.
for(let y=1998;y<=2026;y++){reset(y);assert.equal(g.m,(y-1998)*12);assert.equal(g.startM,g.m);assert.equal(g.equity.length,1);assert.equal(g.cash,INITIAL);assert(assetById[selected].born<=g.m);assert.equal(g.pendingEpoch,null);$('qty').value='.5';trade(false);assert.equal(g.equity.length,1);trade(true);assert.equal(g.equity.length,1);}
reset(2000);g.m=35;g.equity=Array(12).fill(INITIAL);$('qty').value='.5';trade(false);const kept=g.hold[0].n;advance();assert.equal(g.m,36);assert.equal(g.pendingEpoch,36);assert(!running);assert.equal(read(KEY,null).pendingEpoch,36);const stoppedMonth=g.m;advance();assert.equal(g.m,stoppedMonth);setRunning(true);assert(!running);resolveEpoch(false);assert.equal(g.hold[0].n,kept);assert(running);assert.equal(g.pendingEpoch,null);const keptCash=g.cash;resolveEpoch(true);assert.equal(g.cash,keptCash);
reset(2004);g.m=83;g.equity=Array(12).fill(INITIAL);$('qty').value='.5';trade(false);pick(1);$('qty').value='.25';trade(false);advance();assert.equal(g.pendingEpoch,84);const beforeCashout=worth(),soldCount=g.trades.length;resolveEpoch(true);assert.equal(Object.keys(g.hold).length,0);assert(Math.abs(g.cash-beforeCashout)<1e-6);assert.equal(g.trades.length,soldCount+2);assert(g.trades.slice(-2).every(t=>t.sell&&t.epoch));assert.equal(g.equity.length,13);assert.equal(g.equity.at(-1),g.cash);assert(g.done);assert(!running);assert.equal(g.endReason,'cashout');assert.equal(g.pendingEpoch,null);const fixedTotal=worth(),fixedMonth=g.m,fixedTrades=g.trades.length,fixedRecords=read(RK,[]).length;advance();setRunning(true);resolveEpoch(true);trade(false);assert(!running);assert.equal(g.m,fixedMonth);assert.equal(worth(),fixedTotal);assert.equal(g.trades.length,fixedTrades);assert.equal(read(RK,[]).length,fixedRecords);assert.equal(read(KEY,null),null);assert($('resultbody').innerHTML.includes('2005 / РЕЗУЛЬТАТ ЗАФИКСИРОВАН'));assert(!$('resultbody').innerHTML.includes('1 ЯНВАРЯ 2027'));assert(read(RK,[]).some(r=>r.seed===g.seed&&r.endYear===2005&&r.endReason==='cashout'));
reset(2000);g.m=35;g.equity=Array(12).fill(INITIAL);advance();assert(!$('epochcashout').disabled);resolveEpoch(true);assert(g.done);assert.equal(g.cash,INITIAL);assert.equal(g.trades.length,0);
reset(2025);for(let i=0;i<24;i++){advance();if(g.pendingEpoch)resolveEpoch(false)}assert(g.done);assert.equal(g.equity.length,25);assert.equal(read(RK,[])[0].startYear!==undefined,true);
reset();
console.log('PASS: 29 start years; epoch pause, holding, multi-position liquidation and early finish, empty-portfolio exit, duplicate action guard, equity offsets and shorter game finish.');
console.log('PASS: 60 seconds per month; pause, hidden tab and speeds x1, x4, x16; removed x0.25 rejected.');
console.log('PASS: 720 historical source handovers; 183 active assets, 209 news, 15 initially tradeable, locked assets, fractional trades, all 348 ticks, final score, records, saves and restart.');
`,sandbox);
vm.runInNewContext(code+`
const plurals=new Intl.PluralRules('ru');
const yearForms={one:'год',few:'года',many:'лет'},monthForms={one:'месяц',few:'месяца',many:'месяцев'};
for(let left=1;left<=TOTAL;left++){
 const years=Math.floor(left/12),months=left%12;
 const expected=[years&&years+' '+yearForms[plurals.select(years)],months&&months+' '+monthForms[plurals.select(months)]].filter(Boolean).join(' ');
 assert.equal(formatRemainingMonths(left),expected);
}
reset(2012);
assert.equal($('remaining').textContent,'15 лет');
assert.equal($('mobileportfolioinfo').textContent,'До финала: 15 лет');
g.m++;render();
assert.equal($('remaining').textContent,'14 лет 11 месяцев');
assert.equal($('mobileportfolioinfo').textContent,'До финала: 14 лет 11 месяцев');
g.m=TOTAL-1;render();assert.equal($('remaining').textContent,'1 месяц');
g.m=TOTAL;g.done=true;render();
assert.equal($('remaining').textContent,'Партия завершена');
assert.equal($('mobileportfolioinfo').textContent,'Партия завершена');
console.log('PASS: Russian countdown forms for all 348 months and the finished state on both layouts.');
`,createGameSandbox({assert}).sandbox);

// Re-open a saved game while an epoch choice is pending.
vm.runInContext("reset(2000);g.m=35;g.equity=Array(12).fill(INITIAL);advance();assert.equal(g.pendingEpoch,36);",sandbox);
vm.runInNewContext(code+`\nassert.equal(g.startM,24);assert.equal(g.pendingEpoch,36);$('continue').onclick();assert($('epoch').open);assert(!running);resolveEpoch(false);assert.equal(g.pendingEpoch,null);assert(running);console.log('PASS: pending epoch choice survives reload.');`,{...sandbox});
// Old v2 saves have no selected start year; preserve them as 1998 games.
const oldSave=JSON.parse(storage.get('slovo-game-v2'));delete oldSave.startM;delete oldSave.pendingEpoch;storage.set('slovo-game-v2',JSON.stringify(oldSave));
vm.runInNewContext(code+`\nassert.equal(g.startM,0);assert.equal(g.pendingEpoch,null);console.log('PASS: existing saves without start year remain compatible.');`,{...sandbox});

// Finished games are removed from resumable saves, while records survive restart/reload.
for(const ending of ['cashout','calendar','hardcore']){
 vm.runInContext(`{
 reset(${ending==='cashout'?2000:2026},${ending==='hardcore'});
 g.m=${ending==='cashout'?35:347};g.equity=Array(g.m-g.startM+1).fill(INITIAL);
 advance();${ending==='cashout'?'resolveEpoch(true);':''}
 assert(g.done);assert.equal(read(KEY,null),null);
 assert(!$('resultbody').innerHTML.includes('Посмотреть рынок'));
 const recordsBefore=JSON.stringify(read(RK,[]));
 $('again').onclick();assert($('intro').open);assert(!$('result').open);
 assert($('continue').classList.contains('hide'));assert($('continuesummary').hidden);
 assert(!$('startpicker').classList.contains('hide'));
 assert.equal(JSON.stringify(read(RK,[])),recordsBefore);
 }`,sandbox);
 const recordsBefore=storage.get('slovo-records-v2');
 vm.runInNewContext(code+`\nassert(!g.done);assert.equal(g.m,0);assert($('continue').classList.contains('hide'));assert($('continuesummary').hidden);`,{...sandbox});
 assert.equal(storage.get('slovo-records-v2'),recordsBefore);
}
// Legacy completed saves are discarded without changing the separate record list.
vm.runInContext("reset(2000);g.m=35;g.equity=Array(12).fill(INITIAL);advance();resolveEpoch(true);localStorage.setItem(KEY,JSON.stringify(g));",sandbox);
const legacyRecords=storage.get('slovo-records-v2');
vm.runInNewContext(code+`\nassert.equal(read(KEY,null),null);assert($('continue').classList.contains('hide'));assert($('continuesummary').hidden);$('startyear').value='2020';$('skiptraining').checked=true;$('start').onclick();assert.equal(g.startM,264);assert(!g.done);assert(!$('confirm').open);openStartPicker();assert(!$('continue').classList.contains('hide'));assert(!$('continuesummary').hidden);`,{...sandbox});
assert.equal(storage.get('slovo-records-v2'),legacyRecords);
console.log('PASS: cashout, calendar and hardcore endings clear resumable saves; new story/reload preserve records; legacy finished saves do not show Continue; unfinished games still resume.');

// Onboarding pauses the game, blocks trades, supports back/close, and resumes.
const tourSandbox={...sandbox};
vm.runInNewContext(code+`
$('skiptraining').checked=false;$('startyear').value='2020';launchNewGame();assert(tourActive);assert.equal(tourIndex,0);assert(!running);assert(g.tutorialPending);assert($('tutorial').open);const tourMonth=g.m,tourCash=g.cash;advance();trade(false);setRunning(true);assert.equal(g.m,tourMonth);assert.equal(g.cash,tourCash);assert(!running);assert($('tourback').disabled);$('tournext').onclick();assert.equal(tourIndex,1);$('tourback').onclick();assert.equal(tourIndex,0);$('tourclose').onclick();assert(!tourActive);assert(!g.tutorialPending);assert(running);assert.equal(g.m,tourMonth);finishTutorial();assert(running);
startTutorial();for(let i=0;i<tourSteps.length;i++){if(currentTourStep().stages&&!g.tutorialBought){previewWord(g.tutorialChoice);$('tournext').onclick();$('qty').value='0.001';$('tradeexecute').onclick()}else if(currentTourStep().waitForView)showCenter('portfolio');else $('tournext').onclick()}assert(!tourActive);assert(running);assert.equal(g.m,tourMonth);
$('skiptraining').checked=true;$('skiptraining').onchange();assert.equal(read('slovo-skip-tutorial',false),true);launchNewGame();assert(!tourActive);assert(!g.tutorialPending);assert(running);
$('skiptraining').checked=false;$('skiptraining').onchange();launchNewGame();assert(read(KEY,null).tutorialPending);console.log('PASS: onboarding, paused time and trades, back/next/close, completion and saved skip preference.');
`,tourSandbox);
vm.runInNewContext(code+`\nassert(g.tutorialPending);$('continue').onclick();assert(tourActive);assert(!running);finishTutorial();assert(running);assert(!read(KEY,null).tutorialPending);console.log('PASS: interrupted onboarding resumes after reload.');`,{...sandbox});

// Hardcore uses wall time, not speed, active-tab time or the animation frame delta.
let hardNow=1800000000000;
class HardcoreDate extends Date{constructor(...args){super(...(args.length?args:[hardNow]))}static now(){return hardNow}}
const hardSandbox={...sandbox,Date:HardcoreDate};
vm.runInNewContext(code+`\n
setHardcorePreview(false);pullYear(89,90);assert(!hardcoreSelected);assert(!$('hardcoreinfo').open);pullYear(90,90);assert(hardcoreSelected);assert($('hardcoreinfo').open);cancelHardcore();assert(!hardcoreSelected);assert.equal(Number($('startyear').value),2026);
setHardcorePreview(true);$('hardcoreinfo').close();$('skiptraining').checked=false;launchNewGame();assert(g.hardcore);assert.equal(g.startM,0);assert.equal(g.m,0);assert(!tourActive);assert(!g.tutorialPending);assert.equal(speed,1);assert(hardcoreUnloadAttached);assert($('pause').disabled);document.querySelectorAll('[data-speed]').forEach(b=>{assert(b.disabled);b.onclick()});assert.equal(speed,1);setRunning(false);assert(running);startTutorial();assert(!tourActive);assert.equal(g.hardcoreStartedAt,Date.now());let prevented=0;const exitEvent={preventDefault(){prevented++},returnValue:''};warnHardcoreExit(exitEvent);assert.equal(prevented,1);assert(exitEvent.returnValue.includes('Придётся начинать заново'));assert(!g.done);console.log('PASS: abrupt slider unlock, cancellation, forced 1998 start, no tutorial and locked controls.');
`,hardSandbox);
hardNow+=299999;vm.runInContext('syncHardcore();assert.equal(g.m,0);',hardSandbox);
hardNow++;vm.runInContext('syncHardcore();assert.equal(g.m,1);',hardSandbox);
hardNow+=3300000;vm.runInContext("document.hidden=true;$('intro').showModal();syncHardcore();assert.equal(g.m,12);assert(!g.pendingEpoch);",hardSandbox);
hardNow+=10800000;vm.runInContext("syncHardcore();assert.equal(g.m,48);assert(!g.pendingEpoch);const before=worth();resolveEpoch(true);assert(!g.done);assert.equal(worth(),before);",hardSandbox);
hardNow+=10800000;
vm.runInContext(`assert.equal(Object.keys(read(KEY,null)).length,1);assert(read(KEY,null).hardcoreRestart);console.log('PASS: running hardcore stores no portfolio, trades, clock or replay state.');`,hardSandbox);
const restartedHard={...hardSandbox};
vm.runInNewContext(code+`\nassert(hardcoreSelected);assert(!g.hardcore);assert.equal(g.m,0);assert.equal(g.cash,INITIAL);assert.equal(Object.keys(g.hold).length,0);launchNewGame();assert(g.hardcore);assert.equal(g.m,0);assert.equal(g.hardcoreStartedAt,Date.now());assert(!g.pendingEpoch);assert(!g.tutorialPending);console.log('PASS: reopening hardcore starts a fresh 1998 game with no catch-up.');`,restartedHard);
hardNow=1800000000000+29*3600000;
vm.runInContext(`syncHardcore();assert.equal(g.m,348);assert(g.done);assert(!running);assert.equal(g.equity.length,349);assert(!hardcoreUnloadAttached);let finalWarning=false;warnHardcoreExit({preventDefault(){finalWarning=true}});assert(!finalWarning);assert(read(RK,[]).some(r=>r.seed===g.seed&&r.hardcore&&r.endYear===2027));const finished=worth();syncHardcore();trade(false);assert.equal(worth(),finished);console.log('PASS: hardcore ends after exactly 29 wall-clock hours and records its mode.');`,hardSandbox);

vm.runInContext(`reset(1998,false);assert(!hardcoreUnloadAttached);let normalWarning=false;warnHardcoreExit({preventDefault(){normalWarning=true}});assert(!normalWarning);console.log('PASS: exit warning only during an unfinished hardcore game.');`,hardSandbox);
assert(!code.includes('--pull-offset'));assert(!code.includes("classList.toggle('pulling'"));

// Calendar regression: context-specific dates and every listing boundary.
vm.runInContext(`
const expectedListings={'Черемша':'2025-01','База':'2020-01','Сигма':'2010-05','Серебро':'2007-03','Сочи':'2005-07','Третье сентября':'2011-09','Маска':'2020-01','Антисептик':'2020-01','Облако':'2008-09','Нейросеть':'2015-06','Вжух':'2016-11','Челябинский метеорит':'2013-02','Плейстейшен 4':'2013-02','Дюна':'1998-01'};
for(const [name,date] of Object.entries(expectedListings))assert.equal(assets.find(a=>a.name===name).listed,date,name);
const researchedListings={'Титаник':'1998-01','Фабрика звёзд':'2002-10','ГТА 4':'2006-05','Энгри Бёрдс':'2009-12','Игра престолов':'2007-01','Имба':'2010-07','Киси Миси':'2021-10','Бекрумс':'2019-05','Вайбкодинг':'2025-02'};
for(const [name,date] of Object.entries(researchedListings))assert.equal(assets.find(a=>a.name===name).listed,date,name);
const earlyListings={'Литл Биг':'2013-04','Аршавин':'2000-08','Гус Хиддинк':'2006-04','ГТА 5':'2011-11','Покемон Го':'2015-09','Нинтендо Свитч':'2016-10','Акинфеев':'2003-03','Дзюба':'2006-07','Головин':'2014-09','Хабиб':'2012-01','Дима Билан':'2002-08','Сергей Лазарев':'2002-08','Джамала':'2009-08','Манижа':'2016-12','Бурановские бабушки':'2010-03','Симс 3':'2008-03','Виндоус ХП':'2001-02','Плейстейшен 3':'2005-05','ГТА 4':'2006-05','Ворлд оф Варкрафт':'2001-09','Фортнайт':'2011-12','Евро-2020':'2012-03','Милан — Кортина':'2018-10','Поп-ит':'2019-08','Симпл-димпл':'2018-02'};
for(const [name,date] of Object.entries({...earlyListings,...fullEarlyListings}).filter(([name])=>!${JSON.stringify([...retiredNames])}.includes(name))){
 const asset=assetById[GAME_DATA.assets.find(a=>a.name===name).id];assert.equal(asset.listed,date,name);
 reset(1998,false);g.tutorialPending=false;g.m=asset.born;pick(asset.id);$('qty').value='0.001';
 const beforeBuy=g.cash;trade(false);assert.equal(g.hold[asset.id].n,.001,name+' fractional purchase at early listing');
 assert(g.cash<beforeBuy);trade(true);assert(!g.hold[asset.id]);assert(Math.abs(g.cash-beforeBuy)<1e-6);
}
reset(1998,false);
for(const asset of assets.filter(a=>a.born>0)){
 $('search').value=asset.searchOnly?asset.name:'';g.m=asset.born-1;selected=0;render();
 assert(!$('market').innerHTML.includes('data-id="'+asset.id+'"'),asset.name+' before listing');
 assert(!$('ticker').innerHTML.includes('<span>'+asset.name.toUpperCase()+' <b'),asset.name+' ticker');
 pick(asset.id);assert.equal(selected,0);assert.equal(price(asset.id),0);
 selected=asset.id;const cashBefore=g.cash;trade(false);assert.equal(g.cash,cashBefore);assert(!g.hold[asset.id]);
 g.m=asset.born;render();pick(asset.id);assert.equal(selected,asset.id);
 assert($('market').innerHTML.includes('data-id="'+asset.id+'"'),asset.name+' at listing');
 assert(price(asset.id)>0);assert.equal(chartPoints.length,1,'chart must start at listing');
}
console.log('PASS: all later assets hidden and untradeable before listing; available with one-point history at listing.');
// A saved position admitted by the old calendar keeps its value after migration.
reset(1998,false);const cheremsha=assets.find(a=>a.name==='Черемша');
g.hold[cheremsha.id]={n:.5,cost:10};g.hold[0]={n:2,cost:20};
const legacyTotal=g.cash+.5*curves[cheremsha.id][0]+2*price(0);
g.equity=[legacyTotal];save();
`,sandbox);
vm.runInNewContext(code+`

const target=assets.find(a=>a.name==='Черемша');assert(!g.hold[target.id]);assert.equal(g.hold[0].n,2);
assert(Math.abs(worth()-g.equity[0])<1e-6);
assert(!read(KEY,null).hold[target.id]);const once=g.cash;reconcileListings();assert.equal(g.cash,once);
console.log('PASS: old early positions convert to cash without value loss; valid holdings retained; migration is saved and idempotent.');
`,{...sandbox});

// Choosing a mode or maximum changes the form; only the bottom button trades.
vm.runInNewContext(code+`
reset(1998,false);const initialCash=g.cash,p=price(selected);
$('qty').value='0,125';$('qty').oninput();assert.equal(tradeQuantity(),.125);assert(!$('tradeexecute').disabled);
$('sell').onclick();assert.equal(tradeSide,'sell');assert.equal(g.trades.length,0);assert($('tradeexecute').disabled);assert($('tradestatus').textContent.includes('Нет этого слова'));
$('buy').onclick();assert.equal($('qty').value,'');assert($('tradeexecute').disabled);assert.equal($('tradepreview').textContent,'—');
$('qty').value='0,125';$('qty').oninput();$('buy').onclick();assert.equal($('qty').value,'0,125');$('tradeexecute').onclick();assert.equal(g.hold[selected].n,.125);
const beforeMax=g.cash,tradeCount=g.trades.length;$('maxbuy').onclick();assert.equal(g.cash,beforeMax);assert.equal(g.trades.length,tradeCount);assert.equal(tradeQuantity(),Math.min(Math.floor((POSITION_LIMIT-g.hold[selected].n+1e-9)*1000)/1000,Math.floor(g.cash/p*1000)/1000));
$('tradeexecute').onclick();assert(g.cash>=0&&g.cash<p*.001);assert($('tradeexecute').disabled);
$('sell').onclick();assert.equal($('qty').value,'');assert($('tradeexecute').disabled);const countBeforeSell=g.trades.length;$('maxbuy').onclick();assert.equal(g.trades.length,countBeforeSell);assert.equal(tradeQuantity(),g.hold[selected].n);assert.equal($('tradesumlabel').textContent,'Сумма продажи');
$('tradeexecute').onclick();assert(!g.hold[selected]);assert(Math.abs(g.cash-initialCash)<1e-6);assert($('tradeexecute').disabled);
$('buy').onclick();$('qty').value='abc';$('qty').oninput();assert($('tradeexecute').disabled);assert.equal($('tradepreview').textContent,'—');
$('qty').value='0.001';$('qty').oninput();assert.equal(tradeQuantity(),.001);assert($('tradeexecute').textContent.includes('0,001'));$('tradeexecute').onclick();assert.equal(g.hold[selected].n,.001);
$('qty').value='9007199254740992';$('qty').oninput();assert($('tradeexecute').disabled);
$('maxbuy').onclick();const fixedQuantity=tradeQuantity();g.m=1;render();assert.equal(tradeQuantity(),fixedQuantity);assert.equal($('tradepreview').textContent,fmt(fixedQuantity*price(selected)));
pick(1);assert.equal(tradeSide,'buy');assert.equal(Number($('qty').value),1);
console.log('PASS: buy/sell mode selection, maximum fills selected quantity without trading, explicit execution, decimals, validation, budget and full sale.');
`,{...sandbox});
assert(html.includes('inputmode="decimal"'));assert(!html.includes('id="sellall"'));

// The portfolio is home; navigation never executes a trade or loses its form.
vm.runInNewContext(code+`
assert.equal(centerView,'portfolio');assert(!$('portfoliopanel').hidden);assert($('assetpanel').hidden);
reset(2010,false);assert.equal(centerView,'portfolio');assert.equal(openTabs.length,0);assert.equal(equityPoints.length,1);
assert(draw($('equity'),[0,0],'#c8ff80',true,g.startM).every(point=>point.every(Number.isFinite)));
pick(0);assert.equal(centerView,'asset');assert(!$('assetpanel').hidden);assert($('portfoliopanel').hidden);assert(openTabs.includes(0));
$('qty').value='.125';$('tradeexecute').onclick();assert.equal(centerView,'asset');assert(g.hold[0]);
const tradesBeforeHome=g.trades.length;$('sell').onclick();$('qty').value='.125';$('portfoliohome').onclick();
assert.equal(centerView,'portfolio');assert.equal($('homecapital').textContent,fmt(worth()));assert($('holdings').innerHTML.includes('data-id="0"'));
advance();assert.equal(centerView,'portfolio');assert.equal(equityPoints.length,2);assert.equal($('homecapital').textContent,fmt(worth()));
$('equity').onpointermove({clientX:620});assert($('equitytip').textContent.includes('2010'));assert($('equitytip').textContent.includes(fmt(g.equity.at(-1))));
activateTab(0);assert.equal(centerView,'asset');assert.equal(tradeSide,'sell');assert.equal($('qty').value,'.125');assert.equal(g.trades.length,tradesBeforeHome);
$('tradeexecute').onclick();assert(!g.hold[0]);assert.equal(centerView,'asset');
$('portfoliohome').onclick();$('holdings').onclick({target:{closest:()=>({dataset:{id:'1'}})}});assert.equal(selected,1);assert.equal(centerView,'asset');
reset(1998,false);startTutorial();tourIndex=tourSteps.findIndex(s=>s.stages);renderTutorial();chooseTutorialWord(g.tutorialChoice);assert(!$('assetpanel').hidden);tourIndex=tourSteps.findIndex(s=>s.target==='holdingssection');renderTutorial();assert(!$('portfoliopanel').hidden);finishTutorial();assert.equal(centerView,'portfolio');
pick(0);startTutorial();tourIndex=tourSteps.findIndex(s=>s.target==='holdingssection');renderTutorial();finishTutorial();assert.equal(centerView,'asset');
console.log('PASS: portfolio home, word navigation, persistent trade form, full-sale view, capital history and tutorial view switching.');
`,{...sandbox});

vm.runInNewContext(code+`
reset(2010,false);pick(0);pick(1);pick(4);assert.deepEqual(openTabs,[4,1,0]);
pick(1);assert.deepEqual(openTabs,[4,1,0]);assert.equal(selected,1);
$('qty').value='.25';closeTab(4);assert.equal(selected,1);assert.equal(centerView,'asset');assert.equal($('qty').value,'.25');assert.deepEqual(openTabs,[1,0]);
closeTab(1);assert.equal(centerView,'portfolio');assert.deepEqual(openTabs,[0]);
activateTab(0);assert.equal(centerView,'asset');assert.equal(selected,0);assert.equal(g.trades.length,0);
closeTab(0);assert.equal(centerView,'portfolio');assert.equal(openTabs.length,0);
pick(1);pick(0);assert.deepEqual(openTabs,[0,1]);$('portfoliohome').onclick();closeTab(1);assert.equal(centerView,'portfolio');assert.deepEqual(openTabs,[0]);
const futureTab=assets.find(a=>a.born>g.m);pick(futureTab.id);assert.deepEqual(openTabs,[0]);
reset();assert.equal(openTabs.length,0);assert.equal(centerView,'portfolio');
console.log('PASS: newest tab next to home, no duplicates or reordering, background/active close, safe future-word guard and tab navigation.');
`,{...sandbox});
assert(html.includes('data-filter="owned"'));assert(html.includes('data-filter="new"'));assert(!html.includes('id="capital"'));assert(html.includes('prefers-reduced-motion:reduce'));

// Reload from the actual serialized party, including changes made while paused.
vm.runInNewContext(code+`
reset(2010,false);setRunning(false);pick(0);pick(1);pick(4);pick(0);
assert.deepEqual(read(KEY,null).openTabs,[4,1,0]);assert.equal(g.trades.length,0);
`,{...sandbox});
vm.runInNewContext(code+`
assert.deepEqual(openTabs,[4,1,0]);assert.equal(centerView,'portfolio');assert.equal(g.startM,144);
activateTab(1);closeTab(4);assert.deepEqual(read(KEY,null).openTabs,[1,0]);closeTab(1);assert.deepEqual(read(KEY,null).openTabs,[0]);
`,{...sandbox});
vm.runInNewContext(code+`
assert.deepEqual(openTabs,[0]);reset();assert.deepEqual(read(KEY,null).openTabs,[]);
`,{...sandbox});
const tabSave=JSON.parse(storage.get('slovo-game-v2'));delete tabSave.openTabs;
storage.set('slovo-game-v2',JSON.stringify(tabSave));
vm.runInNewContext(code+`assert.deepEqual(openTabs,[]);assert.equal(g.cash,INITIAL);`,{...sandbox});
tabSave.openTabs=[1,1,-1,999999,'0',0,null,5]; // Matrix is not available in January 1998.
storage.set('slovo-game-v2',JSON.stringify(tabSave));
vm.runInNewContext(code+`
assert.deepEqual(openTabs,[1,0]);save();assert.deepEqual(read(KEY,null).openTabs,[1,0]);
reset(1998,true);pick(0);assert.deepEqual(read(KEY,null),{hardcoreRestart:true});
`,{...sandbox});
vm.runInNewContext(code+`assert.deepEqual(openTabs,[]);assert(!g.hardcore);`,{...sandbox});
console.log('PASS: tab order and closures survive reload; old saves, new games, invalid/future IDs and hardcore remain safe.');

vm.runInNewContext(code+`
reset(2010);pick(0);pick(1);let rewrites=0;
for(const id of ['market','feed','ticker','holdings','wordtabs']){const el=$(id);let value=el.innerHTML;Object.defineProperty(el,'innerHTML',{configurable:true,get:()=>value,set:next=>{rewrites++;value=next}})}
activateTab(0);$('portfoliohome').onclick();activateTab(1);assert.equal(rewrites,0,'tab changes must preserve existing lists and tab buttons');
$('search').value='несуществующее слово';$('search').oninput();
assert.equal(rewrites,1,'typing must only rewrite the market list');
assert($('market').innerHTML.includes('Ничего не найдено. Всего на рынке 178 слов, новые появляются по ходу партии.'));
$('search').value='';$('search').oninput();assert.equal(rewrites,2);
rewrites=0;
advance();assert(rewrites>0,'month changes still refresh market and news');
console.log('PASS: switching existing tabs preserves market, news, holdings, ticker and tab DOM; month updates still render new data.');
`,{...sandbox});

vm.runInNewContext(code+`
reset();let pageScrollRequests=0;const workspace=$('workspace'),originalBounds=workspace.getBoundingClientRect,originalScroll=workspace.scrollIntoView;
workspace.getBoundingClientRect=()=>({top:-100});workspace.scrollIntoView=()=>pageScrollRequests++;
window.innerWidth=1280;pick(0);$('portfoliohome').onclick();activateTab(0);assert.equal(pageScrollRequests,0);
window.innerWidth=900;$('portfoliohome').onclick();assert.equal(pageScrollRequests,1);
workspace.getBoundingClientRect=originalBounds;workspace.scrollIntoView=originalScroll;window.innerWidth=1280;
console.log('PASS: desktop tab changes never request vertical page scrolling; tablet navigation still reveals the center.');
`,{...sandbox});

vm.runInNewContext(code+`
reset();let prevented=0,stopped=0;const space={code:'Space',preventDefault(){prevented++},stopPropagation(){stopped++}};
document.activeElement={tagName:'BUTTON'};const initialTrades=g.trades.length;
handlePauseKey(space);assert(!running);handlePauseKey({...space,repeat:true});assert(!running);handlePauseKey(space);assert(running);assert.equal(g.trades.length,initialTrades);assert.equal(prevented,3);assert.equal(stopped,3);
for(const tagName of ['INPUT','TEXTAREA','SELECT']){document.activeElement={tagName};handlePauseKey(space);assert(running)}
document.activeElement={tagName:'DIV',isContentEditable:true};handlePauseKey(space);assert(running);
document.activeElement={tagName:'BODY'};handlePauseKey({...space,ctrlKey:true});assert(running);
const originalQuery=document.querySelector;document.querySelector=()=>({});handlePauseKey(space);assert(running);document.querySelector=originalQuery;
reset(1998,true);handlePauseKey(space);assert(running);reset();g.done=true;setRunning(false);handlePauseKey(space);assert(!running);
console.log('PASS: Space toggles pause from buttons without trading, ignores key repeat, typing, dialogs and modified keys, respects hardcore and finish.');
`,{...sandbox});

// Invalid trades must remain blocked both in the form and at execution time.
vm.runInNewContext(code+`
const rejectionCases=[
 {setup:()=>{$('qty').value='abc'},reason:'Введите количество от 0,001',warning:'Введите количество от 0,001'},
 {setup:()=>{$('qty').value='0.0009'},reason:'Введите количество от 0,001',warning:'Введите количество от 0,001'},
 {setup:()=>{$('qty').value='9007199254740992'},reason:'Введите количество от 0,001',warning:'Введите количество от 0,001'},
 {setup:()=>{g.cash=0},reason:'Недостаточно денег',warning:'Недостаточно денег на покупку'},
 {setup:()=>{tradeSide='sell'},reason:'Нет этого слова в портфеле',warning:'В портфеле недостаточно единиц'},
 {setup:()=>{tradeSide='sell';$('qty').value='0'},reason:'Нет этого слова в портфеле',warning:'Введите количество от 0,001'},
 {setup:()=>{tradeSide='sell';g.hold[selected]={n:.5,cost:1}},reason:'Недостаточно единиц в портфеле',warning:'В портфеле недостаточно единиц'},
 {setup:()=>{selected=assets.find(a=>a.born>g.m).id},reason:'Слово пока недоступно',warning:null},
 {setup:()=>{selected=assets.find(a=>a.born>g.m).id;$('qty').value='abc'},reason:'Слово пока недоступно',warning:'Введите количество от 0,001'},
 {setup:()=>{g.tutorialPending=true},reason:'Сделки временно недоступны',warning:null},
 {setup:()=>{tourActive=true},reason:'Сделки временно недоступны',warning:null},
 {setup:()=>{g.pendingEpoch=36},reason:'Сделки временно недоступны',warning:null},
 {setup:()=>{g.done=true},reason:'Партия завершена',warning:'Партия завершена'},
 {setup:()=>{g.done=true;g.tutorialPending=true},reason:'Партия завершена',warning:null}
];
for(const test of rejectionCases){
 tourActive=false;reset();test.setup();renderTrade();
 assert($('tradeexecute').disabled,test.reason);assert.equal($('tradestatus').textContent,test.reason);
 const before=JSON.stringify(g),saved=localStorage.getItem(KEY);$('toast').textContent='unchanged';
 trade(tradeSide==='sell');assert.equal(JSON.stringify(g),before);assert.equal(localStorage.getItem(KEY),saved);
 assert.equal($('toast').textContent,test.warning===null?'unchanged':test.warning);
}
tourActive=false;reset();$('qty').value=String((g.cash+5e-8)/price(selected));renderTrade();assert(!$('tradeexecute').disabled);trade(false);assert.equal(g.cash,0);assert.equal(g.trades.length,1);
reset();g.cash=price(selected)*2;renderTrade();assert(!$('tradeexecute').disabled);g.cash=0;trade(false);assert.equal(g.trades.length,0);
reset();g.cash=price(selected)*2;trade(false);setTradeSide('sell');$('qty').value='1';renderTrade();assert(!$('tradeexecute').disabled);g.hold={};trade(true);assert.equal(g.trades.length,1);
console.log('PASS: trade rejection messages, priorities, silent blocks, unchanged saves, rounding tolerance and fresh balance/holdings checks.');
`,{...sandbox});

// Hardcore must validate the new price or finish reached between render and click.
hardNow=1800000000000;
const tradeHardSandbox={...sandbox,Date:HardcoreDate};
vm.runInNewContext(code+`
reset(1998,true);selected=assets.find(a=>a.born===0&&price(a.id,1)>price(a.id,0)).id;
g.cash=price(selected);$('qty').value='1';renderTrade();assert(!$('tradeexecute').disabled);
`,tradeHardSandbox);
hardNow+=300000;
vm.runInContext(`
const cashBeforeClick=g.cash;trade(false);assert.equal(g.m,1);assert.equal(g.cash,cashBeforeClick);assert.equal(g.trades.length,0);assert.equal($('toast').textContent,'Недостаточно денег на покупку');
reset(1998,true);$('qty').value='.001';renderTrade();assert(!$('tradeexecute').disabled);
`,tradeHardSandbox);
hardNow+=29*3600000;
vm.runInContext(`
trade(false);assert(g.done);assert.equal(g.m,TOTAL);assert.equal(g.trades.length,0);assert.equal(g.cash,INITIAL);assert.equal($('toast').textContent,'Партия завершена');
console.log('PASS: execution rechecks hardcore price and calendar finish after synchronizing wall time.');
`,tradeHardSandbox);

// Quotes use the same monthly change as the market and keep the moving track intact.
vm.runInNewContext(code+`
reset(1998);renderTicker(assets.filter(a=>a.born<=g.m));
assert($('tickergroup').innerHTML.includes('ticker-change muted'));
assert(!$('tickergroup').innerHTML.includes('▲'));assert(!$('tickergroup').innerHTML.includes('▼'));
assert.equal($('tickergroup').innerHTML,$('tickercopy').innerHTML);
g.m=1;const listed=assets.filter(a=>a.born<=g.m);
const rising=listed.find(a=>price(a.id)>price(a.id,Math.max(a.born,g.m-1)));
const falling=listed.find(a=>price(a.id)<price(a.id,Math.max(a.born,g.m-1)));
assert(rising&&falling);renderTicker([rising,falling]);
assert($('tickergroup').innerHTML.includes('ticker-change up'));assert($('tickergroup').innerHTML.includes('▲'));
assert($('tickergroup').innerHTML.includes('ticker-change down'));assert($('tickergroup').innerHTML.includes('▼'));
let quoteHTML=$('tickergroup').innerHTML,quoteWrites=0;
Object.defineProperty($('tickergroup'),'innerHTML',{configurable:true,get:()=>quoteHTML,set:value=>{quoteWrites++;quoteHTML=value}});
renderTicker([rising,falling]);assert.equal(quoteWrites,0);
render();for(const a of assets.filter(a=>a.born>g.m))assert(!quoteHTML.includes('>'+a.name+'</span>'));
Object.defineProperty($('tickergroup'),'innerHTML',{configurable:true,writable:true,value:quoteHTML});
console.log('PASS: ticker monthly up/down/neutral quotes, identical hidden copy, no future words and stable markup on unchanged renders.');
`,{...sandbox});

vm.runInNewContext(code+`
const themeClasses=new Set(),originalToggle=document.body.classList.toggle;
document.body.classList.toggle=(name,on)=>on?themeClasses.add(name):themeClasses.delete(name);
reset(1998);setHardcorePreview(false);assert(!themeClasses.has('hardcore-theme'));
pullYear(4,5);assert(!themeClasses.has('hardcore-theme'));
pullYear(5,5);assert(themeClasses.has('hardcore-theme'));assert(!g.hardcore);
cancelHardcore();assert(!themeClasses.has('hardcore-theme'));
setHardcorePreview(true);$('continue').onclick();assert(!themeClasses.has('hardcore-theme'));assert(!hardcoreSelected);
reset(1998,true);assert(themeClasses.has('hardcore-theme'));assert(themeClasses.has('hardcore'));
reset(1998,false);setHardcorePreview(false);assert(!themeClasses.has('hardcore-theme'));
document.body.classList.toggle=originalToggle;
console.log('PASS: classic theme switches only at the hardcore threshold, cancels to light and follows the active game mode.');
`,{...sandbox});

// The desktop follows saved game time and only changes at existing epoch boundaries.
vm.runInNewContext(code+`
reset(1998);const office=$('pixeloffice');
for(let year=1998;year<=2026;year++){
 reset(year);const expected=[1998,...EPOCH_YEARS].filter(y=>y<=year).at(-1);
 assert(office.innerHTML.includes('эпохи '+expected+':'),String(year));
}
let officeHTML=office.innerHTML,officeWrites=0;
Object.defineProperty(office,'innerHTML',{configurable:true,get:()=>officeHTML,set:v=>{officeWrites++;officeHTML=v}});
render();render();assert.equal(officeWrites,0,'ordinary renders must not restart the animation');
for(const year of EPOCH_YEARS){
 reset(year-1);g.m=(year-1998)*12-1;render();const writesBefore=officeWrites;
 advance();assert.equal(g.pendingEpoch,(year-1998)*12);assert.equal(officeWrites,writesBefore+1);
 assert(officeHTML.includes('эпохи '+year+':'));assert(officeHTML.includes('office-boot'));
 resolveEpoch(false);assert.equal(officeWrites,writesBefore+1,'resuming the era must not restart the scene');
}
reset(1998,true);g.m=83;render();advance();assert(!g.pendingEpoch);assert(officeHTML.includes('эпохи 2005:'));
g.m=348;render();assert(officeHTML.includes('эпохи 2025:'));
Object.defineProperty(office,'innerHTML',{configurable:true,writable:true,value:officeHTML});
console.log('PASS: desktop scene for all 29 start years, every epoch boundary, stable animation during renders/resume, hardcore transitions and final year.');
`,{...sandbox});

// Browsing previews is separate from opening tabs, including the actual click handlers.
vm.runInNewContext(code+`
reset(2010);$('markettab').onclick();assert.equal(centerView,'market');assert(!$('marketview').hidden);assert($('portfoliopanel').hidden);assert.equal($('assetpanel').parentElement,$('marketview'));assert.equal(openTabs.length,0);
const clickWord=id=>({target:{closest:()=>({dataset:{id:String(id)}})}});
$('search').value='Пей';$('market').scrollTop=75;
$('market').onclick(clickWord(1));assert.equal(selected,1);assert.equal(marketSelected,1);assert.equal(openTabs.length,0);assert.equal(centerView,'market');
$('market').ondblclick(clickWord(1));assert.equal(centerView,'asset');assert.deepEqual(openTabs,[1]);assert.equal($('assetpanel').parentElement,$('assetdock'));
pick(0);$('markettab').onclick();assert.equal(selected,1);assert.equal($('search').value,'Пей');assert.equal($('market').scrollTop,75);assert.deepEqual(openTabs,[0,1]);
$('openpreview').onclick();assert.equal(centerView,'asset');assert.equal(selected,1);assert.deepEqual(openTabs,[0,1]);
$('markettab').onclick();$('qty').value='.125';$('tradeexecute').onclick();assert.equal(centerView,'market');assert.equal(g.hold[1].n,.125);
$('portfoliohome').onclick();$('holdings').onclick(clickWord(1));assert.equal(centerView,'asset');assert.deepEqual(openTabs,[0,1]);
$('markettab').onclick();closeTab(1);assert.equal(centerView,'market');assert.equal(selected,1);assert.deepEqual(openTabs,[0]);
const locked=assets.find(a=>a.born>g.m);previewWord(locked.id);assert.equal(selected,1);assert.equal(marketSelected,1);
startTutorial();tourIndex=tourSteps.findIndex(s=>s.target==='marketpanel');renderTutorial();assert.equal(centerView,'market');assert(!$('marketview').hidden);tourIndex=tourSteps.findIndex(s=>s.stages);renderTutorial();chooseTutorialWord(g.tutorialChoice);assert.equal(centerView,'market');assert(!$('assetpanel').hidden);finishTutorial();assert.equal(centerView,'market');
reset();assert.equal(marketSelected,selected);assert.equal(centerView,'portfolio');assert.equal(openTabs.length,0);
console.log('PASS: market preview without tabs, double-click and explicit opening, portfolio links, retained search/scroll/selection, preview trades and tutorial.');
`,{...sandbox});

// Capital graph modes use actual historical positions and compare only current holdings.
vm.runInNewContext(code+`
reset(1998);setRunning(false);assert.deepEqual(portfolioHistory(),[0]);
$('showwords').onclick();assert.equal(capitalMode,'words');assert.equal(capitalSeries.length,0);assert(!$('capitalempty').hidden);assert.equal(equityPoints.length,0);
$('showportfolio').onclick();assert.equal(capitalMode,'portfolio');assert.equal($('homecapital').textContent,fmt(0));assert($('homereturn').hidden);assert.deepEqual(capitalSeries[0].values,[0]);assert(equityPoints.every(p=>p.every(Number.isFinite)));
// Fund the fixed quantities independently of the historical quote scale.
g.cash=INITIAL+.5*price(0)+.25*price(1);
pick(0);$('qty').value='.5';trade(false);pick(1);$('qty').value='.25';trade(false);
const monthZero=.5*price(0,0)+.25*price(1,0);assert(Math.abs(portfolioHistory()[0]-monthZero)<1e-6);
advance();pick(0);$('qty').value='.2';trade(true);const monthOne=.3*price(0,1)+.25*price(1,1);
advance();pick(1);$('qty').value='.25';trade(true);
const history=portfolioHistory();assert.equal(history.length,3);assert(Math.abs(history[0]-monthZero)<1e-6);assert(Math.abs(history[1]-monthOne)<1e-6);assert(Math.abs(history[2]-.3*price(0,2))<1e-6);
$('portfoliohome').onclick();$('showportfolio').onclick();assert(Math.abs(capitalSeries[0].values.at(-1)-(worth()-g.cash))<1e-6);showCapitalTip({clientX:620,clientY:100});assert($('equitytip').textContent.includes(fmt(history.at(-1))));
assert.equal($('homecapital').textContent,fmt(worth()-g.cash));assert(!$('homereturn').hidden);assert($('homereturn').innerHTML.includes('к цене покупки'));assert($('homereturn').innerHTML.includes(pct(((worth()-g.cash)/Object.values(g.hold).reduce((sum,h)=>sum+h.cost,0)-1)*100)));
const cashBeforeGraph=g.cash,tradesBeforeGraph=g.trades.length;
$('showwords').onclick();assert.equal($('homecapital').textContent,fmt(worth()-g.cash));assert.equal(capitalSeries.length,1);assert.equal(capitalSeries[0].id,0);assert.equal(capitalSeries[0].values[0],0);assert(Math.abs(capitalSeries[0].values[2]-(price(0,2)/price(0,0)-1)*100)<1e-9);
assert(capitalSeries[0].points.every(p=>p.every(Number.isFinite)));showCapitalTip({clientX:620,clientY:100});assert($('equitytip').textContent.includes(assetById[0].name));assert($('equitytip').textContent.includes('Цена:'));
reset(1999);advance();advance();const newWord=assets.find(a=>a.name==='Контр-Страйк');pick(newWord.id);$('qty').value='.001';trade(false);$('portfoliohome').onclick();$('showwords').onclick();const later=capitalSeries.find(s=>s.id===newWord.id);assert.deepEqual(later.values,[null,null,0]);advance();assert(Math.abs(capitalSeries.find(s=>s.id===newWord.id).values[3]-(price(newWord.id,15)/price(newWord.id,14)-1)*100)<1e-9);
$('showcapital').onclick();assert.equal($('homecapital').textContent,fmt(worth()));assert($('homereturn').innerHTML.includes('с начала игры'));assert.deepEqual(capitalSeries[0].values,g.equity);const after=g.cash;setCapitalMode('invalid');assert.equal(capitalMode,'capital');assert.equal(g.cash,after);
reset(2010);assert.equal(capitalMode,'capital');assert.deepEqual(portfolioHistory(),[0]);
// Cash-out records all sales in its final month, preserving earlier position values.
reset(2000);g.m=35;g.equity=Array(12).fill(INITIAL);pick(0);$('qty').value='.5';trade(false);const preExit=.5*price(0,35);advance();resolveEpoch(true);const exitHistory=portfolioHistory();assert.equal(exitHistory.length,13);assert(Math.abs(exitHistory[11]-preExit)<1e-6);assert.equal(exitHistory[12],0);assert.equal(portfolioWordSeries().length,0);
// A sold word vanishes from comparison but remains in historical portfolio value.
reset(1998);g.cash=price(0);pick(0);$('qty').value='.5';trade(false);advance();$('qty').value='.5';trade(true);assert.equal(portfolioWordSeries().length,0);assert(portfolioHistory()[0]>0);assert.equal(portfolioHistory()[1],0);
save();console.log('PASS: portfolio value excludes cash, reconstructs fractional buys/sells and cash-out; comparison uses current holdings, shared percent baseline, listing gaps, no future data, empty state and correct tooltip.');
`,{...sandbox});
vm.runInNewContext(code+`
assert.equal(centerView,'portfolio');assert.equal(capitalMode,'capital');assert(portfolioHistory()[0]>0);assert.equal(portfolioHistory().at(-1),0);assert.equal(portfolioWordSeries().length,0);
console.log('PASS: portfolio history restores from existing saves without a new save format.');
`,{...sandbox});

// Only an untouched January 1998 tutorial advances to March, once.
vm.runInNewContext(code+`
$('startyear').value='1998';$('skiptraining').checked=false;launchNewGame();assert.equal(g.startM,0);assert.equal(g.m,2);assert.equal(g.cash,INITIAL);assert.deepEqual(g.equity,[INITIAL,INITIAL,INITIAL]);assert.equal(g.trades.length,0);assert(tourActive&&!running&&g.tutorialPending);const warmupSave=read(KEY,null);startTutorial();assert.equal(g.m,2);finishTutorial();g=warmupSave;startTutorial();assert.equal(g.m,2);assert.equal(g.equity.length,3);finishTutorial();
$('skiptraining').checked=true;launchNewGame();assert.equal(g.m,0);assert.equal(g.startM,0);assert(!tourActive);$('qty').value='0.001';trade(false);assert.equal(g.trades[0].m,0);startTutorial();assert.equal(g.m,0);finishTutorial();
for(let year=1999;year<=2026;year++){reset(year);const month=g.m;startTutorial();assert.equal(g.m,month);finishTutorial()}
reset(1998);g.tutorialPending=true;startTutorial();assert.equal(g.m,2);finishTutorial();
reset(1998,true);startTutorial();assert.equal(g.m,0);assert(!tourActive);
console.log('PASS: March history only for untouched January 1998 onboarding; January trading when skipped; one-time resume; unchanged other years and hardcore.');
`,{...sandbox});

// Tutorial targets and card geometry: last-page sections, wide and narrow screens.
vm.runInNewContext(code+`
reset();startTutorial();assert.equal(tourSteps.length,7);
for(const [width,total] of [[1280,9],[390,9]]){
 window.innerWidth=width;
 const cards=tutorialCards();
 assert.equal(cards.length,total);
 cards.forEach(({index,stage},i)=>{
  tourIndex=index;renderTutorial();
  if(stage){tourPracticeStage=stage;renderTutorial()}
  assert.equal($('tourcount').textContent,'ШАГ '+(i+1)+' ИЗ '+total);
 });
}
window.innerWidth=1280;
for(const step of tourSteps){tourIndex=tourSteps.indexOf(step);renderTutorial();assert.equal(centerView,currentTourStep().view);assert.equal($('tourspace').hidden,window.innerWidth>1100)}
assert(tourSteps.find(s=>s.target==='holdingssection').text.includes('весь капитал'));assert(tourSteps.some(s=>s.target==='holdingssection'));assert(tourSteps.some(s=>s.target==='workspacenav'));
window.scrollTo=({top})=>{window.scrollY=Math.max(0,top)};
for(const [w,h,x,width,height] of [[390,844,17,356,320],[1440,900,293,794,320],[1440,900,1108,300,648],[390,640,17,356,210],[320,568,12,296,230]]){
 window.innerWidth=w;window.innerHeight=h;window.scrollY=0;
 tourIndex=tourSteps.findIndex(s=>s.stages);tourPracticeStage='quantity';
 $('tradepanel').getBoundingClientRect=()=>({left:x,width,height,top:(w>1100?190:1900)-window.scrollY});
 const cardWidth=w<=680?w-24:340;$('tourcard').offsetHeight=300;$('tourcard').offsetWidth=cardWidth;
 positionTutorial(true);
 const hl=$('tourhighlight').style,cs=$('tourcard').style,L=parseFloat(hl.left),T=parseFloat(hl.top),W=parseFloat(hl.width),H=parseFloat(hl.height),X=parseFloat(cs.left),Y=parseFloat(cs.top);
 assert(H>0);assert(T>=0);assert(T+H<=h);assert(Y>=0);assert(Y+300<=h);assert(L>=0);assert(L+W<=w);
 assert(Math.min(L+W,X+cardWidth)<=Math.max(L,X)||Math.min(T+H,Y+300)<=Math.max(T,Y),'tutorial card must not overlap the highlight');
}
window.innerWidth=320;window.innerHeight=568;$('tourcard').offsetHeight=220;$('tourcard').offsetWidth=296;
for(const [id,top] of [['mobilenav',504],['mobiletop',0]]){
 tourIndex=tourSteps.findIndex(s=>s.mobileTarget===id);$(id).getBoundingClientRect=()=>({left:0,top,bottom:top+64,width:320,height:64});
 positionTutorial(true);const hs=$('tourhighlight').style,cs=$('tourcard').style,T=parseFloat(hs.top),H=parseFloat(hs.height),Y=parseFloat(cs.top);
 assert(Y>=0&&Y+220<=568);assert(Y+220<=T||T+H<=Y,'mobile fixed controls must remain outside the card');
}
finishTutorial();assert($('tourspace').hidden);assert(!g.tutorialPending);assert(running);
console.log('PASS: nine desktop and mobile tutorial cards; matching tab views; offscreen and final-page targets scroll into view; desktop/mobile cards stay separate from highlights; temporary spacing is removed.');
`,{...sandbox});


// Sharing preserves the period and distinguishes realized gains, holdings value and profit.
vm.runInNewContext(code+`
reset(2024);g.tutorialPending=false;selected=0;curves[0][g.m]=10;$('qty').value='100';trade(false);
g.m++;curves[0][g.m]=20;$('qty').value='50';trade(true);
let snap=makeShareSnapshot(),word=snap.words.find(w=>w.id===0);
assert.equal(word.spent,1000);assert.equal(word.received,1000);assert.equal(word.value,1000);assert.equal(word.realized,500);assert.equal(word.unrealized,500);assert.equal(word.profit,1000);
assert(!snap.done);assert.equal(sharePayload(snap,0),null);assert.equal(snap.startM,312);
curves[0][g.m]=30000000;snap=makeShareSnapshot();word=snap.words[0];assert.equal(word.value,1500000000);assert.equal(word.unrealized,1499999500);assert.notEqual(word.value,word.unrealized);assert.equal(word.profit,word.realized+word.unrealized);
assert(!('equity' in snap));assert(snap.words.every(w=>!('series' in w)));
g.m=324;g.pendingEpoch=2025;curves[0][g.m]=20;resolveEpoch(true);
snap=makeShareSnapshot();assert(snap.done);assert.equal(snap.endReason,'cashout');assert.equal(snap.startM,312);assert.equal(snap.m,324);assert.equal(snap.words[0].value,0);assert.equal(snap.words[0].unrealized,0);assert.equal(snap.words[0].realized,1000);assert(sharePost(snap,0).includes('2024–2025 · Выход в кэш'));assert.deepEqual(sharePayload(snap,0).word,{id:0,profit:1000,realized:1000,unrealized:0,value:0});
const saved=read(RK,[]).find(r=>r.seed===g.seed);assert(saved.share);const frozen=JSON.stringify(saved.share);reset(2026);assert.equal(JSON.stringify(saved.share),frozen);
for(const id of [null,0])assert(!('series' in sharePayload(saved.share,id)));
snap=makeShareSnapshot();assert.equal(snap.words.length,0);assert.equal(snap.total,100000);g.done=true;g.cash=50000;assert(sharePost(makeShareSnapshot()).startsWith('Мой убыток на словах '+sharePosterAmount(50000)));g.hardcore=true;assert(sharePost(makeShareSnapshot()).includes('HARDCORE'));
g.hardcore=false;reset(2024);g.tutorialPending=false;selected=0;curves[0][g.m]=10;$('qty').value='100';trade(false);curves[0][g.m]=20;$('qty').value='50';trade(true);curves[0][g.m]=30;$('qty').value='50';trade(false);curves[0][g.m]=40;$('qty').value='25';trade(true);snap=makeShareSnapshot();word=snap.words[0];assert.equal(word.spent,2500);assert.equal(word.received,2000);assert.equal(word.realized,1000);assert.equal(word.unrealized,1500);assert.equal(word.profit,2500);assert.equal(word.value,3000);
reset(1998);
g.trades=[{id:0,n:1,p:10,m:0,sell:false},{id:0,n:1,p:10,m:1,sell:true,profit:0}];
for(const [cash,title] of [[0,'Ваши слова ничего не стоят.'],[90000,'Первое слово дороже второго.'],[INITIAL,'Ни слова больше.'],[125000,'Ни слова больше.'],[3*INITIAL,'Ни слова больше.'],[522086.48,'Ни слова больше.']]){
 g.cash=cash;showResult();
 const final=$('resultbody').innerHTML;
 assert(final.includes('<h2>'+title+'</h2>'));
 assert(final.includes(fmt(cash)+' ₽</div>'));
}
// The final screen and the sharing dialog agree, even if the tie's first word
// in the catalogue was bought second and every position lost value.
reset(2024);showResult();assert($('resultbody').innerHTML.includes('Пока без покупок'));assert($('resultbody').innerHTML.includes('<h2>Молчание — золото.</h2>'));
for(const id of [1,0]){
 selected=id;curves[id][g.m]=10;$('qty').value='2';trade(false);curves[id][g.m]=5;
}
showResult();assert($('resultbody').innerHTML.includes('<small>Моё слово</small><b>'+assetById[0].name+'</b>'));
let shareBest=shareWordChoices(makeShareSnapshot())[0];assert.equal(shareBest.id,0);assert.equal(shareBest.profit,-10);
curves[1][g.m]=30;
showResult();assert($('resultbody').innerHTML.includes('<small>Самое удачное слово</small><b>'+assetById[1].name+'</b>'));
shareBest=shareWordChoices(makeShareSnapshot())[0];assert.equal(shareBest.id,1);assert.equal(shareBest.profit,40);
console.log('PASS: share snapshots, partial and repeated trades, realized/unrealized profit, billion-value distinction, 2024–2025 cash-out, immutable record, no-trade/loss/hardcore states.');
// Poster cards show profit, preserve the overall default, and suggest the best word.
{
 const s={done:true,startM:0,m:264,endReason:'cashout',hardcore:false,total:2500000,words:[{id:1,name:'Скуф',profit:840000},{id:2,name:'Поп-ит',profit:-1000}]};
 assert(sharePost(s).startsWith('Мой заработок на словах 2'));assert(sharePost(s).includes('400'));assert(!sharePost(s).includes('500'));
 assert(sharePost(s,1).startsWith('Мой взлёт'));assert(sharePost(s,1).includes('«Скуф»'));
 assert(sharePost(s,2).startsWith('Мой убыток'));assert.equal(sharePost({...s,total:100000}).split('\\n')[0],'Я ничего не заработал на словах');
 const evenWord={...s.words[0],profit:0,name:'Тамагочи'};
 assert.equal(sharePost({...s,words:[evenWord]},evenWord.id).split('\\n')[0],'Я ничего не заработал на слове «Тамагочи»');
 assert.equal(shareWordChoices({...s,words:s.words.slice().reverse()})[0].id,1);
 assert.equal(shareWordChoices({...s,words:[]}).length,0);
 assert(sharePosterAmount(1e18).includes('квадрлн'));assert(sharePosterAmount(0.25).includes('0,25'));
}
console.log('PASS: poster profit, word choice, loss, zero and large amounts.');

`,{...sandbox});

// Only completed games can open sharing; social links carry the actual result.
assert(!html.includes('id="sharecapital"'));assert(!html.includes('id="shareword"'));assert(!html.includes('id="sharedownload"'));assert(!html.includes('id="sharecopy"'));
vm.runInNewContext(code+`
reset(2026);g.tutorialPending=false;$('sharebox').open=false;openShare();assert(!$('sharebox').open);assert.equal(shareLinks(makeShareSnapshot()),null);g.hardcore=true;openShare();assert(!$('sharebox').open);
const completed={...makeShareSnapshot(),done:true,m:348,total:123456,endReason:'calendar'};
const resultUrl=SHARE_URL+'share.php?id='+'a'.repeat(32);const links=shareLinks(completed,null,resultUrl);for(const network of ['vk','tg','x']){const url=new URL(links[network]);assert.equal(url.searchParams.get('url'),resultUrl);assert.equal(url.searchParams.get(network==='vk'?'comment':'text'),links.text)}
assert.equal(new URL(links.vk).searchParams.get('comment'),links.text);assert.equal(new URL(links.vk).searchParams.get('noparse'),'1');assert.equal(new URL(links.vk).searchParams.get('title'),links.text.split(String.fromCharCode(10))[0]);assert.equal(new URL(links.vk).searchParams.get('image'),resultUrl+'&image=1');assert.equal(shareLinks(completed),null);assert.equal(shareLinks(completed,null,'https://evil.test/'),null);assert(sharePayload(completed).done);assert.equal(sharePayload({...completed,done:false}),null);assert(links.text.includes('2026–2027'));assert(links.text.includes('HARDCORE'));assert(links.text.includes('До самого финала'));assert(links.text.length+24<=280);
const cashout={...completed,startM:312,m:324,endReason:'cashout',hardcore:false};assert(sharePost(cashout).includes('2024–2025'));assert(sharePost(cashout).includes('Выход в кэш'));
assert.equal(shareLinks({...completed,done:false}),null);

const staticResultUrl=SHARE_URL+'share-preview/'+'b'.repeat(32)+'.html';
const staticLinks=shareLinks(completed,null,staticResultUrl);
assert.equal(shareImageUrl(staticResultUrl),staticResultUrl.replace('.html','.png'));
assert.equal(new URL(staticLinks.vk).searchParams.get('image'),shareImageUrl(staticResultUrl));
for(const network of ['vk','tg','x'])assert.equal(new URL(staticLinks[network]).searchParams.get('url'),staticResultUrl);
assert.equal(shareImageUrl(staticResultUrl+'?bad=1'),null);
assert.equal(shareImageUrl(SHARE_URL+'share-preview/../../evil.html'),null);
assert.equal(shareLinks({...completed,done:false},null,staticResultUrl),null);
const shortUrl='https://rschpk.ru/game123',shortVk='https://rschpk.ru/vk123',canonicalVk=shareVariantUrl(staticResultUrl,'vk','html');
const shortened=shareLinks(completed,null,staticResultUrl,canonicalVk,shortUrl,shortVk);
assert.equal(shortened.url,shortUrl);assert.equal(new URL(shortened.tg).searchParams.get('url'),shortUrl);assert.equal(new URL(shortened.x).searchParams.get('url'),shortUrl);assert.equal(new URL(shortened.vk).searchParams.get('url'),shortVk);assert.equal(new URL(shortened.vk).searchParams.get('image'),canonicalVk.replace('.html','.png'));
assert.equal(new URL(shareLinks(completed,null,staticResultUrl,canonicalVk,shortUrl).vk).searchParams.get('url'),canonicalVk,'missing VK short link preserves VK format');
for(const bad of ['https://rschpk.ru.evil.test/a','http://rschpk.ru/a','https://rschpk.ru/a?x=1','javascript:alert(1)'])assert.equal(sharePublicUrl(staticResultUrl,bad),staticResultUrl);


console.log('PASS: finished-only link sharing, social URL encoding, final dates, hardcore, cash-out and X length.');
`,{...sandbox,URL});

assert(!html.includes('id="autopause"'));
assert(!html.includes('id="marketcount"'));
assert(!html.includes('id="marketsort"'));
assert(!html.includes('id="assetfoot"'));
assert(!html.includes('id="chartperiod"'));
// Feedback regression checks exercise the actual corrected game.
vm.runInNewContext(code+`
document.hidden=false;document.querySelector=()=>null;reset(2001);g.cash=1e15;selected=0;curves[0][g.m]=10;setTradeSide('buy');$('maxbuy').onclick();assert.equal(Number($('qty').value),1000);trade(false);assert.equal(g.cash,1e15-10000);assert.equal(g.hold[0].n,1000);setTradeSide('sell');$('maxbuy').onclick();trade(true);assert.equal(Object.keys(g.hold).length,0);assert.equal(g.cash,1e15);
reset(1998);selected=0;renderAsset();assert($('tradelegend').hidden);
$('qty').value='0.001';trade(false);assert(!$('tradelegend').hidden);
selected=1;renderAsset();assert($('tradelegend').hidden);
selected=0;renderAsset();assert(!$('tradelegend').hidden);$('qty').value='0.001';trade(true);assert(!g.hold[0]);assert(!$('tradelegend').hidden);
reset(1998);renderAsset();assert($('tradelegend').hidden);
reset(2010);const marked=events.find(e=>e.major&&e.m>g.m&&e.m<g.m+12);assert(marked);g.m=marked.m-1;setRunning(true);advance();assert.equal(g.m,marked.m);assert(running);
reset(2001);const start=g.m;$('skipyear').onclick();for(let i=0;i<12;i++)loop(i);assert.equal(g.m,start+12);assert(!running);assert.equal(skipUntil,null);
reset(2000);g.m=35;$('skipyear').onclick();loop(0);assert.equal(g.m,36);assert.equal(g.pendingEpoch,36);assert.equal(skipUntil,null);assert(!running);
reset(2001,true);$('skipyear').onclick();assert.equal(skipUntil,null);assert.equal(g.m,0);
reset(2010);filter='new';render();for(const match of $('market').innerHTML.matchAll(/data-id="(\d+)"/g)){const a=assetById[Number(match[1])];assert(a.born<=g.m&&a.born>g.m-12)}
filter='owned';render();assert(!$('market').innerHTML.includes('data-id='));g.hold[0]={n:1,cost:1};render();assert($('market').innerHTML.includes('data-id="0"'));
assert.equal(fmt(230019387214836.47),'230,02 трлн');
console.log('PASS: capped trades with large cash, year skip, epoch stop, hardcore exclusion, recent/owned filters and large-number formatting.');
`,{...sandbox});
const actualAssets=builtData.assets;
// A zero first Google observation must not erase the reconstructed market.
// iPod now has a dated reconstruction through September 2004, covered by
// test_early_tech.py; its obsolete launch-and-decay model no longer applies.
const reconstructedNames=['Тамагочи','Пейджер','Проблема 2000','Алсу','Евровидение','Мп3','ЖЖ (Живой журнал)','За стеклом','Фабрика звёзд','Чемпионат мира по хоккею','Чемпионат мира по футболу (ЧМ)','Дюна'];
const completeHistories=JSON.parse(fs.readFileSync(path.join(root,'data/history-complete-rules.json'),'utf8')).assets;
for(const name of reconstructedNames){
 const a=actualAssets.find(a=>a.name===name),model=sourceSeries.assets[a.id].model;
 const prices=a.prices.slice(a.born,72);
 assert(new Set(prices).size>10,name+' retains monthly reconstruction instead of a flat price');
 const reviewed=completeHistories.find(a=>a.name===name&&a.segments.some(s=>monthIndex(s.knots[0][0])<72));
 if(reviewed){
  // New dated waves replace the old single-wave model; source shapes, scope
  // and releases are checked independently in test_history_complete.py.
  assert(Math.max(a.prices[71]/a.prices[72],a.prices[72]/a.prices[71])<2,name+' has a continuous 2004 boundary');
  continue;
 }
 assert.equal(a.prices[71],a.prices[72],name+' joins the estimated January 2004 price without a scale jump');
 for(let m=a.born+1;m<72;m++){
  const change=model[m]-model[m-1];
  if(Math.abs(change)>.01)assert.equal(Math.sign(a.prices[m]-a.prices[m-1]),Math.sign(change),name+' preserves modeled rise/fall at '+m);
 }
}
vm.runInNewContext(code+`
document.hidden=false;document.querySelector=()=>null;reset(1998);g.seed=42;buildEvents();
selected=assets.find(a=>a.name==='Проблема 2000').id;const entryPrice=price(selected);$('qty').value='10';trade(false);const afterBuy=g.cash;
for(let i=0;i<23;i++){advance();if(g.pendingEpoch)resolveEpoch(false)}
assert(price(selected)>entryPrice*2,'reconstructed event produces price growth');
assert(worth()>INITIAL,'held words gain value');assert.equal($('assetprice').textContent,fmt(price(selected)));
const salePrice=price(selected);trade(true);assert.equal(g.cash,afterBuy+10*salePrice);assert(g.cash>INITIAL);assert(!g.hold[selected]);
advance();if(g.pendingEpoch)resolveEpoch(false);advance();assert(price(selected)<salePrice,'price also falls after the event');
console.log('PASS: reconstructed monthly growth, portfolio valuation, displayed quote, profitable sale and post-event fall.');
for(const name of ['Плейстейшен 2','Ворлд оф Варкрафт','Айпод','ГТА 3','Морровинд','Виндоус 98','Симс']){
 const asset=assets.find(a=>a.name===name);reset(1998+Math.floor(asset.born/12));g.m=asset.born;selected=asset.id;const before=price(selected);$('qty').value='0.001';trade(false);const cash=g.cash;assert(g.hold[selected]);
 advance();assert.notEqual(price(selected),before,name+' moves while held');
 assert(Math.abs(worth()-(cash+price(selected)*.001))<.01);renderAsset();assert.equal($('assetprice').textContent,fmt(price(selected)));
 const sellPrice=price(selected);$('qty').value='0.001';trade(true);assert(Math.abs(g.cash-(cash+sellPrice*.001))<.01);assert(!g.hold[selected]);
}
console.log('PASS: All seven early games and tech assets use rebuilt curves in displayed quotes, held value and executed sales.');
`,{...sandbox});
for(const a of actualAssets.filter(a=>a.id<sourceSeries.assets.length))for(const [m,v] of sourceSeries.assets[a.id].wordstat)if(v>0)assert.equal(a.prices[monthIndex(m)],Math.max(3,v));
const dom=actualAssets.find(a=>a.name==='Дом-2');assert(dom.prices[monthIndex('2004-08')]/dom.prices[monthIndex('2004-07')]<200);
const pcr=actualAssets.find(a=>a.name==='ПЦР-тест');assert(pcr.prices.slice(345).every(p=>p>0&&Number.isFinite(p)));assert(Math.max(...pcr.prices.slice(pcr.born))<1e7);
for(const entry of tradingAudit)for(const point of entry.corrections){const source=sourceSeries.assets.find(a=>a.name===entry.name);if(point.kind==='google-zero-estimate')assert.equal(new Map(source.google).get(point.month),0);if(point.kind==='late-source-zero-anchor')assert.equal(new Map(source.google).get('2026-09'),0)}
console.log('PASS: trading audit changes source zeros/zero anchors only; positive Wordstat observations preserved; reproduced extreme jumps repaired.');
// Sharing stays disabled until the image really loads; failures allow retry.
(async()=>{
 const img=element('sharecanvas');img.complete=false;img.naturalWidth=0;
 for(const network of ['vk','tg','x'])element('share'+network).removeAttribute=function(name){delete this[name]};
 const sharing={...sandbox,URL,AbortController,setImmediate,fetch:async()=>({ok:true,json:async()=>({url:'https://roschupka.ru/ya-u-mami-investor/share-preview/'+ 'a'.repeat(32)+'.html',shortUrl:'https://rschpk.ru/post123'})})};
 await vm.runInNewContext(code+`(async()=>{
 reset(2000);g.m=35;advance();resolveEpoch(true);shareSnapshot=makeShareSnapshot();shareWordId=null;
 const pending=renderShare();await new Promise(setImmediate);assert(!$('sharetg').href);assert.equal(typeof $('sharecanvas').onload,'function');$('sharecanvas').onload();await pending;assert($('sharetg').href.startsWith('https://t.me/share/url?'));assert.equal(new URL($('sharetg').href).searchParams.get('url'),'https://rschpk.ru/post123');assert($('sharetext').value.endsWith('https://rschpk.ru/post123'));assert($('sharecanvas').src.endsWith('.png'));
 const failed=renderShare();await new Promise(setImmediate);$('sharecanvas').onerror();await failed;assert(!$('sharetg').href);assert(!$('shareretry').hidden);
 })()`,sharing);
 console.log('PASS: sharing waits for image load and keeps links disabled with retry on image failure.');
})().catch(error=>{console.error(error);process.exitCode=1});

// VK gets its own page/image; Stories share a prepared file without losing user activation.
(async()=>{
 const shared=[],copied=[],revoked=[];let fetchFails=false,serial=0;
 class StoryURL extends URL {}
 StoryURL.createObjectURL=()=>`blob:story-test-${++serial}`;StoryURL.revokeObjectURL=url=>revoked.push(url);
 const storyNavigator={canShare:data=>data.files.length===1,share:async data=>shared.push(data),clipboard:{writeText:async text=>copied.push(text)}};
 element('storycanvas').complete=true;element('storycanvas').naturalWidth=1080;
 const storySandbox={...sandbox,AbortController,File,Blob,URL:StoryURL,navigator:storyNavigator,shared,copied,revoked,setFetchFailure:value=>{fetchFails=value},fetch:async()=>{if(fetchFails)throw new Error('offline');return {ok:true,headers:{get:()=> 'image/png'},blob:async()=>new Blob(['test image'],{type:'image/png'})}}};
 await vm.runInNewContext(code+`(async()=>{
 const url=SHARE_URL+'share-preview/'+'a'.repeat(32)+'.html',vkUrl=shareVariantUrl(url,'vk','html');
 const copyLink=$('storycopy').onclick;
 const snapshot={done:true,total:328450,startM:312,m:324,endReason:'cashout',hardcore:false,words:[]};
 const links=shareLinks(snapshot,null,url,vkUrl);
 assert.equal(new URL(links.vk).searchParams.get('url'),vkUrl);assert.equal(new URL(links.vk).searchParams.get('image'),vkUrl.replace('.html','.png'));
 assert.equal(new URL(links.tg).searchParams.get('url'),url);assert.equal(new URL(links.x).searchParams.get('url'),url);
 assert.equal(new URL(shareLinks(snapshot,null,url,'https://evil.test/vk.html').vk).searchParams.get('url'),url);
 assert.equal(shareVariantUrl('https://evil.test/share-preview/'+'a'.repeat(32)+'.html','story'),null);
 shareReadyResult={url,storyImage:shareVariantUrl(url,'story')};await openStory();
 assert(storyFile instanceof File);assert.equal(storyFile.type,'image/png');assert(!$('storydownload').hidden);assert(!$('storysend').hidden);
 await shareStoryFile();assert.equal(shared.length,1);assert.deepEqual(Object.keys(shared[0]),['files']);assert.equal(shared[0].files[0],storyFile);
 const download=$('storydownload').href;navigator.share=async()=>{const e=new Error('cancel');e.name='AbortError';throw e};await shareStoryFile();
 assert($('storystatus').textContent.includes('отменена'));assert.equal($('storydownload').href,download);assert.equal(shared.length,1);
 assert.equal(storyResultUrl,url);shareReadyResult.shortUrl='https://rschpk.ru/story123';navigator.canShare=()=>false;await openStory();assert($('storysend').hidden);assert(!$('storydownload').hidden);assert(revoked.includes(download));
 await copyLink();assert.equal(copied[0],'https://rschpk.ru/story123');assert.equal($('storylinktext').value,copied[0]);
 clearStoryAssets();assert.equal(storyFile,null);assert.equal(storyObjectUrl,null);assert($('storydownload').hidden);
 setFetchFailure(true);await openStory();assert(!$('storyretry').hidden);assert($('storydownload').hidden);assert($('storysend').disabled);
 clearStoryAssets();
 })()`,storySandbox);
 console.log('PASS: separate VK preview, unchanged Telegram/X, prepared story file, cancel, download fallback, link copy, cleanup and retry.');
})().catch(error=>{console.error(error);process.exitCode=1});

// The position cap is enforced at execution, not merely by the Maximum button.
vm.runInNewContext(code+`
tourActive=false;reset(2010);selected=0;curves[0][g.m]=10;g.cash=100000;
$('qty').value='800';trade(false);assert.equal(g.hold[0].n,800);
$('maxbuy').onclick();assert.equal(tradeQuantity(),200);
$('qty').value='200.001';renderTrade();assert($('tradeexecute').disabled);assert($('tradestatus').textContent.includes('Выпуск ограничен'));assert($('tradestatus').textContent.includes('200'));assert($('tradestatus').classList.contains('limit-warning'));
const before=JSON.stringify(g);trade(false);assert.equal(JSON.stringify(g),before);
$('qty').value='200';trade(false);assert.equal(g.hold[0].n,1000);renderTrade();assert($('maxbuy').disabled);assert.equal(maximumTradeQuantity(),0);
$('qty').value='.001';trade(false);assert.equal(g.hold[0].n,1000);
setTradeSide('sell');$('qty').value='300';trade(true);assert.equal(g.hold[0].n,700);
setTradeSide('buy');$('maxbuy').onclick();assert.equal(tradeQuantity(),300);trade(false);assert.equal(g.hold[0].n,1000);
selected=1;curves[1][g.m]=10;$('qty').value='1000';trade(false);assert.equal(g.hold[1].n,1000);assert.equal(g.hold[0].n,1000);
selected=0;g.hold[0]={n:999.999,cost:9999.99};$('maxbuy').onclick();assert.equal(tradeQuantity(),.001);trade(false);assert(Math.abs(g.hold[0].n-1000)<1e-10);
g.hold[0]={n:800,cost:8000};g.cash=123.459;$('maxbuy').onclick();assert.equal(tradeQuantity(),12.345);
// Old saves above the cap retain their holdings and can sell normally.
g.hold[0]={n:1500,cost:15000};assert.equal(maximumTradeQuantity(),0);$('qty').value='1';const old=JSON.stringify(g);trade(false);assert.equal(JSON.stringify(g),old);setTradeSide('sell');$('maxbuy').onclick();assert.equal(tradeQuantity(),1500);trade(true);assert(!g.hold[0]);
reset(1998,true);selected=0;g.cash=1e9;g.hold[0]={n:1000,cost:1000};$('qty').value='1';trade(false);assert.equal(g.hold[0].n,1000);
reset(2010);selected=0;g.cash=1e9;$('qty').value='1000';renderTrade();assert(!$('tradeexecute').disabled);g.hold[0]={n:1,cost:10};trade(false);assert.equal(g.hold[0].n,1);assert.equal(g.trades.length,0);
assert(tourSteps.find(s=>s.stages).stages.quantity.practiceText('Дюна').includes('Купим немного слова «Дюна».'));
console.log('PASS: 1000-unit aggregate cap, repeat-buy rejection, form warning, cash/holdings-aware Maximum, fractional room, freed room after sale, separate words, legacy oversized holdings and hardcore.');
`,{...sandbox});

// Responsive navigation uses the real ledger/clock, not the review mockup.
const mobileWindow={...sandbox.window,innerWidth:390,innerHeight:844,scrollY:0,scrollTo({top}){this.scrollY=top}};
vm.runInNewContext(code+`
reset(2016);setRunning(false);showCenter('portfolio');setCapitalMode('words');assert.equal(capitalMode,'capital');
{
 let updates=0;
 const updatePanel=renderMobileControls;
 renderMobileControls=()=>{updates++;updatePanel()};
 render();
 assert.equal(updates,1,'a full render updates the mobile controls once');
 renderMobileControls=updatePanel;
}
window.innerWidth=1440;renderCenter();setCapitalMode('words');assert.equal(capitalMode,'words');window.innerWidth=390;renderCenter();assert.equal(capitalMode,'portfolio');
setRunning(true);$('mobilesettings').onclick();assert.equal(centerView,'settings');assert(!$('settingspanel').hidden);assert($('assetpanel').hidden);assert($('portfoliopanel').hidden);assert($('newspanel').hidden);assert(running);
$('mobilehelp').onclick();assert($('intro').open);$('intro').close();
$('mobilerecords').onclick();assert($('result').open);$('result').close();assert.equal(centerView,'settings');
$('mobilerestart').onclick();assert($('intro').open);$('intro').close();assert.equal(g.startM,216);
window.innerWidth=1440;renderCenter();assert.equal(centerView,'portfolio');assert($('settingspanel').hidden);window.innerWidth=390;
reset(2016);setRunning(false);showCenter('market');$('search').value='Пей';filter='owned';window.scrollY=951;
previewWord(1);assert.equal(centerView,'asset');assert.equal(selected,1);assert.equal(window.scrollY,0);assert.equal(mobileReturnView,'market');
$('qty').value='.125';const before=g.cash;trade(false);assert.equal(g.hold[1].n,.125);assert($('market').innerHTML.includes('class="word-owned"'));assert(g.cash<before);assert.equal($('mobilecash').textContent,fmt(g.cash));
$('mobileback').onclick();assert.equal(centerView,'market');assert.equal(window.scrollY,951);assert.equal($('search').value,'Пей');assert.equal(filter,'owned');
showCenter('portfolio');window.scrollY=420;pick(1);assert.equal(mobileReturnView,'portfolio');$('mobileback').onclick();assert.equal(centerView,'portfolio');assert.equal(window.scrollY,420);
showCenter('news');assert.equal(centerView,'news');assert(!$('newspanel').hidden);assert($('assetpanel').hidden);assert.equal(newsReadMonth,g.m);assert($('mobilenewsdot').hidden);
showCenter('market');assert($('newspanel').hidden);assert.equal($('chartpanel').parentElement,$('assetpanel'));
window.innerWidth=1440;showCenter('market');assert(!$('newspanel').hidden);assert(!$('assetpanel').hidden);assert.equal($('assetpanel').parentElement,$('marketview'));window.innerWidth=390;
reset(1998);setRunning(true);openMobileTime();assert(!running);assert($('mobiletime').open);setGameSpeed(16);assert.equal(speed,16);assert.equal($('mobilepace').textContent,'Время х16');assert($('mobiletimehint').textContent.includes('3,75'));$('mobiletime').close();finishMobileTime();assert(running);
setRunning(false);openMobileTime();setGameSpeed(4);$('mobiletime').close();finishMobileTime();assert(!running);assert.equal(speed,4);
reset(1998);openMobileTime();$('mobileskipyear').onclick();finishMobileTime();for(let i=1;i<=12;i++)loop(i*250);assert.equal(g.m,12);assert(!running);assert.equal(skipUntil,null);assert($('mobilemonth').textContent.includes('1999'));
reset(2000);openMobileTime();$('mobileskipyear').onclick();finishMobileTime();for(let i=1;i<=12;i++)loop(i*250);assert.equal(g.m,36);assert.equal(g.pendingEpoch,36);assert(!running);assert($('epoch').open);resolveEpoch(false);
reset(2010);const nextNews=events.find(e=>e.major&&e.m>g.m&&e.m<=g.m+12);assert(nextNews);openMobileTime();$('mobileskipyear').onclick();finishMobileTime();for(let i=1;i<=12;i++)loop(i*250);assert.equal(g.m,156);assert(g.m>nextNews.m);assert(!running);
reset(2026);g.m=347;g.equity=Array(12).fill(INITIAL);openMobileTime();$('mobileskipyear').onclick();finishMobileTime();loop(250);assert(g.done);assert.equal(g.m,348);assert(!running);assert($('mobileskipyear').disabled);assert($('mobilepause').textContent==='■');
reset(1998,true);openMobileTime();assert(running);assert($('mobilepause').disabled);assert($('mobileskipyear').disabled);setGameSpeed(16);assert.equal(speed,1);$('mobileskipyear').onclick();assert.equal(skipUntil,null);g.hardcoreStartedAt=Date.now()-HARDCORE_MONTH_MS-100;syncHardcore();assert.equal(g.m,1);assert($('mobilepace').textContent.includes('HARDCORE'));
g.m=347;g.hardcoreStartedAt=Date.now()-29*3600000-100;syncHardcore();assert(g.done);assert(!$('mobiletime').open);finishMobileTime();assert(!running);
reset(2016);showCenter('market');startTutorial();for(let i=0;i<tourSteps.length;i++){tourIndex=i;renderTutorial();const step=currentTourStep();assert.equal(centerView,step.view);if(i===1)assert.equal(step.target,'marketpanel');if(i===3){assert.equal(centerView,'asset');assert(!$('assetpanel').hidden)}if(i===5){assert.equal(centerView,'news');assert(!$('newspanel').hidden)}if(i===6)assert.equal(step.target,'mobiletop')}
finishTutorial();assert.equal(centerView,'market');assert(running);assert.equal(INTRO_COPY_EDITOR,${editorEnabled});
console.log('PASS: mobile search/filter/scroll return, portfolio origin, ledger transactions, news state, desktop transition; real speed/pause/resume and year skipping through news, with epoch/final stops; hardcore locks/wall clock; mobile onboarding targets.');
`,{...sandbox,window:mobileWindow});

// Annual reviews, voluntary settlement and the real onboarding purchase.
vm.runInNewContext(code+`
assert.deepEqual(Array.from(GAME_DATA.reviews,r=>r.year),Array.from({length:29},(_,i)=>1998+i));
for(const review of GAME_DATA.reviews)for(const uid of review.news){const n=GAME_DATA.news.find(n=>n.uid===uid);assert(n&&n.date.startsWith(String(review.year)))}
for(let year=1998;year<=2026;year++){
 reset(year);g.m=(year-1998)*12+11;g.equity=Array(12).fill(INITIAL);advance();
 assert($('epoch').open);assert.equal(Number($('epochyear').textContent),year);assert($('reviewtext').textContent.length>40);assert.equal($('reviewtitle').textContent,GAME_DATA.reviews.find(r=>r.year===year).lead);assert.equal($('reviewhidewrap').hidden,true);
 assert.equal($('reviewimage').src,GAME_DATA.reviews.find(r=>r.year===year).image);assert($('reviewimage').src.startsWith('data:image/webp;base64,UklGR'));assert.equal($('reviewimage').alt,'Новогодняя комната, '+year+' год');
 if(year<2026){assert.equal(g.pendingEpoch,g.m);const m=g.m;advance();assert.equal(g.m,m);assert(!running);resolveEpoch(false);assert(running)}
 else{assert(g.done);assert($('epochcashout').hidden);const count=read(RK,[]).length;resolveEpoch(false);assert($('result').open);assert.equal(read(RK,[]).length,count);$('result').close()}
}
// Annual result uses consecutive year boundaries, including the portfolio valuation.
for(const [end,label,amount] of [[521455,'В этом году вы заработали',221455],[100000,'В этом году вы потеряли',200000],[300000,'В этом году ваш капитал не изменился',0]]){
 reset(2005);g.m=(2007-1998)*12;g.equity=Array(25).fill(INITIAL);g.equity[12]=300000;g.equity[24]=end;g.cash=999999;
 showEpoch();assert.equal($('reviewresultlabel').textContent,label);assert.equal($('reviewtotal').textContent,(end>300000?'+':end<300000?'-':'')+fmt(amount));assert.equal($('reviewtotal').className,end>300000?'gain':end<300000?'loss':'');$('epoch').close();
}
reset(2026);g.equity=Array(12).fill(INITIAL);g.cash=INITIAL+123.45;g.m=347;advance();assert(g.done);assert.equal($('reviewtotal').textContent,'+'+fmt(123.45));$('epoch').close();
reset(2005);pick(0);$('qty').value='.1';trade(false);for(let i=0;i<12;i++)advance();const annualGain=Math.round((worth()-INITIAL)*100)/100;assert.equal($('reviewtotal').textContent,(annualGain>0?'+':annualGain<0?'-':'')+fmt(Math.abs(annualGain)));assert.equal(g.trades.length,1,'unsold portfolio change counts in annual result');$('epoch').close();
reset(2005);g.m=24+(2005-1998)*12;showEpoch();assert.equal($('reviewtitle').textContent,GAME_DATA.reviews.find(r=>r.year===2006).lead);assert($('reviewhidewrap').hidden);$('epoch').close();
// Hide future annual pauses from the third completed year of this party only.
reset(2010);for(let year=2010;year<=2012;year++){g.m=(year-1998)*12+11;advance();assert.equal($('reviewhidewrap').hidden,year<2012);if(year<2012)resolveEpoch(false)}
$('reviewhide').checked=true;$('reviewhide').onchange();assert(g.hideYearReviews);assert(read(KEY,{}).hideYearReviews);assert($('epoch').open);resolveEpoch(false);
g.m=(2014-1998)*12-1;advance();assert(!$('epoch').open);assert(!g.pendingEpoch&&running);const hiddenMonth=g.m;advance();assert.equal(g.m,hiddenMonth+1);
g.m=TOTAL-1;advance();assert(g.done&&$('result').open&&!$('epoch').open);$('result').close();
reset(2010);assert(!g.hideYearReviews);g.m=(2013-1998)*12;showEpoch();$('reviewhide').checked=true;$('reviewhide').onchange();$('reviewhide').checked=false;$('reviewhide').onchange();assert(!g.hideYearReviews);$('epoch').close();g.m=(2014-1998)*12-1;advance();assert($('epoch').open);resolveEpoch(false);
reset(1998,true);g.m=35;advance();assert(!$('reviewhidewrap').hidden&&running);$('reviewhide').checked=true;$('reviewhide').onchange();resolveEpoch(false);g.m=47;advance();assert(running&&!g.pendingEpoch&&!$('epoch').open);g.m=TOTAL-1;advance();assert(g.done&&$('result').open);$('result').close();
reset();g.m=5;g.equity=Array(6).fill(INITIAL);pick(0);$('qty').value='.125';trade(false);const total=worth(),trades=g.trades.length;
setRunning(true);openCashout();assert(!running&&$('cashoutdialog').open);cancelCashout();assert(running&&!g.done);
setRunning(false);openCashout();cancelCashout();assert(!running);
openCashout();finishCashout();assert(g.done);assert.equal(g.endReason,'cashout');assert.equal(g.m,5);assert.equal(Object.keys(g.hold).length,0);assert(Math.abs(g.cash-total)<1e-6);assert.equal(g.trades.length,trades+1);const count=read(RK,[]).length;finishCashout();assert.equal(read(RK,[]).length,count);assert.equal(read(KEY,null),null);
reset();openCashout();finishCashout();assert(g.done&&g.cash===INITIAL&&g.trades.length===0);
reset(1998,true);openCashout();assert(!$('cashoutdialog').open);assert($('cashout').hidden&&$('mobilecashout').hidden);g.m=11;advance();assert(!g.pendingEpoch&&running);assert($('epoch').open&&$('epochcashout').hidden);resolveEpoch(true);assert(!g.done);g.m=23;advance();assert.equal(Number($('epochyear').textContent),1999);assert(running);resolveEpoch(false);assert(!$('epoch').open&&running);
for(let year=1998;year<=2026;year++){reset(year);const options=tutorialCandidates();assert(options.length);for(const a of options){assert(a.born<=g.m);assert(price(a.id)*.001<=Math.min(g.cash,10000),'starter example permits a minimum lot')}}
// Starter examples must reward the first month modestly for every scenario seed.
for(let year=1998;year<=2026;year++)for(const seed of [1,42,1998,2026,999998]){
 reset(year);g.seed=seed;buildEvents();startTutorial();const a=tutorialCandidates()[0],m=g.m,change=price(a.id,m+1)/price(a.id,m)-1;
 assert.equal(a.name,TUTORIAL_WORDS[year-1998]);assert(a.born<=m);assert(change>=.01&&change<=.06,year+' starter gain must be between 1% and 6%');
 assert(!events.some(e=>e.fiction&&e.ids.includes(a.id)&&m+1-e.m>0&&m-e.m<24),year+' starter gain must not depend on random news');
 assert(price(a.id)*.001<=Math.min(g.cash,10000),'starter example permits a minimum lot');finishTutorial();
}
window.innerWidth=1280;reset();startTutorial();tourIndex=1;renderTutorial();assert.equal(currentTourStep().title,'Рынок слов');assert.equal(tutorialCandidates().length,1);const choice=tutorialCandidates()[0].id,before=g.cash;chooseTutorialWord(choice);assert(!Number.isInteger(g.tutorialChoice));trade(false);assert.equal(g.cash,before);
tourIndex=2;renderTutorial();assert(tutorialInteractive());assert.equal(tourPracticeStage,'choose');assert($('tournext').disabled);$('tournext').onclick();assert.equal(tourIndex,2);assert.equal(marketSelected,choice);previewWord(assets.find(a=>a.id!==choice&&a.born===0).id);assert.equal(tourPracticeStage,'choose');previewWord(choice);assert.equal(tourPracticeStage,'graph');assert.equal(selected,choice);assert.equal(openTabs.length,0);assert.equal(centerView,'market');$('qty').value='1';assert.equal(currentTourStep().target,'chartpanel');trade(false);assert.equal(g.cash,before);$('tournext').onclick();assert.equal(tourPracticeStage,'quantity');assert($('tournext').disabled);$('tournext').onclick();assert.equal(tourIndex,2);assert.equal(tradeSide,'buy');$('qty').value='0.001';$('qty').oninput();assert(!$('tradeexecute').disabled);$('tradeexecute').onclick();assert(g.tutorialBought);assert(g.hold[choice].n>=.001);assert.equal(g.trades.length,1);assert(g.cash<before&&g.cash>=before-10000);assert(!running&&g.tutorialPending);assert(Math.abs(worth()-INITIAL)<1e-6);$('tradeexecute').onclick();trade(true);assert.equal(g.trades.length,1);
assert.equal(tourIndex,3);assert($('tournext').disabled);$('tournext').onclick();assert.equal(tourIndex,3);showCenter('portfolio');assert.equal(tourIndex,4);assert.equal(centerView,'portfolio');assert.equal(currentTourStep().target,'holdingssection');finishTutorial();assert(g.hold[choice]&&running);
reset(2001);startTutorial();tourIndex=2;renderTutorial();assert.equal(assetById[g.tutorialChoice].name,'Дюна');const example=g.tutorialChoice;previewWord(example);pick(example);assert.equal(tourPracticeStage,'graph');assert.equal(openTabs.length,0);$('tournext').onclick();$('maxbuy').onclick();const maxq=tradeQuantity();$('tradeexecute').onclick();assert.equal(g.hold[example].n,maxq);assert(g.tutorialBought);$('tourback').onclick();$('tournext').onclick();assert(g.tutorialBought);finishTutorial();
reset(2016);const advice=tutorialRecommendation(),candidate=tutorialCandidates()[0].id;for(const prices of Object.values(curves))for(let m=g.m+1;m<prices.length;m++)prices[m]=1e12;assert.equal(tutorialRecommendation(),advice,'recommendation cannot use future quotes');assert.equal(tutorialCandidates()[0].id,candidate);
g.tutorialChoice=candidate;g.m=assetById[candidate].born;
assert(tutorialRecommendation().includes('только одна точка на графике'));
g.m++;curves[candidate][g.m-1]=100;
for(const [quote,expected] of [[98,'подешевело на 2,0%'],[100,'не изменилась'],[102,'подорожало на 2,0%']]){
 curves[candidate][g.m]=quote;assert(tutorialRecommendation().includes(expected));
}
reset(2026);filter='all';render();const ids=Array.from($('market').innerHTML.matchAll(/data-id="(\\d+)"/g),m=>Number(m[1]));const expected=marketAssets.filter(a=>a.born<=g.m).sort((a,b)=>a.name.localeCompare(b.name,'ru',{sensitivity:'base',numeric:true})).map(a=>a.id);assert.deepEqual(ids,expected);assert(!$('pixeloffice').innerHTML.includes('office-caption'));
console.log('PASS: all 29 annual reviews, last-year result, voluntary fractional/empty settlement and cancel, hardcore continuing reviews, valid tutorial choices in every start year, one real purchase and alphabetic market.');
`,{...sandbox});

vm.runInNewContext(code+`
reset(2020);
const practice=tourSteps.splice(tourSteps.findIndex(step=>step.stages),1)[0];
const portfolio=tourSteps.splice(tourSteps.findIndex(step=>step.waitForView==='portfolio'),1)[0];
tourSteps.splice(1,0,practice,portfolio);
startTutorial();$('tournext').onclick();
const id=g.tutorialChoice;
assert.equal(tourIndex,1);assert(tutorialInteractive());assert($('tournext').disabled);
const rows=()=>Array.from($('market').innerHTML.matchAll(/data-id="(\\d+)"/g),m=>Number(m[1]));
assert.equal(rows()[0],id);
assert.equal(rows().filter(n=>n===id).length,1);
assert.equal($('tourtext').textContent,'Начнём со слова «'+assetById[id].name+'». Нажмите на него в первой строке списка.');
$('search').value='слово вне игры';renderMarket();
assert.deepEqual(rows(),[id],'the tutorial example remains accessible after a different search');
$('search').value='';renderMarket();
previewWord(id);assert.equal(currentTourStep().target,'chartpanel');
$('tourback').onclick();assert.equal(currentTourStep().target,'marketpanel');
assert.equal(rows()[0],id,'going back pins the same example again');
previewWord(id);$('tournext').onclick();
assert.equal(currentTourStep().target,'tradepanel');
$('qty').value='0.001';$('tradeexecute').onclick();assert.equal(g.trades.length,1);
$('tournext').onclick();assert.equal(tourIndex,2);assert($('tournext').disabled);
$('portfoliohome').onclick();assert.equal(tourIndex,3);assert.equal(g.trades.length,1);
finishTutorial();
assert(!$('market').innerHTML.includes('tutorial-choice'));
assert.deepEqual(rows(),marketAssets.filter(a=>a.born<=g.m).sort((a,b)=>a.name.localeCompare(b.name,'ru',{sensitivity:'base',numeric:true})).map(a=>a.id),'normal market order resumes');
console.log('PASS: moving the purchase and portfolio steps preserves their rules and relative navigation.');
`,{...sandbox});

{
 const approved=JSON.parse(fs.readFileSync(path.join(root,'data/extra-market-words.json'),'utf8'));
 const {sandbox: marketSandbox}=createGameSandbox({assert,approved,AbortController});
 vm.runInNewContext(code+String.raw`
 const secrets=assets.filter(a=>a.searchOnly);
 assert.deepEqual(secrets.map(a=>a.name),['гугл','я','порно','слон','говно']);
 assert.equal(marketAssets.length,178);
 const yandex=marketAssets.find(a=>a.name==='Яндекс');
 assert.equal(yandex.born,0);
 assert(!events.some(e=>e.ids.some(id=>assetById[id].searchOnly)));
 for(const word of approved){
  const asset=assetById[word.id];
  assert.equal(asset.listed,word.listed);
  for(let month=0;month<TOTAL;month++)
   assert.equal(price(asset.id,month),month<asset.born?0:word.prices[month-asset.born],word.name+' / '+month);
 }
 function searchMarket(term){
  $('search').value=term;
  $('search').oninput();
  return Array.from($('market').innerHTML.matchAll(/data-id="(\d+)"/g),match=>Number(match[1]));
 }
 reset(2026);filter='all';
 const namesById={14:'ЖЖ',83:'Гарольд скрывающий боль',97:'Это фиаско братан',107:'ЧМ',136:'О повезло повезло',178:'Милан Кортина'};
 for(const [key,label] of Object.entries(namesById)){
  const id=Number(key),source=GAME_DATA.assets.find(a=>a.id===id);
  assert.equal(assetById[id].name,label);
  assert(searchMarket(label).includes(id));assert(searchMarket(source.name).includes(id));
  assert.strictEqual(assetById[id].prices,source.prices);
 }
 const legacyRecord={...makeShareSnapshot(),done:true,words:[{id:14,name:'ЖЖ (Живой журнал)',profit:10}]};
 openShare(legacyRecord);
 assert.equal(shareSnapshot.words[0].name,'ЖЖ');
 assert.equal(legacyRecord.words[0].name,'ЖЖ (Живой журнал)');
 $('sharebox').close();
 for(const width of [1280,390]){
  window.innerWidth=width;
  reset(1998);
  filter='owned';
  const filterHint='С этим фильтром ничего не нашлось. Выберите «Все», чтобы искать по всему рынку.';
  const catalogHint='Ничего не найдено. Всего на рынке 178 слов, новые появляются по ходу партии.';
  for(const term of ['Яндекс','  Янд  ','гугл']){
   assert.deepEqual(searchMarket(term),[]);
   assert($('market').innerHTML.includes(filterHint));
  }
  for(const term of ['Биткоин','слон','гуг','несуществующее слово']){
   assert.deepEqual(searchMarket(term),[]);
   assert($('market').innerHTML.includes(catalogHint));
  }
  searchMarket('Яндекс');filter='all';renderMarket();
  assert($('market').innerHTML.includes('data-id="'+yandex.id+'"'));
  for(const a of secrets){
   reset(Number(a.listed.slice(0,4)));
   assert.equal(g.m,a.born);
   if(a.born>0){
    g.m--;assert(!searchMarket(a.name).includes(a.id));
    $('toast').textContent='';g.hideYearReviews=true;advance();
    assert(!$('toast').textContent.split(': ').pop().split(', ').includes(a.name));
   }
   for(const mode of ['all','owned','growth','new']){
    filter=mode;assert(!searchMarket('').some(id=>assetById[id].searchOnly));
   }
   filter='all';assert(searchMarket('').includes(yandex.id));
   assert(!searchMarket(a.name.slice(0,-1)).includes(a.id));
   assert(!searchMarket(a.name+'а').includes(a.id));
   assert.equal(searchMarket(' '+a.name.toUpperCase()+' ')[0],a.id);
   assert(!tutorialCandidates().some(word=>word.searchOnly));
   render();assert(!$('tickergroup').innerHTML.includes('>'+a.name+'</span>'));
   previewWord(a.id);if(!isMobile())$('openpreview').onclick();
   assert.equal($('assetname').textContent,a.name);assert.equal(chartPoints.length,1);
   assert($('achievementnotice').hidden);assert(!earnedAchievements().length);
   $('qty').value='0';trade(false);assert(!earnedAchievements().length);
   assert(!$('feed').innerHTML.includes('data-achievement'));
   $('qty').value='0.001';$('tradeexecute').onclick();
   assert(!$('achievementnotice').hidden);assert(running);
   const headline=a.achievement.split(': ').at(-1);
   for(const id of ['achievementcontent','feed'])assert($(id).innerHTML.includes('Разблокировано достижение:</span>'));
   assert($('achievementcontent').innerHTML.includes(headline));
   assert($('feed').innerHTML.includes(headline));assert.equal(earnedAchievements().length,1);
   $('achievementclose').onclick();assert($('achievementnotice').hidden);
   assert.equal(g.hold[a.id].n,.001);assert.equal(read(KEY,null).hold[a.id].n,.001);
   assert($('holdings').innerHTML.includes('data-id="'+a.id+'"'));
   assert(!searchMarket('').includes(a.id));assert(wordResults().some(word=>word.id===a.id));
   $('sell').onclick();$('qty').value='0.001';$('tradeexecute').onclick();
   assert(!g.hold[a.id]);assert(Math.abs(g.cash-INITIAL)<1e-6);
   const firstMonth=g.m;g.m++;$('buy').onclick();$('qty').value='0.001';$('tradeexecute').onclick();
   assert($('achievementnotice').hidden);assert.deepEqual(earnedAchievements().map(t=>t.m),[firstMonth]);
   assert.equal($('feed').innerHTML.split('data-achievement=').length,2);
  }
 }
 reset(1998,true);pick(yandex.id);$('qty').value='0.001';trade(false);
 assert(!earnedAchievements().length);assert($('achievementnotice').hidden);
 pick(secrets[0].id);$('qty').value='0.001';trade(false);assert(!$('achievementnotice').hidden);
 assert(running&&g.hardcore);assert.deepEqual(read(KEY,null),{hardcoreRestart:true});
 reset(2009);assert($('achievementnotice').hidden);assert(!earnedAchievements().length);
 for(const a of [secrets[0],secrets[1]]){
  pick(a.id);$('qty').value='0.001';trade(false);
 }
 assert($('achievementcontent').innerHTML.includes('гуглю в Яндексе'));
 $('achievementclose').onclick();assert($('achievementcontent').innerHTML.includes('инвестирую в себя'));
 assert($('feed').innerHTML.indexOf('инвестирую в себя')<$('feed').innerHTML.indexOf('гуглю в Яндексе'));
 assert(!events.some(event=>event.achievement));
 console.log('PASS: six approved price histories, public Yandex and five exact-search words; unlock dates, hidden listings/ticker, desktop/mobile discovery, trades and saved holdings.');
 `,marketSandbox);
}

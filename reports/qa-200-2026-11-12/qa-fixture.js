// QA-only state setup. Production HTML/JS/CSS are untouched.
const qp=new URLSearchParams(location.search),screen=qp.get('screen')||'market',year=+(qp.get('year')||2026),hc=qp.has('hc');
for(const d of document.querySelectorAll('dialog[open]'))d.close();
tourActive=false;reset(year,hc);setRunning(false);
// Fixture trades use the game's actual trade path.
if(!['intro','tutorial'].includes(screen))for(const a of assets.filter(a=>a.born<=g.m).slice(0,12)){selected=a.id;tradeSide='buy';$('qty').value='.001';trade(false)}
if(screen==='intro')openStartPicker();
if(screen==='market')showCenter('market');
if(screen==='portfolio')showCenter('portfolio');
if(screen==='asset'){pick(assets.find(a=>a.name==='Чемпионат мира по футболу (ЧМ)').id)}
if(screen==='news')showCenter(isMobile()?'news':'market');
if(screen==='settings')showCenter(isMobile()?'settings':'portfolio');
if(screen==='time'){showCenter('market');openMobileTime()}
if(screen==='cashout')openCashout();
if(screen==='review'){g.m=(year-1998+1)*12;g.equity=Array(13).fill(INITIAL);g.equity[12]=INITIAL+123456.78;g.pendingEpoch=g.m;showEpoch()}
if(screen==='result'){finishCashout()}
if(screen==='result-large'){g.cash=1e18;finishCashout()}
if(screen==='result-loss'){g.cash=0;g.hold={};finishCashout()}
if(screen==='records'){finishCashout();$('result').close();$('records').click()}
if(screen==='tutorial'){startTutorial();tourIndex=+(qp.get('step')||0);renderTutorial();if(qp.has('stage')){tourPracticeStage=qp.get('stage');renderTutorial()}}
if(hc)g.hardcoreStartedAt=Date.now()-g.m*HARDCORE_MONTH_MS;
const marker=document.createElement('span');marker.id='qa-ready';marker.hidden=true;marker.textContent=JSON.stringify({screen,year,hc,width:innerWidth,height:innerHeight,m:g.m,selected,price:price(selected)});document.body.append(marker);

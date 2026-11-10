/* Offline balance audit. Uses the current game's own pricing, validation,
   trades, monthly clock and epoch resolution; no browser or network. */
'use strict';
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert'),crypto=require('crypto');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'slovo.html'),'utf8');
const code=html.split('<script>')[1].split('</script>')[0];
const data=JSON.parse(code.match(/const GAME_DATA=(.*);\nconst assets=/s)[1]);
assert.deepStrictEqual(data,JSON.parse(fs.readFileSync(path.join(root,'data/game-data.json'),'utf8')));
const names=['hash','buildEvents','price','worth','tradeQuantity','maximumTradeQuantity','validateTrade','trade','reset','advance','resolveEpoch'];
const functions=names.map(name=>{
 const start=code.indexOf('function '+name+'(');assert(start>=0,name);
 return name==='validateTrade'?code.slice(start,code.indexOf('\nfunction ',start+1)):code.slice(start,code.indexOf('\n',start));
}).join('\n');
const ctx=vm.createContext({data,assert});
vm.runInContext(`'use strict';
const TOTAL=348,INITIAL=100000,POSITION_LIMIT=${Number(code.match(/POSITION_LIMIT=(\d+)/)?.[1]||Number.MAX_SAFE_INTEGER)},EPOCH_YEARS=[2001,2005,2010,2015,2020,2023,2025],GAME_DATA=data,assets=data.assets;
let mobileScroll,mobileReturnView,newsReadMonth,mobileTimeResume;
let g,events=[],curves=[],selected=0,marketSelected=0,centerView,openTabs,capitalMode,tradeSide,filter,speed,acc,skipUntil,running,tourActive=false;
const nodes=new Map(),$=id=>{if(!nodes.has(id))nodes.set(id,{value:'',checked:false,close(){},classList:{toggle(){}}});return nodes.get(id)};
const document={querySelectorAll:()=>[]};
function save(){}function render(){}function toast(){}function record(){}function showResult(){}function showEpoch(){}function syncHardcore(){}function setRunning(v){running=v}const fmt=String,units=String;
${functions}
// Pricing depends only on seed and the immutable data, not the start year.
// Cache the actual buildEvents output to avoid rebuilding it for every policy.
const originalBuildEvents=buildEvents,curveCache=new Map();
buildEvents=function(){if(!curveCache.has(g.seed)){originalBuildEvents();curveCache.set(g.seed,{curves,events})}else{({curves,events}=curveCache.get(g.seed))}};
function runBalance(config){
 Math.random=()=>(config.seed+.1)/999999;reset(config.year);assert.equal(g.seed,config.seed);
 const history=[],rejected=[],byName=name=>assets.find(a=>a.name===name),start=g.m;
 let firstQuadrillion=null,maximum=INITIAL;
 function execute(id,n,sell){
  if(n<.001)return;
  selected=id;tradeSide=sell?'sell':'buy';$('qty').value=String(n);
  const result=validateTrade(sell);
  if(result.reason){rejected.push({m:g.m,name:assets[id].name,quantity:n,sell,reason:result.reason});return}
  trade(sell);
 }
 function liquidate(){for(const [id,h] of Object.entries(g.hold))execute(+id,h.n,true)}
 function allocate(ids){
  const budget=g.cash/ids.length;
  for(const id of ids){
   selected=id;tradeSide='buy';
   // Equal budget with a tiny floating-point reserve, rounded to game lot size.
   const q=Math.max(0,Math.min(Math.floor((POSITION_LIMIT-(g.hold[id]?.n||0)+1e-9)*1000)/1000,Math.floor(Math.min(g.cash,budget)*(1-1e-12)/price(id)*1000)/1000));
   execute(id,q,false);
  }
 }
 const seasonal=config.strategy==='season_september'?[['Третье сентября',7,8]]:
  config.strategy==='season_calendar'?[['Евровидение',3,4],['ЕГЭ',4,5],['Третье сентября',7,8]]:[];
 while(!g.done){
  const m=g.m,month=m%12;
  if(config.strategy==='hold_market'&&m===start)allocate(assets.filter(a=>a.born<=m).map(a=>a.id));
  if(config.strategy==='new_batch'){
   const ids=assets.filter(a=>m===start?a.born<=m:a.born===m).map(a=>a.id);
   if(ids.length){liquidate();allocate(ids)}
  }
  if(config.strategy==='new_window'){
   liquidate();allocate(assets.filter(a=>a.born<=m&&a.born>m-12).map(a=>a.id));
  }
  for(const [name,buy,sell] of seasonal){
   const a=byName(name);assert(a,name);
   if(a.born>m)continue;
   if(month===sell&&g.hold[a.id])execute(a.id,g.hold[a.id].n,true);
   if(month===buy)allocate([a.id]);
  }
  const total=worth();assert(Number.isFinite(total)&&g.cash>=0,'finite wealth and non-negative cash');
  if(total>=1e15&&firstQuadrillion===null)firstQuadrillion=m;
  maximum=Math.max(maximum,total);history.push({m,total,cash:g.cash,positions:Object.keys(g.hold).length});
  advance();if(g.pendingEpoch)resolveEpoch(false);
 }
 const final=worth();if(final>=1e15&&firstQuadrillion===null)firstQuadrillion=g.m;
 maximum=Math.max(maximum,final);history.push({m:g.m,total:final,cash:g.cash,positions:Object.keys(g.hold).length});
 const sales=g.trades.filter(t=>t.sell).map(t=>({name:assets[t.id].name,m:t.m,proceeds:t.n*t.p,profit:t.profit,roi:t.profit/(t.n*t.p-t.profit)})).sort((a,b)=>b.profit-a.profit);
 return {...config,final,maximum,firstQuadrillion,trades:g.trades.length,rejections:rejected.length,rejected:rejected.slice(0,8),history,sales:sales.slice(0,10),log:g.trades.map(t=>({...t,name:assets[t.id].name}))};
}
`,ctx);
const years=[1998,2004,2011,2018,2023],seeds=[1,42,1998,2026,999998];
const strategies=['hold_market','new_batch','new_window','season_september','season_calendar'];
const runs=[];
for(const strategy of strategies){
 for(const year of years)for(const seed of seeds){ctx.config={strategy,year,seed};runs.push(vm.runInContext('runBalance(config)',ctx))}
 console.log('Completed',strategy);
}
// With fixed dates, no future prices are used by any policy above. Annual
// schedules are assumptions known before play, not fitted to future curves.
const roundTrips=vm.runInContext(`(()=>{
 const results=[];for(const year of [2018,2023]){
  reset(year);g.m=(year-1998)*12+8;selected=assets.find(a=>a.name==='Третье сентября').id;
  for(let i=0;i<1000;i++){
   tradeSide='buy';$('qty').value=String(maximumTradeQuantity());trade(false);
   tradeSide='sell';$('qty').value=String(g.hold[selected].n);trade(true);
  }
  assert(Math.abs(worth()-INITIAL)<.01,'same-month trades cannot generate material profit');
  results.push({year,cycles:1000,initial:INITIAL,final:worth()});
 }return results;
})()`,ctx);
for(const run of runs){for(const t of run.log)assert(t.m>=data.assets[t.id].born&&t.m<348);assert.equal(run.rejections,0,'no ignored rejected trades')}
const summaries=strategies.flatMap(strategy=>years.map(year=>{
 const r=runs.filter(r=>r.strategy===strategy&&r.year===year).sort((a,b)=>a.final-b.final);
 return {strategy,year,min:r[0].final,median:r[2].final,max:r[4].final,quadrillions:r.filter(r=>r.final>=1e15).length,everQuadrillions:r.filter(r=>r.maximum>=1e15).length,minTrades:Math.min(...r.map(r=>r.trades)),maxTrades:Math.max(...r.map(r=>r.trades)),rejections:r.reduce((n,r)=>n+r.rejections,0)};
}));
const representatives=strategies.map(strategy=>runs.filter(r=>r.strategy===strategy).sort((a,b)=>b.final-a.final)[0]);
const result={date:new Date().toISOString().slice(0,10),html_sha256:crypto.createHash('sha256').update(html).digest('hex'),years,seeds,strategies,initial:100000,threshold:1e15,roundTrips,summaries,runs:runs.map(({history,log,sales,...r})=>r),representatives};
fs.writeFileSync(path.resolve(root,process.argv[2]||'reports/balance-audit-latest.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(summaries,null,2));

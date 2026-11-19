'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const out=__dirname,cwd=path.resolve(out,'../..');
const report=fs.readFileSync(path.join(out,'index.html'),'utf8');
const series=JSON.parse(report.split('const all=')[1].split(';\nconst $')[0]);
const prices=series.find(a=>a.name==='порно').p;
const {createGameSandbox}=require(path.join(cwd,'scripts/tests/game-sandbox.cjs'));
const {sandbox}=createGameSandbox({assert});
Object.assign(sandbox,{candidate:prices});
const ctx=vm.createContext(sandbox);
const html=fs.readFileSync(path.join(cwd,'slovo.html'),'utf8');
vm.runInContext(html.split('<script>')[1].split('</script>')[0],ctx);
const result=vm.runInContext(`
render=renderMobileControls=save=record=showResult=showEpoch=toast=()=>{};
const marketAssets=assets.slice();
const a={id:Math.max(...assets.map(x=>x.id))+1,name:'порно',prices:candidate.slice(),born:0};assets.push(a);assetById[a.id]=a;
const runs=[],stress=[];
function rebalance(universe,year,policy){
 const start=(year-1998)*12,end=347;
 let cash=100000,nPurchases=0;
 for(let m=start;m<end;m++){
  const available=universe.filter(x=>x.born<=m && (policy==='foresight'||x.born<m));
  const quotes=available.map(x=>({id:x.id,p:price(x.id,m),next:price(x.id,m+1),score:policy==='foresight'?price(x.id,m+1)/price(x.id,m):price(x.id,m)/price(x.id,m-1)}));
  quotes.sort((u,v)=>v.score-u.score||u.id-v.id);
  let proceeds=0;
  for(const x of quotes){
   if(x.score<=1)break;
   const qty=Math.min(1000,Math.floor(cash/x.p*1000)/1000);
   if(qty<.001)continue;
   if(x.id===a.id)nPurchases++;
   cash-=qty*x.p;proceeds+=qty*x.next;
  }
  cash+=proceeds;
 }
 return {cash,nPurchases};
}
for(const seed of [1,7,31,101,911]){
 Math.random=()=>(seed+.1)/999999;
 reset(2018);assert.equal(g.seed,seed);assert(a.prices.every((p,i)=>price(a.id,i)===p));
 function maxMonth(asset,absolute=false){let best=-Infinity;for(let m=Math.max(241,asset.born+1);m<=344;m++){const v=price(asset.id,m),prev=price(asset.id,m-1);best=Math.max(best,absolute?v-prev:v/prev-1)}return best}
 for(const year of [1998,2018,2026])for(const policy of ['momentum','foresight']){
  const baseline=rebalance(marketAssets,year,policy);
  const extra=rebalance(assets,year,policy);
  stress.push({year,seed,policy,baseline:baseline.cash,extra:extra.cash,candidateMonths:extra.nPurchases,changePct:100*(extra.cash/baseline.cash-1)});
 }
 const rel=maxMonth(a),abs=maxMonth(a,true);
 runs.push({seed,largerPercent:marketAssets.filter(x=>maxMonth(x)>rel).length,largerAbsolute:marketAssets.filter(x=>maxMonth(x,true)>abs).map(x=>x.name)});
}
function tryTrade(month,qty,sell=false){g.m=month;selected=a.id;tradeSide=sell?'sell':'buy';$('qty').value=String(qty);const check=validateTrade(sell);trade(sell);return !check.reason}
function deal(start,end,capital,qty){reset(2018);g.cash=capital;assert(tryTrade(start,qty));assert(tryTrade(end,qty,true));assert(Math.abs(g.cash-(capital+qty*(candidate[end]-candidate[start])))<.01);return {start,end,capital,qty,profit:g.cash-capital,final:g.cash}}
const good=deal(337,343,200000,.001);
const loss=deal(331,332,400000,.001);
const flat=deal(337,337,200000,.001);
const large=deal(341,342,candidate[341]*1000,1000);
const blocked=[];
for(let m=0;m<348;m+=12){reset(1998+m/12);if(!tryTrade(m,.001))blocked.push(1998+m/12)}
assert.deepEqual(blocked,Array.from({length:20},(_,i)=>2007+i));
reset(2026);g.cash=candidate[341]*1001;assert(!tryTrade(341,1000.001));
({marketSize:marketAssets.length,runs,stress,good,loss,flat,large,blocked});
`,ctx);
fs.writeFileSync(path.join(out,'balance.json'),JSON.stringify(result,null,2)+'\n');
for(const year of [1998,2018,2026])for(const policy of ['momentum','foresight']){const group=result.stress.filter(r=>r.year===year&&r.policy===policy); console.log(year,policy,group.map(r=>r.changePct.toFixed(2)),group[0]);}

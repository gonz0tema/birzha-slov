'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const {createGameSandbox}=require('./game-sandbox.cjs');
const root=path.resolve(__dirname,'../..');
const html=fs.readFileSync(path.join(root,'slovo.html'),'utf8');
const code=html.split('<script>')[1].split('</script>')[0];
const data=JSON.parse(fs.readFileSync(path.join(root,'data/game-data.json'),'utf8'));
const source=JSON.parse(fs.readFileSync(path.join(root,'data/chart-series.json'),'utf8'));
const names=['Свиной грипп','Президент.рф'],retired=[48,53],key='slovo-game-v2',recordsKey='slovo-records-v2';
const original=data.assets.filter(a=>a.id<source.assets.length);
assert.equal(original.length,178);
assert.equal(data.assets.length,184);
assert.deepStrictEqual(Object.keys(data.retiredPrices).map(Number),retired);
for(const a of original)assert.equal(source.assets[a.id].name,a.name,'existing IDs must never shift');
for(const name of names)assert(!html.includes(name),'removed name absent from standalone game');
for(const news of data.news)assert(news.ids.every(id=>!retired.includes(id)));
const words=JSON.parse(fs.readFileSync(path.join(root,'hosting/share-assets/words.json'),'utf8'));
assert.deepStrictEqual(words,data.assets.map(({id,name})=>({id,name:data.displayNames[id]||name})));

const record={total:123456,startYear:1998,endYear:2026,seed:89};
function open(saved,width=1280){
 const env=createGameSandbox({assert});
 env.sandbox.window.innerWidth=width;
 if(saved)env.storage.set(key,JSON.stringify(saved));
 env.storage.set(recordsKey,JSON.stringify([record]));
 const ctx=vm.createContext(env.sandbox);
 vm.runInContext(code,ctx);
 return {...env,ctx,run:js=>vm.runInContext(js,ctx),state:()=>JSON.parse(vm.runInContext('JSON.stringify(g)',ctx))};
}
for(const width of [1280,390])for(const month of [150,240,347]){
 const saved={v:2,seed:123,m:month,startM:0,cash:1234.5,done:false,tutorialPending:false,
  hold:{48:{n:.125,cost:100},53:{n:1.5,cost:200},49:{n:.25,cost:50},54:{n:.75,cost:150}},
  trades:[{id:48,n:.125,p:800,m:140,sell:false},{id:53,n:1.5,p:200/1.5,m:140,sell:false},
   {id:49,n:.25,p:200,m:140,sell:false},{id:54,n:.75,p:200,m:140,sell:false}],
  equity:[100000,150000],openTabs:[48,49,53,54],tutorialChoice:53,tutorialBought:true};
 const expected=saved.cash+.125*data.retiredPrices[48][month]+1.5*data.retiredPrices[53][month];
 const env=open(saved,width),state=env.state();
 assert.equal(state.cash,expected);
 assert.deepStrictEqual(state.hold,{49:saved.hold[49],54:saved.hold[54]});
 assert.deepStrictEqual(state.trades,saved.trades);
 assert.deepStrictEqual(state.equity,saved.equity);
 assert(!('tutorialChoice' in state));assert(!('tutorialBought' in state));
 assert.equal(env.storage.get(recordsKey),JSON.stringify([record]));
 const migrated=JSON.parse(env.storage.get(key));
 assert.deepStrictEqual(migrated.openTabs,[49,54]);
 assert.equal(open(migrated,width).state().cash,expected,'reload must not refund twice');
 env.run(`
  assert(Math.abs(worth()-(g.cash+.25*price(49)+.75*price(54)))<1e-7);
  for(const id of [48,53]){
   assert.equal(price(id),0);selected=49;pick(id);assert.equal(selected,49);
   selected=id;const cash=g.cash;$('qty').value='1';trade(false);assert.equal(g.cash,cash);assert(!g.hold[id]);
  }
  for(const id of [49,54,179]){
   if(assetById[id].born>g.m)continue;
   pick(id);assert.equal(selected,id);assert.equal($('assetname').textContent,assetById[id].name);
   const cash=g.cash,quantity=g.hold[id]?.n||0;
   $('qty').value='0.001';trade(false);assert.equal(g.hold[id].n,quantity+.001);
   trade(true);assert(Math.abs(g.cash-cash)<1e-7);
  }
  assert(portfolioHistory().every(Number.isFinite));
  assert(portfolioWordSeries().every(w=>![48,53].includes(w.id)));
  assert(wordResults().every(w=>![48,53].includes(w.id)));
  assert(makeShareSnapshot().words.every(w=>![48,53].includes(w.id)));
  render();
 `);
 for(const id of ['market','ticker','holdings','wordtabs','news'])
  for(const name of names)assert(!env.element(id).innerHTML.includes(name));
}
assert(!html.includes('id="listingnotice"'),'market changes do not show a notice');
// A watchlist-only save must be cleaned and persisted too, without a refund.
const tabsOnly={v:2,seed:123,m:240,cash:100000,hold:{},trades:[],equity:[100000],openTabs:[53,54],done:false};
const tabs=open(tabsOnly);
assert.deepStrictEqual(JSON.parse(tabs.storage.get(key)).openTabs,[54]);
assert.equal(tabs.state().cash,100000);
console.log('PASS: 178 stable IDs; retired assets absent from game/news/share; 6 desktop/mobile save migrations; fractional holdings, tabs, records, reloads and trading after ID gaps.');

const fs=require('fs'),vm=require('vm'),assert=require('assert');
const path=require('path');const root=path.resolve(__dirname,'../..');
const html=fs.readFileSync(path.join(root,'slovo.html'),'utf8');
const seams=JSON.parse(fs.readFileSync(path.join(root,'data/game-seams.json'),'utf8'));assert.equal(seams.length,720);for(const join of seams)assert(Math.abs(join.ratio-join.reference)<1e-6,join.word+' '+join.month);
const code=html.split('<script>')[1].split('</script>')[0];
const elements=new Map(),storage=new Map();
const noop=()=>{};const context=new Proxy({createLinearGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]||noop,set:(o,k,v)=>(o[k]=v,true)});
function element(id){if(!elements.has(id))elements.set(id,{id,value:id==='qty'?'1':'',checked:false,open:false,textContent:'',innerHTML:'',style:{},classList:{add:noop,remove:noop,toggle:noop},getBoundingClientRect:()=>({width:600,height:220,left:0}),getContext:()=>context,showModal(){this.open=true},close(){this.open=false}});return elements.get(id)}
const sandbox={console,performance:{now:()=>0},requestAnimationFrame:noop,setTimeout:noop,clearTimeout:noop,window:{devicePixelRatio:1,addEventListener:noop},document:{hidden:false,getElementById:element,querySelectorAll:()=>[],querySelector:()=>null,addEventListener:noop,activeElement:{tagName:'BODY'}},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},assert};
vm.createContext(sandbox);vm.runInContext(code,sandbox);
vm.runInContext(`
assert.equal(assets.length,180);assert.equal(events.length,210);
assert.equal(assets.filter(a=>a.born===0).length,21);
assert(events.filter(e=>!e.ids.length).length===38);
assert(!events.some(e=>e.title.includes('Новая волна интереса:')));
for(const a of assets){assert.equal(a.prices.length,348);assert(a.prices.every(p=>Number.isFinite(p)&&p>=3));}
const future=assets.find(a=>a.name==='Чатгпт');pick(future.id);assert.equal(selected,0);assert.equal(price(future.id),0);
$('qty').value='0.5';const cash=g.cash;trade(false);assert.equal(g.hold[0].n,.5);trade(true);assert(Math.abs(g.cash-cash)<1e-6);assert(!g.hold[0]);
$('qty').value='0';trade(false);assert.equal(g.cash,cash);
assert(!$('feed').innerHTML.includes('chips'));assert(!$('assetmeta').textContent.includes('2024'));
for(let i=0;i<TOTAL;i++){advance();assert(Number.isFinite(worth()));assert(g.cash>=0);}
assert(g.done);assert.equal(g.m,348);assert.equal(assets.filter(a=>a.born<=g.m).length,180);assert(events.every(e=>e.m<=g.m));
const finalCash=g.cash;trade(false);assert.equal(g.cash,finalCash);assert.equal(read(KEY,null).v,2);assert.equal(read(RK,[]).length,1);
reset();assert.equal(g.m,0);assert.equal(g.cash,INITIAL);assert.equal(Object.keys(g.hold).length,0);
// Exercise the actual animation loop with a simulated clock, without real waits.
let clock=0;const frames=n=>{for(let i=0;i<n;i++){clock+=250;loop(clock)}};
speed=1;frames(239);assert.equal(g.m,0);frames(1);assert.equal(g.m,1);
setRunning(false);frames(240);assert.equal(g.m,1);
setRunning(true);clock=0;speed=4;frames(59);assert.equal(g.m,1);frames(1);assert.equal(g.m,2);
speed=.25;frames(959);assert.equal(g.m,2);frames(1);assert.equal(g.m,3);
speed=16;frames(14);assert.equal(g.m,3);frames(1);assert.equal(g.m,4);
document.hidden=true;frames(240);assert.equal(g.m,4);document.hidden=false;
speed=1;reset();
console.log('PASS: 60 seconds per month; pause, hidden tab and speeds 0.25x, 1x, 4x, 16x.');
console.log('PASS: 720 source handovers; 180 assets, 210 news, 21 initial listings, locked assets, fractional trades, all 348 ticks, final score, records, saves and restart.');
`,sandbox);

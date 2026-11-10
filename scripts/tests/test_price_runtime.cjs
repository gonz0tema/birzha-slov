// The actual embedded price functions, all assets/months, five news scenarios.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.resolve(__dirname,'../..'),html=fs.readFileSync(path.join(root,'slovo.html'),'utf8');
const script=html.split('<script>')[1].split('</script>')[0];
const data=JSON.parse(fs.readFileSync(path.join(root,'data/game-data.json'),'utf8'));
const functions=['hash','buildEvents','price'].map(name=>script.split('\n').find(line=>line.startsWith('function '+name+'('))).join('\n');
const context=vm.createContext({data,assert});
const output=vm.runInContext(`
const GAME_DATA=data,assets=data.assets;let g,events,curves;${functions}
const results=[];
for(const seed of [1,42,1998,2026,999998]){
 g={seed,m:0};buildEvents();let points=0;const flats=[];
 for(const a of assets){
  for(let m=0;m<=348;m++){
   const p=price(a.id,m);assert(Number.isFinite(p));
   if(m<a.born)assert.equal(p,0);else{assert(p>=3);points++}
  }
  assert.equal(price(a.id,348),price(a.id,347),'final uses December quote');
  let start=a.born;
  for(let m=start+1;m<=348;m++)if(m===348||price(a.id,m)!==price(a.id,start)){
   if(m-start>=6)flats.push({name:a.name,start,end:m-1,months:m-start,price:price(a.id,start)});
   start=m;
  }
 }
 results.push({seed,points,flats});
}
JSON.stringify(results);
`,context);
const result=JSON.parse(output);
fs.writeFileSync(path.join(root,'reports/price-history-2026-11-10/runtime.json'),JSON.stringify(result,null,2)+'\n');
console.log('PASS: 5 seeds × 180 assets × 349 calendar positions, hidden future assets, finite quotes, December price at final.');
console.log(result.map(r=>({seed:r.seed,tradablePoints:r.points,flatSegments:r.flats.length})));

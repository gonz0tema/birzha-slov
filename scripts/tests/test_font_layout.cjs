// Before/after layout audit. Run with an isolated browser context; no live writes.
// NODE_PATH=<Playwright modules> PLAYWRIGHT_BROWSERS_PATH=<browsers> node this-file baseline.html output-dir
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert');
const {chromium,firefox,webkit}=require('playwright');
const root=path.resolve(__dirname,'../..'),baseline=path.resolve(process.argv[2]),out=path.resolve(process.argv[3]);
fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{
 const file=req.url==='/before.html'?baseline:req.url==='/after.html'?path.join(root,'slovo.html'):null;
 if(!file){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type','text/html; charset=utf-8');res.end(fs.readFileSync(file));
});
const sizes=process.env.SIZES?JSON.parse(process.env.SIZES):process.env.QUICK?[[390,844],[1440,900]]:[[320,568],[360,640],[375,667],[390,844],[430,932],[680,800],[681,800],[768,1024],[1024,768],[1280,800],[1366,768],[1440,900],[1920,1080],[667,375],[844,390]];
const results=[],errors=[],versions={};
async function measure(page,label){
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 return page.evaluate(label=>{
  const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'};
  const open=[...document.querySelectorAll('dialog[open]')],scope=open.at(-1)||document.body;
  const base=scope.id==='tutorial'?document.getElementById('tourcard'):scope;
  const key=e=>e.id?'#'+e.id:(e.parentElement?.id?'#'+e.parentElement.id+' > ':'')+e.tagName.toLowerCase()+'.'+String(e.className).split(' ').join('.');
  const issues=[],wraps=[],boxes={};
  if(document.documentElement.scrollWidth>innerWidth+2)issues.push({key:'document',kind:'horizontal',amount:document.documentElement.scrollWidth-innerWidth});
  for(const e of [base,...base.querySelectorAll('*')]){
   if(!visible(e)||e.closest('svg')||e.matches('canvas,img,svg,path,input,textarea,select,option'))continue;
   const s=getComputedStyle(e),r=e.getBoundingClientRect(),k=key(e);
   if(e.id)boxes[e.id]={x:r.x,y:r.y,w:r.width,h:r.height};
   if(e.clientWidth&&e.scrollWidth>e.clientWidth+2&&!['auto','scroll'].includes(s.overflowX)&&!e.closest('.ticker'))
    issues.push({key:k,kind:'content-width',amount:e.scrollWidth-e.clientWidth,text:e.textContent.trim().slice(0,65)});
   if(e.clientHeight&&e.scrollHeight>e.clientHeight+2&&['hidden','clip'].includes(s.overflowY)&&!e.closest('.ticker'))
    issues.push({key:k,kind:'content-height',amount:e.scrollHeight-e.clientHeight,text:e.textContent.trim().slice(0,65)});
   if(e.children.length===0&&e.textContent.trim()){
    const range=document.createRange();range.selectNodeContents(e);
    const rects=[...range.getClientRects()];
    wraps.push({key:k,text:e.textContent.trim().slice(0,90),lines:new Set(rects.map(r=>Math.round(r.y))).size});
   }
  }
  if(scope.id==='tutorial'){
   const c=document.getElementById('tourcard').getBoundingClientRect(),h=document.getElementById('tourhighlight').getBoundingClientRect();
   const overlap=Math.min(c.right,h.right)-Math.max(c.left,h.left)>2&&Math.min(c.bottom,h.bottom)-Math.max(c.top,h.top)>2;
   if(overlap)issues.push({key:'tutorial',kind:'overlap',amount:1});
   if(c.left<0||c.right>innerWidth+1||c.top<0||c.bottom>innerHeight+1)issues.push({key:'tutorial',kind:'outside-viewport',amount:Math.max(-c.top,c.bottom-innerHeight,c.right-innerWidth)});
  }
  return {label,issues,wraps,boxes,font:getComputedStyle(document.body).fontFamily};
 },label);
}
async function runVariant(browser,browserName,size,variant){
 const context=await browser.newContext({viewport:{width:size[0],height:size[1]},deviceScaleFactor:1,reducedMotion:'reduce'});
 await context.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:')?route.continue():route.abort());
 const page=await context.newPage();page.on('pageerror',e=>errors.push({browserName,size,variant,message:e.message}));
 page.on('dialog',d=>d.accept());
 await page.addInitScript(()=>{Math.random=()=>0.424242});
 await page.goto(`http://127.0.0.1:${server.address().port}/${variant}.html`);
 await page.evaluate(()=>document.fonts.ready);
 const expectedFont = variant === 'after' ? 'IBM Plex Sans' : 'Roboto';
 assert(await page.evaluate(font => Array.from(document.fonts).some(face =>
   face.family.replace(/["']/g, '') === font && face.status === 'loaded'
 ) && getComputedStyle(document.body).fontFamily.includes(font), expectedFont));
 await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'});
 const rows=[];
 const snap=async label=>{
  rows.push(await measure(page,label));
  if((browserName==='chromium'||process.env.CAPTURE_ALL)&&[320,360,390,1440].includes(size[0])&&['intro','market','portfolio','tutorial-5','annual-2026','result','records','hardcore','share-error'].includes(label))
   await page.screenshot({path:path.join(out,`${browserName}-${size.join('x')}-${label}-${variant}.png`),fullPage:false});
 };
 await snap('intro');
 // All start-year descriptions must fit and keep the controls in place.
 for(let year=1998;year<=2026;year++){
  await page.evaluate(y=>{document.getElementById('startyear').value=y;updateStartYear()},year);
  await snap('start-'+year);
 }
 await page.evaluate(()=>{document.getElementById('startyear').value=1998;updateStartYear()});
 await page.locator('#start').click();
 for(let step=1;step<=9;step++){
  await snap('tutorial-'+step);
  const action=await page.evaluate(()=>{const s=currentTourStep();return s.selectWord?'choose':s.purchase?'buy':s.waitForView?'portfolio':'next'});
  if(action==='choose')await page.evaluate(()=>document.querySelector('#market [data-id="'+g.tutorialChoice+'"]').click());
  else if(action==='buy'){await page.locator('#qty').fill('1');await page.locator('#tradeexecute').click()}
  else if(action==='portfolio')await page.locator(size[0]<=680?'#mobileportfolio':'#portfoliohome').click();
  else await page.locator('#tournext').click();
 }
 assert(await page.evaluate(()=>!tourActive&&g.trades.length===1));
 await page.evaluate(()=>{setRunning(false);showCenter('portfolio')});await snap('portfolio');
 await page.evaluate(()=>showCenter('market'));await snap('market');
 await page.evaluate(()=>{reset(2026,false);setRunning(false);showCenter('market');selected=marketSelected=assets.filter(a=>a.born<=g.m&&!a.searchOnly).sort((a,b)=>b.name.length-a.name.length)[0].id;render();if(isMobile())showCenter('asset')});await snap('long-word');
 await page.evaluate(()=>{g.cash=999999999.99;render();showCenter('portfolio')});await snap('large-capital');
 await page.evaluate(()=>showCenter(isMobile()?'news':'market'));await snap('news');
 if(size[0]<=680){await page.locator('#mobiledate').click();await snap('time');await page.evaluate(()=>document.getElementById('mobiletime').close());await page.evaluate(()=>showCenter('settings'));await snap('settings')}
 await page.evaluate(()=>openCashout());await snap('cashout');await page.evaluate(()=>cancelCashout());
 // Full bank of annual texts, including the final review.
 for(let year=1998;year<=2026;year++){
  await page.evaluate(y=>{g.startM=0;g.m=(y-1997)*12;g.done=y===2026;g.equity=Array.from({length:349},(_,i)=>100000+i*1234);showEpoch()},year);
  await snap('annual-'+year);
  await page.evaluate(()=>document.getElementById('epoch').close());
 }
 await page.evaluate(()=>{g.done=true;showResult()});await snap('result');
 await page.evaluate(()=>{document.getElementById('result').close();localStorage.setItem(RK,JSON.stringify(Array.from({length:10},(_,i)=>({seed:i,date:'29.11.2026',startYear:1998,endYear:2027,trades:12345,total:999999999.99/(i+1),hardcore:i%2===0}))));document.getElementById('records').click()});await snap('records');
 await page.evaluate(()=>{document.getElementById('result').close();openShare()});await page.waitForFunction(()=>!document.getElementById('shareretry').hidden);await snap('share-error');
 await page.evaluate(()=>{document.getElementById('sharebox').close();reset(1998,true);showCenter('market');render()});await snap('hardcore');
 await page.evaluate(()=>{document.getElementById('hardcoreinfo').showModal()});await snap('hardcore-rules');
 await context.close();return rows;
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 for(const [name,type] of Object.entries({chromium,firefox,webkit})){
  if(process.env.BROWSER&&process.env.BROWSER!==name)continue;
  const browser=await type.launch({headless:true,...(name==='chromium'?{channel:'chrome'}:{})});versions[name]=browser.version();
  for(const size of sizes){
   const before=await runVariant(browser,name,size,'before'),after=await runVariant(browser,name,size,'after');
   const changes=after.map((row,i)=>{
    assert.equal(row.label,before[i].label);
    const old=before[i];
    const newIssues=row.issues.filter(issue=>!old.issues.some(o=>o.key===issue.key&&o.kind===issue.kind&&issue.amount<=o.amount+2));
    const wraps=row.wraps.filter(w=>old.wraps.some(o=>o.key===w.key&&o.text===w.text&&o.lines!==w.lines));
    return {label:row.label,newIssues,wraps,beforeIssues:old.issues,afterIssues:row.issues};
   });
   results.push({browser:name,size,states:after.length,changes,before,after});
   fs.writeFileSync(path.join(out,'layout.json'),JSON.stringify({versions,results,errors},null,2));
   console.log(name,size.join('x'),after.length,'states; new issue candidates:',changes.reduce((n,c)=>n+c.newIssues.length,0));
  }
  await browser.close();
 }
 server.close();assert.equal(errors.length,0,JSON.stringify(errors));
 const regressions=results.flatMap(r=>r.changes.filter(c=>c.newIssues.length).map(c=>({browser:r.browser,size:r.size,label:c.label,issues:c.newIssues})));
 assert.equal(regressions.length,0,JSON.stringify(regressions));
 console.log('Finished:',results.length,'viewport/browser pairs,',results.reduce((n,r)=>n+r.states*2,0),'before/after states.');
})().catch(e=>{console.error(e);server.close();process.exit(1)});

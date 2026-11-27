'use strict';
const $=id=>document.getElementById(id), TOTAL=348, MONTH_MS=60000, HARDCORE_MONTH_MS=300000, EPOCH_YEARS=[2001,2005,2010,2015,2020,2023,2025], INITIAL=100000, POSITION_LIMIT=1000, KEY='slovo-game-v2', RK='slovo-records-v2';
const METRIKA_ID=null;
const publicGame=window.location?.origin==='https://roschupka.ru' &&
 /^\/ya-u-mami-investor\/(?:index\.html)?$/.test(window.location.pathname);
if(METRIKA_ID && publicGame){
 const ym=window.ym ||= function(){(ym.a ||= []).push(arguments)};
 ym.l ||= Date.now();
 const tag=document.createElement('script');
 tag.async=true;
 tag.src='https://mc.yandex.ru/metrika/tag.js?id='+METRIKA_ID;
 document.head.appendChild(tag);
 ym(METRIKA_ID,'init',{accurateTrackBounce:true,webvisor:false,clickmap:false,trackLinks:false});
}
function trackGoal(name,params){
 if(METRIKA_ID && publicGame && typeof window.ym==='function'){
  try{window.ym(METRIKA_ID,'reachGoal',name,params)}catch(_){}
 }
}
const GAME_DATA=__GAME_DATA__;
const assets=GAME_DATA.assets.map(asset=>{
 const name=GAME_DATA.displayNames[asset.id];
 return name?{...asset,name,searchAlias:asset.name.toLowerCase()}:asset;
});
const assetById=Object.fromEntries(assets.map(a=>[a.id,a]));
const marketAssets=assets.filter(a=>!a.searchOnly);
let mobileReturnView='market',mobileScroll={market:0,portfolio:0,news:0,settings:0},responsiveMobile=null,mobileTimeResume=false,newsReadMonth=-1;
const achievementQueue=[];
let achievementTimer,unreadAchievement=false;
let g, events=[],selected=0,marketSelected=0,centerView='portfolio',openTabs=[],tabsMarkup='',equityPoints=[],capitalMode='capital',capitalSeries=[],tradeSide='buy',filter='all',skipUntil=null,running=false,speed=1,acc=0,last=performance.now(),toastTimer,chartPoints=[];
const units=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:3}), fmt=n=>Math.abs(n)>=1e9?(n<0?'−':'')+sharePosterAmount(n).replace(' ₽',''):n.toLocaleString('ru-RU',{maximumFractionDigits:2}), pct=n=>(n>=0?'+':'')+n.toFixed(1).replace('.',',')+'%', monthNames=['ЯНВ','ФЕВ','МАР','АПР','МАЙ','ИЮН','ИЮЛ','АВГ','СЕН','ОКТ','НОЯ','ДЕК'];
function hash(n){let x=Math.sin(n*127.1+g.seed*.013)*43758.5453;return x-Math.floor(x)}
let curves=[];
function newsEffect(number){return hash(number)<.35?-.18:.22}
function priceImpact(effect,dt){return dt>=0&&dt<24?effect*Math.sin(Math.PI*dt/24)*Math.exp(-dt/8):0}
function adjustedQuote(base,impact){return Math.max(3,Math.round(base*Math.exp(impact)*100)/100)}
function buildEvents(){events=GAME_DATA.news.map(e=>({...e,effect:e.fiction&&e.ids.length?newsEffect(Number(e.uid.slice(1))):0})).sort((a,b)=>a.m-b.m||a.uid.localeCompare(b.uid));curves=Object.fromEntries(assets.map(a=>[a.id,a.prices.map((p,m)=>{let impact=0;for(const e of events){const dt=m-e.m;if(e.ids.includes(a.id))impact+=priceImpact(e.effect,dt)}return adjustedQuote(p,impact)})]))}
function price(id,m=g.m){const a=assetById[id];if(!a||m<a.born)return 0;return curves[id][Math.min(m,347)]}
function reconcileListings(){
 let refunded=0,changed=false;
 for(const [id,h] of Object.entries(g.hold)){
  const a=assetById[id],retired=GAME_DATA.retiredPrices[id];
  if(retired||(a&&a.born>g.m)){
   const m=Math.min(g.m,347),base=(retired||curves[id])[m],event=GAME_DATA.retiredPriceEvents[id];
   const quote=event?adjustedQuote(base,priceImpact(newsEffect(event.number),m-event.month)):base;
   refunded+=h.n*quote;delete g.hold[id];changed=true;
  }
 }
 // Old trades remain part of the saved ledger, but removed words cannot
 // become cards, tabs, tutorial choices or portfolio series again.
 if((g.openTabs||[]).some(id=>GAME_DATA.retiredPrices[id]))changed=true;
 openTabs=openTabs.filter(id=>assetById[id]);
 if(g.tutorialChoice!==undefined&&!assetById[g.tutorialChoice]){
  delete g.tutorialChoice;delete g.tutorialBought;changed=true;
 }
 if(changed){g.cash+=refunded;save()}
}
function worth(){return g.cash+Object.entries(g.hold).reduce((s,[id,h])=>s+h.n*price(+id),0)}
function save(){try{if(g.done)localStorage.removeItem(KEY);else localStorage.setItem(KEY,JSON.stringify(g.hardcore?{hardcoreRestart:true}:{...g,openTabs}))}catch(e){}}
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))||fallback}catch(e){return fallback}}


// Temporary start-screen copy editor. Drafts belong to this browser and origin.
const INTRO_COPY_EDITOR=false,INTRO_COPY_KEY='slovo-intro-copy-v1';
const introCopy=read(INTRO_COPY_KEY,{});
function applyIntroCopy(){if(!INTRO_COPY_EDITOR)return;Object.keys(introCopy).forEach(key=>delete introCopy[key]);Object.assign(introCopy,read(INTRO_COPY_KEY,{}));document.querySelectorAll('[data-intro-copy]').forEach(el=>{const text=introCopy[el.dataset.introCopy];if(typeof text==='string'&&!el.isContentEditable&&el.dataset.introCopy!=='start'&&!el.dataset.introCopy.startsWith('start-note'))el.textContent=text;if(el.matches('#hardcoreinfo li')&&!el.isContentEditable)el.hidden=!el.textContent.trim()})}
window.addEventListener('storage',event=>{if(event.key===INTRO_COPY_KEY)applyIntroCopy()});
function setupIntroCopyEditor(){
 if(!INTRO_COPY_EDITOR)return;
 let pendingClick=null,replaying=false;
 const intro=document;
 document.querySelectorAll('#hardcoreinfo .tag,#hardcoreinfo h2,#hardcoreinfo p,#hardcoreinfo li,#hardcoreinfo button').forEach((el,i)=>el.dataset.introCopy=el.id||'hardcore-'+el.tagName.toLowerCase()+'-'+i);
 intro.addEventListener('click',e=>{
  if(replaying)return;
  const field=e.target.closest('[data-intro-copy]')||e.target.closest('summary')?.querySelector('[data-intro-copy]');if(!field)return;
  if(field.isContentEditable){if(field.closest('button,summary,label'))e.preventDefault();e.stopPropagation();return}
  const control=field.closest('button,summary,label');if(!control||e.detail===0)return;
  e.preventDefault();e.stopImmediatePropagation();clearTimeout(pendingClick);
  if(e.detail===1)pendingClick=setTimeout(()=>{replaying=true;control.click();replaying=false},450);
 },true);
 intro.addEventListener('dblclick',e=>{
  const field=e.target.closest('[data-intro-copy]')||e.target.closest('summary')?.querySelector('[data-intro-copy]');if(!field||field.isContentEditable)return;
  e.preventDefault();e.stopPropagation();clearTimeout(pendingClick);
  const before=field.innerHTML;
  field.setAttribute('contenteditable','plaintext-only');field.focus();
  const selection=window.getSelection();selection.selectAllChildren(field);
  function saveCopy(){Object.assign(introCopy,read(INTRO_COPY_KEY,{}));introCopy[field.dataset.introCopy]=field.innerText;try{localStorage.setItem(INTRO_COPY_KEY,JSON.stringify(introCopy))}catch(error){toast('Не удалось сохранить текст в браузере. Скопируйте его, чтобы не потерять.')}}
  function finish(cancel){field.removeEventListener('blur',onBlur);field.removeEventListener('keydown',onKey);field.removeEventListener('keyup',onKeyUp);field.removeEventListener('input',saveCopy);field.removeAttribute('contenteditable');if(cancel){field.innerHTML=before;Object.assign(introCopy,read(INTRO_COPY_KEY,{}));if(previous===undefined)delete introCopy[field.dataset.introCopy];else introCopy[field.dataset.introCopy]=previous;try{localStorage.setItem(INTRO_COPY_KEY,JSON.stringify(introCopy))}catch(error){}}else saveCopy();selection.removeAllRanges();if(field.matches('#hardcoreinfo li'))field.hidden=!field.textContent.trim();renderStartNoteSizer()}
  const previous=introCopy[field.dataset.introCopy];
  function onBlur(){finish(false)}
  function onKeyUp(event){event.stopPropagation();if(field.closest('button')&&[' ','Enter'].includes(event.key))event.preventDefault()}
  function onKey(event){event.stopPropagation();if(event.key===' '&&field.closest('button')){event.preventDefault();const range=window.getSelection().getRangeAt(0),space=document.createTextNode(' ');range.deleteContents();range.insertNode(space);range.setStartAfter(space);range.collapse(true);saveCopy()}else if(event.key==='Escape'){event.preventDefault();finish(true)}else if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();field.blur()}}
  field.addEventListener('input',saveCopy);field.addEventListener('blur',onBlur);field.addEventListener('keydown',onKey);field.addEventListener('keyup',onKeyUp);
 });
 applyIntroCopy();
}

let hardcoreSelected=false,yearDrag=null,keyboardPull=0,hardcoreUnloadAttached=false;
function setHardcorePreview(enabled){hardcoreSelected=enabled;$('intro').classList.toggle('hardcore-preview',enabled);$('hardcorepreview').classList.toggle('hide',!enabled);$('skiptrainingwrap').classList.toggle('hide',enabled);$('startyear').disabled=enabled;if(enabled)$('startyear').value=1998;applyMarketTheme();updateStartYear();drawCharts()}
function releaseYearPull(){yearDrag=null;keyboardPull=0}
function pullYear(delta,threshold){if(hardcoreSelected||delta<threshold)return;releaseYearPull();setHardcorePreview(true);$('hardcoreinfo').showModal()}
function warnHardcoreExit(event){if(!g||!g.hardcore||g.done)return;syncHardcore();if(g.done)return;event.preventDefault();event.returnValue='Весь прогресс в режиме HARDCORE будет потерян. Придётся начинать заново.';return event.returnValue}
function updateExitWarning(){const needed=!!(g.hardcore&&!g.done);if(needed===hardcoreUnloadAttached)return;hardcoreUnloadAttached=needed;if(needed)window.addEventListener('beforeunload',warnHardcoreExit);else window.removeEventListener('beforeunload',warnHardcoreExit)}
function cancelHardcore(){if($('hardcoreinfo').open)$('hardcoreinfo').close();setHardcorePreview(false);$('startyear').value=2026;updateStartYear();$('startyear').focus()}
function renderMode(){for(const id of ['cashout','mobilecashout']){$(id).hidden=!!(g.hardcore||g.done);$(id).disabled=!!(g.tutorialPending||tourActive||g.pendingEpoch)}updateExitWarning();document.body.classList.toggle('hardcore',!!g.hardcore);applyMarketTheme();$('modebadge').classList.toggle('hide',!g.hardcore);document.querySelectorAll('[data-speed]').forEach(b=>{b.disabled=!!(g.hardcore||g.done||g.pendingEpoch||g.tutorialPending);b.classList.toggle('active',!g.hardcore&&Number(b.dataset.speed)===speed);b.setAttribute('aria-pressed',String(!g.hardcore&&Number(b.dataset.speed)===speed))});$('pause').disabled=!!g.hardcore&&!g.done;$('skipyear').disabled=!!(g.hardcore||g.done||g.pendingEpoch||g.tutorialPending);$('pause').title=g.hardcore?'В режиме HARDCORE время нельзя остановить':'';renderMobileControls()}
function syncHardcore(){if(!g||!g.hardcore||g.done)return;const target=Math.min(TOTAL,Math.max(g.m,Math.floor((Date.now()-g.hardcoreStartedAt)/HARDCORE_MONTH_MS)));while(g.m<target&&!g.done)advance()}

const tourSteps=[
 {target:'overview',view:'portfolio',mobileTarget:'portfoliosummary',height:250,copy:'capital-v2',title:'Ваш капитал',text:"У вас есть 100 000 на покупку слов. Купленные слова попадают в портфель. Они как акции на бирже, только цена зависит от того, как часто слово ищут в Яндексе.\n\nЦель игры — заработать как можно больше. В финале сложим непотраченные деньги и стоимость слов в портфеле."},
 {target:'marketpanel',view:'market',mobileTarget:'marketpanel',copy:'market-v3',title:'Рынок слов',text:"Здесь все слова, которые можно купить или продать. Нужное слово можно найти через поиск или фильтры. Нажмите на слово, чтобы увидеть его цену и график."},
 {
  interactive:true,copy:'practice-v2',title:'Сделайте первую покупку',text:'',
  stages:{
   choose:{
    target:'marketpanel',view:'market',allowed:'#marketpanel',focus:'tour-choice',selectWord:true,nextOnSelect:'graph',
    nextDisabled:true,nextLabel:'Кликните по слову',
    practiceTitle:"Первая покупка",
    practiceText:name=>`Начнём со слова «${name}». Нажмите на него в первой строке списка.`
   },
   graph:{
    target:'chartpanel',view:'market',mobileView:'asset',allowed:'#chartpanel',
    nextLabel:'К покупке →',nextStage:'quantity',backStage:'choose',
    practiceTitle:"Как читать график",practiceText:tutorialRecommendation
   },
   quantity:{
    target:'tradepanel',view:'market',mobileView:'asset',allowed:'#buy,#qty,#maxbuy,#tradeexecute',focus:'qty',purchase:true,
    nextDisabled:true,nextLabel:'Подтвердите покупку',backStage:'graph',
    practiceTitle:'Сделайте первую покупку',
    practiceText:name=>`Здесь вы покупаете и продаёте слова. Тип сделки можно выбрать переключателем «Купить / Продать».\n\nКупим немного слова «${name}». Введите количество или выберите «Максимум»: кнопка подставит столько штук, на сколько хватит денег. Затем проверьте сумму и нажмите «Купить». Сделка настоящая, так что слово останется у вас в портфеле.`
   }
  }
 },
 {target:'workspacenav',view:'market',mobileTarget:'mobilenav',mobileView:'asset',
  interactive:true,waitForView:'portfolio',nextDisabled:true,
  allowed:'#portfoliohome',mobileAllowed:'#mobileportfolio',focus:'portfoliohome',mobileFocus:'mobileportfolio',
  nextLabel:'Нажмите домик',mobileNextLabel:'Нажмите «Портфель»',copy:'return-v2',title:"Сделка прошла",text:"Слово теперь в вашем портфеле, а свободных денег стало меньше. Чтобы посмотреть покупку, нажмите на домик в строке вкладок.",mobileText:'Слово теперь в вашем портфеле, а свободных денег стало меньше. Чтобы посмотреть покупку, нажмите «Портфель» в нижней навигации.'},
 {target:'holdingssection',view:'portfolio',height:250,copy:'holdings-v2',title:"Мои слова",text:"Это ваш портфель. Здесь видно количество, текущую стоимость и прибыль или убыток по каждой покупке. Выше — весь капитал и стоимость портфеля. Если нажать на название, сменится и сумма, и график."},
 {target:'newspanel',view:'portfolio',mobileView:'news',copy:7,title:'Новости — ваши подсказки',text:"Выходит фильм, появляется новое увлечение, все обсуждают открытие — и люди идут в Поиск. По новостям можно понять, какие слова скоро начнут искать чаще. Готовых советов в ленте нет, решать вам."},
 {target:'timecontrols',view:'portfolio',mobileTarget:'mobiletop',normalizeSpeed:true,copy:8,mobileText:'Нажмите дату вверху, чтобы выбрать скорость или промотать год. Кнопка рядом ставит игру на паузу. На скорости x1 игровой месяц длится одну минуту. Время можно ускорить или перемотать сразу на год. Следите за словами, инвестируйте с умом и заработайте как можно больше. Удачи!',title:'Время под вашим контролем',text:"На скорости x1 игровой месяц длится одну минуту. Время можно ускорить или перемотать сразу на год. Следите за словами, инвестируйте с умом и заработайте как можно больше. Удачи!"}
];
let tourView='portfolio',tourActive=false,tourIndex=0,tourScroll=0,tourOverflow='',tourRenderedIndex=-1,tourPracticeStage='choose';
function launchNewGame(){reset(chosenStartYear(),hardcoreSelected);trackGoal('slovo_start',{mode:g.hardcore?'hardcore':'normal',start_year:1998+g.startM/12});centerView='market';render();if(!g.hardcore&&!$('skiptraining').checked)startTutorial()}
function startTutorial(){if(g.hardcore||g.done||g.pendingEpoch||tourActive)return;setRunning(false);if((g.startM||0)===0&&g.m===0&&!g.trades.length){g.tutorialPending=false;advance();advance()}tourView=centerView;tourActive=true;
 // Older saves also record the purchase, even without a saved tutorial step.
 tourIndex=g.tutorialBought?tourSteps.findIndex(step=>step.waitForView==='portfolio'):0;
 if(g.tutorialBought)selected=marketSelected=g.tutorialChoice;
 tourRenderedIndex=-1;g.tutorialPending=true;save();tourScroll=window.scrollY;tourOverflow=document.documentElement.style.overflow;document.documentElement.style.overflow='hidden';$('tutorial').showModal();renderTutorial()}
function tutorialCards(){
 return tourSteps.flatMap((step,index)=>step.stages
  ? Object.keys(step.stages).map(stage=>({index,stage}))
  : [{index}]);
}
function currentTourStep(){
 let step=tourSteps[tourIndex];
 if(step.stages)step={...step,...step.stages[tourPracticeStage]};
 return isMobile()?{
  ...step,target:step.mobileTarget||step.target,view:step.mobileView||step.view,text:step.mobileText||step.text,
  allowed:step.mobileAllowed||step.allowed,focus:step.mobileFocus||step.focus,nextLabel:step.mobileNextLabel||step.nextLabel
 }:step
}
function activeTutorialStep(){return tourActive?currentTourStep():null}
function tutorialInteractive(){return !!activeTutorialStep()?.interactive}
function tutorialPurchaseAllowed(){return !!activeTutorialStep()?.purchase&&!g.tutorialBought&&selected===g.tutorialChoice}
function tutorialAllows(target){
 if(target.closest('#tourcard'))return true;
 const step=activeTutorialStep();
 return !!step?.allowed&&!!target.closest(step.allowed)
}
for(const type of ['pointerdown','click','dblclick','keydown','focusin'])document.addEventListener(type,event=>{
 if(!tutorialInteractive())return;
 if(type==='keydown'&&event.key==='Escape'&&!event.target.isContentEditable){event.preventDefault();event.stopImmediatePropagation();finishTutorial();return}
 if(tutorialAllows(event.target))return;
 event.preventDefault();event.stopImmediatePropagation();if(type==='focusin')$('tournext').focus({preventScroll:true})
},true);
function renderTutorial(){
 const definition=tourSteps[tourIndex],entering=tourRenderedIndex!==tourIndex;
 if(entering&&definition.stages){
  g.tutorialChoice=tutorialCandidates()[0].id;
  tourPracticeStage='choose';selected=marketSelected=g.tutorialChoice;$('search').value='';filter='all';document.querySelectorAll('[data-filter]').forEach(b=>b.classList.toggle('active',b.dataset.filter==='all'));$('qty').value='';render()
 }
 const cards=tutorialCards();
 const number=cards.findIndex(card=>card.index===tourIndex&&(!card.stage||card.stage===tourPracticeStage))+1;
 $('tourcount').textContent='ШАГ '+number+' ИЗ '+cards.length;
 const step=currentTourStep();$('tutorial').setAttribute('data-tour-target',step.target);centerView=step.view;renderCenter();renderAsset();
 renderMarket();
 if(step.selectWord)$('market').scrollTop=0;
 updateMarketSelection();drawCharts();
 const interactive=tutorialInteractive(),dialog=$('tutorial');if(dialog.classList.contains('tour-interactive')!==interactive){dialog.close();dialog.classList.toggle('tour-interactive',interactive);if(interactive)dialog.show();else dialog.showModal()}
 $('tourtitle').textContent=step.title;$('tourtext').textContent=step.text;$('tourtitle').setAttribute('data-intro-copy','tour-'+step.copy+'-title');$('tourtext').setAttribute('data-intro-copy','tour-'+step.copy+'-text');$('tournext').setAttribute('data-intro-copy','tour-'+step.copy+'-next');$('tourback').setAttribute('data-intro-copy','tour-back');$('tourback').disabled=tourIndex===0;
 $('tournext').disabled=!!step.nextDisabled;
 $('tournext').textContent=step.nextLabel||(tourIndex===tourSteps.length-1?"Поехали →":'Дальше →');
 applyIntroCopy();
 if(step.stages){
  $('tourtitle').textContent=step.practiceTitle;
  const name=assetById[g.tutorialChoice].name,copy=step.practiceText(name);
  if(step.selectWord&&tourPracticeStage==='choose'){
   const [before,after]=copy.split('«'+name+'»'),word=document.createElement('strong');
   word.textContent='«'+name+'»';
   $('tourtext').replaceChildren(before,word,after)
  }else $('tourtext').textContent=copy;
  if(step.nextStage)$('tournext').textContent=step.nextLabel
 }
 if(step.normalizeSpeed)$('tourtext').textContent=$('tourtext').textContent.replace(/(1|4|16)×/g,'x$1');
 tourRenderedIndex=tourIndex;$('tourcopy').scrollTop=0;positionTutorial(true);
 $(step.focus||'tournext').focus({preventScroll:true})
}
// Curated starter examples: modest first-month gains; never expose future prices in tutorial copy.
const TUTORIAL_WORDS=["Проблема 2000","Виндоус 98","Чемпионат мира по хоккею","Дюна","Евровидение","Контр-Страйк","ЖЖ","Флешмоб","Сочи","Одноклассники","Аська","Ютуб","Тату","Титаник","Игра престолов","Крафтовый","Твич","Масяня","Роблокс","Слайм","НФТ","Фортнайт","Дискорд","Биткоин","Глэмпинг","Пикми","Вайб","Облако","Промпт"];
function tutorialCandidates(){
 const available=marketAssets.filter(a=>a.born<=g.m&&price(a.id)*.001<=Math.min(g.cash,10000));
 const example=available.find(a=>a.name===TUTORIAL_WORDS[Math.floor((g.startM||0)/12)])||available[0];
 return example?[example]:[]
}
function tutorialRecommendation(){
 const a=assetById[g.tutorialChoice]||tutorialCandidates()[0];
 const intro="Линия показывает, как менялась цена слова. Подъём значит, что его стали искать чаще, спад — что реже.";
 const invitation="Купим немного для пробы.";
 let observation;
 if(a.born===g.m){
  observation=`У слова «${a.name}» пока только одна точка на графике, сравнивать ещё не с чем.`;
 }else{
  const change=(price(a.id)/price(a.id,g.m-1)-1)*100;
  if(change===0)observation=`За последний месяц цена слова «${a.name}» не изменилась.`;
  else{
   const movement=change>0?'подорожало':'подешевело';
   observation=`За последний месяц слово «${a.name}» ${movement} на ${pct(Math.abs(change)).replace('+','')}.`;
  }
  observation+=' График может подсказать, что будет дальше, но не гарантирует прибыли.';
 }
 return [intro+' '+observation,invitation].join('\n\n');
}
function chooseTutorialWord(id){
 const step=activeTutorialStep();
 if(!step?.selectWord||id!==g.tutorialChoice)return;
 selected=marketSelected=id;tradeSide='buy';$('qty').value='';
 if(isMobile()&&!openTabs.includes(id))openTabs.unshift(id);
 tourPracticeStage=step.nextOnSelect;
 save();renderTutorial()
}
function positionTutorial(scroll=false){
 if(!tourActive)return;
 const step=currentTourStep(),target=$(step.target),card=$('tourcard'),w=window.innerWidth,h=window.innerHeight,gap=14,anchor=80;
 if(isMobile()){
  const edge=12,highlight=$('tourhighlight'),fixed=['mobilenav','mobiletop'].includes(step.target);
  $('tourspace').hidden=false;$('tourspace').style.height=h+'px';
  let r=target.getBoundingClientRect();
  if(scroll&&!fixed){
   const offset=step.purchase?$('mobiletop').getBoundingClientRect().height+8:anchor;
   window.scrollTo({top:window.scrollY+r.top-offset,behavior:'instant'});r=target.getBoundingClientRect()
  }
  const top=Math.max(4,r.top-5),left=Math.max(8,r.left-5),width=Math.min(r.width+10,w-left-8),desired=Math.min(r.height+10,step.height||Infinity);
  const available=step.target==='mobilenav'?r.top-gap-edge:step.target==='mobiletop'?h-r.bottom-gap-edge:h-top-desired-gap-edge;
  card.style.maxHeight=Math.max(144,available)+'px';
  const ch=card.offsetHeight,cardTop=step.target==='mobilenav'?r.top-gap-ch:step.target==='mobiletop'?r.bottom+gap:Math.min(top+desired+gap,h-ch-edge);
  const height=fixed?Math.min(r.height+10,h-top-4):Math.max(0,Math.min(desired,cardTop-top-gap));
  Object.assign(highlight.style,{left:left+'px',top:top+'px',width:width+'px',height:height+'px'});
  card.style.left=edge+'px';card.style.top=Math.max(edge,cardTop)+'px';
  return;
 }
 if(w>1100){
  $('tourspace').hidden=true;
  if(scroll){target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});window.scrollTo({top:0,behavior:'instant'})}
  const r=target.getBoundingClientRect(),left=Math.max(8,r.left-5),top=Math.max(8,r.top-5),width=Math.min(r.width+10,w-left-8),height=Math.min(r.height+10,step.height||Infinity,h-top-8),cw=card.offsetWidth,rightFits=w-left-width-gap-16>=cw,leftFits=left-gap-16>=cw,beside=rightFits||leftFits,below=h-top-height-gap-16,above=top-gap-16,under=below>=above;
  card.style.maxHeight=Math.max(140,beside?h-32:Math.max(below,above))+'px';const ch=card.offsetHeight;
  Object.assign($('tourhighlight').style,{left:left+'px',top:top+'px',width:width+'px',height:Math.max(0,height)+'px'});
  card.style.left=(rightFits?left+width+gap:leftFits?left-cw-gap:Math.max(16,Math.min(left,w-cw-16)))+'px';card.style.top=(beside?Math.max(16,Math.min(top,h-ch-16)):under?top+height+gap:Math.max(16,top-gap-ch))+'px';return
 }
 // Extra scroll room lets even the last section sit above the tutorial card.
 $('tourspace').hidden=false;$('tourspace').style.height=h+'px';
 if(scroll)target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
 let rect=target.getBoundingClientRect();const left=Math.max(8,rect.left-5),width=Math.min(rect.width+10,w-left-8),cw=card.offsetWidth;
 const rightFits=w-left-width-gap-16>=cw,leftFits=left-gap-16>=cw,beside=rightFits||leftFits;
 card.style.maxHeight=Math.max(140,beside?h-96:Math.floor((h-96)*.55))+'px';
 const ch=card.offsetHeight;

 if(scroll){window.scrollTo({top:window.scrollY+rect.top-anchor,behavior:'instant'});rect=target.getBoundingClientRect()}
 const top=Math.max(8,rect.top-5),cardTop=beside?anchor:Math.min(h-ch-16,top+Math.min(rect.height+10,step.height||Infinity)+gap),room=beside?h-top-16:cardTop-gap-top,height=Math.max(0,Math.min(rect.height+10,step.height||Infinity,room));
 Object.assign($('tourhighlight').style,{left:left+'px',top:top+'px',width:width+'px',height:height+'px'});
 card.style.left=(rightFits?left+width+gap:leftFits?left-cw-gap:Math.max(16,Math.min(left,w-cw-16)))+'px';
 card.style.top=Math.max(16,Math.min(cardTop,h-ch-16))+'px';
}
function finishTutorial(completed=false){if(!tourActive)return;tourActive=false;centerView=completed?'portfolio':tourView;g.tutorialPending=false;$('tutorial').close();$('tutorial').classList.remove('tour-interactive');$('tourspace').hidden=true;document.documentElement.style.overflow=tourOverflow;window.scrollTo({top:tourScroll,behavior:'instant'});save();render();acc=0;setRunning(true);$(isMobile()?'mobilepause':'pause').focus({preventScroll:true})}

function chosenStartYear(){if(hardcoreSelected)return 1998;let y=Number($('startyear').value);return Number.isInteger(y)&&y>=1998&&y<=2026?y:1998}
function renderStartNoteSizer(){
 const markup=GAME_DATA.reviews.map(review=>{const key='start-note-'+review.year,text=INTRO_COPY_EDITOR&&typeof introCopy[key]==='string'?introCopy[key]:review.intro;return '<p>'+text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')+'</p>'}).join('');
 if($('startnotesizer').innerHTML!==markup)$('startnotesizer').innerHTML=markup
}
function countedNoun(count,one,few,many){
 const lastTwo=count%100,last=count%10;
 const form=lastTwo>=11&&lastTwo<=14?many:last===1?one:last>=2&&last<=4?few:many;
 return count+' '+form
}
function formatRemainingMonths(totalMonths){
 const years=Math.floor(totalMonths/12),months=totalMonths%12;
 const parts=[];
 if(years)parts.push(countedNoun(years,'год','года','лет'));
 if(months||!years)parts.push(countedNoun(months,'месяц','месяца','месяцев'));
 return parts.join(' ')
}
function updateStartYear(){
 const y=chosenStartYear();$('startyearvalue').textContent=y;$('startyear').setAttribute('aria-valuetext',y+' год');$('startpicker').style.setProperty('--year-progress',((y-1998)/28*100)+'%');document.querySelectorAll('[data-year-dot]').forEach(dot=>{dot.classList.toggle('past',Number(dot.dataset.yearDot)<=y);dot.classList.toggle('current',Number(dot.dataset.yearDot)===y)});
 const startCopy=INTRO_COPY_EDITOR&&typeof introCopy.start==='string'?introCopy.start:'Начать с 1998 года →',noteKey='start-note-'+y,noteCopy=INTRO_COPY_EDITOR&&typeof introCopy[noteKey]==='string'?introCopy[noteKey]:GAME_DATA.reviews.find(review=>review.year===y).intro;
 if(!$('start').isContentEditable)$('start').textContent=hardcoreSelected?'Начать HARDCORE →':startCopy.replace(/(?:19|20)\d{2}(?:-го)?(?:\s*года)?\s*→/,y+' года →');
 if(!$('startnote').isContentEditable){$('startnote').setAttribute('data-intro-copy',noteKey);$('startnote').textContent=noteCopy}
 const minutes=(2027-y)*12*(hardcoreSelected?HARDCORE_MONTH_MS:MONTH_MS)/60000,hours=Math.floor(minutes/60),rest=minutes%60;
 $('playtime').textContent='Игра займет '+[hours?countedNoun(hours,'час','часа','часов'):'',rest?countedNoun(rest,'минута','минуты','минут'):'' ].filter(Boolean).join(' ')+(hardcoreSelected?' реального времени':' на скорости x1');updateContinueSummary();applyIntroCopy();renderStartNoteSizer()
}
function canContinueGame(){const saved=read(KEY,null);return !g.done&&(!!g.hardcore||!!(saved&&!saved.done&&Number.isInteger(saved.m)))}
function updateContinueSummary(){
 const available=canContinueGame();
 $('continuesummary').hidden=!available;$('continuesummary').textContent=available?chartMonth(g.m).toLowerCase()+' · портфель '+(isMobile()?'≈ '+worth().toLocaleString('ru-RU',{notation:'compact',maximumFractionDigits:0}):fmt(worth())):'';
}
function openStartPicker(){setRunning(false);$('startpicker').classList.remove('hide');$('skiptrainingwrap').classList.remove('hide');$('start').classList.remove('hide');$('continue').classList.toggle('hide',!canContinueGame());$('continue').textContent='Продолжить партию';$('startyear').value=1998+Math.floor((g.startM||0)/12);setHardcorePreview(!!g.hardcore);if(!$('intro').open)$('intro').showModal()}
function reset(year=1998,hardcore=false){achievementQueue.length=0;showNextAchievement();unreadAchievement=false;mobileScroll={market:0,portfolio:0,news:0,settings:0};mobileReturnView='market';newsReadMonth=-1;mobileTimeResume=false;skipUntil=null;if(hardcore)year=1998;speed=1;if(!Number.isInteger(year)||year<1998||year>2026)year=1998;const startM=(year-1998)*12;g={v:2,seed:Math.floor(Math.random()*999999),m:startM,startM,hardcore,hardcoreStartedAt:hardcore?Date.now():null,pendingEpoch:null,cash:INITIAL,hold:{},trades:[],equity:[INITIAL],done:false};selected=marketAssets.find(a=>a.born<=startM).id;marketSelected=selected;centerView='portfolio';openTabs=[];capitalMode='capital';tradeSide='buy';filter='all';document.querySelectorAll('[data-filter]').forEach(b=>b.classList.toggle('active',b.dataset.filter==='all'));$('search').value='';$('qty').value=1;acc=0;buildEvents();save();render();setRunning(true)}
let cashoutWasRunning=false;
function openCashout(){if(g.hardcore||g.done||tourActive||g.tutorialPending||g.pendingEpoch)return;cashoutWasRunning=running;setRunning(false);$('cashouttotal').textContent=fmt(worth());$('cashoutdialog').showModal()}
function cancelCashout(){if(!$('cashoutdialog').open)return;$('cashoutdialog').close();setRunning(cashoutWasRunning)}
function finishCashout(){
 if(g.hardcore||g.done||g.tutorialPending||tourActive)return;
 for(const [id,h] of Object.entries(g.hold)){const p=price(+id);g.cash+=h.n*p;g.trades.push({id:+id,n:h.n,p,m:g.m,sell:true,profit:h.n*p-h.cost,epoch:!!g.pendingEpoch})}
 g.hold={};g.equity[g.m-(g.startM||0)]=worth();g.done=true;g.endReason='cashout';g.pendingEpoch=null;
 $('epoch').close();$('cashoutdialog').close();setRunning(false);record();save();render();showResult();
}
function showEpoch(){
 if(!g.hardcore)setRunning(false);
 const year=1998+Math.floor((g.m-1)/12),review=GAME_DATA.reviews.find(r=>r.year===year);
 if(!review)return;
 const elapsed=year-1998-Math.floor((g.startM||0)/12)+1;
 $('epochyear').textContent=year;
 $('reviewimage').src=review.image;$('reviewimage').alt='Новогодняя комната, '+year+' год';
 $('reviewtitle').setAttribute('data-intro-copy','review-v4-lead-'+year);
 $('reviewtitle').textContent=review.lead;
 $('reviewtext').setAttribute('data-intro-copy','review-v3-text-'+year);$('reviewtext').textContent=review.text;
 const endIndex=(year-1998+1)*12-(g.startM||0),startIndex=Math.max(0,endIndex-12);
 const gain=Math.round(((g.equity[endIndex]??worth())-(g.equity[startIndex]??INITIAL))*100)/100;
 $('reviewresultlabel').setAttribute('data-intro-copy',gain>0?'review-gain-label':gain<0?'review-loss-label':'review-zero-label');
 $('reviewresultlabel').textContent=gain>0?'В этом году вы заработали':gain<0?'В этом году вы потеряли':'В этом году ваш капитал не изменился';
 $('reviewtotal').textContent=(gain>0?'+':gain<0?'-':'')+fmt(Math.abs(gain));$('reviewtotal').className=gain>0?'gain':gain<0?'loss':'';applyIntroCopy();
 $('reviewhidewrap').hidden=elapsed<3||g.done;$('reviewhide').checked=!!g.hideYearReviews;
 $('epochcashout').hidden=g.hardcore||g.done;$('epochcashout').disabled=g.hardcore||g.done;
 $('epochkeep').textContent=g.done?'Посмотреть результат':'Продолжить';
 if(!$('epoch').open)$('epoch').showModal();
 $('epoch').scrollTop=0;
}
function resolveEpoch(cashout){
 if(cashout){if(g.hardcore||g.done||!g.pendingEpoch)return;finishCashout();return}
 if(!g.pendingEpoch&&!g.hardcore&&!g.done)return;
 g.pendingEpoch=null;$('epoch').close();acc=0;
 if(g.done){showResult();return}save();render();setRunning(true);
}
function syncTickerSpeed(){
 const track=$('tickertrack');
 for(const animation of track.getAnimations?.()||[]){
  if(animation.animationName==='ticker-scroll')animation.updatePlaybackRate(skipUntil===null?speed:16);
 }
}
$('tickertrack').addEventListener('animationstart',syncTickerSpeed);
function setRunning(v){
 if(!v)skipUntil=null;
 syncTickerSpeed();
 if(g.hardcore)v=true;
 running=v&&!g.done&&!g.pendingEpoch&&!tourActive;
 last=performance.now();
 document.body.dataset.clock=g.done?'finished':running?'running':'paused';
 $('pause').textContent=g.done?'■ Финал':g.hardcore?'Время идёт':running?'Ⅱ Пауза':'▶ Продолжить';
 renderMobileControls();
}
function toast(t){$('toast').textContent=t;$('toast').style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').style.display='none',3200)}
// The trade ledger also restores achievements in games saved before notices existed.
function earnedAchievements(){
 const firstBuys=new Map();
 for(const trade of g.trades){
  if(!trade.sell&&trade.m<=g.m&&assetById[trade.id]?.achievement&&!firstBuys.has(trade.id))firstBuys.set(trade.id,trade);
 }
 return Array.from(firstBuys.values());
}
function achievementMarkup(trade,popup){
 const asset=assetById[trade.id],message=asset.achievement;
 const separator=message.indexOf(': ');
 const label=separator<0?'':'<span class="achievement-label">'+message.slice(0,separator+1)+'</span> ';
 const title=separator<0?message:message.slice(separator+2);
 const detail=popup?'Куплено '+units(Number(trade.n))+' шт.':'«'+asset.name+'»';
 return '<span class="achievement-seal" aria-hidden="true"></span><div class="achievement-copy">'+
  label+'<strong class="achievement-title">'+title+'</strong>'+
  '<div class="achievement-detail">'+chartMonth(trade.m)+' · '+detail+'</div></div>';
}
function showNextAchievement(){
 clearTimeout(achievementTimer);
 const trade=achievementQueue.shift();
 const notice=$('achievementnotice');
 notice.hidden=!trade;
 if(!trade)return;
 $('achievementcontent').innerHTML=achievementMarkup(trade,true);
 achievementTimer=setTimeout(showNextAchievement,6000);
}
$('achievementclose').onclick=showNextAchievement;
function renderNews(){
 const items=events.filter(event=>event.m<=g.m).concat(earnedAchievements());
 items.sort((a,b)=>a.m-b.m).reverse();
 $('feed').innerHTML=items.map(item=>{
  if(!item.uid)return '<article class="news achievement-entry" data-achievement="'+assetById[item.id].id+'"><div class="achievement-card">'+achievementMarkup(item,false)+'</div></article>';
  return `<article class="news ${item.major?'major':''}"><div class="when mono">${item.date.split('-').reverse().join('.')}</div><h3>${item.titleBold?'<strong>'+item.title+'</strong>':item.title}</h3><p>${item.text}</p></article>`;
 }).join('');
}
function advance(){if(g.m>=TOTAL||g.done||g.pendingEpoch||g.tutorialPending)return;g.m++;let listed=marketAssets.filter(a=>a.born===g.m);if(listed.length)toast('На рынке: '+listed.map(a=>a.name).join(', '));g.equity.push(worth());if(g.m===TOTAL){g.done=true;if(g.hardcore){for(const id of ['intro','confirm','hardcoreinfo','mobiletime','epoch'])if($(id).open)$(id).close()}setRunning(false);record();save();render();showResult();if(!g.hideYearReviews){$('result').close();showEpoch()}return}if(!g.hideYearReviews&&g.m>(g.startM||0)&&g.m%12===0){if(!g.hardcore){g.pendingEpoch=g.m;setRunning(false)}save();render();showEpoch();return}save();render()}
function tradeQuantity(){const value=String($('qty').value).trim().replace(/\s/g,'').replace(',','.');return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)?Number(value):NaN}
function maximumTradeQuantity(){return tradeSide==='sell'?(g.hold[selected]?.n||0):Math.max(0,Math.min(Math.floor((POSITION_LIMIT-(g.hold[selected]?.n||0)+1e-9)*1000)/1000,Math.floor(g.cash/price(selected)*1000)/1000))}
function validateTrade(sell){
 const p=price(selected),q=tradeQuantity(),owned=g.hold[selected]?.n||0;
 const valid=Number.isFinite(q)&&q>=0.001&&q<=Number.MAX_SAFE_INTEGER,allowedTutorial=!!(!sell&&tutorialPurchaseAllowed()),paused=!!((g.tutorialPending||tourActive)&&!allowedTutorial||g.pendingEpoch),blocked=g.done||paused;
 const insufficient=sell?q>owned:q*p>g.cash+1e-7,overLimit=!sell&&valid&&q>POSITION_LIMIT-owned+1e-9;
 const room=Math.max(0,Math.floor((POSITION_LIMIT-owned+1e-9)*1000)/1000),limitMessage=room<.001?'Выпуск ограничен: можно держать до '+units(POSITION_LIMIT)+' единиц слова. Лимит достигнут. Чтобы докупить, сначала продайте часть.':'Выпуск ограничен: можно держать до '+units(POSITION_LIMIT)+' единиц слова. У вас '+units(owned)+'. Можно докупить '+units(room)+'.';
 // Preserve the form's explanation and the execution toast, including their priority.
 const reason=g.done?'Партия завершена':blocked?'Сделки временно недоступны':!p?'Слово пока недоступно':sell&&!owned?'Нет этого слова в портфеле':!valid?'Введите количество от 0,001':overLimit?limitMessage:insufficient?(sell?'Недостаточно единиц в портфеле':'Недостаточно денег'):'';
 const warning=paused?'':g.done?'Партия завершена':!valid?'Введите количество от 0,001':!p?'':overLimit?limitMessage:insufficient?(sell?'В портфеле недостаточно единиц':'Недостаточно денег на покупку'):'';
 return {p,q,owned,valid,blocked,overLimit,reason,warning};
}
function renderTrade(){
 const sell=tradeSide==='sell',{p,q,owned,valid,blocked,overLimit,reason}=validateTrade(sell);
 for(const side of ['buy','sell']){$(side).classList.toggle('active',tradeSide===side);$(side).setAttribute('aria-pressed',String(tradeSide===side));}
 $('maxbuy').disabled=blocked||!p||maximumTradeQuantity()<0.001;
 $('tradeinfo').textContent='У вас: '+units(owned)+' шт. · '+(sell?'Можно продавать доли от 0,001':'Лимит: '+units(POSITION_LIMIT)+' шт. на слово');
 $('tradestatus').classList.toggle('limit-warning',overLimit&&!blocked&&!!p);
 $('tradesumlabel').textContent=sell?'Сумма продажи':'Сумма покупки';$('tradepreview').textContent=valid&&p?fmt(q*p):'—';
 $('tradeexecute').disabled=!!reason;$('tradeexecute').textContent=(sell?'Продать':'Купить')+(valid?' '+q.toLocaleString('ru-RU',{maximumFractionDigits:3})+' шт.':'');$('tradestatus').textContent=reason;
}
function setTradeSide(side){const step=activeTutorialStep();if(step?.interactive&&(!step.purchase||g.tutorialBought||side!=='buy'))return;if(tradeSide!==side){tradeSide=side;$('qty').value=''}renderTrade()}
function trade(sell){const afterTutorialPurchase=!sell&&tutorialPurchaseAllowed();if(g.hardcore)syncHardcore();const {p,q:n,reason,warning}=validateTrade(sell);if(reason){if(warning)toast(warning);return}
 const firstSecretBuy=!sell&&assetById[selected].achievement&&!g.trades.some(t=>!t.sell&&t.id===selected);
 let h=g.hold[selected]||{n:0,cost:0},dealProfit=sell?n*p-h.cost/h.n*n:0;if(sell){let cost=h.cost/h.n*n;h.n-=n;h.cost-=cost;g.cash+=n*p;if(h.n<1e-9)delete g.hold[selected];else g.hold[selected]=h;g.trades.push({id:selected,n,p,m:g.m,sell:true,profit:n*p-cost})}else{g.cash=Math.max(0,g.cash-n*p);h.n+=n;h.cost+=n*p;g.hold[selected]=h;g.trades.push({id:selected,n,p,m:g.m,sell:false})}g.equity[g.m-(g.startM||0)]=worth();if(afterTutorialPurchase)g.tutorialBought=true;
 if(!sell && g.trades.length===1)trackGoal('slovo_first_buy',{tutorial:afterTutorialPurchase?'yes':'no'});
 if(firstSecretBuy)unreadAchievement=true;
 save();render();if(afterTutorialPurchase){tourIndex++;renderTutorial()}
 if(firstSecretBuy){
  achievementQueue.push(g.trades[g.trades.length-1]);
  if($('achievementnotice').hidden)showNextAchievement();
  return;
 }
 toast((sell?'Продано: ':'Куплено: ')+assetById[selected].name+' × '+units(n)+(sell?' · '+(dealProfit>=0?'Прибыль: ':'Убыток: ')+fmt(Math.abs(dealProfit)):''))}
function pick(id){if(activeTutorialStep()?.stages){chooseTutorialWord(id);return}if(!assetById[id]||assetById[id].born>g.m)return;selected=id;if(!openTabs.includes(id))openTabs.unshift(id);save();tradeSide='buy';$('qty').value=1;showCenter('asset')}
function previewWord(id){if(activeTutorialStep()?.stages){chooseTutorialWord(id);return}if(!assetById[id]||assetById[id].born>g.m)return;marketSelected=id;if(isMobile()){pick(id);return}if(selected!==id){selected=id;tradeSide='buy';$('qty').value=1}centerView='market';renderCenter();renderAsset();updateMarketSelection();drawCharts()}
function activateTab(id){if(!openTabs.includes(id))return;if(selected!==id){pick(id);return}showCenter('asset')}
function closeTab(id){const index=openTabs.indexOf(id);if(index<0)return;openTabs.splice(index,1);save();if(centerView==='asset'&&selected===id){showCenter('portfolio');return}renderCenter();revealActiveTab()}
function revealActiveTab(){const tab=$(centerView==='portfolio'?'portfoliohome':centerView==='market'?'markettab':'asset-tab-'+selected);if(tab){if(window.innerWidth<=1100)tab.scrollIntoView({block:'nearest',inline:'nearest'});else if(centerView==='asset'){const strip=$('wordtabs'),rect=tab.getBoundingClientRect(),box=strip.getBoundingClientRect();if(rect.left<box.left)strip.scrollBy({left:rect.left-box.left});else if(rect.right>box.right)strip.scrollBy({left:rect.right-box.right})}tab.focus({preventScroll:true})}}
function renderCenter(){syncResponsiveLayout();const home=centerView==='portfolio',market=centerView==='market',news=centerView==='news',settings=centerView==='settings';$('settingspanel').hidden=!isMobile()||!settings;document.body.classList.toggle('mobile-news',isMobile()&&news);document.body.classList.toggle('mobile-portfolio',isMobile()&&home);$('mobileback').hidden=centerView!=='asset';$('mobileback').textContent=mobileReturnView==='portfolio'?'← Портфель':'← Рынок';$('newspanel').hidden=isMobile()&&!news;if(news)newsReadMonth=g.m;document.querySelectorAll('[data-mobile-tab]').forEach(b=>b.setAttribute('aria-current',b.dataset.mobileTab===(centerView==='asset'?mobileReturnView:centerView)?'page':'false'));$('marketview').hidden=!market;$('assetdock').hidden=home||market||news||settings;const host=$(market?'marketview':'assetdock');if($('assetpanel').parentElement!==host)host.appendChild($('assetpanel'));$('markettab').classList.toggle('active',market);$('markettab').setAttribute('aria-pressed',String(market));$('portfoliopanel').hidden=!home;$('assetpanel').hidden=home||news||settings;$('portfoliohome').classList.toggle('active',home);$('portfoliohome').setAttribute('aria-pressed',String(home));
 const ids=openTabs;
 const markup=ids.map(id=>{const active=centerView==='asset'&&selected===id;return `<div class="wordtab ${active?'active':''}"><button class="tab-select" id="asset-tab-${id}" data-tab="${id}" aria-pressed="${active}" aria-controls="assetpanel" title="${assetById[id].name}">${assetById[id].name}</button><button class="tab-close" data-close-tab="${id}" aria-label="Закрыть вкладку ${assetById[id].name}" title="Закрыть вкладку">×</button></div>`}).join('');if(ids.join(',')!==tabsMarkup){$('wordtabs').innerHTML=markup;tabsMarkup=ids.join(',')}document.querySelectorAll('#wordtabs [data-tab]').forEach(button=>{const active=centerView==='asset'&&Number(button.dataset.tab)===selected;button.setAttribute('aria-pressed',String(active));button.parentElement.classList.toggle('active',active)});$('charttip').style.display='none';$('equitytip').style.display='none'}
function updateMarketSelection(){document.querySelectorAll('#market [data-id]').forEach(button=>button.classList.toggle('selected',Number(button.dataset.id)===marketSelected))}
function showCenter(view){const tutorialStep=activeTutorialStep();if(tutorialStep?.waitForView&&tutorialStep.waitForView===view){tourIndex++;renderTutorial();return}const mobile=isMobile();if(mobile&&centerView!=='asset'){mobileScroll[centerView]=window.scrollY;if(view==='asset')mobileReturnView=centerView==='portfolio'?'portfolio':'market'}if(view==='market'&&selected!==marketSelected){selected=marketSelected;tradeSide='buy';$('qty').value=1}centerView=view;renderCenter();renderAsset();updateMarketSelection();renderMobileControls();drawCharts();if(mobile){window.scrollTo({top:view==='asset'?0:mobileScroll[view]||0,behavior:'instant'});$(view==='asset'?'mobileback':'mobile'+view).focus({preventScroll:true});return}const top=$('workspace').getBoundingClientRect().top;if(window.innerWidth<=1100&&(top<0||top>window.innerHeight-100))$('workspace').scrollIntoView({block:'start',behavior:'smooth'});revealActiveTab()}
function renderAsset(){const m=g.m,a=assetById[selected],p=price(selected),prev=price(selected,Math.max(a.born,m-1)),change=(p/prev-1)*100;$('category').textContent=a.cat+' / На рынке с '+(1998+Math.floor(a.born/12));$('assetname').textContent=a.name;$('assetprice').textContent=fmt(p);$('assetprice').title=p.toLocaleString('ru-RU',{maximumFractionDigits:2});$('assetchange').textContent=pct(change)+' за месяц';$('assetchange').className='mono '+(change>=0?'up':'down');$('assetmeta').textContent=a.desc;$('tradelegend').hidden=!g.trades.some(t=>t.id===selected);renderTrade();}
// One scene per existing game epoch; derive it from the saved game month.
const OFFICE_ERAS=[{"year":1998,"label":"Windows 98","svg":"<rect x=\"0\" y=\"0\" width=\"192\" height=\"80\" fill=\"var(--office-wall)\"/><rect x=\"10\" y=\"12\" width=\"31\" height=\"33\" fill=\"var(--office-metal)\"/><rect x=\"12\" y=\"14\" width=\"27\" height=\"29\" fill=\"var(--office-sky)\"/><path d=\"M12 35h7v-7h7v4h8v-10h5v21H12z\" fill=\"var(--office-hill)\"/><rect x=\"15\" y=\"17\" width=\"5\" height=\"5\" fill=\"var(--office-sun)\"/><path d=\"M25 14h2v29h-2zM12 29h27v2H12z\" fill=\"var(--office-frame)\"/><path d=\"M169 39h3v23h-3zM161 43h8v5h-8zM172 35h9v6h-9zM162 30h7v6h-7z\" fill=\"var(--office-leaf)\"/><path d=\"M162 60h17v5h-17zM164 65h13v7h-13z\" fill=\"var(--office-pot)\"/><rect x=\"52\" y=\"17\" width=\"84\" height=\"40\" fill=\"var(--office-shadow)\"/><rect x=\"57\" y=\"13\" width=\"74\" height=\"44\" fill=\"var(--office-bezel)\"/><rect x=\"60\" y=\"16\" width=\"68\" height=\"38\" fill=\"var(--office-screen)\"/><g class=\"office-screen\"><rect x=\"61\" y=\"17\" width=\"66\" height=\"36\" fill=\"var(--office-teal)\"/><rect x=\"66\" y=\"21\" width=\"51\" height=\"28\" fill=\"var(--office-frame)\"/><rect x=\"68\" y=\"23\" width=\"47\" height=\"5\" fill=\"var(--office-blue)\"/><rect x=\"110\" y=\"24\" width=\"3\" height=\"3\" fill=\"var(--office-paper)\"/><rect x=\"68\" y=\"30\" width=\"47\" height=\"17\" fill=\"var(--office-paper)\"/><path class=\"office-chart\" d=\"M72 43h7v-3h7v1h7v-4h7v-3h7\" fill=\"none\" stroke=\"var(--office-chart)\" stroke-width=\"2\"/><rect x=\"120\" y=\"47\" width=\"3\" height=\"3\" fill=\"var(--office-paper)\" class=\"office-cursor\"/><rect x=\"61\" y=\"50\" width=\"66\" height=\"3\" fill=\"var(--office-frame)\"/><rect x=\"62\" y=\"50\" width=\"9\" height=\"3\" fill=\"var(--office-chart)\"/></g><rect x=\"91\" y=\"57\" width=\"6\" height=\"5\" fill=\"var(--office-metal)\"/><rect x=\"81\" y=\"62\" width=\"26\" height=\"3\" fill=\"var(--office-metal)\"/><rect x=\"62\" y=\"65\" width=\"64\" height=\"6\" fill=\"var(--office-metal)\"/><rect x=\"65\" y=\"66\" width=\"58\" height=\"2\" fill=\"var(--office-keys)\"/><path d=\"M71 63h10v3h-10zM106 63h10v3h-10z\" fill=\"var(--office-skin)\" class=\"typing\"/><rect x=\"21\" y=\"58\" width=\"10\" height=\"10\" fill=\"var(--office-cup)\"/><rect x=\"31\" y=\"60\" width=\"4\" height=\"5\" fill=\"var(--office-cup)\"/><rect x=\"31\" y=\"61\" width=\"2\" height=\"3\" fill=\"var(--office-wall)\"/><path d=\"M23 49h2v5h-2zM28 46h2v5h-2z\" fill=\"var(--office-steam)\" class=\"steam\"/><rect x=\"144\" y=\"58\" width=\"11\" height=\"13\" fill=\"var(--office-bezel)\"/><rect x=\"146\" y=\"59\" width=\"7\" height=\"4\" fill=\"var(--office-metal)\"/><rect x=\"147\" y=\"66\" width=\"5\" height=\"4\" fill=\"var(--office-paper)\"/><rect x=\"5\" y=\"72\" width=\"182\" height=\"3\" fill=\"var(--office-desk)\"/><rect x=\"13\" y=\"75\" width=\"5\" height=\"5\" fill=\"var(--office-metal)\"/><rect x=\"175\" y=\"75\" width=\"5\" height=\"5\" fill=\"var(--office-metal)\"/>"},{"year":2001,"label":"Windows XP","svg":"<rect x=\"0\" y=\"0\" width=\"192\" height=\"80\" fill=\"var(--office-wall)\"/><rect x=\"10\" y=\"12\" width=\"31\" height=\"33\" fill=\"var(--office-metal)\"/><rect x=\"12\" y=\"14\" width=\"27\" height=\"29\" fill=\"var(--office-sky)\"/><path d=\"M12 35h7v-7h7v4h8v-10h5v21H12z\" fill=\"var(--office-hill)\"/><rect x=\"15\" y=\"17\" width=\"5\" height=\"5\" fill=\"var(--office-sun)\"/><path d=\"M25 14h2v29h-2zM12 29h27v2H12z\" fill=\"var(--office-frame)\"/><path d=\"M169 39h3v23h-3zM161 43h8v5h-8zM172 35h9v6h-9zM162 30h7v6h-7z\" fill=\"var(--office-leaf)\"/><path d=\"M162 60h17v5h-17zM164 65h13v7h-13z\" fill=\"var(--office-pot)\"/><rect x=\"52\" y=\"17\" width=\"84\" height=\"40\" fill=\"var(--office-shadow)\"/><rect x=\"57\" y=\"13\" width=\"74\" height=\"44\" fill=\"var(--office-bezel)\"/><rect x=\"60\" y=\"16\" width=\"68\" height=\"38\" fill=\"var(--office-screen)\"/><g class=\"office-screen\"><rect x=\"61\" y=\"17\" width=\"66\" height=\"36\" fill=\"var(--office-sky)\"/><path d=\"M61 40h10v-4h13v-5h15v2h12v6h16v14H61z\" fill=\"var(--office-hill)\"/><rect x=\"61\" y=\"49\" width=\"66\" height=\"4\" fill=\"var(--office-blue)\"/><rect x=\"61\" y=\"49\" width=\"14\" height=\"4\" fill=\"var(--office-leaf)\"/><rect x=\"67\" y=\"21\" width=\"40\" height=\"25\" fill=\"var(--office-frame)\"/><rect x=\"69\" y=\"23\" width=\"36\" height=\"5\" fill=\"var(--office-blue)\"/><rect x=\"100\" y=\"24\" width=\"3\" height=\"3\" fill=\"var(--office-paper)\"/><rect x=\"69\" y=\"30\" width=\"36\" height=\"14\" fill=\"var(--office-paper)\"/><path class=\"office-chart\" d=\"M72 40h5v-2h5v1h5v-4h5v-2h5\" fill=\"none\" stroke=\"var(--office-chart)\" stroke-width=\"2\"/><g class=\"office-notification\"><rect x=\"101\" y=\"35\" width=\"23\" height=\"13\" fill=\"var(--office-frame)\"/><rect x=\"103\" y=\"37\" width=\"19\" height=\"5\" fill=\"var(--office-blue)\"/><rect x=\"117\" y=\"38\" width=\"3\" height=\"3\" fill=\"var(--office-paper)\"/><rect x=\"103\" y=\"44\" width=\"19\" height=\"2\" fill=\"var(--office-paper)\"/><rect x=\"105\" y=\"44\" width=\"12\" height=\"2\" fill=\"var(--office-blue)\"/></g></g><rect x=\"91\" y=\"57\" width=\"6\" height=\"5\" fill=\"var(--office-metal)\"/><rect x=\"81\" y=\"62\" width=\"26\" height=\"3\" fill=\"var(--office-metal)\"/><rect x=\"62\" y=\"65\" width=\"64\" height=\"6\" fill=\"var(--office-metal)\"/><rect x=\"65\" y=\"66\" width=\"58\" height=\"2\" fill=\"var(--office-keys)\"/><path d=\"M71 63h10v3h-10zM106 63h10v3h-10z\" fill=\"var(--office-skin)\" class=\"typing\"/><rect x=\"21\" y=\"58\" width=\"10\" height=\"10\" fill=\"var(--office-cup)\"/><rect x=\"31\" y=\"60\" width=\"4\" height=\"5\" fill=\"var(--office-cup)\"/><rect x=\"31\" y=\"61\" width=\"2\" height=\"3\" fill=\"var(--office-wall)\"/><path d=\"M23 49h2v5h-2zM28 46h2v5h-2z\" fill=\"var(--office-steam)\" class=\"steam\"/><rect x=\"143\" y=\"55\" width=\"11\" height=\"16\" fill=\"var(--office-metal)\"/><rect x=\"145\" y=\"58\" width=\"7\" height=\"5\" fill=\"var(--office-screen)\"/><rect x=\"148\" y=\"66\" width=\"2\" height=\"2\" fill=\"var(--office-blue)\"/><rect x=\"5\" y=\"72\" width=\"182\" height=\"3\" fill=\"var(--office-desk)\"/><rect x=\"13\" y=\"75\" width=\"5\" height=\"5\" fill=\"var(--office-metal)\"/><rect x=\"175\" y=\"75\" width=\"5\" height=\"5\" fill=\"var(--office-metal)\"/>"},{"year":2005,"label":"Вкладки и музыка","svg":"<rect x=\"0\" y=\"0\" width=\"192\" height=\"80\" fill=\"var(--office-wall)\"/><rect x=\"10\" y=\"12\" width=\"31\" height=\"33\" fill=\"var(--office-metal)\"/><rect x=\"12\" y=\"14\" width=\"27\" height=\"29\" fill=\"var(--office-sky)\"/><path d=\"M12 35h7v-7h7v4h8v-10h5v21H12z\" fill=\"var(--office-hill)\"/><rect x=\"15\" y=\"17\" width=\"5\" height=\"5\" fill=\"var(--office-sun)\"/><path d=\"M25 14h2v29h-2zM12 29h27v2H12z\" fill=\"var(--office-frame)\"/><path d=\"M169 39h3v23h-3zM161 43h8v5h-8zM172 35h9v6h-9zM162 30h7v6h-7z\" fill=\"var(--office-leaf)\"/><path d=\"M162 60h17v5h-17zM164 65h13v7h-13z\" fill=\"var(--office-pot)\"/><rect x=\"55\" y=\"14\" width=\"82\" height=\"41\" fill=\"var(--office-bezel)\"/><rect x=\"58\" y=\"17\" width=\"76\" height=\"35\" fill=\"var(--office-screen)\"/><g class=\"office-screen\"><rect x=\"59\" y=\"18\" width=\"74\" height=\"34\" fill=\"var(--office-paper)\"/><rect x=\"59\" y=\"18\" width=\"74\" height=\"6\" fill=\"var(--office-frame)\"/><rect x=\"61\" y=\"19\" width=\"19\" height=\"4\" fill=\"var(--office-blue)\" class=\"office-tab-a\"/><rect x=\"82\" y=\"19\" width=\"19\" height=\"4\" fill=\"var(--office-blue)\" class=\"office-tab-b\"/><rect x=\"61\" y=\"26\" width=\"69\" height=\"3\" fill=\"var(--office-keys)\"/><path class=\"office-chart\" d=\"M64 46h8v-4h8v2h8v-6h8v-4h8\" fill=\"none\" stroke=\"var(--office-chart)\" stroke-width=\"2\"/><rect x=\"110\" y=\"33\" width=\"18\" height=\"15\" fill=\"var(--office-soft)\"/></g><rect x=\"93\" y=\"55\" width=\"6\" height=\"5\" fill=\"var(--office-metal)\"/><rect x=\"83\" y=\"60\" width=\"26\" height=\"3\" fill=\"var(--office-metal)\"/><rect x=\"62\" y=\"65\" width=\"64\" height=\"6\" fill=\"var(--office-metal)\"/><rect x=\"65\" y=\"66\" width=\"58\" height=\"2\" fill=\"var(--office-keys)\"/><path d=\"M71 63h10v3h-10zM106 63h10v3h-10z\" fill=\"var(--office-skin)\" class=\"typing\"/><rect x=\"21\" y=\"58\" width=\"10\" height=\"10\" fill=\"var(--office-cup)\"/><rect x=\"31\" y=\"60\" width=\"4\" height=\"5\" fill=\"var(--office-cup)\"/><rect x=\"31\" y=\"61\" width=\"2\" height=\"3\" fill=\"var(--office-wall)\"/><path d=\"M23 49h2v5h-2zM28 46h2v5h-2z\" fill=\"var(--office-steam)\" class=\"steam\"/><rect x=\"44\" y=\"48\" width=\"8\" height=\"22\" fill=\"var(--office-bezel)\"/><rect x=\"140\" y=\"33\" width=\"10\" height=\"22\" fill=\"var(--office-bezel)\"/><rect x=\"46\" y=\"51\" width=\"4\" height=\"5\" fill=\"var(--office-metal)\"/><rect x=\"143\" y=\"36\" width=\"4\" height=\"5\" fill=\"var(--office-metal)\"/><rect x=\"141\" y=\"55\" width=\"17\" height=\"16\" fill=\"var(--office-metal)\"/><rect x=\"145\" y=\"54\" width=\"2\" height=\"5\" fill=\"var(--office-chart)\" class=\"office-bar office-bar-0\"/><rect x=\"149\" y=\"50\" width=\"2\" height=\"9\" fill=\"var(--office-chart)\" class=\"office-bar office-bar-1\"/><rect x=\"153\" y=\"53\" width=\"2\" height=\"6\" fill=\"var(--office-chart)\" class=\"office-bar office-bar-2\"/><rect x=\"147\" y=\"65\" width=\"5\" height=\"4\" fill=\"var(--office-paper)\"/><rect x=\"5\" y=\"72\" width=\"182\" height=\"3\" fill=\"var(--office-desk)\"/><rect x=\"13\" y=\"75\" width=\"5\" height=\"5\" fill=\"var(--office-metal)\"/><rect x=\"175\" y=\"75\" width=\"5\" height=\"5\" fill=\"var(--office-metal)\"/>"},{"year":2010,"label":"Windows 7","svg":"<rect x=\"0\" y=\"0\" width=\"192\" height=\"80\" fill=\"var(--office-wall)\"/><rect x=\"10\" y=\"12\" width=\"31\" height=\"33\" fill=\"var(--office-metal)\"/><rect x=\"12\" y=\"14\" width=\"27\" height=\"29\" fill=\"var(--office-sky)\"/><path d=\"M12 35h7v-7h7v4h8v-10h5v21H12z\" fill=\"var(--office-hill)\"/><rect x=\"15\" y=\"17\" width=\"5\" height=\"5\" fill=\"var(--office-sun)\"/><path d=\"M25 14h2v29h-2zM12 29h27v2H12z\" fill=\"var(--office-frame)\"/><path d=\"M169 39h3v23h-3zM161 43h8v5h-8zM172 35h9v6h-9zM162 30h7v6h-7z\" fill=\"var(--office-leaf)\"/><path d=\"M162 60h17v5h-17zM164 65h13v7h-13z\" fill=\"var(--office-pot)\"/><rect x=\"55\" y=\"18\" width=\"79\" height=\"42\" fill=\"var(--office-bezel)\"/><rect x=\"58\" y=\"21\" width=\"73\" height=\"36\" fill=\"var(--office-screen)\"/><g class=\"office-screen\"><rect x=\"59\" y=\"22\" width=\"71\" height=\"34\" fill=\"var(--office-sky)\"/><path d=\"M59 44h22v-6h18v-9h31v27H59z\" fill=\"var(--office-blue)\"/><rect x=\"65\" y=\"27\" width=\"42\" height=\"23\" fill=\"var(--office-frame)\"/><rect x=\"67\" y=\"29\" width=\"38\" height=\"5\" fill=\"var(--office-glass)\"/><rect x=\"100\" y=\"30\" width=\"3\" height=\"3\" fill=\"var(--office-paper)\"/><rect x=\"67\" y=\"36\" width=\"38\" height=\"12\" fill=\"var(--office-paper)\"/><path class=\"office-chart\" d=\"M70 44h6v-2h6v1h6v-3h6v-2h6\" fill=\"none\" stroke=\"var(--office-chart)\" stroke-width=\"2\"/><rect x=\"102\" y=\"31\" width=\"23\" height=\"18\" fill=\"var(--office-glass)\"/><rect x=\"105\" y=\"35\" width=\"16\" height=\"2\" fill=\"var(--office-paper)\"/><rect x=\"105\" y=\"40\" width=\"12\" height=\"2\" fill=\"var(--office-paper)\"/></g><path d=\"M51 60h87v4h-4v2h-79v-2h-4z\" fill=\"var(--office-metal)\"/><rect x=\"62\" y=\"61\" width=\"65\" height=\"2\" fill=\"var(--office-keys)\"/><rect x=\"21\" y=\"58\" width=\"10\" height=\"10\" fill=\"var(--office-cup)\"/><rect x=\"31\" y=\"60\" width=\"4\" height=\"5\" fill=\"var(--office-cup)\"/><rect x=\"31\" y=\"61\" width=\"2\" height=\"3\" fill=\"var(--office-wall)\"/><path d=\"M23 49h2v5h-2zM28 46h2v5h-2z\" fill=\"var(--office-steam)\" class=\"steam\"/><rect x=\"144\" y=\"48\" width=\"12\" height=\"23\" fill=\"var(--office-bezel)\"/><rect x=\"146\" y=\"51\" width=\"8\" height=\"15\" fill=\"var(--office-blue)\" class=\"office-phone\"/><rect x=\"149\" y=\"68\" width=\"2\" height=\"1\" fill=\"var(--office-paper)\"/><path d=\"M73 65h10v3H73zM112 65h10v3h-10z\" fill=\"var(--office-skin)\" class=\"typing\"/><rect x=\"5\" y=\"72\" width=\"182\" height=\"3\" fill=\"var(--office-desk)\"/><rect x=\"13\" y=\"75\" width=\"5\" height=\"5\" fill=\"var(--office-metal)\"/><rect x=\"175\" y=\"75\" width=\"5\" height=\"5\" fill=\"var(--office-metal)\"/>"},{"year":2015,"label":"Тонкий экран","svg":"<rect x=\"0\" y=\"0\" width=\"192\" height=\"80\" fill=\"var(--office-wall)\"/><rect x=\"10\" y=\"12\" width=\"31\" height=\"33\" fill=\"var(--office-metal)\"/><rect x=\"12\" y=\"14\" width=\"27\" height=\"29\" fill=\"var(--office-sky)\"/><path d=\"M12 35h7v-7h7v4h8v-10h5v21H12z\" fill=\"var(--office-hill)\"/><rect x=\"15\" y=\"17\" width=\"5\" height=\"5\" fill=\"var(--office-sun)\"/><path d=\"M25 14h2v29h-2zM12 29h27v2H12z\" fill=\"var(--office-frame)\"/><path d=\"M169 39h3v23h-3zM161 43h8v5h-8zM172 35h9v6h-9zM162 30h7v6h-7z\" fill=\"var(--office-leaf)\"/><path d=\"M162 60h17v5h-17zM164 65h13v7h-13z\" fill=\"var(--office-pot)\"/><rect x=\"54\" y=\"13\" width=\"86\" height=\"42\" fill=\"var(--office-bezel)\"/><rect x=\"57\" y=\"16\" width=\"80\" height=\"36\" fill=\"var(--office-screen)\"/><g class=\"office-screen\"><rect x=\"58\" y=\"17\" width=\"78\" height=\"34\" fill=\"var(--office-blue)\"/><path d=\"M111 23h9v10h-9zM122 21h10v12h-10zM111 35h9v10h-9zM122 35h10v12h-10z\" fill=\"var(--office-sky)\"/><rect x=\"62\" y=\"22\" width=\"44\" height=\"25\" fill=\"var(--office-frame)\"/><rect x=\"64\" y=\"24\" width=\"40\" height=\"5\" fill=\"var(--office-frame)\"/><rect x=\"99\" y=\"25\" width=\"3\" height=\"3\" fill=\"var(--office-paper)\"/><rect x=\"64\" y=\"31\" width=\"40\" height=\"14\" fill=\"var(--office-paper)\"/><path class=\"office-chart\" d=\"M68 42h6v-2h6v1h6v-4h6v-2h6\" fill=\"none\" stroke=\"var(--office-chart)\" stroke-width=\"2\"/><g class=\"office-notification\"><rect x=\"112\" y=\"42\" width=\"20\" height=\"8\" fill=\"var(--office-paper)\"/><rect x=\"115\" y=\"44\" width=\"13\" height=\"2\" fill=\"var(--office-chart)\"/></g></g><rect x=\"94\" y=\"55\" width=\"6\" height=\"5\" fill=\"var(--office-metal)\"/><rect x=\"84\" y=\"60\" width=\"26\" height=\"3\" fill=\"var(--office-metal)\"/><rect x=\"62\" y=\"65\" width=\"64\" height=\"6\" fill=\"var(--office-metal)\"/><rect x=\"65\" y=\"66\" width=\"58\" height=\"2\" fill=\"var(--office-keys)\"/><path d=\"M71 63h10v3h-10zM106 63h10v3h-10z\" fill=\"var(--office-skin)\" class=\"typing\"/><rect x=\"21\" y=\"58\" width=\"10\" height=\"10\" fill=\"var(--office-cup)\"/><rect x=\"31\" y=\"60\" width=\"4\" height=\"5\" fill=\"var(--office-cup)\"/><rect x=\"31\" y=\"61\" width=\"2\" height=\"3\" fill=\"var(--office-wall)\"/><path d=\"M23 49h2v5h-2zM28 46h2v5h-2z\" fill=\"var(--office-steam)\" class=\"steam\"/><path d=\"M140 64h9v2h2v6h-13v-6h2z\" fill=\"var(--office-metal)\"/><rect x=\"144\" y=\"64\" width=\"1\" height=\"3\" fill=\"var(--office-keys)\"/><rect x=\"5\" y=\"72\" width=\"182\" height=\"3\" fill=\"var(--office-desk)\"/><rect x=\"13\" y=\"75\" width=\"5\" height=\"5\" fill=\"var(--office-metal)\"/><rect x=\"175\" y=\"75\" width=\"5\" height=\"5\" fill=\"var(--office-metal)\"/>"},{"year":2020,"label":"Домашний офис","svg":"<rect x=\"0\" y=\"0\" width=\"192\" height=\"80\" fill=\"var(--office-wall)\"/><rect x=\"10\" y=\"12\" width=\"31\" height=\"33\" fill=\"var(--office-metal)\"/><rect x=\"12\" y=\"14\" width=\"27\" height=\"29\" fill=\"var(--office-sky)\"/><path d=\"M12 35h7v-7h7v4h8v-10h5v21H12z\" fill=\"var(--office-hill)\"/><rect x=\"15\" y=\"17\" width=\"5\" height=\"5\" fill=\"var(--office-sun)\"/><path d=\"M25 14h2v29h-2zM12 29h27v2H12z\" fill=\"var(--office-frame)\"/><path d=\"M169 39h3v23h-3zM161 43h8v5h-8zM172 35h9v6h-9zM162 30h7v6h-7z\" fill=\"var(--office-leaf)\"/><path d=\"M162 60h17v5h-17zM164 65h13v7h-13z\" fill=\"var(--office-pot)\"/><rect x=\"104\" y=\"15\" width=\"52\" height=\"38\" fill=\"var(--office-bezel)\"/><rect x=\"107\" y=\"18\" width=\"46\" height=\"32\" fill=\"var(--office-screen)\"/><g class=\"office-screen\"><rect x=\"108\" y=\"19\" width=\"44\" height=\"30\" fill=\"var(--office-paper)\"/><rect x=\"111\" y=\"22\" width=\"17\" height=\"11\" fill=\"var(--office-soft)\"/><rect x=\"117\" y=\"23\" width=\"5\" height=\"4\" fill=\"var(--office-skin)\"/><rect x=\"114\" y=\"28\" width=\"11\" height=\"4\" fill=\"var(--office-blue)\"/><rect x=\"131\" y=\"22\" width=\"17\" height=\"11\" fill=\"var(--office-soft)\"/><rect x=\"137\" y=\"23\" width=\"5\" height=\"4\" fill=\"var(--office-skin)\"/><rect x=\"134\" y=\"28\" width=\"11\" height=\"4\" fill=\"var(--office-leaf)\"/><rect x=\"111\" y=\"35\" width=\"17\" height=\"11\" fill=\"var(--office-soft)\"/><rect x=\"117\" y=\"36\" width=\"5\" height=\"4\" fill=\"var(--office-skin)\"/><rect x=\"114\" y=\"41\" width=\"11\" height=\"4\" fill=\"var(--office-pot)\"/><rect x=\"131\" y=\"35\" width=\"17\" height=\"11\" fill=\"var(--office-soft)\"/><rect x=\"137\" y=\"36\" width=\"5\" height=\"4\" fill=\"var(--office-skin)\"/><rect x=\"134\" y=\"41\" width=\"11\" height=\"4\" fill=\"var(--office-glass)\"/><rect x=\"111\" y=\"47\" width=\"17\" height=\"2\" fill=\"var(--office-chart)\" class=\"office-call\"/></g><rect x=\"127\" y=\"53\" width=\"6\" height=\"5\" fill=\"var(--office-metal)\"/><rect x=\"117\" y=\"58\" width=\"26\" height=\"3\" fill=\"var(--office-metal)\"/><path d=\"M62 63h35v4h-5v4h-25v-4h-5z\" fill=\"var(--office-shadow)\"/><rect x=\"54\" y=\"28\" width=\"49\" height=\"32\" fill=\"var(--office-bezel)\"/><rect x=\"57\" y=\"31\" width=\"43\" height=\"26\" fill=\"var(--office-screen)\"/><g class=\"office-screen\"><rect x=\"58\" y=\"32\" width=\"41\" height=\"24\" fill=\"var(--office-paper)\"/><rect x=\"60\" y=\"34\" width=\"36\" height=\"3\" fill=\"var(--office-frame)\"/><path class=\"office-chart\" d=\"M62 51h6v-3h6v1h6v-4h6v-3h6\" fill=\"none\" stroke=\"var(--office-chart)\" stroke-width=\"2\"/></g><path d=\"M50 60h57v4h-4v2h-49v-2h-4z\" fill=\"var(--office-metal)\"/><rect x=\"61\" y=\"61\" width=\"35\" height=\"2\" fill=\"var(--office-keys)\"/><rect x=\"20\" y=\"55\" width=\"14\" height=\"12\" fill=\"var(--office-cup)\"/><rect x=\"34\" y=\"57\" width=\"4\" height=\"5\" fill=\"var(--office-cup)\"/><rect x=\"34\" y=\"58\" width=\"2\" height=\"3\" fill=\"var(--office-wall)\"/><path d=\"M22 46h2v5h-2zM27 43h2v5h-2z\" fill=\"var(--office-steam)\" class=\"steam\"/><rect x=\"105\" y=\"65\" width=\"43\" height=\"6\" fill=\"var(--office-metal)\"/><rect x=\"108\" y=\"66\" width=\"37\" height=\"2\" fill=\"var(--office-keys)\"/><path d=\"M114 63h10v3h-10zM128 63h10v3h-10z\" fill=\"var(--office-skin)\" class=\"typing\"/><rect x=\"5\" y=\"72\" width=\"182\" height=\"3\" fill=\"var(--office-desk)\"/><rect x=\"13\" y=\"75\" width=\"5\" height=\"5\" fill=\"var(--office-metal)\"/><rect x=\"175\" y=\"75\" width=\"5\" height=\"5\" fill=\"var(--office-metal)\"/>"},{"year":2023,"label":"Разговор с нейросетью","svg":"<rect x=\"0\" y=\"0\" width=\"192\" height=\"80\" fill=\"var(--office-wall)\"/><rect x=\"10\" y=\"12\" width=\"31\" height=\"33\" fill=\"var(--office-metal)\"/><rect x=\"12\" y=\"14\" width=\"27\" height=\"29\" fill=\"var(--office-sky)\"/><path d=\"M12 35h7v-7h7v4h8v-10h5v21H12z\" fill=\"var(--office-hill)\"/><rect x=\"15\" y=\"17\" width=\"5\" height=\"5\" fill=\"var(--office-sun)\"/><path d=\"M25 14h2v29h-2zM12 29h27v2H12z\" fill=\"var(--office-frame)\"/><path d=\"M169 39h3v23h-3zM161 43h8v5h-8zM172 35h9v6h-9zM162 30h7v6h-7z\" fill=\"var(--office-leaf)\"/><path d=\"M162 60h17v5h-17zM164 65h13v7h-13z\" fill=\"var(--office-pot)\"/><rect x=\"49\" y=\"17\" width=\"56\" height=\"39\" fill=\"var(--office-bezel)\"/><rect x=\"52\" y=\"20\" width=\"50\" height=\"33\" fill=\"var(--office-screen)\"/><g class=\"office-screen\"><rect x=\"53\" y=\"21\" width=\"48\" height=\"31\" fill=\"var(--office-paper)\"/><rect x=\"55\" y=\"23\" width=\"43\" height=\"3\" fill=\"var(--office-frame)\"/><path class=\"office-chart\" d=\"M57 46h7v-4h7v2h7v-6h7v-4h7\" fill=\"none\" stroke=\"var(--office-chart)\" stroke-width=\"2\"/></g><rect x=\"74\" y=\"56\" width=\"6\" height=\"5\" fill=\"var(--office-metal)\"/><rect x=\"64\" y=\"61\" width=\"26\" height=\"3\" fill=\"var(--office-metal)\"/><rect x=\"107\" y=\"17\" width=\"52\" height=\"39\" fill=\"var(--office-bezel)\"/><rect x=\"110\" y=\"20\" width=\"46\" height=\"33\" fill=\"var(--office-screen)\"/><g class=\"office-screen\"><rect x=\"111\" y=\"21\" width=\"44\" height=\"31\" fill=\"var(--office-paper)\"/><rect x=\"114\" y=\"24\" width=\"36\" height=\"5\" fill=\"var(--office-glass)\"/><rect x=\"114\" y=\"33\" width=\"31\" height=\"2\" fill=\"var(--office-blue)\" class=\"office-answer office-answer-0\"/><rect x=\"114\" y=\"38\" width=\"25\" height=\"2\" fill=\"var(--office-blue)\" class=\"office-answer office-answer-1\"/><rect x=\"114\" y=\"43\" width=\"34\" height=\"2\" fill=\"var(--office-blue)\" class=\"office-answer office-answer-2\"/><rect x=\"114\" y=\"48\" width=\"35\" height=\"2\" fill=\"var(--office-frame)\"/></g><rect x=\"130\" y=\"56\" width=\"6\" height=\"5\" fill=\"var(--office-metal)\"/><rect x=\"120\" y=\"61\" width=\"26\" height=\"3\" fill=\"var(--office-metal)\"/><rect x=\"61\" y=\"65\" width=\"75\" height=\"6\" fill=\"var(--office-metal)\"/><rect x=\"64\" y=\"66\" width=\"69\" height=\"2\" fill=\"var(--office-keys)\"/><path d=\"M70 63h10v3h-10zM116 63h10v3h-10z\" fill=\"var(--office-skin)\" class=\"typing\"/><rect x=\"21\" y=\"58\" width=\"10\" height=\"10\" fill=\"var(--office-cup)\"/><rect x=\"31\" y=\"60\" width=\"4\" height=\"5\" fill=\"var(--office-cup)\"/><rect x=\"31\" y=\"61\" width=\"2\" height=\"3\" fill=\"var(--office-wall)\"/><path d=\"M23 49h2v5h-2zM28 46h2v5h-2z\" fill=\"var(--office-steam)\" class=\"steam\"/><rect x=\"5\" y=\"72\" width=\"182\" height=\"3\" fill=\"var(--office-desk)\"/><rect x=\"13\" y=\"75\" width=\"5\" height=\"5\" fill=\"var(--office-metal)\"/><rect x=\"175\" y=\"75\" width=\"5\" height=\"5\" fill=\"var(--office-metal)\"/>"},{"year":2025,"label":"От запроса к графику","svg":"<rect x=\"0\" y=\"0\" width=\"192\" height=\"80\" fill=\"var(--office-wall)\"/><rect x=\"10\" y=\"12\" width=\"31\" height=\"33\" fill=\"var(--office-metal)\"/><rect x=\"12\" y=\"14\" width=\"27\" height=\"29\" fill=\"var(--office-sky)\"/><path d=\"M12 35h7v-7h7v4h8v-10h5v21H12z\" fill=\"var(--office-hill)\"/><rect x=\"15\" y=\"17\" width=\"5\" height=\"5\" fill=\"var(--office-sun)\"/><path d=\"M25 14h2v29h-2zM12 29h27v2H12z\" fill=\"var(--office-frame)\"/><path d=\"M169 39h3v23h-3zM161 43h8v5h-8zM172 35h9v6h-9zM162 30h7v6h-7z\" fill=\"var(--office-leaf)\"/><path d=\"M162 60h17v5h-17zM164 65h13v7h-13z\" fill=\"var(--office-pot)\"/><rect x=\"48\" y=\"13\" width=\"111\" height=\"42\" fill=\"var(--office-bezel)\"/><rect x=\"51\" y=\"16\" width=\"105\" height=\"36\" fill=\"var(--office-screen)\"/><g class=\"office-screen\"><rect x=\"52\" y=\"17\" width=\"103\" height=\"34\" fill=\"var(--office-paper)\"/><rect x=\"56\" y=\"21\" width=\"95\" height=\"6\" fill=\"var(--office-soft)\"/><rect x=\"59\" y=\"23\" width=\"45\" height=\"2\" fill=\"var(--office-blue)\"/><rect x=\"56\" y=\"31\" width=\"27\" height=\"16\" fill=\"var(--office-glass)\"/><rect x=\"59\" y=\"34\" width=\"20\" height=\"2\" fill=\"var(--office-paper)\"/><rect x=\"59\" y=\"39\" width=\"15\" height=\"2\" fill=\"var(--office-paper)\"/><path class=\"office-chart\" d=\"M88 46h9v-4h9v2h9v-6h9v-4h9\" fill=\"none\" stroke=\"var(--office-chart)\" stroke-width=\"2\"/><path d=\"M144 41h2v3h2v-5h2v7h-6z\" fill=\"var(--office-chart)\" class=\"office-done\"/></g><rect x=\"100\" y=\"55\" width=\"6\" height=\"5\" fill=\"var(--office-metal)\"/><rect x=\"90\" y=\"60\" width=\"26\" height=\"3\" fill=\"var(--office-metal)\"/><rect x=\"64\" y=\"65\" width=\"69\" height=\"6\" fill=\"var(--office-metal)\"/><rect x=\"67\" y=\"66\" width=\"63\" height=\"2\" fill=\"var(--office-keys)\"/><path d=\"M73 63h10v3h-10zM113 63h10v3h-10z\" fill=\"var(--office-skin)\" class=\"typing\"/><rect x=\"21\" y=\"58\" width=\"10\" height=\"10\" fill=\"var(--office-cup)\"/><rect x=\"31\" y=\"60\" width=\"4\" height=\"5\" fill=\"var(--office-cup)\"/><rect x=\"31\" y=\"61\" width=\"2\" height=\"3\" fill=\"var(--office-wall)\"/><path d=\"M23 49h2v5h-2zM28 46h2v5h-2z\" fill=\"var(--office-steam)\" class=\"steam\"/><rect x=\"141\" y=\"65\" width=\"10\" height=\"6\" fill=\"var(--office-metal)\"/><rect x=\"5\" y=\"72\" width=\"182\" height=\"3\" fill=\"var(--office-desk)\"/><rect x=\"13\" y=\"75\" width=\"5\" height=\"5\" fill=\"var(--office-metal)\"/><rect x=\"175\" y=\"75\" width=\"5\" height=\"5\" fill=\"var(--office-metal)\"/>"}];
let officeEra=-1;
function renderOffice(){const year=1998+Math.floor(g.m/12);let next=0;for(let i=1;i<OFFICE_ERAS.length;i++){if(year>=OFFICE_ERAS[i].year)next=i}if(next===officeEra)return;const changed=officeEra!==-1,scene=OFFICE_ERAS[next];officeEra=next;const art=changed?scene.svg.replaceAll('class="office-screen"','class="office-screen office-boot"'):scene.svg;$('pixeloffice').innerHTML=`<svg viewBox="0 0 192 80" shape-rendering="crispEdges" role="img" aria-label="Рабочий стол эпохи ${scene.year}: ${scene.label}">${art}</svg>`}
function renderMarket(available=assets.filter(a=>a.born<=g.m)){
 const m=g.m;
 const query=$('search').value.trim().toLowerCase();
 const practiceWord=activeTutorialStep()?.selectWord?assetById[g.tutorialChoice]:null;
 const matches=available.filter(a=>a.searchOnly?a.query===query:a.name.toLowerCase().includes(query)||a.searchAlias?.includes(query));
 const list=matches.filter(a=>a!==practiceWord&&(filter!=='growth'||price(a.id)>price(a.id,Math.max(a.born,m-1)))&&(filter!=='new'||a.born>m-12)&&(filter!=='owned'||(g.hold[a.id]?.n||0)>0));
 list.sort((a,b)=>a.name.localeCompare(b.name,'ru',{sensitivity:'base',numeric:true}));
 if(filter==='growth')list.sort((a,b)=>(price(b.id)/price(b.id,Math.max(b.born,m-1)))-(price(a.id)/price(a.id,Math.max(a.born,m-1))));
 const secretIndex=query?list.findIndex(a=>a.searchOnly):-1;
 if(secretIndex>0){const [secret]=list.splice(secretIndex,1);list.unshift(secret)}
 if(practiceWord)list.unshift(practiceWord);
 if(!list.length){
  let message='Ничего не найдено. Попробуйте другой фильтр.';
  if(query&&matches.length)message='С этим фильтром ничего не нашлось. Выберите «Все», чтобы искать по всему рынку.';
  else if(query)message='Ничего не найдено. Всего на рынке '+countedNoun(marketAssets.length,'слово','слова','слов')+', новые появляются по ходу партии.';
  else if(filter==='owned'&&Object.keys(g.hold).length)message='Среди слов из списка рынка у вас пока нет покупок.';
  else if(filter==='owned')message='В портфеле пока нет слов. Выберите «Все», чтобы купить первое.';
  else if(filter==='new')message='За последние 12 игровых месяцев новых слов не появилось.';
  $('market').innerHTML='<div class="empty">'+message+'</div>';
  return
 }
 $('market').innerHTML=list.map(a=>{let v=price(a.id),d=(v/price(a.id,Math.max(a.born,m-1))-1)*100;return `<button class="word ${a.id===marketSelected?'selected':''}${a===practiceWord?' tutorial-choice':''}" data-id="${a.id}"${a===practiceWord?' id="tour-choice" aria-describedby="tourtext"':practiceWord?' disabled':''}><span class="wordname">${a.name}${m-a.born<3&&a.born>0?'<span class="newtag">NEW</span>':''}${g.hold[a.id]?'<small class="word-holding">'+units(g.hold[a.id].n)+' шт. в портфеле</small><span class="word-owned">В портфеле</span>':''}</span><span class="price mono">${fmt(v)}</span><span class="change mono ${d>=0?'up':'down'}">${pct(d)}</span></button>`}).join('');
}
function render(){renderOffice();renderMode();renderCenter();updateContinueSummary();let m=g.m,total=worth(),inv=total-g.cash,available=assets.filter(a=>a.born<=m);
$('date').textContent=monthNames[m%12]+' '+(1998+Math.floor(m/12));$('progress').style.width=((m-(g.startM||0))/(TOTAL-(g.startM||0))*100)+'%';$('cash').textContent=fmt(g.cash);$('invested').textContent=fmt(inv);$('positions').textContent='Слов в портфеле: '+Object.keys(g.hold).length;$('remaining').textContent=g.done?'Партия завершена':formatRemainingMonths(TOTAL-m);
renderMarket(available);
renderAsset();
$('cash').title=g.cash.toLocaleString('ru-RU',{maximumFractionDigits:2});$('invested').title=inv.toLocaleString('ru-RU',{maximumFractionDigits:2});
$('pnl').textContent=inv?'РЕЗУЛЬТАТ '+pct((inv/Object.values(g.hold).reduce((s,h)=>s+h.cost,0)-1)*100):'';
$('holdings').innerHTML=Object.entries(g.hold).map(([id,h])=>{let val=h.n*price(+id),d=val-h.cost;return `<div class="holding" tabindex="0" role="button" data-id="${id}" aria-label="Выбрать ${assetById[id].name}"><b>${assetById[id].name}</b><span class="mono">${fmt(val)}</span><small>${units(h.n)} шт. · средняя ${fmt(h.cost/h.n)}</small><span class="mono ${d>=0?'up':'down'}">${d>=0?'+':''}${fmt(d)}</span></div>`}).join('')||'<div class="empty">Здесь начнётся ваша история.<br>Выберите слово и сделайте первую покупку.</div>';
renderNews();
renderTicker(available);renderMobileControls();drawCharts();}
function renderTicker(available){const quotes=available.filter(a=>!a.searchOnly).sort((a,b)=>price(b.id)-price(a.id)).slice(0,10).map(a=>{const current=price(a.id),previous=price(a.id,Math.max(a.born,g.m-1)),change=(current/previous-1)*100,direction=change>0?'up':change<0?'down':'muted',arrow=change>0?'▲':change<0?'▼':'—';return `<span class="ticker-quote"><span class="ticker-name">${a.name}</span><b>${fmt(current)}</b><span class="ticker-change ${direction}">${arrow} ${pct(change)}</span></span>`}).join('');if($('tickergroup').innerHTML!==quotes){$('tickergroup').innerHTML=quotes;$('tickercopy').innerHTML=quotes}}
function applyMarketTheme(){document.body.classList.toggle('hardcore-theme',!!g.hardcore||hardcoreSelected)}
function chartMonth(m){return monthNames[m%12]+' '+(1998+Math.floor(m/12))}
function drawMonthAxis(c,w,h,pad,start,end){
 const span=end-start,count=Math.min(span+1,Math.max(2,Math.floor((w-pad.l-pad.r)/100)));
 for(let i=0;i<count;i++){
  const m=start+Math.round(i*span/Math.max(1,count-1)),x=pad.l+(m-start)/Math.max(1,span)*(w-pad.l-pad.r);
  c.textAlign=i===0?'left':i===count-1?'right':'center';c.fillText(chartMonth(m),x,h-5);
 }
 c.textAlign='left';
}
function draw(canvas,values,color,labels=false,start=0){let box=canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1,w=box.width,h=box.height;if(!w||!h)return [];canvas.width=w*dpr;canvas.height=h*dpr;let c=canvas.getContext('2d');c.scale(dpr,dpr);let pad=labels?{l:45,r:10,t:20,b:25}:{l:5,r:5,t:8,b:8},min=Math.min(...values),max=Math.max(...values);if(max===min){min*=.9;max=max?max*1.1:1}let range=max-min;min=Math.max(0,min-range*.12);max+=range*.12;let pts=values.map((v,i)=>[pad.l+i/Math.max(1,values.length-1)*(w-pad.l-pad.r),h-pad.b-(v-min)/(max-min)*(h-pad.t-pad.b)]);if(labels){c.font='11px "Yandex Sans Text", Arial';c.fillStyle=(g.hardcore||hardcoreSelected)?'#99aa9d':'#737373';c.strokeStyle=(g.hardcore||hardcoreSelected)?'#334039':'#e6e6e6';for(let i=0;i<4;i++){let y=pad.t+i/3*(h-pad.t-pad.b);c.beginPath();c.moveTo(pad.l,y);c.lineTo(w-pad.r,y);c.stroke();c.fillText((max-i/3*(max-min)).toLocaleString('ru-RU',{notation:'compact',maximumFractionDigits:1}),0,y+3)}drawMonthAxis(c,w,h,pad,start,g.m)}let fill=c.createLinearGradient(0,0,0,h);fill.addColorStop(0,color+'40');fill.addColorStop(1,color+'00');c.beginPath();c.moveTo(pts[0][0],h-pad.b);pts.forEach(p=>c.lineTo(...p));c.lineTo(pts[pts.length-1][0],h-pad.b);c.closePath();c.fillStyle=fill;c.fill();c.beginPath();pts.forEach((p,i)=>i?c.lineTo(...p):c.moveTo(...p));c.strokeStyle=color;c.lineWidth=2;c.stroke();let end=pts[pts.length-1];c.fillStyle=color;c.beginPath();c.arc(...end,3,0,Math.PI*2);c.fill();return pts}
// Historical position value after all trades in each month, excluding cash.
// Walk back from current holdings, so old saves and epoch liquidations work too.
function portfolioHistory(){
 const start=g.startM||0,quantities=Object.fromEntries(Object.entries(g.hold).map(([id,h])=>[id,h.n])),byMonth=new Map(),values=Array(g.m-start+1).fill(0);
 for(const t of g.trades||[]){if(t.m<start||t.m>g.m||!assetById[t.id]||t.m<assetById[t.id].born)continue;if(!byMonth.has(t.m))byMonth.set(t.m,[]);byMonth.get(t.m).push(t)}
 for(let m=g.m;m>=start;m--){
  values[m-start]=Object.entries(quantities).reduce((sum,[id,n])=>sum+Math.max(0,n)*price(+id,m),0);
  for(const t of byMonth.get(m)||[])quantities[t.id]=(quantities[t.id]||0)+(t.sell?t.n:-t.n);
 }
 return values;
}
function portfolioWordSeries(){
 const start=g.startM||0,dark=!!g.hardcore||hardcoreSelected;
 return Object.keys(g.hold).map(Number).filter(id=>assetById[id]&&assetById[id].born<=g.m).map(id=>{
  const baseMonth=Math.max(start,assetById[id].born),base=price(id,baseMonth);
  return {id,name:assetById[id].name,color:`hsl(${Math.round(id*137.508)%360}, ${dark?70:65}%, ${dark?70:42}%)`,values:Array.from({length:g.m-start+1},(_,i)=>start+i<baseMonth?null:(price(id,start+i)/base-1)*100)};
 });
}
function setCapitalMode(mode){if(!['capital','portfolio','words'].includes(mode)||isMobile()&&mode==='words')return;capitalMode=mode;$('equitytip').style.display='none';drawCapital()}
function drawCapital(){
 const words=capitalMode==='words',portfolio=capitalMode==='portfolio',dark=!!g.hardcore||hardcoreSelected;
 const amount=capitalMode==='capital'?worth():worth()-g.cash;
 $('homecapital').textContent=fmt(amount);$('homecapital').title=amount.toLocaleString('ru-RU',{maximumFractionDigits:2});
 const basis=capitalMode==='capital'?INITIAL:Object.values(g.hold).reduce((sum,h)=>sum+h.cost,0),change=basis>0?(amount/basis-1)*100:0;
 $('homereturn').hidden=basis<=0;$('homereturn').innerHTML='<span class="'+(change>=0?'up':'down')+'">'+pct(change)+'</span> '+(capitalMode==='capital'?'с начала игры':'к цене покупки');
 for(const [id,mode] of [['showcapital','capital'],['showportfolio','portfolio'],['showwords','words']]){$(id).classList.toggle('active',capitalMode===mode);$(id).setAttribute('aria-pressed',String(capitalMode===mode))}
 $('capitalnote').textContent=words?'Как менялись цены слов из вашего портфеля. Отсчёт идёт от цены на старте партии или в момент, когда слово появилось на рынке. Доходность ваших покупок этот график не показывает.':portfolio?'Сколько стоят слова в вашем портфеле по ходу партии. Свободные деньги сюда не входят.':'Свободные деньги и стоимость портфеля по ходу партии.';

 $('equity').setAttribute('aria-label',words?'На сколько процентов изменились цены слов из портфеля':portfolio?'История стоимости портфеля без свободных денег':'Как менялись свободные деньги и стоимость портфеля за партию');
 const color=portfolio?(dark?'#c8ff80':'#5282ff'):worth()>=INITIAL?(dark?'#c8ff80':'#15804a'):(dark?'#ff8c78':'#d84636');
 capitalSeries=words?portfolioWordSeries():[{name:portfolio?'Стоимость портфеля':'Весь капитал',color,values:portfolio?portfolioHistory():g.equity}];
 $('capitalempty').hidden=!words||capitalSeries.length>0;$('equity').hidden=words&&!capitalSeries.length;$('capitallegend').hidden=!words||!capitalSeries.length;
 if(words){
  const legend=capitalSeries.map(series=>`<span class="capital-legend-item" style="--series-color:${series.color}"><i aria-hidden="true"></i>${series.name}<small>${pct(series.values.at(-1))}</small></span>`).join('');
  if($('capitallegend').innerHTML!==legend)$('capitallegend').innerHTML=legend;
  drawWordComparison();
 }else equityPoints=draw($('equity'),capitalSeries[0].values,color,true,g.startM||0);
}
function drawWordComparison(){
 equityPoints=[];if(!capitalSeries.length)return;
 const canvas=$('equity'),box=canvas.getBoundingClientRect(),w=box.width,h=box.height,dpr=window.devicePixelRatio||1;if(!w||!h)return;
 canvas.width=w*dpr;canvas.height=h*dpr;const c=canvas.getContext('2d');c.scale(dpr,dpr);
 const values=capitalSeries.flatMap(series=>series.values.filter(v=>v!==null));let min=0,max=0;for(const value of values){min=Math.min(min,value);max=Math.max(max,value)}if(min===max){min=-1;max=1}const margin=(max-min)*.08;min-=margin;max+=margin;
 const pad={l:58,r:12,t:20,b:25},count=g.m-(g.startM||0)+1,x=i=>pad.l+i/Math.max(1,count-1)*(w-pad.l-pad.r),y=v=>h-pad.b-(v-min)/(max-min)*(h-pad.t-pad.b),dark=!!g.hardcore||hardcoreSelected;
 c.font='11px "Yandex Sans Text", Arial';c.fillStyle=dark?'#99aa9d':'#737373';c.strokeStyle=dark?'#334039':'#e6e6e6';
 for(let i=0;i<4;i++){const v=max-i/3*(max-min),yy=y(v);c.beginPath();c.moveTo(pad.l,yy);c.lineTo(w-pad.r,yy);c.stroke();c.fillText(v.toLocaleString('ru-RU',{notation:'compact',maximumFractionDigits:1})+'%',0,yy+3)}
 c.setLineDash([3,4]);c.beginPath();c.moveTo(pad.l,y(0));c.lineTo(w-pad.r,y(0));c.stroke();c.setLineDash([]);
 drawMonthAxis(c,w,h,pad,g.startM||0,g.m);
 equityPoints=Array.from({length:count},(_,i)=>[x(i),0]);
 for(const series of capitalSeries){
  series.points=series.values.map((v,i)=>v===null?null:[x(i),y(v)]);c.beginPath();let begun=false;
  for(const point of series.points){if(!point)continue;if(begun)c.lineTo(...point);else{c.moveTo(...point);begun=true}}
  c.strokeStyle=series.color;c.lineWidth=2;c.stroke();const end=series.points.at(-1);if(end){c.fillStyle=series.color;c.beginPath();c.arc(...end,3,0,Math.PI*2);c.fill()}
 }
}
function showCapitalTip(e){
 if(!equityPoints.length||!capitalSeries.length)return;const rect=$('equity').getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;let best=0;
 equityPoints.forEach((point,i)=>{if(Math.abs(point[0]-x)<Math.abs(equityPoints[best][0]-x))best=i});
 const m=(g.startM||0)+best,tip=$('equitytip');let series=capitalSeries[0];
 if(capitalMode==='words'){
  const candidates=capitalSeries.filter(s=>s.points&&s.points[best]);if(!candidates.length){tip.style.display='none';return}
  series=candidates.reduce((a,b)=>Math.abs(a.points[best][1]-y)<=Math.abs(b.points[best][1]-y)?a:b);
 }
 tip.style.display='block';tip.textContent=monthNames[m%12]+' '+(1998+Math.floor(m/12))+' · '+series.name+'\n'+(capitalMode==='words'?pct(series.values[best])+' · Цена: '+fmt(price(series.id,m)):fmt(series.values[best]));
}
function drawCharts(){if(centerView==='settings'||centerView==='news')return;if(centerView==='portfolio'){drawCapital();return}let start=assetById[selected].born,vals=[];for(let m=start;m<=g.m;m++)vals.push(price(selected,m));chartPoints=draw($('chart'),vals,(g.hardcore||hardcoreSelected)?'#c8ff80':'#5282ff',true,start);const c=$('chart').getContext('2d');for(const t of g.trades.filter(t=>t.id===selected)){const pt=chartPoints[t.m-start];if(!pt)continue;c.fillStyle=t.sell?'#d84636':'#15804a';c.beginPath();c.arc(pt[0],pt[1],4,0,Math.PI*2);c.fill()}}

const SHARE_URL='https://roschupka.ru/ya-u-mami-investor/';
let shareSnapshot=null,shareWordId=null,shareRenderVersion=0;const shareCache=new Map();
let shareReadyResult=null,storyFile=null,storyObjectUrl=null,storyRequest=null,storyResultUrl=null;
function shareSample(values){if(values.length<=70)return values.slice();return Array.from({length:70},(_,i)=>values[Math.round(i*(values.length-1)/69)])}
function wordResults(){
 const totals=new Map();
 for(const trade of g.trades){
  let word=totals.get(trade.id);
  if(!word){word={spent:0,received:0,realized:0};totals.set(trade.id,word)}
  if(trade.sell){word.received+=trade.n*trade.p;word.realized+=trade.profit||0}
  else word.spent+=trade.n*trade.p;
 }
 return assets.flatMap(({id,name})=>{
  const word=totals.get(id);
  if(!word)return [];
  const {spent,received,realized}=word,holding=g.hold[id];
  const value=(holding?.n||0)*price(id),unrealized=value-(holding?.cost||0);
  return [{id,name,spent,received,value,realized,unrealized,profit:received+value-spent}]
 });
}
function makeShareSnapshot(){
 const words=wordResults().map(word=>{
  const start=Math.max(g.startM||0,assetById[word.id].born);
  return {...word,series:shareSample(Array.from({length:g.m-start+1},(_,i)=>price(word.id,start+i)))}
 });
 return {v:1,startM:g.startM||0,m:g.m,total:worth(),done:!!g.done,endReason:g.endReason||'calendar',hardcore:!!g.hardcore,trades:g.trades.length,equity:shareSample(g.equity),words};
}
function sharePosterAmount(value){
 const n=Math.abs(value);for(const [scale,unit] of [[1e15,'квадрлн'],[1e12,'трлн'],[1e9,'млрд']])if(n>=scale)return (n/scale).toLocaleString('ru-RU',{maximumFractionDigits:2})+' '+unit+' ₽';
 return n.toLocaleString('ru-RU',{minimumFractionDigits:n>0&&n<1?2:0,maximumFractionDigits:n>0&&n<1?2:0})+' ₽';
}
const SHARE_POSTS={
 "all.gain.calendar": "Мой заработок на словах {{сумма}}\n{{период}} · До самого финала\n\nС учётом оставшихся слов. Игровые рубли · Биржа слов. Сыграешь?",
 "all.gain.cashout": "Мой заработок на словах {{сумма}}\n{{период}} · Выход в кэш\nИгровые рубли · Биржа слов. Сыграешь?",
 "all.gain.hardcore": "Мой заработок {{сумма}} на словах\n{{период}} · До самого финала · HARDCORE\nС учётом оставшихся слов. Игровые рубли · Биржа слов. Сыграешь?",
 "all.loss.calendar": "Мой убыток на словах {{сумма}}\n\n{{период}} · До самого финала\n\nС учётом оставшихся слов. Игровые рубли · Биржа слов. Сыграешь?",
 "all.loss.cashout": "Мой убыток на словах {{сумма}}\n\n{{период}} · Выход в кэш\n\nИгровые рубли · Биржа слов. Сыграешь?",
 "all.loss.hardcore": "Мой убыток {{сумма}} на словах\n{{период}} · До самого финала · HARDCORE\nС учётом оставшихся слов. Игровые рубли · Биржа слов. Сыграешь?",
 "all.zero.calendar": "Я ничего не заработал на словах\n\n{{период}} · До самого финала\n\nС учётом оставшихся слов. Игровые рубли · Биржа слов. Сыграешь?",
 "all.zero.cashout": "Я ничего не заработал на словах\n{{период}} · Выход в кэш\nИгровые рубли · Биржа слов. Сыграешь?",
 "all.zero.hardcore": "Я ничего не заработал на словах\n{{период}} · До самого финала · HARDCORE\nС учётом оставшихся слов. Игровые рубли · Биржа слов. Сыграешь?",
 "word.gain.calendar": "Мой взлёт {{сумма}} на слове «{{слово}}»\n{{период}} · До самого финала\nС учётом оставшихся слов. Игровые рубли · Биржа слов. Сыграешь?",
 "word.gain.cashout": "Мой взлёт {{сумма}} на слове «{{слово}}»\n{{период}} · Выход в кэш\nИгровые рубли · Биржа слов. Сыграешь?",
 "word.gain.hardcore": "Мой взлёт {{сумма}} на слове «{{слово}}»\n{{период}} · До самого финала · HARDCORE\nС учётом оставшихся слов. Игровые рубли · Биржа слов. Сыграешь?",
 "word.loss.calendar": "Мой убыток {{сумма}} на слове «{{слово}}»\n{{период}} · До самого финала\n\nС учётом оставшихся слов. Игровые рубли · Биржа слов. Сыграешь?",
 "word.loss.cashout": "Мой убыток {{сумма}} на слове «{{слово}}»\n{{период}} · Выход в кэш\nИгровые рубли · Биржа слов. Сыграешь?",
 "word.loss.hardcore": "Мой убыток {{сумма}} на слове «{{слово}}»\n{{период}} · До самого финала · HARDCORE\nС учётом оставшихся слов. Игровые рубли · Биржа слов. Сыграешь?",
 "word.zero.calendar": "Я ничего не заработал на слове «{{слово}}»\n{{период}} · До самого финала\n\nС учётом оставшихся слов. Игровые рубли · Биржа слов. Сыграешь?",
 "word.zero.cashout": "Я ничего не заработал на слове «{{слово}}»\n{{период}} · Выход в кэш\nИгровые рубли · Биржа слов. Сыграешь?",
 "word.zero.hardcore": "Я ничего не заработал на слове «{{слово}}»\n{{период}} · До самого финала · HARDCORE\nС учётом оставшихся слов. Игровые рубли · Биржа слов. Сыграешь?"
};
function sharePost(s,id=null){
 const word=s.words.find(w=>w.id===id);
 const profit=word?word.profit:s.total-INITIAL;
 const result=profit===0?'zero':profit<0?'loss':'gain';
 const end=s.hardcore?'hardcore':s.endReason==='cashout'?'cashout':'calendar';
 const template=SHARE_POSTS[[word?'word':'all',result,end].join('.')];
 const values={слово:word?.name,сумма:sharePosterAmount(profit),период:(1998+Math.floor(s.startM/12))+'–'+(1998+Math.floor(s.m/12))};
 return template.replace(/{{(слово|сумма|период)}}/g,(_,key)=>values[key]);
}
function shareWordChoices(s){return s.words.slice().sort((a,b)=>b.profit-a.profit)}
function shareImageUrl(resultUrl){
 if(typeof resultUrl!=='string')return null;
 if(/^https:\/\/roschupka\.ru\/ya-u-mami-investor\/share-preview\/[a-f0-9]{32}\.html$/.test(resultUrl))return resultUrl.replace(/\.html$/,'.png');
 if(/^https:\/\/roschupka\.ru\/ya-u-mami-investor\/share\.php\?id=[a-f0-9]{32}$/.test(resultUrl))return resultUrl+'&image=1';
 return null;
}
function sharePublicUrl(resultUrl,shortUrl){return typeof shortUrl==='string'&&/^https:\/\/rschpk\.ru\/[A-Za-z0-9_-]{1,80}$/.test(shortUrl)?shortUrl:resultUrl}
function shareLinks(s,id=null,resultUrl=null,vkUrl=null,shortUrl=null,shortVkUrl=null){
 const image=shareImageUrl(resultUrl);if(!s.done||!image)return null;const text=sharePost(s,id),publicUrl=sharePublicUrl(resultUrl,shortUrl),url=encodeURIComponent(publicUrl),encoded=encodeURIComponent(text),title=encodeURIComponent(text.split('\n')[0]);
 const vkPage=vkUrl&&vkUrl===shareVariantUrl(resultUrl,'vk','html')?vkUrl:resultUrl,vkImage=vkPage===resultUrl?image:vkPage.replace(/\.html$/,'.png');
 return {text,url:publicUrl,vk:'https://vk.com/share.php?url='+encodeURIComponent(vkPage===resultUrl?publicUrl:sharePublicUrl(vkPage,shortVkUrl))+'&comment='+encoded+'&title='+title+'&description='+encoded+'&image='+encodeURIComponent(vkImage)+'&noparse=1',tg:'https://t.me/share/url?url='+url+'&text='+encoded,x:'https://twitter.com/intent/tweet?url='+url+'&text='+encoded};
}
function openShare(snapshot=null,id=null){
 if(tourActive||!(snapshot?snapshot.done:g.done))return;
 shareSnapshot=snapshot?{...snapshot,words:snapshot.words.filter(word=>assetById[word.id]).map(word=>({...word,name:GAME_DATA.displayNames[word.id]||word.name}))}:makeShareSnapshot();
 shareWordId=id;const choices=shareWordChoices(shareSnapshot),select=$('sharewords');select.innerHTML='<option value="">Выбрать слово</option>'+choices.map((w,i)=>'<option value="'+w.id+'">'+w.name+(i===0&&w.profit>0?' · самое прибыльное':'')+'</option>').join('');select.disabled=!choices.length;$('sharebest').disabled=!choices.length;select.value=id===null?'':String(id);
 $('sharebox').showModal();trackGoal('slovo_share_open');renderShare();
}
function sharePayload(s,id=null){
 if(!s.done)return null;const w=s.words.find(w=>w.id===id);
 return {done:true,startM:s.startM,m:s.m,endReason:s.endReason,hardcore:!!s.hardcore,total:s.total,word:w?{id:w.id,profit:w.profit,realized:w.realized,unrealized:w.unrealized,value:w.value}:null,series:w?w.series:s.equity};
}
async function renderShare(){
 const version=++shareRenderVersion,s=shareSnapshot,id=shareWordId,payload=sharePayload(s,id);if(!payload)return;
 shareReadyResult=null;$('sharestory').hidden=true;$('sharestory').disabled=true;
 $('sharewhole').setAttribute('aria-pressed',String(id===null));$('sharebest').setAttribute('aria-pressed',String(id!==null));$('sharewords').value=id===null?'':String(id);$('sharecanvas').hidden=true;$('shareretry').hidden=true;$('sharetext').value=sharePost(s,id);$('sharestatus').textContent='Готовим персональную ссылку и картинку…';
 for(const network of ['vk','tg','x']){$('share'+network).removeAttribute('href');$('share'+network).setAttribute('aria-disabled','true')}
 const key=JSON.stringify(payload),controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);
 try{
  let result=shareCache.get(key);
  if(!result){const response=await fetch(SHARE_URL+'share.php?static=1',{method:'POST',headers:{'Content-Type':'application/json'},body:key,credentials:'omit',signal:controller.signal});const data=await response.json();if(!response.ok)throw new Error(data.error||'Не удалось сохранить результат.');if(!shareLinks(s,id,data.url))throw new Error('Не удалось получить ссылку на результат.');result=data;shareCache.set(key,result)}
  if(version!==shareRenderVersion)return;
  const links=shareLinks(s,id,result.url,result.vkUrl,result.shortUrl,result.shortVkUrl);await new Promise((resolve,reject)=>{const img=$('sharecanvas');img.onload=resolve;img.onerror=()=>reject(new Error('image'));controller.signal.addEventListener('abort',()=>reject(new Error('timeout')),{once:true});img.src=shareImageUrl(result.url);if(img.complete&&img.naturalWidth)resolve()});if(version!==shareRenderVersion)return;$('sharecanvas').hidden=false;$('sharetext').value=links.text+'\n'+links.url;
  for(const network of ['vk','tg','x']){$('share'+network).href=links[network];$('share'+network).removeAttribute('aria-disabled')}
  shareReadyResult=result;$('sharestory').hidden=result.storyImage!==shareVariantUrl(result.url,'story');$('sharestory').disabled=$('sharestory').hidden;
  $('sharestatus').textContent='Карточка готова. Выберите соцсеть и подтвердите публикацию в ней.';
 }catch(error){if(version!==shareRenderVersion)return;$('sharestatus').textContent='Не удалось подготовить карточку. Проверьте подключение к интернету и попробуйте ещё раз.';$('shareretry').hidden=false}
 finally{clearTimeout(timeout)}
}
function shareVariantUrl(resultUrl,variant,extension='png'){
 const match=typeof resultUrl==='string'&&resultUrl.match(/^https:\/\/roschupka\.ru\/ya-u-mami-investor\/(?:share-preview\/([a-f0-9]{32})\.html|share\.php\?id=([a-f0-9]{32}))$/);
 return match?SHARE_URL+'share-preview/'+(match[1]||match[2])+'-'+variant+'.'+extension:null;
}
function clearStoryAssets(){
 if(storyRequest)storyRequest.abort();storyRequest=null;storyFile=null;
 if(storyObjectUrl)URL.revokeObjectURL(storyObjectUrl);storyObjectUrl=null;
 $('storycanvas').hidden=true;$('storydownload').hidden=true;$('storydownload').removeAttribute('href');$('storysend').hidden=true;$('storysend').disabled=true;
}
async function openStory(){
 const result=shareReadyResult;if(!result||result.storyImage!==shareVariantUrl(result.url,'story'))return;
 clearStoryAssets();if(!$('storybox').open)$('storybox').showModal();storyResultUrl=sharePublicUrl(result.url,result.shortUrl);$('storylinktext').value=storyResultUrl;$('storyretry').hidden=true;$('storystatus').textContent='Готовим вертикальную карточку…';
 const controller=new AbortController();storyRequest=controller;const timeout=setTimeout(()=>controller.abort(),15000);
 try{
  const id=result.url.match(/[a-f0-9]{32}/)[0],response=await fetch(SHARE_URL+'share.php?id='+id+'&image=story',{credentials:'omit',signal:controller.signal});
  if(!response.ok||!response.headers.get('Content-Type')?.startsWith('image/png'))throw new Error('image');
  const blob=await response.blob();if(storyRequest!==controller||controller.signal.aborted)return;
  storyFile=new File([blob],'birzha-slov-story.png',{type:'image/png'});storyObjectUrl=URL.createObjectURL(storyFile);
  await new Promise((resolve,reject)=>{const img=$('storycanvas');img.onload=resolve;img.onerror=()=>reject(new Error('image'));controller.signal.addEventListener('abort',()=>reject(new Error('timeout')),{once:true});img.src=storyObjectUrl;if(img.complete&&img.naturalWidth)resolve()});
  if(storyRequest!==controller||controller.signal.aborted)return;
  $('storycanvas').hidden=false;$('storydownload').href=storyObjectUrl;$('storydownload').hidden=false;
  let canShare=false;try{canShare=!!navigator.share&&!!navigator.canShare&&navigator.canShare({files:[storyFile]})}catch(_){}
  $('storysend').hidden=!canShare;$('storysend').disabled=!canShare;$('storystatus').textContent='Карточка готова. Подтвердите публикацию в приложении соцсети.';
 }catch(error){if(storyRequest!==controller)return;clearStoryAssets();$('storystatus').textContent='Не удалось подготовить сторис. Попробуйте ещё раз.';$('storyretry').hidden=false}
 finally{clearTimeout(timeout);if(storyRequest===controller)storyRequest=null}
}
async function shareStoryFile(){
 if(!storyFile||!navigator.share)return;
 try{await navigator.share({files:[storyFile]});trackGoal('slovo_share_handoff',{channel:'system'});$('storystatus').textContent='Картинка передана в выбранное приложение.'}
 catch(error){$('storystatus').textContent=error.name==='AbortError'?'Отправка отменена. Картинка доступна для сохранения.':'Не удалось передать картинку. Сохраните PNG и добавьте его в сторис.'}
}
for(const channel of ['tg','vk','x']){
 const link=$('share'+channel);
 link.addEventListener('click',()=>{
  if(shareReadyResult && link.hasAttribute('href'))trackGoal('slovo_share_handoff',{channel});
 });
}
$('storydownload').addEventListener('click',()=>{
 if(storyFile)trackGoal('slovo_story_download');
});
$('sharestory').onclick=openStory;$('storyretry').onclick=openStory;$('storysend').onclick=shareStoryFile;$('storyclose').onclick=()=>$('storybox').close();$('storybox').onclose=clearStoryAssets;
$('storycopy').onclick=async()=>{try{await navigator.clipboard.writeText(storyResultUrl);trackGoal('slovo_share_copy');$('storystatus').textContent='Ссылка скопирована. Добавьте её наклейкой в сторис.'}catch(_){$('storylinktext').focus();$('storylinktext').select();$('storystatus').textContent='Скопируйте выделенную ссылку.'}};
$('shareretry').onclick=renderShare;
$('shareclose').onclick=()=>$('sharebox').close();
$('sharebest').onclick=()=>{const word=shareWordChoices(shareSnapshot)[0];if(word){shareWordId=word.id;renderShare()}};
$('sharewhole').onclick=()=>{shareWordId=null;$('sharewords').value='';renderShare()};$('sharewords').onchange=()=>{shareWordId=$('sharewords').value===''?null:Number($('sharewords').value);renderShare()};
function record(){trackGoal('slovo_finish',{reason:g.endReason||'calendar'});let records=read(RK,[]);if(!records.some(r=>r.seed===g.seed)){records.push({seed:g.seed,hardcore:!!g.hardcore,total:worth(),startYear:1998+(g.startM||0)/12,endYear:1998+Math.floor(g.m/12),endReason:g.endReason||'calendar',date:new Date().toLocaleDateString('ru-RU'),trades:g.trades.length,share:makeShareSnapshot()});records.sort((a,b)=>b.total-a.total);try{localStorage.setItem(RK,JSON.stringify(records.slice(0,10)))}catch(e){}}}
function showResult(){
 const total=worth();
 let title='Ни слова больше.';
 if(total===0)title='Ваши слова ничего не стоят.';
 else if(!g.trades.some(trade=>!trade.sell))title='Молчание — золото.';
 else if(total<INITIAL)title='Первое слово дороже второго.';
 let best=null;
 for(const word of wordResults()){
  if(word.spent&&(!best||word.profit>best.profit))best=word;
 }
 $('resultbody').innerHTML=`<div class="tag">${g.m%12===0?'1 ЯНВАРЯ':monthNames[g.m%12]} ${1998+Math.floor(g.m/12)} / ${g.endReason==='cashout'?'РЕЗУЛЬТАТ ЗАФИКСИРОВАН':'РЫНОК ЗАКРЫТ'}</div><h2>${title}</h2><p>${1998+(g.startM||0)/12} → ${1998+Math.floor(g.m/12)}. ${g.endReason==='cashout'?'Вы вышли в кэш и завершили партию.':'Вот сколько стоит ваша история:'}</p><div class="resultnum mono">${fmt(total)} ₽</div><p>${pct((total/INITIAL-1)*100)} к стартовому капиталу. ${g.endReason==='cashout'?'Все слова проданы, а итог сохранён в разделе «Мои рекорды».':'Стоимость оставшихся слов включена в результат.'}</p><div class="resultgrid"><div><small>Сделок за партию</small><b>${g.trades.length}</b></div><div><small>${best&&best.profit>0?'Самое удачное слово':'Моё слово'}</small><b>${best?best.name:'Пока без покупок'}</b></div></div><div class="modalactions"><button id="resultshare" class="primary">Поделиться результатом ↗</button><button id="again" class="primary">Ещё одна история →</button></div>`;$('resultshare').onclick=()=>openShare();$('again').onclick=()=>{$('result').close();openStartPicker()};if(!$('result').open)$('result').showModal()}
$('market').onclick=e=>{let b=e.target.closest('[data-id]');if(b)previewWord(+b.dataset.id)};$('market').ondblclick=e=>{let b=e.target.closest('[data-id]');if(b)pick(+b.dataset.id)};$('openpreview').onclick=()=>pick(marketSelected);$('markettab').onclick=()=>showCenter('market');$('holdings').onclick=$('feed').onclick=e=>{let b=e.target.closest('[data-id]');if(b)pick(+b.dataset.id)};$('holdings').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){let b=e.target.closest('[data-id]');if(b){e.preventDefault();pick(+b.dataset.id)}}};
$('portfoliohome').onclick=()=>showCenter('portfolio');$('wordtabs').onclick=e=>{const close=e.target.closest('[data-close-tab]');if(close){closeTab(+close.dataset.closeTab);return}const tab=e.target.closest('[data-tab]');if(tab)activateTab(+tab.dataset.tab)};
$('buy').onclick=()=>setTradeSide('buy');$('sell').onclick=()=>setTradeSide('sell');$('tradeexecute').onclick=()=>trade(tradeSide==='sell');$('maxbuy').onclick=()=>{$('qty').value=String(maximumTradeQuantity());renderTrade()};$('qty').oninput=renderTrade;$('search').oninput=()=>renderMarket();document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('active',x===b));renderMarket()});document.querySelectorAll('[data-speed]').forEach(b=>b.onclick=()=>setGameSpeed(Number(b.dataset.speed)));$('skipyear').onclick=skipGameYear;$('pause').onclick=()=>{if(g.done)showResult();else setRunning(!running)};
$('start').onclick=()=>{$('intro').close();if((g.hardcore||Number.isInteger(read(KEY,{}).m))&&!g.done)$('confirm').showModal();else launchNewGame()};$('continue').onclick=()=>{hardcoreSelected=!!g.hardcore;applyMarketTheme();drawCharts();$('intro').close();if(g.pendingEpoch){showEpoch();return}if(g.tutorialPending){startTutorial();return}setRunning(!g.done);if(g.done)showResult()};$('help').onclick=()=>{setRunning(false);$('startpicker').classList.add('hide');$('skiptrainingwrap').classList.add('hide');$('start').classList.add('hide');$('continue').classList.remove('hide');$('continue').textContent='Вернуться к игре';updateContinueSummary();$('intro').showModal();applyIntroCopy()};$('restart').onclick=openStartPicker;$('cancelreset').onclick=()=>{$('confirm').close();openStartPicker()};$('doreset').onclick=()=>{$('confirm').close();launchNewGame()};$('records').onclick=()=>{setRunning(false);let records=read(RK,[]);$('resultbody').innerHTML='<div class="tag">ТОЛЬКО В ЭТОМ БРАУЗЕРЕ</div><h2>Мои рекорды</h2><p>Здесь хранятся результаты десяти ваших лучших партий.</p><ol class="records">'+records.map((r,i)=>`<li><span>${i+1}. ${r.date}${r.hardcore?' · HARDCORE':''} · с ${r.startYear||1998} до ${r.endYear||2027} · ${r.trades} сделок</span><b>${fmt(r.total)}</b><button data-share-record="${i}">Поделиться ↗</button></li>`).join('')+'</ol>'+(!records.length?'<p>Завершите партию, и здесь появится первый рекорд.</p>':'')+'<div class="modalactions"><button id="closerecords">Вернуться</button></div>';$('result').showModal();$('closerecords').onclick=()=>$('result').close();$('resultbody').onclick=e=>{const b=e.target.closest('[data-share-record]');if(!b)return;const r=records[Number(b.dataset.shareRecord)];openShare(r.share||{v:1,startM:((r.startYear||1998)-1998)*12,m:((r.endYear||2027)-1998)*12,total:r.total,done:true,endReason:r.endReason||'calendar',hardcore:!!r.hardcore,trades:r.trades,equity:[],words:[]})}};
$('showcapital').onclick=()=>setCapitalMode('capital');$('showportfolio').onclick=()=>setCapitalMode('portfolio');$('showwords').onclick=()=>setCapitalMode('words');
$('equity').onpointermove=showCapitalTip;$('equity').onpointerleave=()=>$('equitytip').style.display='none';
$('chart').onpointermove=e=>{let rect=$('chart').getBoundingClientRect(),x=e.clientX-rect.left,best=0;chartPoints.forEach((p,i)=>{if(Math.abs(p[0]-x)<Math.abs(chartPoints[best][0]-x))best=i});let m=assetById[selected].born+best;$('charttip').style.display='block';$('charttip').textContent=monthNames[m%12]+' '+(1998+Math.floor(m/12))+' · '+fmt(price(selected,m))+g.trades.filter(t=>t.id===selected&&t.m===m).map(t=>' · '+(t.sell?'Продажа':'Покупка')+' '+units(t.n)+' шт. по '+fmt(t.p)).join('')};$('chart').onpointerleave=()=>$('charttip').style.display='none';window.addEventListener('resize',drawCharts);document.addEventListener('visibilitychange',()=>{last=performance.now()});function handlePauseKey(e){const target=document.activeElement;if(e.code!=='Space'||target===$('achievementclose')||e.altKey||e.ctrlKey||e.metaKey||['INPUT','TEXTAREA','SELECT'].includes(target.tagName)||target.isContentEditable||document.querySelector('dialog[open]'))return;e.preventDefault();e.stopPropagation();if(!e.repeat&&!g.hardcore&&!g.done)setRunning(!running)}
document.addEventListener('keydown',handlePauseKey,true);
$('skiptraining').checked=read('slovo-skip-tutorial',false)===true;$('skiptraining').onchange=()=>{try{localStorage.setItem('slovo-skip-tutorial',JSON.stringify($('skiptraining').checked))}catch(e){}};
$('continue').classList.add('hide');let stored=read(KEY,null);if(stored&&stored.done){stored=null;try{localStorage.removeItem(KEY)}catch(e){}}const hardcoreRestart=!!(stored&&(stored.hardcoreRestart||stored.hardcore));if(hardcoreRestart){stored=null;try{localStorage.setItem(KEY,JSON.stringify({hardcoreRestart:true}))}catch(e){}};if(stored&&stored.v===2&&Number.isInteger(stored.m)&&stored.m>=0&&stored.m<=TOTAL&&Number.isFinite(stored.cash)&&Array.isArray(stored.equity)&&stored.hold){g=stored;openTabs=[...new Set(Array.isArray(g.openTabs)?g.openTabs:[])].filter(id=>Number.isInteger(id)&&assetById[id]&&assetById[id].born<=g.m);g.startM=g.startM||0;g.pendingEpoch=g.pendingEpoch||null;buildEvents();reconcileListings();$('continue').classList.remove('hide');$('start').textContent='Новая история';updateStartYear()}else{g={v:2,seed:Math.floor(Math.random()*999999),m:0,cash:INITIAL,hold:{},trades:[],equity:[INITIAL],done:false};buildEvents()}$('yeardots').innerHTML=Array.from({length:29},(_,i)=>`<span class="year-dot ${EPOCH_YEARS.includes(1998+i)||i===0||i===28?'major':''}" data-year-dot="${1998+i}"></span>`).join('');$('startyear').value=1998+Math.floor((g.startM||0)/12);$('startyear').oninput=()=>{keyboardPull=0;updateStartYear()};$('startyear').onchange=updateStartYear;setHardcorePreview(hardcoreRestart);render();$('intro').showModal();setupIntroCopyEditor();
$('intro').addEventListener('cancel',()=>{hardcoreSelected=!!g.hardcore;applyMarketTheme();drawCharts()});
$('cashout').onclick=openCashout;$('mobilecashout').onclick=openCashout;$('cashoutcancel').onclick=cancelCashout;$('cashoutconfirm').onclick=finishCashout;$('cashoutdialog').addEventListener('cancel',e=>{e.preventDefault();cancelCashout()});$('reviewhide').onchange=()=>{if($('reviewhidewrap').hidden||g.done)return;g.hideYearReviews=$('reviewhide').checked;save()};$('epochcashout').onclick=()=>resolveEpoch(true);$('epochkeep').onclick=()=>resolveEpoch(false);$('epoch').addEventListener('cancel',e=>e.preventDefault());
$('tourclose').onclick=()=>finishTutorial();$('tutorial').addEventListener('cancel',e=>{e.preventDefault();finishTutorial()});$('tournext').onclick=()=>{
 const step=currentTourStep();
 if(step.nextDisabled)return;
 if(step.nextStage){tourPracticeStage=step.nextStage;tradeSide='buy';$('qty').value='';renderTutorial();return}
 if(tourIndex===tourSteps.length-1)finishTutorial(true);else{tourIndex++;if(g.tutorialBought&&tourSteps[tourIndex].stages)tourIndex++;renderTutorial()}
};
$('tourback').onclick=()=>{
 const step=currentTourStep();
 if(step.backStage){tourPracticeStage=step.backStage;renderTutorial();return}
 if(tourIndex>0){tourIndex--;if(g.tutorialBought&&tourSteps[tourIndex].stages)tourIndex--;renderTutorial()}
};
window.addEventListener('resize',()=>positionTutorial(true));window.addEventListener('scroll',()=>{if(tourActive)positionTutorial(false)},{passive:true});

$('startyear').addEventListener('pointerdown',e=>{if(hardcoreSelected||e.button>0)return;yearDrag={id:e.pointerId,right:$('startyear').getBoundingClientRect().right-11}});
window.addEventListener('pointermove',e=>{if(!yearDrag||e.pointerId!==yearDrag.id)return;if(Number($('startyear').value)===2026){const threshold=Math.max(18,Math.min(90,(window.innerWidth-yearDrag.right-8)*.75));pullYear(Math.max(0,e.clientX-yearDrag.right),threshold)}},true);
window.addEventListener('pointerup',releaseYearPull,true);window.addEventListener('pointercancel',releaseYearPull,true);
$('startyear').addEventListener('keydown',e=>{if(!hardcoreSelected&&Number($('startyear').value)===2026&&e.key==='ArrowRight'&&!e.repeat){e.preventDefault();keyboardPull++;pullYear(keyboardPull,5)}else if(e.key!=='ArrowRight')releaseYearPull()});
$('hardcoreaccept').onclick=()=>$('hardcoreinfo').close();$('hardcorecancel').onclick=cancelHardcore;$('normalmode').onclick=()=>setHardcorePreview(false);$('hardcoreinfo').addEventListener('cancel',e=>{e.preventDefault();cancelHardcore()});setInterval(syncHardcore,1000);document.addEventListener('visibilitychange',syncHardcore);


function isMobile(){return window.innerWidth<=680}
function syncResponsiveLayout(){const mobile=isMobile();if(responsiveMobile===mobile)return;responsiveMobile=mobile;const panel=$('assetpanel');if(mobile){panel.insertBefore($('chartpanel'),$('tradepanel'));if(capitalMode==='words')capitalMode='portfolio'}else{panel.appendChild($('chartpanel'));panel.appendChild($('tradelegend'));if(centerView==='news')centerView='market';if(centerView==='settings')centerView='portfolio'}}
function renderMobileControls(){if(!g)return;const date=chartMonth(g.m),pace='x'+speed;$('mobilemonth').textContent=date;$('mobilepace').textContent=g.hardcore?'HARDCORE':'Время х'+speed;$('mobiledate').setAttribute('aria-label','Управление временем, '+date+', '+(g.hardcore?'HARDCORE':'скорость '+pace));$('mobilecash').textContent=fmt(g.cash);$('mobilecash').title=fmt(g.cash);$('mobilepause').textContent=g.done?'■':g.hardcore?'▶':running?'Ⅱ':'▶';$('mobilepause').disabled=!!(g.hardcore&&!g.done||g.pendingEpoch||g.tutorialPending);$('mobilepause').setAttribute('aria-label',g.done?'Посмотреть результат':g.hardcore?'В режиме HARDCORE время нельзя остановить':running?'Пауза':'Продолжить игру');$('mobilepause').setAttribute('aria-pressed',String(!running));$('mobiletimedate').textContent=date+' · '+(g.done?'партия завершена':g.hardcore?'HARDCORE':running?'время идёт':'на паузе');$('mobiletimehint').textContent=g.hardcore?'HARDCORE: 5 минут = 1 месяц. Пауза и ускорение недоступны.':({'1':'1 минута = 1 игровой месяц','4':'15 секунд = 1 игровой месяц','16':'3,75 секунды = 1 игровой месяц'})[String(speed)];$('mobileskipyear').disabled=!!(g.hardcore||g.done||g.pendingEpoch||g.tutorialPending);$('mobileyearhint').textContent=g.hardcore?'В режиме HARDCORE нет перемотки и остановок на итогах года.':'До 12 месяцев, с остановкой на итогах года и в финале.';if(centerView==='news'){newsReadMonth=g.m;unreadAchievement=false}$('mobilenewsdot').hidden=!unreadAchievement&&!events.some(e=>e.m>newsReadMonth&&e.m<=g.m);$('mobileportfolioinfo').textContent=g.hardcore?'HARDCORE · финал 1 января 2027':g.done?'Партия завершена':'До финала: '+formatRemainingMonths(TOTAL-g.m)}
function setGameSpeed(value){if(g.hardcore||g.done||g.pendingEpoch||g.tutorialPending||tourActive||![1,4,16].includes(value))return;speed=value;syncTickerSpeed();renderMode()}
function skipGameYear(){if(g.hardcore||g.done||g.pendingEpoch||g.tutorialPending||tourActive)return;skipUntil=Math.min(TOTAL,g.m+12);setRunning(true)}
function openMobileTime(){if(tourActive)return;mobileTimeResume=running;if(!g.hardcore)setRunning(false);renderMode();$('mobiledate').setAttribute('aria-expanded','true');$('mobiletime').showModal()}
function finishMobileTime(){const resume=mobileTimeResume;mobileTimeResume=false;$('mobiledate').setAttribute('aria-expanded','false');if(resume&&!g.done&&!g.pendingEpoch&&!g.tutorialPending)setRunning(true);$('mobiledate').focus({preventScroll:true})}
$('mobiledate').onclick=openMobileTime;$('mobiletimeclose').onclick=()=>$('mobiletime').close();$('mobiletime').addEventListener('close',finishMobileTime);$('mobiletime').addEventListener('click',e=>{if(e.target!==$('mobiletime'))return;const r=$('mobiletime').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('mobiletime').close()});
$('mobileskipyear').onclick=()=>{if(g.hardcore||g.done||g.pendingEpoch||g.tutorialPending)return;mobileTimeResume=false;$('mobiletime').close();skipGameYear()};$('mobilepause').onclick=()=>{if(g.hardcore&&!g.done||g.pendingEpoch||g.tutorialPending)return;$('pause').onclick()};$('mobileback').onclick=()=>showCenter(mobileReturnView);$('mobilemarket').onclick=()=>showCenter('market');$('mobileportfolio').onclick=()=>showCenter('portfolio');$('mobilenews').onclick=()=>showCenter('news');$('mobilesettings').onclick=()=>showCenter('settings');$('mobilehelp').onclick=()=>$('help').onclick();$('mobilerecords').onclick=()=>$('records').onclick();$('mobilerestart').onclick=()=>$('restart').onclick();
window.addEventListener('resize',()=>{if(!isMobile()&&$('mobiletime').open)$('mobiletime').close();if(tourActive)renderTutorial();else{renderCenter();renderMobileControls();updateContinueSummary();drawCharts()}});

function loop(now){if(g.hardcore){syncHardcore();last=now;requestAnimationFrame(loop);return}let dt=Math.min(now-last,250);last=now;if(running&&!document.hidden&&!document.querySelector('dialog[open]')){if(skipUntil!==null){const target=skipUntil;advance();if(g.m>=target)setRunning(false);requestAnimationFrame(loop);return}acc+=dt*speed;while(acc>=MONTH_MS&&running){acc-=MONTH_MS;advance()}}requestAnimationFrame(loop)}requestAnimationFrame(loop);

if (window.ResizeObserver) {
 const intro = $('intro');
 const modal = intro.querySelector('.modal');
 const about = intro.querySelector('[data-intro-copy="about"]');
 new ResizeObserver(() => {
   if (!intro.open) return;
   // The last row includes its own spacing, so its full height can be removed.
   const collapsedHeight = modal.getBoundingClientRect().height - about.getBoundingClientRect().height;
   intro.style.setProperty('--intro-collapsed-height', collapsedHeight + 'px');
 }).observe(modal);
}

(() => {
 if (!window.matchMedia || !window.MutationObserver) return;
 const intro = $('intro');
 const text = $('typed-example');
 const names = marketAssets.map(asset => asset.name);
 const mobile = matchMedia('(max-width: 720px)');
 const reduced = matchMedia('(prefers-reduced-motion: reduce)');
 let index = 0, length = names[0].length, erasing = true, timer;

 function step() {
   const word = names[index];
   length += erasing ? -1 : 1;
   text.textContent = word.slice(0, length);
   let delay = erasing ? 50 : 105;
   if (length === 0) {
     index = (index + 1) % names.length;
     erasing = false;
     delay = 300;
   } else if (length === word.length) {
     erasing = true;
     delay = 1350;
   }
   timer = setTimeout(step, delay);
 }

 function sync() {
   clearTimeout(timer);
   if (mobile.matches || !intro.open || document.hidden) return;
   if (reduced.matches) {
     text.textContent = names[0];
     return;
   }
   text.textContent = names[index].slice(0, length);
   timer = setTimeout(step, 1200);
 }
 new MutationObserver(sync).observe(intro,{attributes:true,attributeFilter:['open']});
 for (const media of [mobile, reduced]) media.addEventListener('change',sync);
 document.addEventListener('visibilitychange',sync);
 sync();
})();

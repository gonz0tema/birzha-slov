/* A frozen, isolated copy of the actual game. No clocks, trades, saves or requests. */
(() => {
  const channel = 'slovo-copy-desk-v1';
  let config, fields, drafts, formats, index, selectedField, initializing = true;
  const R=CopyRichText;
  const send = (type, value = {}) => parent.postMessage({channel, type, ...value}, '*');
  const norm = s => s.replace(/\s+/g, ' ').trim();
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const hash = s => {let n = 2166136261; for (const c of s) n = Math.imul(n ^ c.charCodeAt(0), 16777619); return (n >>> 0).toString(16)};
  const variables = new Map();
  const richEditor=R.editorController({
    onSelect:(el,field)=>{selectedField=field.id;send('select',{id:field.id})},
    onState:state=>send('format-state',{state}),
    onChange:(el,value,html)=>{
      drafts[el.dataset.field]=value;formats[el.dataset.field]=html;
      el.classList.toggle('desk-changed',html!==R.baseline(fields[el.dataset.field]));
      send('edit',{id:el.dataset.field,value,html});measure();
    }
  });
  const style = document.createElement('style');
  style.textContent = `
    *{animation:none!important;transition:none!important;scroll-behavior:auto!important}
    .desk-sheet-mode > [hidden]{display:none!important}
    [data-field]{white-space:pre-wrap;border-radius:3px;cursor:text;outline-offset:3px}
    .desk-editing [data-field]:hover{outline:1px dashed #b99822;background:#ffdb4d22}
    .desk-editing [data-field]:focus{outline:2px solid #c9a400;background:#ffdb4d18}
    [data-field].desk-changed{box-shadow:0 2px #e1b600}
    [data-variable]{border-bottom:1px dotted #999;cursor:default}
    [data-field]:empty:before{content:'Пустой текст';opacity:.4;font-size:12px}
    .desk-sheet{max-width:1050px;margin:32px auto;padding:24px;background:var(--panel,#fff);border:1px solid var(--line,#ddd);border-radius:16px}
    .desk-sheet h1{font-size:32px}.desk-sheet h2{font-size:22px}.desk-sheet .news{padding:22px 0}
    .desk-sheet .assetmeta{margin:14px 0 26px}.desk-context{font-size:13px;color:var(--muted,#737373);margin:12px 0}
    .desk-sheet .news h3{font-size:20px}.desk-sheet .news p{font-size:16px;line-height:1.6}
    .desk-field-row{padding:16px 0;border-bottom:1px solid var(--line,#ddd)}
    .desk-field-row small{display:block;color:var(--muted,#737373);margin:0 0 6px;font-size:11px}
    .desk-field-row [data-field]{display:block;font-size:16px;line-height:1.5}
    .desk-sheet a{color:inherit;text-decoration:underline}.desk-post{white-space:pre-wrap;font:inherit;background:#f5f5f5;color:#1a1a1a;padding:16px;border-radius:8px}
    #sharebox{max-width:900px}#sharebox .modal{overflow:visible}#sharebox .share-tools{flex-wrap:wrap}
    .desk-poster-wrap{container-type:inline-size;width:100%;overflow:visible;margin:16px 0}
    .desk-poster{position:relative;aspect-ratio:1200/630;background:#ffdb4d;color:#191919;font-family:'Desk Plex',sans-serif;font-weight:700;overflow:visible}
    .desk-poster.word{background:#fafaf6;display:block;width:100%;border:0;padding:0;border-radius:0;text-align:left}
    .desk-poster .part{position:absolute;line-height:1.05;margin:0;display:block}
    .desk-poster .verb{left:2.5%;top:3.5%;font-size:6cqw}
    .desk-poster .subject{left:2.5%;top:16.4%;font-size:6cqw}
    .desk-poster .amount{left:2%;top:31.4%;width:96%;font-size:16.6cqw;white-space:nowrap}
    .desk-poster .band{left:3%;top:71%;width:94%;background:#191919;color:#fafaf6;padding:1.5%;transform:rotate(-2deg);font-size:3.5cqw;white-space:nowrap}
    .desk-poster .logo{left:2.67%;top:87.30%;width:40.83%;height:auto}
    .desk-poster .note,.desk-poster .brand{right:2.67%;text-align:right}
    .desk-poster .note{top:88%;font-size:1.16cqw}.desk-poster .brand{top:92%;font-size:2cqw}
    .desk-poster.word .verb{font-size:5.16cqw}.desk-poster.word .amount{top:15.5%;font-size:14.5cqw}
    .desk-poster.word .subject{top:45%;font-size:4.16cqw}.desk-poster.word .word-band{top:55%;background:#ffdb4d;color:#191919;font-size:9cqw;white-space:normal;min-height:26%;padding:2%}
    .desk-poster.story{aspect-ratio:1080/1920}
    .desk-poster.story .logo{left:5.56%;top:9.53%;width:82.87%}
    .desk-poster.story .brand{text-align:left;left:5.93%;right:auto;top:17.08%;font-size:2.6cqw}
    .desk-poster.story .verb{top:23.33%;left:5.93%;font-size:8.33cqw}
    .desk-poster.story .subject{top:28.65%;left:5.93%;font-size:8.33cqw}
    .desk-poster.story .amount{top:39.58%;left:4.44%;font-size:16.67cqw}
    .desk-poster.story.word .amount{top:30.2%;font-size:15.7cqw}.desk-poster.story.word .subject{top:43.2%;font-size:6.1cqw}
    .desk-poster.story.word .word-band{top:49%;left:3%;width:94%;min-height:12%;font-size:11cqw}
    .desk-poster.zero .amount{top:18%;font-size:10.6cqw}
    .desk-poster.zero .subject{top:45%;font-size:4.16cqw}
    .desk-poster.story.zero .amount{top:33%;font-size:9.8cqw}
    .desk-poster.story.zero .subject{top:43.2%;font-size:6.1cqw}
    .desk-poster.story .period{background:#191919;color:#fafaf6;width:max-content;max-width:90%;padding:1.8% 2.7%;font-size:4cqw;white-space:nowrap}
    .desk-poster.story .start-period{top:58.85%;left:4.44%;transform:rotate(-2deg)}
    .desk-poster.story .end-period{top:65.10%;left:11.48%;transform:rotate(2deg)}
    .desk-poster.story.word .start-period{top:64.38%}.desk-poster.story.word .end-period{top:70.63%}
    .desk-poster.story .note{left:5.93%;right:auto;top:72.5%;font-size:2.13cqw}
    .desk-poster.story.word .note{top:78.02%}
    .desk-poster.story .call{top:82.5%;left:5.93%;font-size:5.93cqw}
    .desk-vk{aspect-ratio:1200/536;background:#ffdb4d;display:grid;place-items:center}
    .desk-vk.word-bg{background:#fafaf6}.desk-vk .desk-poster{width:80%;container-type:inline-size}
    #sharebox:has(.story){max-width:600px}dialog::backdrop{backdrop-filter:none!important}
    @media(max-width:680px){.desk-sheet{margin:0;border:0;border-radius:0;padding:20px}.desk-sheet h1{font-size:26px}}
  `;
  document.head.append(style);

  function register(id, original, label, sources, kind = 'screen') {
    if (!fields[id]) fields[id] = {id, original, label, sources, kind};
    return fields[id];
  }
  function paint(el, field, values = {}) {
    const isShort=!!el.closest('button,a,h1,h2,h3,label,summary,.desk-poster');
    field.format=field.kind==='word'?'none':isShort?'inline':el.tagName==='P'||R.mode(field)==='block'?'block':'inline';
    if(!field.originalHtml)field.originalHtml=R.fromText(field.original,field.format);
    if(field.format==='block'&&el.tagName==='P'){
      const replacement=document.createElement('div'),computed=getComputedStyle(el);
      for(const attr of el.attributes)replacement.setAttribute(attr.name,attr.value);
      for(const property of ['font','line-height','color','letter-spacing','margin-top','margin-bottom'])replacement.style.setProperty(property,computed.getPropertyValue(property));
      el.replaceWith(replacement);el=replacement;
    }
    variables.set(el, values);
    const text = Object.hasOwn(drafts, field.id) ? drafts[field.id] : field.original;
    el.dataset.field = field.id;
    const html=formats[field.id]||(Object.hasOwn(drafts,field.id)?R.fromText(text,field.format):R.baseline(field));
    R.render(el,html,field.format,values);richEditor.attach(el,field,{values,editing:config.editing});
    el.classList.toggle('desk-changed', html !== R.baseline(field));
    el.setAttribute('aria-label', field.label);
    el.spellcheck = true;
  }
  function bind(el, id, original, values = {}, source = {}) {
    if (!el) return;
    if (!fields[id] && original && !original.includes('{{')) {
      const match=(index.get(norm(original))||[]).find(f=>f.kind==='interface'||f.kind==='sharing');
      if(match) id=match.id;
    }
    const field = fields[id] || register(id, original, source.label || config.scene.title,
      [{file:source.file || 'scripts/game.js', function:source.function, selector:source.selector || (el.id ? '#' + el.id : undefined), scene:config.scene.id}]);
    if(source.emphasize&&!field.originalHtml){
      field.originalHtml=R.fromText(original,R.mode(field)).replace(source.emphasize,'<strong>'+source.emphasize+'</strong>');
    }
    paint(el, field, values);
  }
  function generic(el, original, key) {
    const candidates = index.get(norm(original)) || [];
    const field = key && fields[key] || candidates.find(f => f.kind === 'word' && f.id.endsWith('.name')) || candidates.find(f => f.kind === 'interface') || candidates.find(f => f.kind === 'sharing') || candidates[0];
    const id = field?.id || 'screen.' + hash(config.scene.type + '|' + original);
    bind(el, id, original);
  }
  function annotate(root) {
    // Body copy must be one block, rather than an editable span inside a paragraph.
    for(const p of root.querySelectorAll('p')){
      if(p.closest('[data-field],[data-desk-ui],.desk-context,[aria-hidden="true"],#startnotesizer')||p.children.length||!p.getClientRects().length||!/[А-Яа-яЁё]/.test(p.textContent))continue;
      generic(p,p.textContent);
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const p = node.parentElement;
      if (!p || p.closest('[data-field],script,style,svg,select,textarea,[aria-hidden="true"],#startnotesizer,.desk-context,[data-desk-ui],.desk-field-row small')) continue;
      if (!/[А-Яа-яЁёA-Za-z]/.test(node.textContent) || !p.getClientRects().length) continue;
      const value = node.textContent;
      if(p.closest('.brand-type'))continue;
      if(p.childNodes.length===1&&p.hasAttribute('data-intro-copy'))generic(p,value);
      else{const el=document.createElement('span');node.replaceWith(el);generic(el,value)}
    }
  }
  function closeAll() {
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    tourActive = false; g.tutorialPending = false; g.pendingEpoch = null;
    document.documentElement.style.overflow = '';
  }
  function blank() {
    closeAll();
    [...document.body.children].forEach(e => {if (!['SCRIPT','STYLE'].includes(e.tagName)) e.hidden = true});
    document.body.className = 'desk-editing desk-sheet-mode';
    const sheet = document.createElement('main');sheet.className = 'desk-sheet';
    sheet.style.display = 'block';document.body.append(sheet);return sheet;
  }
  function templateResult() {
    const body=$('resultbody'), paragraphs=body.querySelectorAll(':scope > p');
    // These outcomes share the high-capital wording but have independent editorial drafts.
    const outcome=config.scene.result;
    if(outcome==='gain'||outcome==='zero'){
      const heading=body.querySelector('h2');
      paint(heading,register('result.title.'+outcome,heading.textContent,config.scene.title,[{file:'scripts/game.js',function:'showResult'}]));
    }
    const year=1998+Math.floor(g.m/12),start=1998+(g.startM||0)/12;
    const tag=body.querySelector('.tag');
    bind(tag,'result.date.'+(g.endReason==='cashout'?'cashout':'calendar'),'{{дата}} / '+(g.endReason==='cashout'?'РЕЗУЛЬТАТ ЗАФИКСИРОВАН':'РЫНОК ЗАКРЫТ'),{дата:(g.m%12===0?'1 ЯНВАРЯ':monthNames[g.m%12])+' '+year},{function:'showResult'});
    for(let i=0;i<paragraphs.length;i++) {
      let text=paragraphs[i].textContent,values={};
      if(i===0){text=text.replace(start+' → '+year,'{{начало}} → {{конец}}');values={начало:start,конец:year}}
      else {const p=pct((worth()/INITIAL-1)*100);text=text.replace(p,'{{доходность}}');values={доходность:p}}
      bind(paragraphs[i],'result.'+g.endReason+'.p'+i,text,values,{function:'showResult'});
    }
  }
  function makePoster(scene) {
    const word=scene.word,loss=scene.result==='loss',format=config.format||'post',calendar=scene.end!=='cashout';
    const profit=loss?-24500:scene.result==='zero'?0:word?221455:1278450;
    const verb=profit===0?'Я НИЧЕГО':loss?'МОЙ УБЫТОК':word?'МОЙ ВЗЛЁТ':'МОЙ ЗАРАБОТОК';
    const period='Мой путь: от {{начало}} '+(calendar?'до финала':'до выхода в кэш')+' в {{конец}}.';
    const wrap=document.createElement('div');wrap.className='desk-poster-wrap';
    const poster=document.createElement('div');poster.className='desk-poster'+(profit===0?' zero':'')+(word?' word':'')+(format==='story'?' story':'');
    const parts=[['verb',verb],['subject',word?'НА СЛОВЕ':'НА СЛОВАХ'],['amount',profit===0?'НЕ ЗАРАБОТАЛ':sharePosterAmount(profit)],
      ['brand','Поиск Яндекса']];
    for(const [cls,text] of parts){const el=document.createElement('div');el.className='part '+cls;el.textContent=text;poster.append(el);if(cls!=='amount'||profit===0)generic(el,text)}
    const logo=document.createElement('img');logo.className='part logo';logo.alt='Биржа слов';logo.src='data:image/png;base64,__POSTER_LOGO__';poster.append(logo);
    if(word){const band=document.createElement('div');band.className='part band word-band';band.textContent='«БИТКОИН»';poster.append(band);bind(band,'poster.word','«{{слово}}»',{слово:'БИТКОИН'},{file:'hosting/share.php',function:'poster_card'})}
    if(format==='story'){
      for(const [cls,key,text,values] of [['start-period','start','Мой путь: от {{начало}}',{начало:'1998'}],['end-period',calendar?'calendar':'cashout',(calendar?'до финала':'до выхода в кэш')+' в {{конец}}.',{конец:calendar?'2027':'2018'}]]){
        const band=document.createElement('div');band.className='part period '+cls;poster.append(band);bind(band,'poster.story.'+key,text,values,{file:'hosting/share.php',function:'poster_period'});
      }
    }else if(!word){const band=document.createElement('div');band.className='part band';poster.append(band);bind(band,'poster.period.'+(calendar?'calendar':'cashout'),period,{начало:'1998',конец:calendar?'2027':'2018'},{file:'hosting/share.php',function:'poster_copy'})}
    const note=[scene.end==='hardcore'?'HARDCORE':'',calendar&&profit!==0?'С учётом стоимости оставшихся слов':''].filter(Boolean).join(' · ');
    if(note){const el=document.createElement('div');el.className='part note';el.textContent=note;poster.append(el);generic(el,note)}
    if(format==='story'){const el=document.createElement('div');el.className='part call';el.textContent='Сыграешь?';poster.append(el);generic(el,el.textContent)}
    if(format==='vk'){const vk=document.createElement('div');vk.className='desk-vk'+(word?' word-bg':'');vk.append(poster);wrap.append(vk)}else wrap.append(poster);
    return wrap;
  }
  function sharing(scene) {
    closeAll();
    const s={startM:0,m:scene.end==='cashout'?245:348,total:scene.result==='loss'?75500:scene.result==='zero'?100000:1378450,done:true,endReason:scene.end==='cashout'?'cashout':'calendar',hardcore:scene.end==='hardcore',words:[{id:71,name:'Биткоин',profit:scene.result==='loss'?-24500:scene.result==='zero'?0:221455}]};
    const modal=$('sharebox');modal.querySelector('#sharecanvas').replaceWith(makePoster(scene));
    $('sharewhole').setAttribute('aria-pressed',String(!scene.word));$('sharebest').setAttribute('aria-pressed',String(!!scene.word));
    $('sharewords').innerHTML='<option>Биткоин</option>';
    $('sharestory').hidden=false;$('sharestory').disabled=false;
    const text=document.createElement('div');text.className='desk-post';$('sharetext').replaceWith(text);
    const original=sharePost(s,scene.word?71:null).replace(sharePosterAmount(scene.word?s.words[0].profit:s.total-INITIAL),'{{сумма}}').replace('1998–'+(1998+Math.floor(s.m/12)),'{{период}}').replace('«Биткоин»','«{{слово}}»');
    bind(text,'share.post.'+(scene.word?'word':'all')+'.'+scene.result+'.'+scene.end,original,{сумма:sharePosterAmount(scene.word?s.words[0].profit:s.total-INITIAL),период:'1998–'+(1998+Math.floor(s.m/12)),слово:'Биткоин'},{function:'sharePost'});
    $('sharestatus').textContent='Карточка готова. Выберите соцсеть и подтвердите публикацию в ней.';
    modal.showModal();return modal;
  }
  function supplemental(scene) {
    const sheet=blank(),h=document.createElement('h1');h.dataset.deskUi='';h.textContent=scene.title;sheet.append(h);
    const list=Object.values(fields).filter(f=>scene.type==='share-texts'?f.kind==='sharing'||f.sources.some(s=>s.section==='sharing'):f.kind==='interface');
    for(const f of list){const row=document.createElement('div');row.className='desk-field-row';const label=document.createElement('small');label.textContent=f.label;const text=document.createElement('div');paint(text,f);row.append(label,text);sheet.append(row)}
    return sheet;
  }
  function sceneRoot(scene) {
    updateExitWarning=()=>{};save=()=>{};
    closeAll();reset(scene.year||1998,scene.end==='hardcore');setRunning(false);closeAll();
    if(scene.type==='intro'||scene.type==='hardcore-intro') {
      $('startyear').value=scene.year||1998;setHardcorePreview(scene.type==='hardcore-intro');
      $('intro').querySelector('details').open=true;
      if(scene.resume){$('continue').classList.remove('hide');$('continue').textContent='Продолжить партию';$('continuesummary').hidden=false;$('continuesummary').textContent='март 1998 · портфель 100 000'}
      $('intro').showModal();
      bind($('startnote'),`review.${chosenStartYear()}.intro`);
      bind($('start'),scene.type==='hardcore-intro'?'intro.start.hardcore':'intro.start.normal',scene.type==='hardcore-intro'?'Начать HARDCORE →':'Начать с {{год}} года →',{год:String(chosenStartYear())},{function:'updateStartYear'});
      bind($('playtime'),'intro.playtime.'+(scene.type==='hardcore-intro'?'hardcore':'normal'),'Игра займет {{длительность}}'+(scene.type==='hardcore-intro'?' реального времени':' на скорости x1'),{длительность:$('playtime').textContent.replace(/^Игра займет /,'').replace(/ (реального времени|на скорости x1)$/,'')},{function:'updateStartYear'});
      return $('intro');
    }
    if(scene.type==='hardcore-rules'){setHardcorePreview(true);$('hardcoreinfo').showModal();return $('hardcoreinfo')}
    if(scene.type==='tutorial') {
      startTutorial();tourIndex=scene.step;tourRenderedIndex=scene.step;
      g.tutorialChoice=tutorialCandidates()[0].id;
      selected=marketSelected=g.tutorialChoice;
      if(scene.stage)tourPracticeStage=scene.stage;
      const bought=scene.step>=tourSteps.findIndex(step=>step.waitForView==='portfolio');
      if(isMobile()&&(bought||['graph','quantity'].includes(scene.stage)))openTabs=[g.tutorialChoice];
      if(bought){g.hold[g.tutorialChoice]={n:1,cost:price(g.tutorialChoice)};g.cash-=price(g.tutorialChoice);g.trades=[{id:g.tutorialChoice,n:1,p:price(g.tutorialChoice),m:g.m,sell:false}];g.tutorialBought=true}
      renderTutorial();const step=currentTourStep(),name=assetById[g.tutorialChoice].name;
      const key=scene.stage?'practice.'+scene.stage:'step.'+scene.fieldStep;
      const mobile=isMobile()&&!!tourSteps[scene.step].mobileText?'.mobile':'';
      bind($('tourtitle'),'tutorial.'+key+'.title',$('tourtitle').textContent,{}, {function:'tourSteps'});
      let text=$('tourtext').textContent,values={};
      if(scene.stage){text=text.replaceAll(name,'{{слово}}');values.слово=name;
        if(scene.stage==='graph'){text=text.replace(/\d+[,.]\d+%/g,m=>{values.изменение=m;return '{{изменение}}'})}}
      bind($('tourtext'),scene.stage==='graph'?'tutorial.graph.'+hash(text):'tutorial.'+key+mobile+'.text',text,values,{function:'tourSteps / tutorialRecommendation',emphasize:scene.stage==='choose'?'«{{слово}}»':null});
      tourActive=false;return document.body;
    }
    if(scene.type==='achievement'){
      const a=assetById[scene.assetId],trade={id:a.id,m:g.m,n:0.001,p:price(a.id),sell:false};
      g.trades=[trade];g.hold[a.id]={n:trade.n,cost:trade.n*trade.p};g.cash-=g.hold[a.id].cost;
      const popup=scene.placement==='notice';
      if(popup)pick(a.id);else if(isMobile())showCenter('news');
      render();setRunning(true);
      if(popup){achievementQueue.push(trade);showNextAchievement();clearTimeout(achievementTimer)}
      for(const card of document.querySelectorAll('#achievementcontent,#feed [data-achievement="'+a.id+'"]')){
        for(const part of ['label','title']){
          const el=card.querySelector('.achievement-'+part);if(el)bind(el,'achievement.'+a.id+'.'+part);
        }
      }
      return document.body;
    }
    if(scene.type==='examples') {
      const examples=[];
      for(let year=1998;year<=2026;year++){reset(year);if(year===1998)g.m=2;g.tutorialChoice=tutorialCandidates()[0].id;examples.push({year,name:assetById[g.tutorialChoice].name,text:tutorialRecommendation()})}
      const sheet=blank();const h=document.createElement('h1');h.dataset.deskUi='';h.textContent='Примеры первой покупки · 1998–2026';sheet.append(h);
      for(const example of examples){const row=document.createElement('article');row.className='news';const title=document.createElement('h3');title.dataset.deskUi='';title.textContent=example.year+' · '+example.name;const p=document.createElement('p');row.append(title,p);sheet.append(row);let text=example.text.replaceAll(example.name,'{{слово}}'),values={слово:example.name};text=text.replace(/\d+[,.]\d+%/g,m=>{values.изменение=m;return '{{изменение}}'});bind(p,'tutorial.graph.'+hash(text),text,values,{function:'tutorialRecommendation'})}
      return sheet;
    }
    if(scene.type==='review') {
      g.startM=0;g.m=(scene.year-1998+1)*12;g.equity=Array(g.m+1).fill(INITIAL);g.cash=INITIAL+(config.result==='loss'?-24500:config.result==='zero'?0:221455);g.equity[g.m]=g.cash;
      g.hardcore=config.hardcore;g.done=scene.year===2026;renderMode();showEpoch();
      bind($('reviewtitle'),`review.${scene.year}.lead`);bind($('reviewtext'),`review.${scene.year}.text`);return $('epoch');
    }
    if(scene.type==='result') {
      g.m=scene.end==='cashout'?245:348;g.done=true;g.endReason=scene.end==='cashout'?'cashout':'calendar';g.cash={high:600000,gain:125000,loss:75000,zero:100000,empty:100000,broke:0}[scene.result];
      if(scene.result!=='empty'){const a=assets[0];g.trades=[{id:a.id,n:1,p:100,m:0,sell:false},{id:a.id,n:1,p:scene.result==='loss'?50:200,m:10,sell:true,profit:scene.result==='loss'?-50:100}]}
      render();showResult();templateResult();return $('result');
    }
    if(scene.type==='share')return sharing(scene);
    if(scene.type==='result-page'){
      const sheet=blank();sheet.style.cssText='display:block;max-width:1000px;margin:40px auto;padding:24px;background:#f5f5f5;border:0;font:18px/1.5 "IBM Plex Sans",sans-serif';
      const title=document.createElement('h1');title.textContent='Мой заработок на словах';sheet.append(title,makePoster({word:false,result:'gain',end:'calendar'}));
      const p=document.createElement('p');p.style.cssText='color:#737373;font-size:14px';sheet.append(p);bind(p,'share.landing.summary','{{период}} · Финал · стоимость слов включена в итог. Результат игрока в художественной симуляции.',{период:'1998–2027'},{file:'hosting/share.php',function:'result_page'});
      const a=document.createElement('a');a.style.cssText='display:inline-block;background:#ffdb4d;color:#1a1a1a;padding:14px 24px;border-radius:12px;text-decoration:none';a.textContent='Сыграть в «Биржу слов» →';sheet.append(a);return sheet;
    }
    if(scene.type==='cover'){
      const sheet=blank();sheet.style.cssText='display:block;width:1200px;max-width:100%;height:630px;position:relative;margin:0;background:white;border:0;border-radius:0;padding:50px 60px';
      for(const [tag,text,css] of [['div','Поиск Яндекса','font-size:37px'],['div','Биржа слов','font-size:28px;color:#737373;margin:5px 0 25px;padding-bottom:25px;border-bottom:5px solid #ffdb4d'],['div','Всё, чем живёт мир,','font-size:64px;margin-top:50px'],['div','становится поиском.','font-size:64px'],['p','Покупайте слова. Замечайте тренды.','font-size:36px;color:#737373'],['div','1998 — 2027','font-size:40px;color:#15804a'],['small','Игровой результат · roschupka.ru','position:absolute;bottom:30px;font-size:24px;color:#737373']]){const el=document.createElement(tag);el.textContent=text;el.style.cssText=css;sheet.append(el)}return sheet;
    }
    if(scene.type==='share-texts'||scene.type==='interface-texts')return supplemental(scene);
    if(scene.type==='cashout'){openCashout();return $('cashoutdialog')}
    if(scene.type==='story'){const box=$('storybox');$('storycanvas').replaceWith(makePoster({word:false,result:'gain',end:'calendar'}));$('storysend').hidden=false;$('storysend').disabled=false;$('storydownload').hidden=false;$('storylinktext').value='https://… / результат';$('storystatus').textContent='Карточка готова. Подтвердите публикацию в приложении соцсети.';box.showModal();return box}
    if(scene.type==='records'){if(scene.filled)deskStorage.set(RK,JSON.stringify([{date:'16.11.2026',total:321455,startYear:1998,endYear:2027,trades:42,hardcore:false}]));$('records').onclick();return $('result')}
    if(scene.type==='confirm'){$('confirm').showModal();return $('confirm')}
    if(scene.type==='time'){g.hardcore=config.hardcore;renderMobileControls();$('mobiletime').showModal();return $('mobiletime')}
    if(scene.type==='settings'){centerView='settings';render();return document.body}
    centerView=scene.type==='market'?'market':'portfolio';render();
    if(scene.capital){setCapitalMode(scene.capital)}
    if(scene.type==='market'){
      if(scene.empty)document.querySelector('[data-filter="owned"]').click();
      if(scene.query){$('search').value=scene.query;renderMarket()}
    }
    if(scene.type!=='paused')setRunning(true);
    return document.body;
  }
  async function initialize(message) {
    config=message;fields=JSON.parse(JSON.stringify(message.fields));drafts=message.drafts;formats=message.formats||{};index=new Map();
    for(const f of Object.values(fields)){
      for(const text of [f.original,...(Object.hasOwn(drafts,f.id)?[drafts[f.id]]:[])]){
        const key=norm(text);if(!index.has(key))index.set(key,[]);if(!index.get(key).includes(f))index.get(key).push(f);
      }
    }
    for(const asset of assets){const old=asset.name;for(const key of ['name','cat','desc'])if(Object.hasOwn(drafts,`asset.${asset.id}.${key}`))asset[key]=drafts[`asset.${asset.id}.${key}`];const i=TUTORIAL_WORDS.indexOf(old);if(i>=0)TUTORIAL_WORDS[i]=asset.name}
    for(const news of GAME_DATA.news)for(const key of ['title','text'])if(Object.hasOwn(drafts,`news.${news.uid}.${key}`))news[key]=esc(drafts[`news.${news.uid}.${key}`]);
    for(const review of GAME_DATA.reviews)for(const key of ['intro','lead','text'])if(Object.hasOwn(drafts,`review.${review.year}.${key}`))review[key]=drafts[`review.${review.year}.${key}`];
    const font=document.createElement('style');font.textContent="@font-face{font-family:'Desk Plex';src:url(data:font/ttf;base64,"+message.posterFont+") format('truetype');font-weight:700}";document.head.append(font);
    const root=sceneRoot(config.scene);
    await document.fonts.ready;
    annotate(root);document.body.classList.toggle('desk-editing',config.editing);
    // Game controls are now text surfaces. Disable their original mouse/keyboard actions.
    document.querySelectorAll('button:disabled').forEach(b=>b.disabled=false);
    initializing=false;
    send('rendered',{fields:Object.values(fields).filter(f=>!message.fields[f.id]||f.format!==message.fields[f.id].format||f.originalHtml!==message.fields[f.id].originalHtml),visible:[...new Set([...document.querySelectorAll('[data-field]')].map(e=>e.dataset.field))]});
    measure();
  }
  function measure(){send('size',{height:Math.max(config?.scene.type==='share'?950:860,document.body.scrollHeight)})}
  window.addEventListener('message',event=>{
    if(event.source!==parent||event.data?.channel!==channel)return;
    const m=event.data;
    if(m.type==='init')initialize(m).catch(e=>send('error',{message:e.message,stack:e.stack}));
    if(m.type==='editing'){config.editing=m.value;document.body.classList.toggle('desk-editing',m.value);document.querySelectorAll('[data-field]').forEach(e=>e.contentEditable=m.value&&fields[e.dataset.field].kind!=='word'?'true':'false')}
    if(m.type==='patch'){if(m.value===undefined)delete drafts[m.id];else drafts[m.id]=m.value;if(m.html===undefined)delete formats[m.id];else formats[m.id]=m.html;document.querySelectorAll('[data-field]').forEach(e=>{if(e.dataset.field===m.id)paint(e,fields[m.id],variables.get(e)||{})});measure()}
    if(m.type==='format')richEditor.command(m.action);
    if(m.type==='focus'){const el=[...document.querySelectorAll('[data-field]')].find(e=>e.dataset.field===m.id);el?.scrollIntoView({block:'center'});el?.focus()}
  });
  for(const type of ['click','dblclick','pointerdown','keydown','keyup','change','submit'])document.addEventListener(type,event=>{
    if(initializing)return;
    if(type==='keydown'&&event.key==='Escape'){event.preventDefault();event.target.blur();return}
    if(event.target.closest('[data-field]')){event.stopImmediatePropagation();if(type==='click'){const el=event.target.closest('[data-field]');selectedField=el.dataset.field;send('select',{id:selectedField})}return}
    if(event.target.closest('button,a,input,select,summary')||type==='submit'){event.preventDefault();event.stopImmediatePropagation()}
  },true);
  send('ready');
})();

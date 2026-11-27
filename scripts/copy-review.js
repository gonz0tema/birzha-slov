'use strict';
const DATA=JSON.parse(document.getElementById('desk-data').textContent);
const CHANNEL='slovo-copy-desk-v1',STORAGE='slovo-copy-desk-v1:'+DATA.revision;
const $=id=>document.getElementById(id);
const R=CopyRichText;
const SECTIONS=[['intro','Интро'],['hardcore','Хардкор-интро'],['tutorial','Онбординг'],['reviews','Итоги года'],['words','Слова'],['achievements','Достижения'],['news','Новости'],['finals','Финальные экраны'],['sharing','Шеринг'],['interface','Остальной интерфейс']];
const hiddenWords=DATA.assets.filter(a=>a.searchOnly);
const publicCount=DATA.assets.length-hiddenWords.length;
const scenes=[];
const add=(section,id,title,type,rest={})=>scenes.push({section,id,title,type,...rest});
for(const r of DATA.reviews)add('intro','intro-'+r.year,'Старт в '+r.year,'intro',{year:r.year,search:r.intro,note:'Первый экран и подводка к выбранному году. «Об игре и данных» раскрыто.'});
add('intro','intro-resume','Продолжение сохранённой партии','intro',{year:1998,resume:true});
add('hardcore','hardcore-rules','Приглашение в hardcore','hardcore-rules');
add('hardcore','hardcore-intro','Первый экран hardcore','hardcore-intro');
// Keep existing scene links and draft field IDs when steps are removed or reordered.
const tutorialSceneKeys={'capital-v2':0,'market-v3':2,'practice-v2':5,'return-v2':6,'holdings-v2':7,7:8,8:9};
for(const {index,stage} of DATA.tutorial.cards){
  const step=DATA.tutorial.steps[index],key=tutorialSceneKeys[step.copy],card=stage?step.stages[stage]:step;
  add('tutorial','tutorial-'+key+(stage?'-'+stage:''),card.practiceTitle||card.title,'tutorial',{
    step:index,stage,fieldStep:key,search:card.practiceText||step.text+' '+(step.mobileText||'')
  });
}
function sceneTitle(scene){
  if(scene.type!=='tutorial')return scene.title;
  const route=DATA.tutorial.cards;
  const n=route.findIndex(card=>card.index===scene.step&&card.stage===scene.stage);
  return (n+1)+' из '+route.length+' · '+scene.title;
}
add('tutorial','tutorial-examples','Примеры для всех 29 стартовых лет','examples',{note:'Названия учебных слов и объяснения графиков. Проценты — пример из текущих данных.'});
for(const r of DATA.reviews)add('reviews','review-'+r.year,r.year+' · '+r.lead,'review',{year:r.year,search:r.text,note:'Итоги '+r.year+' года · иллюстрация и текст из текущей версии игры.'});
add('words','words','Слова','words-list',{note:'Названия из игры. Пасхалки открываются при точном поиске с указанного месяца.'});
for(const a of hiddenWords)for(const placement of ['notice','news']){
  const label=placement==='notice'?'Уведомление о покупке':'Запись в ленте';
  add('achievements','achievement-'+a.id+'-'+placement,a.name+' · '+label,'achievement',{assetId:a.id,placement,year:Number(a.listed.slice(0,4)),search:a.achievement});
}
add('news','news','Новости','news-list',{note:'Все новости игры по дате. Заголовки и тексты можно редактировать прямо в карточках.'});
add('finals','cashout-confirm','Подтверждение выхода в кэш','cashout');
for(const [end,endTitle] of [['calendar','Финал 2027'],['cashout','Выход в кэш'],['hardcore','Финал hardcore']])for(const [result,resultTitle] of [['high','капитал от 300 000'],['gain','прибыль'],['loss','убыток'],['zero','без прибыли'],['empty','без покупок'],['broke','нулевой капитал']])add('finals',`result-${end}-${result}`,endTitle+' · '+resultTitle,'result',{end,result,note:'Суммы, даты и названия в результате — примеры. Тексты взяты из функции финального экрана.'});
for(const [end,endTitle] of [['calendar','Финал'],['cashout','Кэш'],['hardcore','Hardcore']])for(const word of [false,true])for(const [result,title] of [['gain','прибыль'],['loss','убыток'],['zero','ноль']])add('sharing',`share-${end}-${word?'word':'all'}-${result}`,endTitle+' · '+(word?'слово':'весь результат')+' · '+title,'share',{word,result,end,note:'Карточка и текст публикации. Формат переключается ниже. Это редактируемая HTML-версия серверного плаката.'});
add('sharing','story-dialog','Окно «Для сторис»','story',{note:'Подписи и инструкции окна сохранения вертикальной карточки.'});
add('sharing','result-page','Страница результата по ссылке','result-page');
add('sharing','cover','Общая обложка ссылки на игру','cover');
add('sharing','share-texts','Все подписи и состояния шеринга','share-texts',{note:'Включая подготовку, ошибки, отмену отправки, общую обложку и страницу результата по ссылке.'});
for(const [id,title,type,rest] of [['portfolio','Портфель · весь капитал','portfolio',{}],['portfolio-value','Портфель · стоимость слов','portfolio',{capital:'portfolio'}],['portfolio-words','Портфель · сравнение слов','portfolio',{capital:'words'}],['market','Рынок и форма сделки','market',{}],['empty-market','Рынок · пустой фильтр','market',{empty:true}],['search-filter','Поиск · совпадение скрыто фильтром','market',{query:'Яндекс',empty:true}],['search-future','Поиск · слово ещё не на рынке','market',{query:'Хоббихорсинг'}],['pause','Игра на паузе','paused',{}],['time','Панель времени на телефоне','time',{device:'mobile'}],['settings','Настройки на телефоне','settings',{device:'mobile'}],['records-empty','Рекорды · пустой список','records',{}],['records-filled','Рекорды · сохранённый результат','records',{filled:true}],['confirm','Подтверждение новой партии','confirm',{}],['interface-texts','Все подписи, подсказки и состояния','interface-texts',{}]])add('interface',id,title,type,rest);

const fields={...DATA.fields},sceneById=Object.fromEntries(scenes.map(s=>[s.id,s]));
// Keep links and exports from the first editor version usable.
function canonicalSceneId(id){if(id==='tutorial-5-open')return 'tutorial-5-graph';return sceneById[id]?id:['all-news','background-news'].includes(id)?'news':DATA.assets.some(a=>'word-'+a.id===id)?'words':null}
const nativeScene=()=>['words','news'].includes(currentScene?.id);
let edits=Object.create(null),formats=Object.create(null),comments=Object.create(null),fieldScenes=Object.create(null),section='intro',currentScene,selectedField=null,frameHeight=860,frameReady=false,fullZoom=false,exportedAt=null,updatedAt=null,pendingImport=null,formatTarget=null;
const draftValue=id=>Object.hasOwn(edits,id)?edits[id]:fields[id]?.original||'';
const draftHTML=id=>formats[id]||(Object.hasOwn(edits,id)?R.fromText(edits[id],R.mode(fields[id])):R.baseline(fields[id]));
const changed=id=>Object.hasOwn(edits,id)||Object.hasOwn(formats,id)||!!comments[id];
const changedIds=()=>[...new Set([...Object.keys(edits),...Object.keys(formats),...Object.keys(comments)])].filter(changed);
const richEditor=R.editorController({
  onSelect:(el,field)=>{formatTarget='parent';if(el.id!=='field-rich')selectField(field.id);setFormatState({mode:R.mode(field)})},
  onChange:(el,value,html)=>applyEdit(el.dataset.richEditor,value,el.id==='field-rich',html),
  onState:state=>{formatTarget='parent';setFormatState(state)}
});
function setFormatState(state={}){
  const enabled=!!selectedField&&$('editing').checked&&state.mode!=='none';
  for(const b of document.querySelectorAll('[data-format]')){
    const list=b.dataset.format.includes('List');b.disabled=!enabled||list&&state.mode!=='block';
    b.setAttribute('aria-pressed',String(!!state[({bold:'bold',italic:'italic',insertUnorderedList:'unordered',insertOrderedList:'ordered'})[b.dataset.format]]));
  }
  $('format-hint').textContent=!enabled?'Выберите текст для форматирования':state.mode==='block'?'Enter — абзац · Shift+Enter — новая строка':'Жирный и курсив · без абзацев и списков';
}
for(const b of document.querySelectorAll('[data-format]')){b.onmousedown=e=>e.preventDefault();b.onclick=()=>{if(formatTarget==='frame')post('format',{action:b.dataset.format});else richEditor.command(b.dataset.format)}}
function status(text,error=false){$('save-status').textContent=text;$('save-status').classList.toggle('error',error)}
function error(text){$('error').hidden=!text;$('error').textContent=text||''}
function cache(){return {version:2,revision:DATA.revision,edits,formats,comments,fieldScenes,presentation:Object.fromEntries(Object.values(fields).filter(f=>f.format).map(f=>[f.id,{format:f.format,originalHtml:f.originalHtml}])),customFields:Object.fromEntries(Object.entries(fields).filter(([id])=>!DATA.fields[id])),updatedAt,exportedAt}}
function persist(){
  updatedAt=new Date().toISOString();
  try{localStorage.setItem(STORAGE,JSON.stringify(cache()));status('Сохранено в браузере · '+new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}))}
  catch(e){status('Браузер не сохранил правки — скачайте файл',true)}
  $('change-count').textContent=changedIds().length;
}
// The previous desk kept unchanged field definitions in its HTML, outside localStorage.
function previousExport(previous){
  const raw=localStorage.getItem(CHANNEL+':'+previous.revision);
  if(!raw)return null;
  const old=JSON.parse(raw);
  if(old.revision!==previous.revision||![1,2].includes(old.version))return null;
  const ids=new Set([...Object.keys(old.edits||{}),...Object.keys(old.formats||{}),...Object.keys(old.comments||{})]);
  const entries=[];
  // Each revision stores only fields changed on the way to its successor.
  const revisions=DATA.previous.slice(0,DATA.previous.indexOf(previous)+1).reverse();
  for(const id of ids){
    const original=old.customFields?.[id]||revisions.find(source=>source.fields[id])?.fields[id]||DATA.fields[id];
    if(!original)throw new Error('Не удалось прочитать прежнее поле '+id);
    const field={...original,...old.presentation?.[id]};
    const mode=R.mode(field),value=old.edits?.[id]??field.original;
    entries.push({...field,value,html:old.formats?.[id]??(value===field.original?R.baseline(field):R.fromText(value,mode)),textMode:mode,comment:old.comments?.[id]||'',scenes:old.fieldScenes?.[id]||[]});
  }
  if(!entries.length)return null;
  return {format:'slovo-copy-review',version:2,richText:'slovo-copy-html-v1',revision:old.revision,sourceHashes:previous.sourceHashes,exportedAt:old.updatedAt,edits:entries};
}
function compatiblePrevious(entry){
  const field=fields[entry.id];
  return field&&field.kind!=='word'&&field.original===entry.original&&(!entry.originalHtml||!field.originalHtml||field.originalHtml===entry.originalHtml);
}
function load(){
  let stored=null,seed=null;
  try{stored=JSON.parse(localStorage.getItem(STORAGE)||'null')}catch(e){status('Автосохранение недоступно — скачивайте правки',true)}
  try{seed=JSON.parse($('desk-seed').textContent)}catch(e){}
  const data=seed&&(!stored||String(seed.updatedAt)>String(stored.updatedAt))?seed:stored;
  if(data?.revision===DATA.revision&&[1,2].includes(data.version)){
    Object.assign(fields,data.customFields||{});edits=Object.assign(Object.create(null),data.edits||{});comments=Object.assign(Object.create(null),data.comments||{});fieldScenes=Object.assign(Object.create(null),data.fieldScenes||{});updatedAt=data.updatedAt;exportedAt=data.exportedAt;
    for(const [id,p] of Object.entries(data.presentation||{}))if(fields[id]&&['inline','block'].includes(p.format))Object.assign(fields[id],p);
    for(const [id,html] of Object.entries(data.formats||{}))if(fields[id]&&typeof html==='string')formats[id]=R.sanitize(html,R.mode(fields[id]));
    status(changedIds().length?'Восстановлено правок: '+changedIds().length:'Все тексты — исходные');
  }else status('Все тексты — исходные');
  try{
    let previous;
    for(const source of DATA.previous){
      previous=previousExport(source);
      if(previous)break;
    }
    if(previous){
      $('old-export').hidden=false;
      $('old-export').onclick=()=>download(new Blob([JSON.stringify(previous,null,2)+'\n'],{type:'application/json'}),'birzha-slov-prezhnie-pravki.json');
      if(!data){
        const matching=previous.edits.filter(compatiblePrevious);
        const incoming={...previous,revision:DATA.revision,edits:matching};
        validateImport(incoming);
        for(const entry of matching)applyImportedEntry(entry);
        persist();
        status('Перенесено прежних правок: '+matching.length+' из '+previous.edits.length+'. Полный прежний файл доступен для скачивания.');
      }
    }
  }catch(e){status('Прежний черновик сохранён отдельно. '+e.message,true)}
  $('change-count').textContent=changedIds().length;
}
function sceneChanged(scene){
  return changedIds().some(id=>(fieldScenes[id]||[]).some(s=>canonicalSceneId(s)===scene.id)||scene.id==='news'&&id.startsWith('news.')||scene.year&&id.startsWith('review.'+scene.year+'.'));
}
function visibleScenes(){
  const query=$('search-copy').value.toLocaleLowerCase('ru').trim(),only=$('only-changed').checked;
  return scenes.filter(s=>s.section===section&&(!query||(s.title+' '+(s.search||'')).toLocaleLowerCase('ru').includes(query))&&(!only||sceneChanged(s)));
}
function renderNav(){
  $('sections').replaceChildren();
  for(const [id,title] of SECTIONS){const button=document.createElement('button');button.dataset.section=id;button.classList.toggle('active',section===id);button.textContent=title;const count=document.createElement('small');count.textContent=id==='words'?DATA.assets.length:id==='news'?DATA.news.length:scenes.filter(s=>s.section===id).length;button.append(count);button.onclick=()=>{section=id;if(['words','news'].includes(id)){showScene(id);return}renderNav();const list=visibleScenes();showScene((list[0]||scenes.find(s=>s.section===id)).id)};$('sections').append(button)}
  $('scene-list').replaceChildren();
  $('scene-list').hidden=$('list-heading').hidden=nativeScene();
  const visible=visibleScenes();
  for(const scene of visible){const b=document.createElement('button');b.textContent=sceneTitle(scene);b.dataset.scene=scene.id;b.classList.toggle('active',currentScene?.id===scene.id);b.classList.toggle('changed',sceneChanged(scene));b.onclick=()=>showScene(scene.id);$('scene-list').append(b)}
  $('list-heading').textContent=visible.length+' материалов';
  const at=visible.findIndex(s=>s.id===currentScene?.id);$('position').textContent=(at<0?'—':at+1)+' / '+visible.length;$('previous').disabled=at<=0;$('next').disabled=at<0||at>=visible.length-1;
  renderSearchResults();
}
function renderSearchResults(){
  const query=$('search-copy').value.toLocaleLowerCase('ru').trim(),only=$('only-changed').checked;
  const results=$('field-results');results.replaceChildren();results.hidden=nativeScene()||!query&&!only;
  if(results.hidden)return;
  const matches=Object.values(fields).filter(f=>f.kind!=='word'&&(!only||changed(f.id))&&(!query||(draftValue(f.id)+' '+f.original+' '+f.label+' '+(comments[f.id]||'')).toLocaleLowerCase('ru').includes(query)));
  const title=document.createElement('h2');title.textContent='Тексты во всех разделах · '+matches.length;results.append(title);
  for(const f of matches){const b=document.createElement('button');b.className='search-result'+(changed(f.id)?' changed':'');const label=document.createElement('small');label.textContent=f.label;const text=document.createElement('p');text.textContent=draftValue(f.id);b.append(label,text);b.onclick=()=>{selectField(f.id);$('inspector').scrollIntoView({block:'start',behavior:'smooth'})};results.append(b)}
}
function optionSelect(label,values,value,change){const wrap=document.createElement('label');wrap.textContent=label;const select=document.createElement('select');select.setAttribute('aria-label',label);for(const [v,t] of values){const o=document.createElement('option');o.value=v;o.textContent=t;select.append(o)}select.value=value;select.onchange=()=>change(select.value);wrap.append(select);$('scene-options').append(wrap)}
let resultMode='gain',hardcoreMode=false,format='post',newsYear='all';
function renderOptions(){
  $('scene-options').replaceChildren();
  if(currentScene.id==='news')optionSelect('Год',[['all','Все годы'],...DATA.reviews.map(r=>[String(r.year),String(r.year)])],newsYear,v=>{newsYear=v;renderMaterials()});
  if(currentScene.type==='review'){
    optionSelect('Результат года',[['gain','Прибыль'],['loss','Убыток'],['zero','Без изменений']],resultMode,v=>{resultMode=v;loadFrame()});
    optionSelect('Режим',[['normal','Обычная партия'],['hardcore','Hardcore']],hardcoreMode?'hardcore':'normal',v=>{hardcoreMode=v==='hardcore';loadFrame()});
  }
  if(currentScene.type==='share')optionSelect('Формат',[['post','Пост · 1200 × 630'],['vk','ВКонтакте · 1200 × 536'],['story','Сторис · 1080 × 1920']],currentScene.type==='story'?'story':format,v=>{format=v;loadFrame()});
  if(currentScene.type==='tutorial')optionSelect('Пример стартового года',DATA.reviews.map(r=>[String(r.year),String(r.year)]),String(currentScene.year||1998),v=>{currentScene={...currentScene,year:Number(v)};loadFrame()});
  if(currentScene.type==='time')optionSelect('Режим',[['normal','Обычная партия'],['hardcore','Hardcore']],hardcoreMode?'hardcore':'normal',v=>{hardcoreMode=v==='hardcore';loadFrame()});
}
function showScene(id){
  id=canonicalSceneId(id);const scene=sceneById[id];if(!scene)return;
  parkInspector();currentScene=scene;section=scene.section;location.hash=id;error('');
  $('scene-title').textContent=sceneTitle(scene);$('scene-note').textContent=scene.note||'';$('breadcrumbs').textContent='Материалы игры / '+SECTIONS.find(s=>s[0]===section)[1];
  document.querySelector('.paging').hidden=nativeScene();
  $('device').parentElement.hidden=$('zoom').hidden=nativeScene();
  $('editing').parentElement.hidden=$('only-changed').parentElement.hidden=id==='words';
  document.querySelector('.instruction').hidden=id==='words';
  $('format-toolbar').hidden=id==='words';
  document.querySelector('.instruction').textContent=nativeScene()?'Нажмите на заголовок или текст новости и исправьте его. Правки сохраняются в этом браузере. Для передачи автору нажмите «Скачать правки».':'Нажмите на текст прямо в экране и исправьте его. Изменения сохраняются в этом браузере. Для передачи редактору или автору нажмите «Скачать правки».';
  document.querySelector('.workspace').scrollTop=0;
  if(scene.device)$('device').value=scene.device;
  renderNav();renderOptions();renderContent();
}
function parkInspector(){selectedField=null;formatTarget=null;setFormatState();$('inspector').hidden=true;$('field-results').before($('inspector'))}
function renderContent(){
  $('materials').hidden=!nativeScene();document.querySelector('.preview').hidden=nativeScene();
  if(nativeScene()){$('game-frame').removeAttribute('srcdoc');frameReady=false;$('loading').hidden=true;renderMaterials()}
  else loadFrame();
}
function renderMaterials(){
  parkInspector();const root=$('materials');root.replaceChildren();root.dataset.section=currentScene.id;
  const query=$('search-copy').value.toLocaleLowerCase('ru').trim();
  const matches=text=>text.toLocaleLowerCase('ru').includes(query);
  const summary=document.createElement('p');summary.className='materials-count';root.append(summary);
  if(currentScene.id==='words'){
    const assets=DATA.assets.filter(a=>matches(a.name)).sort((a,b)=>a.name.localeCompare(b.name,'ru'));
    summary.textContent=assets.length?'Показано '+assets.length+' из '+DATA.assets.length:'Слова не найдены';
    for(const hidden of [false,true]){
      const group=assets.filter(a=>!!a.searchOnly===hidden);if(!group.length)continue;
      const title=document.createElement('h2');title.textContent=(hidden?'Пасхалки':'Слова рынка')+' · '+group.length;root.append(title);
      const list=document.createElement('ol');list.className='words-list';list.dataset.group=hidden?'hidden':'market';
      for(const a of group){
        const item=document.createElement('li'),name=document.createElement('span');name.textContent=a.name;item.append(name);
        if(hidden){const date=document.createElement('small');date.textContent='с '+a.listed.split('-').reverse().join('.');item.append(' ',date)}
        list.append(item);
      }
      root.append(list);
    }
    return;
  }
  const assetNames=Object.fromEntries(DATA.assets.map(a=>[a.id,a.name]));
  const news=DATA.news.filter(n=>(newsYear==='all'||n.date.startsWith(newsYear))&&(!$('only-changed').checked||['title','text'].some(k=>changed('news.'+n.uid+'.'+k)))&&matches([n.date,...n.ids.map(id=>assetNames[id]),...['title','text'].map(k=>draftValue('news.'+n.uid+'.'+k)+' '+(comments['news.'+n.uid+'.'+k]||''))].join(' '))).sort((a,b)=>a.date.localeCompare(b.date)||a.uid.localeCompare(b.uid));
  summary.textContent='Показано '+news.length+' из '+DATA.news.length;
  if(!news.length)summary.textContent='Новости не найдены. Измените поиск или фильтры.';
  for(const n of news){
    const article=document.createElement('article');article.className='news-card';article.dataset.news=n.uid;
    const meta=document.createElement('div');meta.className='news-meta';meta.textContent=n.date.split('-').reverse().join('.')+' · '+(n.ids.length?n.ids.map(id=>assetNames[id]).join(', '):'Фоновая новость');article.append(meta);
    for(const [key,tag,label] of [['title','h2','Заголовок'],['text','div','Текст новости']]){
      const id='news.'+n.uid+'.'+key,el=document.createElement(tag);el.dataset.field=id;el.spellcheck=true;el.setAttribute('aria-label',label);el.classList.toggle('changed',changed(id));if(key==='text')el.classList.add('news-body');
      R.render(el,draftHTML(id),R.mode(fields[id]));richEditor.attach(el,fields[id],{editing:$('editing').checked});el.onclick=()=>{selectField(id);formatTarget='parent';richEditor.remember()};article.append(el);fieldScenes[id]=['news'];
    }
    const details=document.createElement('button');details.className='news-details';details.textContent='Исходник и комментарий';details.onclick=()=>selectField('news.'+n.uid+'.text');article.append(details);root.append(article);
  }
}
function loadFrame(){
  frameReady=false;$('loading').hidden=false;frameHeight=860;
  const old=$('game-frame'),frame=document.createElement('iframe');frame.id='game-frame';frame.title='Редактируемый экран игры';frame.sandbox='allow-scripts';frame.referrerPolicy='no-referrer';old.replaceWith(frame);
  frame.srcdoc=DATA.game;resizeFrame();
}
function resizeFrame(){
  if(nativeScene())return;
  const width=$('device').value==='mobile'?390:1280;
  const available=$('frame-holder').parentElement.clientWidth-26;
  const scale=fullZoom?1:Math.min(1,available/width);
  const frame=$('game-frame');frame.style.width=width+'px';frame.style.height=frameHeight+'px';frame.style.transform=`scale(${scale})`;
  $('frame-holder').style.width=width*scale+'px';$('frame-holder').style.height=frameHeight*scale+'px';
}
function post(type,value={}){if(!nativeScene())$('game-frame').contentWindow.postMessage({channel:CHANNEL,type,...value},'*')}
window.addEventListener('message',event=>{
  if(nativeScene()||event.source!==$('game-frame').contentWindow||event.data?.channel!==CHANNEL)return;
  const m=event.data;
  if(m.type==='ready')post('init',{scene:currentScene,fields,drafts:{...edits},formats:{...formats},editing:$('editing').checked,result:resultMode,hardcore:hardcoreMode,format:currentScene.type==='story'?'story':format,posterFont:DATA.posterFont});
  if(m.type==='rendered'){
    for(const f of m.fields){fields[f.id]={...fields[f.id],...f}}
    for(const id of m.visible){if(!fieldScenes[id])fieldScenes[id]=[];if(!fieldScenes[id].includes(currentScene.id))fieldScenes[id].push(currentScene.id)}
    frameReady=true;$('loading').hidden=true;document.querySelector('.workspace').scrollTop=0;renderSearchResults();
  }
  if(m.type==='size'){const height=['examples','share-texts','interface-texts'].includes(currentScene.type)?Math.min(60000,m.height):currentScene.type==='share'&&format==='story'||currentScene.type==='story'?1650:860;if(frameHeight!==height){frameHeight=height;resizeFrame()}}
  if(m.type==='select'){selectField(m.id);formatTarget='frame';setFormatState({mode:R.mode(fields[m.id])})}
  if(m.type==='format-state'){formatTarget='frame';setFormatState(m.state)}
  if(m.type==='edit')applyEdit(m.id,m.value,false,m.html);
  if(m.type==='error'){error('Не удалось показать экран: '+m.message);$('loading').hidden=true}
});
function tokens(text){return [...text.matchAll(/\{\{[^{}]+\}\}/g)].map(m=>m[0]).sort().join('|')}
function validEdit(id,value){return typeof value==='string'&&value.length<=50000&&tokens(value)===tokens(fields[id].original)}
function applyEdit(id,value,patch=true,html=null){
  if(!fields[id]||fields[id].kind==='word')return;
  if(!validEdit(id,value)){error('В этом тексте нужны подставляемые значения '+(tokens(fields[id].original).replaceAll('|',', ')||'без новых переменных')+'. Сохраните их в тексте; можно менять слова вокруг.');post('patch',{id,value:draftValue(id),html:draftHTML(id)});return false}
  const safeHTML=html===null?R.fromText(value,R.mode(fields[id])):R.sanitize(html,R.mode(fields[id]));
  if(html!==null&&R.plain(safeHTML)!==value){error('Не удалось сохранить структуру текста.');return false}
  error('');if(value===fields[id].original)delete edits[id];else edits[id]=value;
  if(safeHTML===R.baseline(fields[id]))delete formats[id];else formats[id]=safeHTML;
  if(patch)post('patch',{id,value:edits[id],html:formats[id]});
  for(const el of $('materials').querySelectorAll('[data-field]'))if(el.dataset.field===id){if(patch&&document.activeElement!==el)R.render(el,draftHTML(id),R.mode(fields[id]));el.classList.toggle('changed',changed(id))}
  if(selectedField===id&&document.activeElement!==$('field-rich'))R.render($('field-rich'),draftHTML(id),R.mode(fields[id]));
  persist();renderNav();return true;
}
function selectField(id){
  if(!fields[id]||fields[id].kind==='word')return;selectedField=id;
  if(currentScene.id==='news'){const el=[...$('materials').querySelectorAll('[data-field]')].find(e=>e.dataset.field===id);if(el)el.closest('.news-card').after($('inspector'))}
  $('inspector').hidden=false;$('field-title').textContent=fields[id].label;$('field-original').textContent=fields[id].original;$('field-comment').value=comments[id]||'';
  const old=$('field-rich'),editor=old.cloneNode(false);old.replaceWith(editor);R.render(editor,draftHTML(id),R.mode(fields[id]));richEditor.attach(editor,fields[id],{editing:$('editing').checked});setFormatState({mode:R.mode(fields[id])});
  const t=tokens(fields[id].original);$('token-note').textContent=t?'Сохраните переменные '+t.replaceAll('|',', ')+': вместо них игра подставляет свои значения.':'';
}
$('field-comment').oninput=()=>{if(!selectedField)return;if($('field-comment').value)comments[selectedField]=$('field-comment').value;else delete comments[selectedField];persist();renderNav()};
$('reset-field').onclick=()=>{if(selectedField){const id=selectedField;applyEdit(id,fields[id].original,true,R.baseline(fields[id]));for(const el of [$('field-rich'),...$('materials').querySelectorAll('[data-field]')])if(el.id==='field-rich'||el.dataset.field===id)R.render(el,draftHTML(id),R.mode(fields[id]))}};
$('close-inspector').onclick=()=>$('inspector').hidden=true;
$('editing').onchange=()=>{parkInspector();if(nativeScene())renderMaterials();else post('editing',{value:$('editing').checked})};
$('device').onchange=()=>{if(currentScene.type==='tutorial'){$('scene-title').textContent=sceneTitle(currentScene);renderNav()}loadFrame()};
$('zoom').onclick=()=>{fullZoom=!fullZoom;$('zoom').setAttribute('aria-pressed',String(fullZoom));$('zoom').textContent=fullZoom?'Уместить':'100%';resizeFrame()};
$('previous').onclick=()=>{const list=visibleScenes(),i=list.findIndex(s=>s.id===currentScene.id);if(i>0)showScene(list[i-1].id)};
$('next').onclick=()=>{const list=visibleScenes(),i=list.findIndex(s=>s.id===currentScene.id);if(i>=0&&i<list.length-1)showScene(list[i+1].id)};
$('search-copy').oninput=$('only-changed').onchange=()=>{renderNav();if(nativeScene())renderMaterials()};
window.addEventListener('resize',resizeFrame);
window.addEventListener('hashchange',()=>{const id=canonicalSceneId(location.hash.slice(1));if(id&&currentScene?.id!==id)showScene(id)});

function exportObject(){return {format:'slovo-copy-review',version:2,richText:'slovo-copy-html-v1',revision:DATA.revision,sourceHashes:DATA.sourceHashes,exportedAt:new Date().toISOString(),edits:changedIds().sort().map(id=>({...fields[id],value:draftValue(id),html:draftHTML(id),textMode:R.mode(fields[id]),comment:comments[id]||'',scenes:fieldScenes[id]||[]}))}}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$('export').onclick=()=>{const result=exportObject();download(new Blob([JSON.stringify(result,null,2)+'\n'],{type:'application/json;charset=utf-8'}),'birzha-slov-pravki-'+new Date().toISOString().slice(0,10)+'.json');exportedAt=result.exportedAt;try{localStorage.setItem(STORAGE,JSON.stringify(cache()))}catch(e){}status('Файл правок скачан · '+result.edits.length+' полей')};
function validateImport(data){
  if(!data||data.format!=='slovo-copy-review'||![1,2].includes(data.version)||!Array.isArray(data.edits))throw new Error('Это не файл правок этого редактора. Выберите JSON, скачанный кнопкой «Скачать правки».');
  if(data.revision!==DATA.revision)throw new Error('Этот файл относится к другой версии игры. Текущие правки сохранены. Передайте обе версии автору для сверки.');
  if(data.edits.length>10000)throw new Error('В файле слишком много полей.');
  const ids=new Set();
  for(const e of data.edits){
    if(!e||typeof e.id!=='string'||!/^[a-zA-Z0-9_.-]+$/.test(e.id)||['__proto__','constructor','prototype'].includes(e.id)||ids.has(e.id)||typeof e.original!=='string'||typeof e.value!=='string'||typeof e.comment!=='string'||e.value.length>50000||e.comment.length>20000||!Array.isArray(e.sources)||typeof e.label!=='string')throw new Error('Структура файла повреждена. Ничего не загружено.');
    ids.add(e.id);
    if(fields[e.id]&&fields[e.id].original!==e.original)throw new Error('Исходный текст поля «'+e.label+'» отличается. Ничего не загружено.');
    if(tokens(e.value)!==tokens(e.original))throw new Error('В поле «'+e.label+'» изменены игровые переменные. Ничего не загружено.');
    if(data.version===2){
      if(typeof e.html!=='string'||e.html.length>200000||!['block','inline','none'].includes(e.textMode))throw new Error('В файле повреждено форматирование. Ничего не загружено.');
      if(e.html!==R.sanitize(e.html,e.textMode)||R.plain(e.html)!==e.value)throw new Error('В поле «'+e.label+'» некорректная разметка. Ничего не загружено.');
      if(fields[e.id]&&R.mode(fields[e.id])!=='block'&&e.textMode==='block'&&fields[e.id].format==='inline')throw new Error('Для этого поля недоступны абзацы и списки.');
    }
    if(e.scenes!==undefined&&(!Array.isArray(e.scenes)||!e.scenes.every(id=>typeof id==='string'&&canonicalSceneId(id))))throw new Error('В файле неизвестный экран. Ничего не загружено.');
  }
  return data;
}
function applyImportedEntry(e,version=2){
  if(!fields[e.id])fields[e.id]={id:e.id,original:e.original,label:e.label,kind:e.kind||'screen',sources:e.sources};if(version===2){fields[e.id].format=e.textMode;if(e.originalHtml)fields[e.id].originalHtml=R.sanitize(e.originalHtml,e.textMode)}if(e.value===e.original)delete edits[e.id];else edits[e.id]=e.value;const html=version===2?e.html:R.fromText(e.value,R.mode(fields[e.id]));if(html===R.baseline(fields[e.id]))delete formats[e.id];else formats[e.id]=html;if(e.comment)comments[e.id]=e.comment;else delete comments[e.id];fieldScenes[e.id]=[...new Set([...(fieldScenes[e.id]||[]),...(e.scenes||[])])]
}
function commitImport(data){
  for(const e of data.edits)applyImportedEntry(e,data.version);
  persist();renderNav();renderContent();status('Загружено полей: '+data.edits.length);error('');
}
function receiveImport(data){
  if(Array.isArray(data?.edits)&&DATA.previous.some(source=>source.revision===data.revision)){
    const unmatched=data.edits.filter(entry=>!entry||!compatiblePrevious(entry));
    if(unmatched.length)throw new Error('В прежнем файле есть изменённые или удалённые поля ('+unmatched.length+'). Передайте исходный файл автору для сверки. Текущие правки сохранены.');
    data={...data,revision:DATA.revision};
  }
  validateImport(data);
  const conflicts=data.edits.filter(e=>changed(e.id)&&(draftValue(e.id)!==e.value||draftHTML(e.id)!==(e.html||R.fromText(e.value,R.mode(fields[e.id])))||(comments[e.id]||'')!==e.comment));
  if(!conflicts.length){commitImport(data);return}
  pendingImport=data;$('conflict-list').replaceChildren();
  for(const e of conflicts){const article=document.createElement('article'),h=document.createElement('strong'),local=document.createElement('div'),incoming=document.createElement('div');h.textContent=e.label;for(const [node,label,html,comment] of [[local,'В браузере',draftHTML(e.id),comments[e.id]],[incoming,'В файле',e.html||R.fromText(e.value,R.mode(fields[e.id])),e.comment]]){const title=document.createElement('small'),body=document.createElement('div'),note=document.createElement('p');title.textContent=label;R.render(body,html,e.textMode||R.mode(fields[e.id]));note.textContent=comment?'Комментарий: '+comment:'';node.append(title,body,note)}article.append(h,local,incoming);$('conflict-list').append(article)}
  $('import-conflict').showModal();
}
$('import').onclick=()=>$('import-file').click();
$('import-file').onchange=async()=>{const file=$('import-file').files[0];if(!file)return;try{if(file.size>15*1024*1024)throw new Error('Файл правок больше 15 МБ.');receiveImport(JSON.parse(await file.text()))}catch(e){error(e.message||'Не удалось прочитать файл. Текущие правки сохранены.')}finally{$('import-file').value=''}};
$('cancel-import').onclick=()=>{pendingImport=null;$('import-conflict').close()};
$('confirm-import').onclick=()=>{const data=pendingImport;pendingImport=null;$('import-conflict').close();if(data)commitImport(data)};
window.addEventListener('storage',event=>{if(event.key===STORAGE)status('Правки изменились в другой вкладке. Скачайте свою версию перед перезагрузкой.',true)});
$('inventory').textContent=publicCount+' слов рынка · '+hiddenWords.length+' пасхалок · '+DATA.news.length+' новостей\n29 итогов года · '+DATA.tutorial.cards.length+' шагов обучения\nРаботает без интернета';
load();showScene(canonicalSceneId(location.hash.slice(1))||'intro-1998');

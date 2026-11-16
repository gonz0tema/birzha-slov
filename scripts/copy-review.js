'use strict';
const DATA=JSON.parse(document.getElementById('desk-data').textContent);
const CHANNEL='slovo-copy-desk-v1',STORAGE='slovo-copy-desk-v1:'+DATA.revision;
const $=id=>document.getElementById(id);
const SECTIONS=[['intro','Интро'],['hardcore','Хардкор-интро'],['tutorial','Онбординг'],['reviews','Итоги года'],['words','Слова и новости'],['finals','Финальные экраны'],['sharing','Шеринг'],['interface','Остальной интерфейс']];
const scenes=[];
const add=(section,id,title,type,rest={})=>scenes.push({section,id,title,type,...rest});
for(const r of DATA.reviews)add('intro','intro-'+r.year,'Старт в '+r.year,'intro',{year:r.year,search:r.intro,note:'Первый экран и подводка к выбранному году. «Об игре и данных» раскрыто.'});
add('intro','intro-resume','Продолжение сохранённой партии','intro',{year:1998,resume:true});
add('hardcore','hardcore-rules','Приглашение в hardcore','hardcore-rules');
add('hardcore','hardcore-intro','Первый экран hardcore','hardcore-intro');
DATA.tutorial.steps.forEach((step,i)=>{
  if(step.stages)for(const [stage,s] of Object.entries(step.stages))add('tutorial','tutorial-'+i+'-'+stage,'6.'+(Object.keys(step.stages).indexOf(stage)+1)+' · '+s.practiceTitle,'tutorial',{step:i,stage,search:s.practiceText,note:'Шаг 6 из 10 · последовательность первой настоящей покупки.'});
  else add('tutorial','tutorial-'+i,(i+1)+' · '+step.title,'tutorial',{step:i,search:step.text+' '+(step.mobileText||''),note:'Шаг '+(i+1)+' из 10. Переключатель «Телефон» показывает мобильную версию подсказки.'});
});
add('tutorial','tutorial-examples','Примеры для всех 29 стартовых лет','examples',{note:'Названия учебных слов и объяснения графиков. Проценты — пример из текущих данных.'});
for(const r of DATA.reviews)add('reviews','review-'+r.year,r.year+' · '+r.lead,'review',{year:r.year,search:r.text,note:'Итоги '+r.year+' года · иллюстрация и текст из текущей версии игры.'});
add('words','all-news','Все новости · 210','all-news');
add('words','background-news','Новости без связанного слова','background');
for(const a of [...DATA.assets].sort((a,b)=>a.name.localeCompare(b.name,'ru')))add('words','word-'+a.id,a.name,'word',{assetId:a.id,search:DATA.news.filter(n=>n.ids.includes(a.id)).map(n=>n.title+' '+n.text).join(' '),note:'Название и описание слова, затем все связанные новости из банка игры.'});
add('finals','cashout-confirm','Подтверждение выхода в кэш','cashout');
for(const [end,endTitle] of [['calendar','Финал 2027'],['cashout','Выход в кэш'],['hardcore','Финал hardcore']])for(const [result,resultTitle] of [['high','капитал от 300 000'],['gain','прибыль'],['loss','убыток'],['zero','без прибыли'],['empty','без покупок']])add('finals',`result-${end}-${result}`,endTitle+' · '+resultTitle,'result',{end,result,note:'Суммы, даты и названия в результате — примеры. Тексты взяты из функции финального экрана.'});
for(const [end,endTitle] of [['calendar','Финал'],['cashout','Кэш'],['hardcore','Hardcore']])for(const word of [false,true])for(const [result,title] of [['gain','прибыль'],['loss','убыток'],['zero','ноль']])add('sharing',`share-${end}-${word?'word':'all'}-${result}`,endTitle+' · '+(word?'слово':'весь результат')+' · '+title,'share',{word,result,end,note:'Карточка и текст публикации. Формат переключается ниже. Это редактируемая HTML-версия серверного плаката.'});
add('sharing','story-dialog','Окно «Для сторис»','story',{note:'Подписи и инструкции окна сохранения вертикальной карточки.'});
add('sharing','result-page','Страница результата по ссылке','result-page');
add('sharing','cover','Общая обложка ссылки на игру','cover');
add('sharing','share-texts','Все подписи и состояния шеринга','share-texts',{note:'Включая подготовку, ошибки, отмену отправки, общую обложку и страницу результата по ссылке.'});
for(const [id,title,type,rest] of [['portfolio','Портфель · весь капитал','portfolio',{}],['portfolio-value','Портфель · стоимость слов','portfolio',{capital:'portfolio'}],['portfolio-words','Портфель · сравнение слов','portfolio',{capital:'words'}],['market','Рынок и форма сделки','market',{}],['empty-market','Рынок · пустой фильтр','market',{empty:true}],['time','Панель времени на телефоне','time',{device:'mobile'}],['settings','Настройки на телефоне','settings',{device:'mobile'}],['records-empty','Рекорды · пустой список','records',{}],['records-filled','Рекорды · сохранённый результат','records',{filled:true}],['confirm','Подтверждение новой партии','confirm',{}],['interface-texts','Все подписи, подсказки и состояния','interface-texts',{}]])add('interface',id,title,type,rest);

const fields={...DATA.fields},sceneById=Object.fromEntries(scenes.map(s=>[s.id,s]));
let edits=Object.create(null),comments=Object.create(null),fieldScenes=Object.create(null),section='intro',currentScene,selectedField=null,frameHeight=860,frameReady=false,fullZoom=false,exportedAt=null,updatedAt=null,pendingImport=null;
const draftValue=id=>Object.hasOwn(edits,id)?edits[id]:fields[id]?.original||'';
const changed=id=>Object.hasOwn(edits,id)||!!comments[id];
const changedIds=()=>[...new Set([...Object.keys(edits),...Object.keys(comments)])].filter(changed);
function status(text,error=false){$('save-status').textContent=text;$('save-status').classList.toggle('error',error)}
function error(text){$('error').hidden=!text;$('error').textContent=text||''}
function cache(){return {version:1,revision:DATA.revision,edits,comments,fieldScenes,customFields:Object.fromEntries(Object.entries(fields).filter(([id])=>!DATA.fields[id])),updatedAt,exportedAt}}
function persist(){
  updatedAt=new Date().toISOString();
  try{localStorage.setItem(STORAGE,JSON.stringify(cache()));status('Сохранено в браузере · '+new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}))}
  catch(e){status('Браузер не сохранил правки — скачайте файл',true)}
  $('change-count').textContent=changedIds().length;
}
function load(){
  let stored=null,seed=null;
  try{stored=JSON.parse(localStorage.getItem(STORAGE)||'null')}catch(e){status('Автосохранение недоступно — скачивайте правки',true)}
  try{seed=JSON.parse($('desk-seed').textContent)}catch(e){}
  const data=seed&&(!stored||String(seed.updatedAt)>String(stored.updatedAt))?seed:stored;
  if(data?.revision===DATA.revision&&data.version===1){
    Object.assign(fields,data.customFields||{});edits=Object.assign(Object.create(null),data.edits||{});comments=Object.assign(Object.create(null),data.comments||{});fieldScenes=Object.assign(Object.create(null),data.fieldScenes||{});updatedAt=data.updatedAt;exportedAt=data.exportedAt;
    status(changedIds().length?'Восстановлено правок: '+changedIds().length:'Все тексты — исходные');
  }else status('Все тексты — исходные');
  $('change-count').textContent=changedIds().length;
}
function sceneChanged(scene){
  return changedIds().some(id=>(fieldScenes[id]||[]).includes(scene.id)||scene.type==='word'&&(id.startsWith('asset.'+scene.assetId+'.')||DATA.news.some(n=>n.ids.includes(scene.assetId)&&id.startsWith('news.'+n.uid+'.')))||scene.year&&id.startsWith('review.'+scene.year+'.'));
}
function visibleScenes(){
  const query=$('search-copy').value.toLocaleLowerCase('ru').trim(),only=$('only-changed').checked;
  return scenes.filter(s=>s.section===section&&(!query||(s.title+' '+(s.search||'')).toLocaleLowerCase('ru').includes(query))&&(!only||sceneChanged(s)));
}
function renderNav(){
  $('sections').replaceChildren();
  for(const [id,title] of SECTIONS){const button=document.createElement('button');button.dataset.section=id;button.classList.toggle('active',section===id);button.textContent=title;const count=document.createElement('small');count.textContent=scenes.filter(s=>s.section===id).length;button.append(count);button.onclick=()=>{section=id;renderNav();const list=visibleScenes();if(list.length)showScene(list[0].id)};$('sections').append(button)}
  $('scene-list').replaceChildren();
  const visible=visibleScenes();
  for(const scene of visible){const b=document.createElement('button');b.textContent=scene.title;b.dataset.scene=scene.id;b.classList.toggle('active',currentScene?.id===scene.id);b.classList.toggle('changed',sceneChanged(scene));b.onclick=()=>showScene(scene.id);$('scene-list').append(b)}
  $('list-heading').textContent=visible.length+' материалов';
  const at=visible.findIndex(s=>s.id===currentScene?.id);$('position').textContent=(at<0?'—':at+1)+' / '+visible.length;$('previous').disabled=at<=0;$('next').disabled=at<0||at>=visible.length-1;
  renderSearchResults();
}
function renderSearchResults(){
  const query=$('search-copy').value.toLocaleLowerCase('ru').trim(),only=$('only-changed').checked;
  const results=$('field-results');results.replaceChildren();results.hidden=!query&&!only;
  if(results.hidden)return;
  const matches=Object.values(fields).filter(f=>(!only||changed(f.id))&&(!query||(draftValue(f.id)+' '+f.original+' '+f.label+' '+(comments[f.id]||'')).toLocaleLowerCase('ru').includes(query)));
  const title=document.createElement('h2');title.textContent='Тексты во всех разделах · '+matches.length;results.append(title);
  for(const f of matches){const b=document.createElement('button');b.className='search-result'+(changed(f.id)?' changed':'');const label=document.createElement('small');label.textContent=f.label;const text=document.createElement('p');text.textContent=draftValue(f.id);b.append(label,text);b.onclick=()=>{selectField(f.id);$('inspector').scrollIntoView({block:'start',behavior:'smooth'})};results.append(b)}
}
function optionSelect(label,values,value,change){const wrap=document.createElement('label');wrap.textContent=label;const select=document.createElement('select');select.setAttribute('aria-label',label);for(const [v,t] of values){const o=document.createElement('option');o.value=v;o.textContent=t;select.append(o)}select.value=value;select.onchange=()=>change(select.value);wrap.append(select);$('scene-options').append(wrap)}
let resultMode='gain',hardcoreMode=false,format='post';
function renderOptions(){
  $('scene-options').replaceChildren();
  if(currentScene.type==='review'){
    optionSelect('Результат года',[['gain','Прибыль'],['loss','Убыток'],['zero','Без изменений']],resultMode,v=>{resultMode=v;loadFrame()});
    optionSelect('Режим',[['normal','Обычная партия'],['hardcore','Hardcore']],hardcoreMode?'hardcore':'normal',v=>{hardcoreMode=v==='hardcore';loadFrame()});
  }
  if(currentScene.type==='share'||currentScene.type==='story')optionSelect('Формат',[['post','Пост · 1200 × 630'],['vk','ВКонтакте · 1200 × 536'],['story','Сторис · 1080 × 1920']],currentScene.type==='story'?'story':format,v=>{format=v;loadFrame()});
  if(currentScene.type==='tutorial')optionSelect('Пример стартового года',DATA.reviews.map(r=>[String(r.year),String(r.year)]),String(currentScene.year||1998),v=>{currentScene={...currentScene,year:Number(v)};loadFrame()});
  if(currentScene.type==='time')optionSelect('Режим',[['normal','Обычная партия'],['hardcore','Hardcore']],hardcoreMode?'hardcore':'normal',v=>{hardcoreMode=v==='hardcore';loadFrame()});
}
function showScene(id){
  const scene=sceneById[id];if(!scene)return;
  currentScene=scene;section=scene.section;location.hash=id;selectedField=null;$('inspector').hidden=true;error('');
  $('scene-title').textContent=scene.title;$('scene-note').textContent=scene.note||'';$('breadcrumbs').textContent='Материалы игры / '+SECTIONS.find(s=>s[0]===section)[1];
  if(scene.device)$('device').value=scene.device;
  renderNav();renderOptions();loadFrame();
}
function loadFrame(){
  frameReady=false;$('loading').hidden=false;frameHeight=860;
  const old=$('game-frame'),frame=document.createElement('iframe');frame.id='game-frame';frame.title='Редактируемый экран игры';frame.sandbox='allow-scripts';frame.referrerPolicy='no-referrer';old.replaceWith(frame);
  frame.srcdoc=DATA.game;resizeFrame();
}
function resizeFrame(){
  const width=$('device').value==='mobile'?390:1280;
  const available=$('frame-holder').parentElement.clientWidth-26;
  const scale=fullZoom?1:Math.min(1,available/width);
  const frame=$('game-frame');frame.style.width=width+'px';frame.style.height=frameHeight+'px';frame.style.transform=`scale(${scale})`;
  $('frame-holder').style.width=width*scale+'px';$('frame-holder').style.height=frameHeight*scale+'px';
}
function post(type,value={}){$('game-frame').contentWindow.postMessage({channel:CHANNEL,type,...value},'*')}
window.addEventListener('message',event=>{
  if(event.source!==$('game-frame').contentWindow||event.data?.channel!==CHANNEL)return;
  const m=event.data;
  if(m.type==='ready')post('init',{scene:currentScene,fields,drafts:{...edits},editing:$('editing').checked,result:resultMode,hardcore:hardcoreMode,format:currentScene.type==='story'?'story':format,posterFont:DATA.posterFont});
  if(m.type==='rendered'){
    for(const f of m.fields){if(!fields[f.id])fields[f.id]=f}
    for(const id of m.visible){if(!fieldScenes[id])fieldScenes[id]=[];if(!fieldScenes[id].includes(currentScene.id))fieldScenes[id].push(currentScene.id)}
    frameReady=true;$('loading').hidden=true;document.querySelector('.workspace').scrollTop=0;renderSearchResults();
  }
  if(m.type==='size'){const height=currentScene.type==='all-news'||currentScene.type==='background'||['word','examples','share-texts','interface-texts'].includes(currentScene.type)?Math.min(60000,m.height):currentScene.type==='share'&&format==='story'||currentScene.type==='story'?1650:860;if(frameHeight!==height){frameHeight=height;resizeFrame()}}
  if(m.type==='select')selectField(m.id);
  if(m.type==='edit')applyEdit(m.id,m.value,false);
  if(m.type==='word')showScene('word-'+m.id);
  if(m.type==='error'){error('Не удалось показать экран: '+m.message);$('loading').hidden=true}
});
function tokens(text){return [...text.matchAll(/\{\{[^{}]+\}\}/g)].map(m=>m[0]).sort().join('|')}
function validEdit(id,value){return typeof value==='string'&&value.length<=50000&&tokens(value)===tokens(fields[id].original)}
function applyEdit(id,value,patch=true){
  if(!fields[id])return;
  if(!validEdit(id,value)){error('В этом тексте нужны подставляемые значения '+(tokens(fields[id].original).replaceAll('|',', ')||'без новых переменных')+'. Сохраните их в тексте; можно менять слова вокруг.');post('patch',{id,value:draftValue(id)});return false}
  error('');if(value===fields[id].original)delete edits[id];else edits[id]=value;
  if(patch)post('patch',{id,value:edits[id]});
  if(selectedField===id&&document.activeElement!==$('field-value'))$('field-value').value=value;
  persist();renderNav();return true;
}
function selectField(id){
  if(!fields[id])return;selectedField=id;
  $('inspector').hidden=false;$('field-title').textContent=fields[id].label;$('field-value').value=draftValue(id);$('field-original').textContent=fields[id].original;$('field-comment').value=comments[id]||'';
  const t=tokens(fields[id].original);$('token-note').textContent=t?'Сохраните переменные '+t.replaceAll('|',', ')+': вместо них игра подставляет свои значения.':'';
}
$('field-value').oninput=()=>applyEdit(selectedField,$('field-value').value);
$('field-comment').oninput=()=>{if(!selectedField)return;if($('field-comment').value)comments[selectedField]=$('field-comment').value;else delete comments[selectedField];persist();renderNav()};
$('reset-field').onclick=()=>{if(selectedField){applyEdit(selectedField,fields[selectedField].original);$('field-value').value=fields[selectedField].original}};
$('close-inspector').onclick=()=>$('inspector').hidden=true;
$('editing').onchange=()=>post('editing',{value:$('editing').checked});
$('device').onchange=loadFrame;
$('zoom').onclick=()=>{fullZoom=!fullZoom;$('zoom').setAttribute('aria-pressed',String(fullZoom));$('zoom').textContent=fullZoom?'Уместить':'100%';resizeFrame()};
$('previous').onclick=()=>{const list=visibleScenes(),i=list.findIndex(s=>s.id===currentScene.id);if(i>0)showScene(list[i-1].id)};
$('next').onclick=()=>{const list=visibleScenes(),i=list.findIndex(s=>s.id===currentScene.id);if(i>=0&&i<list.length-1)showScene(list[i+1].id)};
$('search-copy').oninput=renderNav;$('only-changed').onchange=renderNav;
window.addEventListener('resize',resizeFrame);
window.addEventListener('hashchange',()=>{const id=location.hash.slice(1);if(sceneById[id]&&currentScene?.id!==id)showScene(id)});

function exportObject(){return {format:'slovo-copy-review',version:1,revision:DATA.revision,sourceHashes:DATA.sourceHashes,exportedAt:new Date().toISOString(),edits:changedIds().sort().map(id=>({...fields[id],value:draftValue(id),comment:comments[id]||'',scenes:fieldScenes[id]||[]}))}}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$('export').onclick=()=>{const result=exportObject();download(new Blob([JSON.stringify(result,null,2)+'\n'],{type:'application/json;charset=utf-8'}),'birzha-slov-pravki-'+new Date().toISOString().slice(0,10)+'.json');exportedAt=result.exportedAt;try{localStorage.setItem(STORAGE,JSON.stringify(cache()))}catch(e){}status('Файл правок скачан · '+result.edits.length+' полей')};
$('save-html').onclick=()=>{
  const copy=document.documentElement.cloneNode(true);
  copy.querySelector('#desk-seed').textContent=JSON.stringify(cache()).replace(/</g,'\\u003c');
  copy.querySelector('#game-frame').removeAttribute('srcdoc');
  copy.querySelector('#scene-list').replaceChildren();copy.querySelector('#sections').replaceChildren();copy.querySelector('#field-results').replaceChildren();
  copy.querySelector('#inspector').hidden=true;
  download(new Blob(['<!doctype html>\n'+copy.outerHTML],{type:'text/html;charset=utf-8'}),'birzha-slov-teksty-s-pravkami.html');status('HTML с правками скачан');
};
function validateImport(data){
  if(!data||data.format!=='slovo-copy-review'||data.version!==1||!Array.isArray(data.edits))throw new Error('Это не файл правок этого редактора. Выберите JSON, скачанный кнопкой «Скачать правки».');
  if(data.revision!==DATA.revision)throw new Error('Этот файл относится к другой версии игры. Текущие правки сохранены. Передайте обе версии автору для сверки.');
  if(data.edits.length>10000)throw new Error('В файле слишком много полей.');
  const ids=new Set();
  for(const e of data.edits){
    if(!e||typeof e.id!=='string'||!/^[a-zA-Z0-9_.-]+$/.test(e.id)||['__proto__','constructor','prototype'].includes(e.id)||ids.has(e.id)||typeof e.original!=='string'||typeof e.value!=='string'||typeof e.comment!=='string'||e.value.length>50000||e.comment.length>20000||!Array.isArray(e.sources)||typeof e.label!=='string')throw new Error('Структура файла повреждена. Ничего не загружено.');
    ids.add(e.id);
    if(fields[e.id]&&fields[e.id].original!==e.original)throw new Error('Исходный текст поля «'+e.label+'» отличается. Ничего не загружено.');
    if(tokens(e.value)!==tokens(e.original))throw new Error('В поле «'+e.label+'» изменены игровые переменные. Ничего не загружено.');
    if(e.scenes!==undefined&&(!Array.isArray(e.scenes)||!e.scenes.every(id=>typeof id==='string'&&sceneById[id])))throw new Error('В файле неизвестный экран. Ничего не загружено.');
  }
  return data;
}
function commitImport(data){
  for(const e of data.edits){if(!fields[e.id])fields[e.id]={id:e.id,original:e.original,label:e.label,kind:e.kind||'screen',sources:e.sources};if(e.value===e.original)delete edits[e.id];else edits[e.id]=e.value;if(e.comment)comments[e.id]=e.comment;else delete comments[e.id];fieldScenes[e.id]=[...new Set([...(fieldScenes[e.id]||[]),...(e.scenes||[])])]}
  persist();renderNav();loadFrame();status('Загружено полей: '+data.edits.length);error('');
}
function receiveImport(data){
  validateImport(data);
  const conflicts=data.edits.filter(e=>changed(e.id)&&(draftValue(e.id)!==e.value||(comments[e.id]||'')!==e.comment));
  if(!conflicts.length){commitImport(data);return}
  pendingImport=data;$('conflict-list').replaceChildren();
  for(const e of conflicts){const article=document.createElement('article'),h=document.createElement('strong'),local=document.createElement('pre'),incoming=document.createElement('pre');h.textContent=e.label;local.textContent='В браузере:\n'+draftValue(e.id)+(comments[e.id]?'\nКомментарий: '+comments[e.id]:'');incoming.textContent='В файле:\n'+e.value+(e.comment?'\nКомментарий: '+e.comment:'');article.append(h,local,incoming);$('conflict-list').append(article)}
  $('import-conflict').showModal();
}
$('import').onclick=()=>$('import-file').click();
$('import-file').onchange=async()=>{const file=$('import-file').files[0];if(!file)return;try{if(file.size>15*1024*1024)throw new Error('Файл правок больше 15 МБ.');receiveImport(JSON.parse(await file.text()))}catch(e){error(e.message||'Не удалось прочитать файл. Текущие правки сохранены.')}finally{$('import-file').value=''}};
$('cancel-import').onclick=()=>{pendingImport=null;$('import-conflict').close()};
$('confirm-import').onclick=()=>{const data=pendingImport;pendingImport=null;$('import-conflict').close();if(data)commitImport(data)};
window.addEventListener('storage',event=>{if(event.key===STORAGE)status('Правки изменились в другой вкладке. Скачайте свою версию перед перезагрузкой.',true)});
$('inventory').textContent='178 слов · 210 новостей\n29 итогов года · 10 шагов обучения\nРаботает без интернета';
load();showScene(sceneById[location.hash.slice(1)]?location.hash.slice(1):'intro-1998');

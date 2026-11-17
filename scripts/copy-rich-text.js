/* Restricted rich text shared by the copy desk and its actual game previews. */
(() => {
  const escape = text => String(text).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const forbidden = new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','IMG','SVG','MATH','FORM','INPUT','BUTTON','TEXTAREA','SELECT','LINK','META']);
  const blocks = new Set(['P','DIV','UL','OL','LI','H1','H2','H3','H4','BLOCKQUOTE','PRE']);
  const hasText = node => !!node.textContent.replace(/\u00a0/g, ' ').trim();
  function clean(node) {
    if (node.nodeType === 3) return document.createTextNode(node.textContent.replace(/\u00a0/g, ' '));
    const fragment = document.createDocumentFragment();
    if (node.nodeType !== 1 || forbidden.has(node.tagName)) return fragment;
    let tag = ({B:'strong',I:'em',STRONG:'strong',EM:'em',BR:'br',P:'p',DIV:'div',UL:'ul',OL:'ol',LI:'li'})[node.tagName];
    if (!tag && blocks.has(node.tagName)) tag = 'p';
    const target = tag ? document.createElement(tag) : fragment;
    for (const child of node.childNodes) target.append(clean(child));
    // Keep only supported emphasis when pasting from a word processor.
    let result = target;
    if (node.tagName === 'SPAN') {
      if (node.style.fontWeight === 'bold' || Number(node.style.fontWeight) >= 600) {const b=document.createElement('strong');b.append(result);result=b}
      if (node.style.fontStyle === 'italic') {const i=document.createElement('em');i.append(result);result=i}
    }
    return result;
  }
  function inline(node, singleLine = false) {
    if (node.nodeType === 3) return escape(singleLine ? node.textContent.replace(/\s*\n\s*/g, ' ') : node.textContent);
    if (node.nodeName === 'BR') return singleLine ? ' ' : '<br>';
    const text = [...node.childNodes].map(n => inline(n, singleLine)).join('');
    if (['STRONG','EM'].includes(node.nodeName)) return text ? '<'+node.nodeName.toLowerCase()+'>'+text+'</'+node.nodeName.toLowerCase()+'>' : '';
    return text + (singleLine && blocks.has(node.nodeName) ? ' ' : '');
  }
  function normalizeBlocks(container) {
    let output='',buffer='';
    function flush(){
      const box=document.createElement('div');box.innerHTML=buffer;
      if(hasText(box))output+='<p>'+buffer.replace(/^(\s*<br>)+|(<br>\s*)+$/g,'')+'</p>';
      buffer='';
    }
    for (const node of container.childNodes) {
      if (['P','DIV','LI'].includes(node.nodeName)) {flush();output+=normalizeBlocks(node)}
      else if (['UL','OL'].includes(node.nodeName)) {
        flush();const items=[];
        for(const li of node.children){
          if(!hasText(li))continue;
          const content=normalizeBlocks(li);
          // Paragraphs in a list item are real paragraphs, with the same spacing rules.
          items.push('<li>'+content+'</li>');
        }
        if(items.length)output+='<'+node.nodeName.toLowerCase()+'>'+items.join('')+'</'+node.nodeName.toLowerCase()+'>';
      } else buffer+=inline(node);
    }
    flush();return output;
  }
  function singleLine(container) {
    let output='',previousBlock=false;
    for(const node of container.childNodes){
      const block=blocks.has(node.nodeName);
      if((block||previousBlock)&&output&&!/\s$/.test(output))output+=' ';
      if(node.nodeType===3)output+=escape(node.textContent.replace(/\s*\n\s*/g,' '));
      else if(node.nodeName==='BR')output+=' ';
      else{const text=singleLine(node);output+=['STRONG','EM'].includes(node.nodeName)&&text?'<'+node.nodeName.toLowerCase()+'>'+text+'</'+node.nodeName.toLowerCase()+'>':text}
      previousBlock=block;
    }
    return output;
  }
  function sanitize(html, mode='block') {
    const template=document.createElement('template');template.innerHTML=String(html);
    const box=document.createElement('div');for(const node of template.content.childNodes)box.append(clean(node));
    return mode==='block'?normalizeBlocks(box):singleLine(box);
  }
  function fromText(text, mode='block') {
    const safe=escape(String(text).replace(/\r\n?/g,'\n'));
    return mode==='block'?sanitize(safe.split(/\n{2,}/).map(p=>'<p>'+p.replaceAll('\n','<br>')+'</p>').join(''),mode):safe.replace(/\s*\n\s*/g,' ');
  }
  function plain(html) {
    const box=document.createElement('div');box.innerHTML=html;
    function read(node){
      if(node.nodeType===3)return node.textContent;
      if(node.nodeName==='BR')return '\n';
      const text=[...node.childNodes].map(read).join('');
      return text+(['P','LI'].includes(node.nodeName)?'\n\n':'');
    }
    return [...box.childNodes].map(read).join('').replace(/\n{3,}/g,'\n\n').replace(/^\n+|\n+$/g,'');
  }
  function htmlFromDOM(el, mode) {
    const copy=el.cloneNode(true);
    copy.querySelectorAll('[data-variable]').forEach(n=>n.replaceWith(document.createTextNode('{{'+n.dataset.variable+'}}')));
    return sanitize(copy.innerHTML,mode);
  }
  function render(el, html, mode='block', values={}) {
    el.innerHTML=sanitize(html,mode);el.classList.toggle('copy-prose',mode==='block');
    if(!Object.keys(values).length)return;
    const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),nodes=[];
    while(walker.nextNode())nodes.push(walker.currentNode);
    for(const node of nodes){
      const fragment=document.createDocumentFragment();
      for(const part of node.textContent.split(/(\{\{[^{}]+\}\})/g)){
        if(part.startsWith('{{')&&Object.hasOwn(values,part.slice(2,-2))){const span=document.createElement('span');span.dataset.variable=part.slice(2,-2);span.contentEditable='false';span.textContent=values[span.dataset.variable];span.title='Пример игрового значения';fragment.append(span)}
        else fragment.append(document.createTextNode(part));
      }
      node.replaceWith(fragment);
    }
  }
  function mode(field) {
    if(field.kind==='word')return 'none';
    return field.format||(field.original.includes('\n')||/^(news\.[^.]+\.text|review\.[^.]+\.(text|intro)|tutorial\..*\.(text)|tutorial\.graph\.)/.test(field.id)?'block':'inline');
  }
  function baseline(field){return field.originalHtml||fromText(field.original,mode(field))}

  function editorController({onSelect,onChange,onState}) {
    let active=null,savedRange=null;
    const selection=()=>document.getSelection();
    function remember(){
      const s=selection();if(!s?.rangeCount)return;
      const r=s.getRangeAt(0),node=r.commonAncestorContainer.nodeType===1?r.commonAncestorContainer:r.commonAncestorContainer.parentElement;
      const el=node?.closest('[data-rich-editor]');
      if(el&&el.isContentEditable&&el.contains(r.startContainer)&&el.contains(r.endContainer)){
        active=el;savedRange=r.cloneRange();
        onState?.({mode:el.dataset.richMode,bold:document.queryCommandState('bold'),italic:document.queryCommandState('italic'),unordered:document.queryCommandState('insertUnorderedList'),ordered:document.queryCommandState('insertOrderedList')});
      }
    }
    document.addEventListener('selectionchange',remember);
    function emit(el){const html=htmlFromDOM(el,el.dataset.richMode);onChange(el,plain(html),html);remember()}
    const target=event=>event.target.closest?.('[data-rich-editor]');
    document.addEventListener('beforeinput',event=>{const el=target(event);if(el&&el.dataset.richMode!=='block'&&['insertParagraph','insertLineBreak','insertOrderedList','insertUnorderedList'].includes(event.inputType))event.preventDefault()},true);
    document.addEventListener('keydown',event=>{
      const el=target(event);if(!el?.isContentEditable)return;
      if(event.key==='Enter'&&el.dataset.richMode!=='block'){event.preventDefault();return}
      if((event.metaKey||event.ctrlKey)&&['b','i'].includes(event.key.toLowerCase())){event.preventDefault();command(event.key.toLowerCase()==='b'?'bold':'italic')}
      if(event.key==='Enter'&&!event.shiftKey&&el.dataset.richMode==='block')document.execCommand('defaultParagraphSeparator',false,'p');
    },true);
    document.addEventListener('paste',event=>{
      const el=target(event);if(!el?.isContentEditable)return;
      event.preventDefault();const clipboard=event.clipboardData,html=clipboard.getData('text/html');
      const safe=html?sanitize(html,el.dataset.richMode):fromText(clipboard.getData('text/plain'),el.dataset.richMode);
      document.execCommand('insertHTML',false,safe);emit(el);
    },true);
    document.addEventListener('drop',event=>{if(target(event))event.preventDefault()},true);
    function attach(el,field,{editing=true}={}){
      el.dataset.richEditor=field.id;el.dataset.richMode=mode(field);el.contentEditable=editing&&mode(field)!=='none'?'true':'false';
      el.onfocus=()=>{active=el;savedRange=null;onSelect?.(el,field);remember()};
      el.oninput=()=>emit(el);
      el.onblur=event=>{
        if(!event.relatedTarget||event.relatedTarget.closest?.('[data-format]'))return;
        el.querySelectorAll('p,div').forEach(p=>{if(!hasText(p))p.remove()});
      };
    }
    function command(action){
      if(!active?.isConnected||!active.isContentEditable)return false;
      if(['insertUnorderedList','insertOrderedList'].includes(action)&&active.dataset.richMode!=='block')return false;
      if(!['bold','italic','insertUnorderedList','insertOrderedList','removeFormat','undo','redo'].includes(action))return false;
      const el=active,range=savedRange;
      el.focus();const s=selection();
      if(range&&el.contains(range.startContainer)&&el.contains(range.endContainer)){s.removeAllRanges();s.addRange(range)}
      document.execCommand('styleWithCSS',false,false);document.execCommand('defaultParagraphSeparator',false,'p');
      document.execCommand(action,false,null);emit(el);return true;
    }
    return {attach,command,remember};
  }
  window.CopyRichText={sanitize,fromText,plain,htmlFromDOM,render,mode,baseline,editorController};
})();

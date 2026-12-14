'use strict';
const $ = s => document.querySelector(s);
const app = $('#app'), panel = $('#panel');
const icon = (name) => {
  const d = {
    right:'M3 12H21M13 4L21 12L13 20', left:'M21 12H3M11 4L3 12L11 20',
    up:'M4 20L20 4M5 4H20V19', check:'M3 13L10 20L21 5', close:'M4 4L20 20M4 20L20 4',
    audio:'M2 9H6L11 5V19L6 15H2ZM15 8Q19 12 15 16M18 5Q25 12 18 19',
    star:'M5 3H19V21L12 16L5 21Z', shuffle:'M1 6H4C12 6 12 18 19 18H23M20 15L23 18L20 21M1 18H4Q7 18 9 15M14 9Q16 6 19 6H23M20 3L23 6L20 9',
    chevron:'M4 8L12 16L20 8', play:'M6 4L21 12L6 20Z',stop:'M5 5H19V19H5Z'
  };
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d[name]}"/></svg>`;
};
const html = str => String(str??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const button = (action, label, cls='', title='') =>
  `<button data-do="${html(action)}" class="${cls}"${title?` aria-label="${html(title)}" title="${html(title)}"`:''}>${label}</button>`;
const lists = {writing:WRITING, reading:DRILLS.reading, translation:TRANSLATIONS, words:WORDS, exam:DRILLS.exam, listening:DRILLS.listening};
const titles = {writing:'写作回看', reading:'阅读回看', translation:'翻译复盘', words:'单词闪卡', exam:'真题回看', listening:'听力回看'};
const labels = {writing:'写作', reading:'阅读', translation:'翻译', words:'单词', exam:'真题', listening:'听力'};
const sections = Object.keys(lists);
const byKey = new Map(), byPoint = new Map(), builtins = new Map();
function indexLesson(page,row,key) {
  row.key = key;
  row.page = page;
  row.topic ||= row.group;
  row.title = row.word || row.zh || row.question;
  byKey.set(key,row);
}
for(const [page,items] of Object.entries(lists)) for(const item of items){
  indexLesson(page,item,item.id);
  builtins.set(item.id,page);
  byPoint.set(item.id,item);
}

const imported = window.createStudyImports({
  getItem:key=>localStorage.getItem(key),
  setItem:(key,value)=>localStorage.setItem(key,value),
  removeItem:key=>localStorage.removeItem(key)
});
function indexImports(items) {
  for (const {page,data,id,addedOn,revisions,points} of items) {
    const existing=byKey.get(id);
    const lesson=existing||{};
    if(existing){
      for(const point of window.studyVault.targets(existing))byPoint.delete(point.key);
      for(const field of Object.keys(lesson))delete lesson[field];
    }
    Object.assign(lesson,data,{topic:'导入 · '+(data.group||data.topic), imported:true, addedOn,revisions,points});
    indexLesson(page,lesson,id);
    if(!existing)lists[page].push(lesson);
    for(const point of window.studyVault.targets(lesson))byPoint.set(point.key,point);
  }
}
indexImports(imported.rows);
const emptyState = ()=>({pos:{},stars:[],history:[],hard:[],known:[],learnt:[]});
let state = emptyState(), volatile=false;
const storage = 'cet6-study-room.v1';
try {
  const fromDisk = JSON.parse(localStorage.getItem(storage)||'null');
  if(fromDisk){
    for(const key of Object.keys(state)){
      if(key==='pos'){
        for(const page of sections) if(byKey.get(fromDisk.pos?.[page])?.page===page) state.pos[page]=fromDisk.pos[page];
      }else if(Array.isArray(fromDisk[key])) state[key]=fromDisk[key].filter(k=>byKey.has(k));
    }
  }
}catch {volatile=true}
function save(){
  if(!notebook.canSave)return;
  try{localStorage.setItem(storage,JSON.stringify(state));notebook.changed()}catch{volatile=true}
}
let toastTimer;
function toast(msg){
  const el=$('#notice');
  el.textContent=msg;el.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>el.classList.remove('visible'),2200);
}
const primary = 'pill blue';
let page, deck=[], row, filter='', mode=0, reveal=false, transcript=false, pointIndex=0;
const openWords=new Set();
let shuffled=false, popup='', resultRows=[], limit=40, speech;
const pageKey = ()=>[...sections,'review','recall','game'].includes(location.hash.slice(1))?location.hash.slice(1):'home';
const topicList = pp=>[...new Set(lists[pp].map(x=>x.topic))];
function buildDeck(){
  let items=lists[page];
  if(page==='words'){
    if(filter==='不熟词表')items=state.hard.map(k=>byKey.get(k)).filter(x=>x.page==='words');
    else if(filter==='待学词表')items=items.filter(x=>!state.known.includes(x.key));
    else if(filter==='例句精读')items=items.filter(x=>x.en);
    else if(filter)items=items.filter(x=>x.topic===filter);
  }else{
    items=items.filter(x=>x.topic===filter);
    if(page==='writing'&&mode<3)items=items.filter(x=>x.paragraph===mode+1);
  }
  deck=items.slice();
  if(shuffled)for(let i=deck.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];
  }
}
function start(target, key){
  panel.close(); stopSpeech();
  page=target; mode=0; filter=''; shuffled=false;
  row=null;deck=[];
  if(!sections.includes(page)){render();return}
  const chosen=byKey.get(key||state.pos[page])||lists[page][0];
  if(page!=='words'||chosen.imported)filter=chosen.topic;
  if(page==='writing')mode=chosen.paragraph-1;
  if(page==='translation')mode=studio.preferences.translationMode;
  if(page==='words'&&chosen.key===state.pos.words){
    const saved=studio.preferences.wordFilter;
    if(!saved||['不熟词表','待学词表','例句精读',...topicList('words')].includes(saved))filter=saved||'';
    shuffled=studio.preferences.shuffled;
  }
  buildDeck();
  if(page==='words'&&!deck.includes(chosen)){
    filter=chosen.imported?chosen.topic:'';
    buildDeck();
  }
  showRow(deck.includes(chosen)?chosen:deck[0]);
}
function jump(key){
  const target = byKey.get(key)?.page;
  if(!target)return;
  if(location.hash!=='#'+target) history.pushState(null,'','#'+target);
  start(target,key);
}
function showRow(next){
  stopSpeech();
  row=next;
  if(row)studio.arrive(row);
  if(page==='translation'&&mode===3&&!row?.note&&!row?.revisions?.length)mode=1;
  pointIndex=row?.points?.findIndex(p=>p.text===row.focus&&p.en===row.en)??0;
  transcript=false;
  openWords.clear();
  reveal=page==='words'?studio.preferences.showMeaning:page==='translation'&&(mode===0||mode===3);
  if(page==='words')studio.remember({wordFilter:filter,shuffled});
  if(page==='translation')studio.remember({translationMode:mode});
  if(row){
    state.history=[row.key,...state.history.filter(k=>k!==row.key)].slice(0,40);
    state.pos[page]=row.key;save();
  }
  render();
}
function step(n){
  if(!row||!deck.length)return;
  if(page==='writing'&&mode===3){
    const groups=topicList(page);
    chooseFilter(groups[(groups.indexOf(filter)+n+groups.length)%groups.length]);return;
  }
  const i=deck.indexOf(row);
  showRow(deck[(i+n+deck.length)%deck.length]);
  if(n>0 && i===deck.length-1)toast('本组已练完，回到第一项');
}
function chooseFilter(v){
  filter=v;buildDeck();
  if(!deck.length && page==='writing'){
    const first=lists.writing.find(r=>r.topic===filter);
    if(first){mode=first.paragraph-1;buildDeck()}
  }
  showRow(deck[0]);
}
function markWord(hard){
  const pos=deck.indexOf(row), key=row.key;
  state.known=state.known.filter(k=>k!==key);
  state.hard=state.hard.filter(k=>k!==key);
  state[hard?'hard':'known'].unshift(key);
  studio.wordMark(key,hard);
  save();
  if(!hard&&['待学词表','不熟词表'].includes(filter)){
    deck.splice(pos,1);
    showRow(deck[pos]||deck[0]);
  }else step(1);
  toast(hard?'已加入不熟词表':'已标记为会了');
}
function star(){
  const on=state.stars.includes(row.key);
  state.stars=on?state.stars.filter(k=>k!==row.key):[row.key,...state.stars];
  studio.mark(row,'star',!on);
  save();refreshModule();toast(on?'已取消收藏':'已加入我的收藏');
}
const circle = `<svg viewBox="0 0 196 86" class="circle" aria-hidden="true"><path d="M144 11C94 -8 11 12 6 43S50 86 110 77S191 54 189 32Q186 1 107 17M169 13C116 -2 6 14 3 51S100 94 164 62Q225 24 130 7"/></svg>`;
const line = `<svg viewBox="0 0 580 78" preserveAspectRatio="none" class="stroke" aria-hidden="true"><path d="M5 68C98 27 412 -3 390 33S325 84 332 65C346 27 468 63 575 9"/></svg>`;
function shortcutHints(){
  const middle = {
    words:[['空格','释义'],['M','不熟'],['K','会了']],
    translation:[['空格','译文'],['M','收藏复习']],
    writing:[['空格','英文'],...(mode===3?[]:[['K','已背']])],
    reading:[['空格','对照']],exam:[['空格','对照']],
    listening:[['空格','播放 / 停止'],['R','对照']]
  };
  const unit=page==='words'?'换词':page==='writing'&&mode===3?'换篇':
    (page==='translation'||page==='writing')?'换句':'换题';
  const keys=page==='home'?[['↵',studio.homeAction().label]]:
    row?[['← →',unit],...middle[page]]:[];
  keys.push(['/','搜索']);
  return '<div class="shortcuts" aria-label="快捷键">'+keys.map(([key,label])=>
    `<span><kbd>${key}</kbd>${label}</span>`).join('')+'</div>';
}
function footer(){
  $('footer').innerHTML=sections.map(k=>`<button type="button" data-do="navigate:${k}" ${page===k?'aria-current="page"':''}>${labels[k]} ${icon('up')}${page===k?circle:''}</button>`).join('')+shortcutHints();
}
const num = v=>String(v).padStart(2,'0');
function select(options){
  return `<label class="select"><select aria-label="${page==='words'?'选择词表':'选择主题'}">${options.map(([key,label])=>`<option value="${html(key)}"${key===filter?' selected':''}>${html(label)}</option>`).join('')}</select>${icon('chevron')}</label>`;
}
function toolbar(){
  const topics=topicList(page).map(v=>[v,v]);
  const fullArticle=page==='writing'&&mode===3;
  const idx=fullArticle?topicList(page).indexOf(filter)+1:deck.indexOf(row)+1;
  const tabs=page==='writing'?['开头立论','主体论证','结尾收束','整篇回看']:page==='translation'?['中英对照','搭配回忆','整句回忆','批改记录']:[];
  const words=page==='words';
  const available=tabs.map((t,i)=>{
    if(page==='writing'&&i<3&&!lists.writing.some(x=>x.topic===filter&&x.paragraph===i+1))return '';
    if(page==='translation'&&i===3&&!row?.note&&!row?.revisions?.length)return '';
    return `<button data-do="tab:${i}" class="${i===mode?'on':''}" aria-pressed="${i===mode}">${t}</button>`;
  }).join('');
  const controls=words? select([['','全部单词'],['待学词表','待学词表'],['不熟词表','不熟词表'],['例句精读','例句精读'],...topics])+
    `<label class="meaning-pref"><input id="default-meaning" type="checkbox" ${studio.preferences.showMeaning?'checked':''}>默认显示释义</label>`+
    button('shuffle',icon('shuffle')+(shuffled?'顺序练习':'乱序练习'),'push shuffle',shuffled?'顺序练习':'乱序练习'):
    `<div class="tabs">${page==='exam'?`<span class="on">${row?.imported?'导入记录':'原创模拟'}</span>`+button('paper','打开本机真题 '+icon('up')):''}${available}</div><div class="push">${select(topics)}</div>`;
  return `<section class="bar"><h1>${titles[page]}</h1>${controls}
    <span class="count">${num(idx)} / ${num(fullArticle?topics.length:deck.length)}</span>
    ${row?button('star',icon('star'),'favorite '+(state.stars.includes(row.key)?'saved':''),state.stars.includes(row.key)?'取消收藏':'收藏当前内容'):''}
    </section>${words&&deck.length?`<div class="scrub"><input id="word-position" aria-label="跳到第几个单词" type="range" min="1" max="${deck.length}" step="1" value="${idx}" aria-valuetext="第 ${idx} 个，共 ${deck.length} 个" style="--at:${deck.length>1?(idx-1)*100/(deck.length-1):100}%" ${deck.length===1?'disabled':''}><output for="word-position"></output></div>`:''}`;
}
// Each position is relative to the paper feather in its own illustration.
const positions = {
  flight:[[41.6,13.7,13,35],[36.8,27.1,8,42],[33.5,40.4,2,47],[31.5,53.8,-3,46],[29.5,68.9,-9,43]],
  dive:[[61,17,-20,49],[58,33,-13,49],[54,48.5,-9,50],[49,64,-7,48]],
  pencil:[[66,11.9,-23,34],[68.5,21,-16,34],[70,30,-7,36],[70,40,0,36],[67,49.5,13,34]]
};
function wing(art, pairs, caption='', hidden=false){
  const slots=positions[art];
  const feathers=slots.map(([x,y,angle,w],i)=>{
    if(!pairs[i])return '';
    const [en,cn,key]=pairs[i], concealed=hidden&&!openWords.has(i);
    const label=`<em lang="en" data-fit>${concealed?'······':html(en)}</em><span data-fit>${html(cn)}</span>`;
    const action=key&&!concealed?'jump:'+key:'phrase:'+i;
    const hint=concealed?'展开第 '+(i+1)+' 组搭配，'+cn:en+' · '+cn;
    return `<button class="feather${concealed?' hidden-pair':''}" style="left:${x}%;top:${y}%;width:${w}%;--turn:${angle}deg" data-do="${html(action)}" data-pair="${html(hint)}" title="${html(hint)}" aria-label="${html(hint)}">${label}</button>`;
  }).join('');
  return `<aside class="art ${art}" aria-label="${html(caption||'重点搭配')}"><img src="assets/${art}.png" alt="" draggable="false">${feathers}
    ${caption&&pairs.length?`<div class="annotation">${html(caption)}<svg viewBox="0 0 100 58" aria-hidden="true"><path d="M2 4Q23 49 96 47M84 32L96 47L75 54"/></svg></div>`:''}</aside>`;
}
function previousWords(){
  return state.history.map(k=>byKey.get(k)).filter(w=>w?.page==='words'&&w!==row)
    .slice(0,5).map(w=>[w.word,w.zh,w.key]);
}
function home(){
  const entries=[['listening','听力'],['vocabulary','词汇'],['writing','写作'],['translation','翻译'],['reading','阅读']];
  const shortcuts=['listening','words','writing','translation','reading'];
  const links=entries.map(([word,zh],i)=>[word,zh,state.pos[shortcuts[i]]||lists[shortcuts[i]][0].key]);
  return `<div class="scene cover">
    <section class="intro">
      <h1>大学英语六级 · 复盘手册</h1>
      <div class="giant">CET-6${line}</div>
      ${studio.home()}
    </section>
    ${wing('flight',links)}
  </div>`;
}
const prev = (text='上一句')=>button('prev',icon('left')+text);
const next = (text='下一句')=>button('next',text+icon('right'));
function emphasized(str,part){
  const source=str.toLowerCase(), n=source.indexOf(part.toLowerCase());
  if(!part||n<0)return html(str);
  return html(str.slice(0,n))+'<strong>'+html(str.slice(n,n+part.length))+'</strong>'+html(str.slice(n+part.length));
}
// Mark the point actually shown. Its source can be a previous revision.
function modulePoint(){
  if(!row || !(page==='translation'&&mode===1 || page==='writing'&&mode!==3))return null;
  return row.points?.[pointIndex] || (row.focus?{id:row.key,text:row.focus,en:row.en}:null);
}
function activeSentence(){
  const point=modulePoint();
  if(!point)return row;
  const old=point.en!==row.en && row.revisions?.findLast(item=>item.data.en===point.en);
  return {...(old?old.data:row),en:point.en,focus:point.text};
}
function pointPicker(){
  const count=row.points?.length||0;
  if(!count||count===1&&row.focus)return '';
  const current=modulePoint();
  const label=current?'复盘点 '+(pointIndex+1)+' / '+count+(current.en===row.en?'':' · 早期版本'):'当前版本';
  const nextIndex=pointIndex+1<count?pointIndex+1:row.focus?0:-1;
  return `<div class="point-picker">
    <span>${label}</span>
    ${button('point:'+nextIndex,(nextIndex<0?'回到当前版本':'换一处')+' '+icon('right'))}
  </div>`;
}
function moduleNotes(data){
  if(!reveal)return '';
  const tags=[data.date,data.tags].filter(Boolean).map(html).join('　·　');
  const note=(data.note||'').split(/(?=【[^】]+】)/g).map(t=>`<p class="note">${html(t)}</p>`).join('');
  return (tags?`<p class="lesson-tags">${tags}</p>`:'')+
    (note?`<div class="lesson-note">${note}</div>`:'')+studio.history(row);
}
function uniquePairs(pairs){
  const seen=new Set();
  return pairs.filter(([a])=>{
    const key=a.toLowerCase().trim();
    if(seen.has(key))return false;
    seen.add(key);
    return true;
  });
}
function lessonPairs(data){
  const pairs=[...(data.phrases||[])];
  const group=data.note?.match(/【拓展词卡】\s*([^【]+)/)?.[1].trim();
  if(group)for(const w of lists.words){
    if(w!==row&&w.imported&&w.group===group)pairs.push([w.word,w.zh,w.key]);
  }
  return uniquePairs(pairs);
}
// Include the feather text in focus mode too, where illustrations are hidden.
function phraseList(pairs){
  if(!reveal||!pairs.length)return '';
  return `<details class="phrase-list"><summary>相关表达 · ${pairs.length}</summary>
    ${pairs.map(([en,cn,key])=>{
      const label=`<i lang="en">${html(en)}</i> ${html(cn)}`;
      return key?button('jump:'+key,label):`<p>${label}</p>`;
    }).join('')}</details>`;
}
function recallActions(show,hide,unit='句'){
  const back='上一'+unit, forward='下一'+unit;
  return `<div class="actions compare-actions">
    ${button('prev',icon('left')+'<span>'+back+'</span>','turn-page',back)}
    ${button('reveal',reveal?hide:show,reveal?'':'pill blue')}
    ${reveal?button('memory:no','没想起','pill')+button('memory:yes','想起了',primary):''}
    ${button('next','<span>'+forward+'</span>'+icon('right'),'turn-page',forward)}
  </div>`;
}
function flash(){
  const {word,en,zh,cn,phonetic,pos}=row;
  const marked=state.hard.includes(row.key)?'标记 · 不熟':state.known.includes(row.key)?'标记 · 会了':'';
  const pairs=lessonPairs(row);
  const recent=uniquePairs([...pairs,...previousWords()]);
  return `<div class="scene flash">
    <section class="copy">
      <button data-do="reveal" class="word" title="点击切换释义（空格）"><span lang="en" data-fit>${html(word)}</span>${line}</button>
      <div class="pronounce">${html(phonetic)} ${button('speak',icon('audio'),'speak','朗读单词')}<span>${html(marked||row.topic)}</span></div>
      <div class="definition">${reveal?`<p class="meaning">${pos?`<i>${html(pos)}</i>`:''}${html(zh)}</p>
        ${en?`<p class="example" lang="en">${emphasized(en,word)}</p>`:''}
        ${cn?`<p class="cn">${html(cn)}</p>`:''}${moduleNotes(row)}${phraseList(pairs)}`:
        button('reveal','查看释义','pill')}</div>
      ${reveal?recallActions('查看释义','收起','张'):'<div class="actions">'+prev('上一张')+next('下一张')+'</div>'}
      <div class="word-flags"><span>手动标记</span>${button('hard','不熟')}${button('know','会了 '+icon('check'))}</div>
    </section>
    ${wing('flight',recent,pairs.length?'相关表达':'最近看过')}
  </div>`;
}
function cloze(data){
  const {en,focus}=data;
  // Use a unique, whole phrase for older examples without a named point.
  const target=focus||(data.phrases||[]).map(([a])=>a)
    .filter(a=>window.studyFocusIndex(en,a)>=0).sort((a,b)=>b.length-a.length)[0];
  const at=window.studyFocusIndex(en,target);
  if(at<0)return reveal?html(en):'';
  const hidden=button('reveal','回忆一下','gap','揭晓遮住的表达');
  const answer='<strong>'+html(en.slice(at,at+target.length))+'</strong>';
  return html(en.slice(0,at))+(reveal?answer:hidden)+html(en.slice(at+target.length));
}
function translation(){
  const data=activeSentence(), {zh,en}=data, pairs=lessonPairs(data);
  const shown=mode===1?cloze(data):reveal?emphasized(en,data.focus||pairs[0]?.[0]||''):'';
  return `<div class="scene sentences">
    <section class="copy">
      <h2>原文</h2><p class="source ${zh.length>26?'small':''}">${html(zh)}</p>
      <div class="red-arrow">↓</div>
      <h2>${reveal?(mode===3?'批改对照':'参考译文'):shown?'回忆这处搭配':'在心里译一遍'}</h2>
      ${mode===1?pointPicker():''}
      ${shown?`<p class="english ${en.length>92||mode>1?'short':''}" lang="en">${shown}</p>`:''}
      ${moduleNotes(data)}${phraseList(pairs)}
      ${recallActions('查看译文','隐藏译文')}
    </section>
    ${wing('dive',pairs,'本句搭配',!reveal)}
  </div>`;
}
function writing(){
  const all=mode===3, learned=state.learnt.includes(row.key);
  const data=activeSentence();
  const others=lists.writing.filter(r=>r!==row&&r.topic===filter);
  const pairs=uniquePairs([...lessonPairs(data),...others.flatMap(r=>r.phrases||[])]);
  const article=[1,2,3].map(part=>deck.filter(r=>r.paragraph===part)
    .map(r=>html(reveal?r.en:r.zh)).join(reveal?' ':'')).filter(Boolean).map(s=>`<p>${s}</p>`).join('');
  const title=all?filter:['开头立论','主体论证','结尾收束'][mode];
  const lineText=data.focus?cloze(data):reveal?emphasized(data.en,pairs[0]?.[0]||''):'';
  return `<div class="scene writing">
    <section class="copy">
      <h2 class="writing-head">${html(title)} <i>Writing</i></h2>
      ${all?`<div class="article">${article}</div>`:`<p class="source small">${html(data.zh)}</p>
        ${pointPicker()}
        ${lineText?`<p class="english ${data.en.length>95?'short':''}" lang="en">${lineText}</p>`:''}
        ${moduleNotes(data)}
        ${reveal?button('learn',learned?'已背 '+icon('check'):'标记已背','learn-mark'):''}`}
      ${phraseList(pairs)}
      ${all?`<div class="actions">${button('reveal',reveal?'隐藏英文':'查看英文','pill')}${button('topicNext','下一篇 '+icon('right'),primary)}</div>`:
         recallActions('查看英文','隐藏英文')}
    </section>
    ${wing('pencil',pairs,'本篇搭配',!reveal)}
  </div>`;
}
function drill(){
  const {choices,en,question}=row;
  const pairs=lessonPairs(row);
  const listen=page==='listening';
  return `<div class="scene drill">
    <section class="copy">
      ${listen?`<div class="mini">${button('speak',icon('play')+'播放听力',primary+' speak')}${button('transcript',transcript?'收起原文':'显示原文')}</div>`:''}
      ${!listen||transcript?`<p class="passage" lang="en">${html(en)}</p>`:''}
      <h2 lang="en">${html(question)}</h2>
      <details class="old-options"><summary>回看原题选项</summary>
        <ol type="A" lang="en">${choices.map(t=>`<li>${html(t)}</li>`).join('')}</ol>
      </details>
      ${reveal?`<p class="reference"><strong>参考答案　${'ABCD'[row.answer]}</strong> <span lang="en">${html(choices[row.answer])}</span></p>`:''}
      ${moduleNotes(row)}${phraseList(pairs)}
      ${recallActions('查看解析','收起解析','题')}
    </section>
    ${wing('dive',pairs,listen?'听力搭配':'文中搭配',!reveal)}
  </div>`;
}
function fit(){
  for(const el of document.querySelectorAll('[data-fit]')){
    el.style.fontSize='';
    const width=el.clientWidth;
    if(!width)continue;
    const size=parseFloat(getComputedStyle(el).fontSize);
    if(el.scrollWidth>width+1)el.style.fontSize=size*(width-2)/el.scrollWidth+'px';
  }
}
function render(){
  studio.layout(page);
  if(studio.renderPage(page))return;
  document.title=(titles[page]||'CET-6')+' · 六级自习室';
  footer();
  const make={words:flash,translation,writing};
  app.innerHTML=page==='home'?home():toolbar()+(row?(make[page]||drill)():`<div class="empty"><h2>${filter==='不熟词表'?'还没有标记为不熟的词':'这组已经学完了'}</h2>${button('all','返回全部单词',primary)}</div>`);
  if(speech)updateSpeechButton();
  fit();document.fonts.ready.then(fit);
}
// Keep open comparisons and keyboard focus when only the current card changes.
function refreshModule(){
  const active=document.activeElement;
  const command=app.contains(active)&&active.matches(':focus-visible')?active.dataset.do:'';
  const opened=[...app.querySelectorAll('.copy details[open]')].map(d=>d.className);
  render();
  for(const details of app.querySelectorAll('.copy details')){
    if(opened.includes(details.className))details.open=true;
  }
  if(command){
    const target=[...app.querySelectorAll('[data-do]')].find(b=>b.dataset.do===command);
    target?.focus({preventScroll:true});
  }
}
function results(){
  const box=$('#results');
  const content=resultRows.slice(0,limit).map(it=>button('jump:'+it.key,
    `<span>${labels[it.page]} · ${html(it.topic)}</span><b>${html(it.word?it.word+'　'+it.zh:it.title)}</b>${icon('up')}`,'entry')).join('');
  const message={stars:'点练习页右上角的书签，就能把这一条收藏到这里。',history:'还没有学习记录。',search:'没有找到匹配的词句。'}[popup];
  box.innerHTML=content?content+(limit<resultRows.length?button('more','加载更多','pill'):''):`<p>${message}</p>`;
}
function search(query){
  const q=query.trim().toLowerCase();
  const matches=r=>[r.topic,r.en,r.zh,r.cn,r.word,r.question,r.focus,r.note,r.tags,r.date,
    ...(r.choices||[]),...(r.phrases||[]).flat()].join(' ').toLowerCase().includes(q);
  resultRows=[...byKey.values()].filter(r=>!q||matches(r)||r.revisions?.some(item=>matches(item.data)));
  if(q)resultRows.sort((a,b)=>Number(b.word?.toLowerCase()===q)-Number(a.word?.toLowerCase()===q));
  limit=40;results();
}
function openPanel(type){
  popup=type; limit=40;
  pendingImport=null;
  const title={plan:'复习计划',import:'导入笔记',manage:'我的导入',remove:'移除导入内容',paper:'打开本机真题',stars:'我的收藏',library:'资料库',search:'搜索',history:'最近学习',erase:'清除本机记录'}[type];
  let body='';
  if(type==='plan')body=studio.settings();
  else if(type==='import'||type==='manage'||type==='remove'){
    body=importBody(type);
  }else if(type==='paper'){
    body='<p>可以选择自己已有的真题 PDF，用浏览器在新标签页打开。文件仅在这台设备上使用，网页不会上传或保存它。</p><label class="pill pick">选择 PDF<input type="file" accept="application/pdf,.pdf" aria-label="选择本机 PDF"></label><div id="pdf-link"></div>';
  }else if(type==='library'){
    body=`<div class="library-import">${button('import','导入 Markdown '+icon('up'),primary)}
      ${imported.rows.length||imported.warning?button('manage','我的导入 · '+imported.rows.length):'<a href="examples/import-template.md" download>下载模板 ↓</a>'}</div>`+
      notebook.links()+sections.map(k=>button('jump:'+(state.pos[k]||lists[k][0].key),
      `<b>${titles[k]}</b><span>${lists[k].length} ${k==='words'?'词':lists[k][0].choices?'题':'句'}</span>${icon('up')}`,'entry shelf')).join('')+
      '<p>点羽毛回看词句。用 ← → 切换，按 / 搜索，按 F 进入专注模式。</p>';
  }else if(type==='erase'){
    body=`<p>清除这个浏览器中的复习计划、清单、复盘记录和手动标记？已导入的材料会保留。若已连接资料夹，清除操作也会同步。清除后无法恢复。</p><div class="mini">${button('history','取消','pill')}${button('confirm','确认清除',primary)}</div>`;
  }else{
    body=(type==='search'?'<input aria-label="搜索内容" autocomplete="off" type="search" placeholder="搜单词、中文、主题或搭配" spellcheck="false">':'')+
      (type==='history'?`<div class="privacy"><p>${volatile?'本次进度暂时无法保存在浏览器里。':'保留最近看过的 40 条。复盘结果可在「复盘记录」里查看。'}</p>${button('erase','清除记录')}</div>`:'')+
      '<div id="results"></div>';
  }
  panel.innerHTML=`<div class="panel-head"><h2 id="panel-title">${title}</h2>${button('close',icon('close'),'','关闭')}</div>${body}`;
  if(!panel.open)panel.showModal();
  panel.scrollTop=0;
  if(type==='import'){notebook.resetPreview();bindImportPanel()}
  if(type==='search'){const field=$('#panel input');field.focus();field.oninput=()=>search(field.value);search('')}
  if(type==='stars'||type==='history'){resultRows=state[type].map(k=>byKey.get(k));results()}
}
let pdf;
function dropPDF(){
  if(pdf){URL.revokeObjectURL(pdf);pdf=null}
}
panel.addEventListener('close',dropPDF);
panel.addEventListener('change',async e=>{
  const file=e.target.files?.[0];
  if(!file||popup!=='paper')return;
  const output=$('#pdf-link');
  dropPDF();output.textContent='';
  if(!((await file.slice(0,5).text())==='%PDF-')){
    output.textContent='请选择有效的 PDF 文档。';return;
  }
  if(!panel.open||e.target.files[0]!==file)return;
  pdf=URL.createObjectURL(new Blob([file],{type:'application/pdf'}));
  const a=document.createElement('a');
  a.href=pdf;a.rel='noopener noreferrer';a.target='_blank';a.className=primary;
  a.textContent='在新标签页打开试卷 ↗';output.append(a);
});
function stopSpeech(){
  if(speech){
    speech=null;
    window.speechSynthesis.cancel();
    updateSpeechButton();
  }
}
function updateSpeechButton(){
  const b=$('.speak');if(!b)return;
  const listening=page==='listening'||page==='recall';
  b.innerHTML=icon(speech?'stop':listening?'play':'audio')+(listening?speech?'停止播放':'播放听力':'');
  b.setAttribute('aria-label',speech?'停止播放':listening?'播放听力':'朗读单词');
}
window.speechSynthesis?.getVoices();
async function speak(lesson=row){
  if(speech){stopSpeech();return}
  if(!lesson)return;
  const synth=window.speechSynthesis, trigger=$('.speak');
  if(synth&&!synth.getVoices().length)await new Promise(resolve=>{synth.addEventListener('voiceschanged',resolve,{once:true});setTimeout(resolve,800)});
  if(!trigger?.isConnected||speech)return;
  const voice=synth?.getVoices().filter(v=>v.localService&&/^en[-_]/i.test(v.lang)).sort((a,b)=>Number(b.lang==='en-US')-Number(a.lang==='en-US'))[0];
  if(!voice){
    if(page==='listening'){transcript=true;render()}
    if(page==='recall'&&$('.recall-text'))$('.recall-text').open=true;
    toast('未找到本机英文语音，请在系统中安装英语语音。');return;
  }
  const utterance=new SpeechSynthesisUtterance(lesson.word||lesson.en);
  utterance.voice=voice;utterance.lang=voice.lang;utterance.rate=page==='words'?.81:.94;
  speech=utterance;updateSpeechButton();
  utterance.onend=utterance.onerror=e=>{
    if(speech!==utterance)return;
    speech=null;updateSpeechButton();
    if(e.error)toast('本机语音暂时无法播放');
  };
  synth.speak(utterance);
}
function action(name){
  const [cmd,arg]=name.split(':');
  if(studio.action(cmd,arg))return;
  if(['import','manage','remove','library','history','stars','search','erase','paper'].includes(cmd)){openPanel(cmd);return}
  switch(cmd){
    case 'close':panel.close();break;
    case 'forget':
      removal=arg==='all'?{all:true,ids:imported.rows.map(x=>x.id)}:importGroups[Number(arg)];
      if(removal)openPanel('remove');
      break;
    case 'paste':{
      clearPreview();
      const box=$('#paste-md');
      box.hidden=!box.hidden;
      $('#panel [data-do="paste"]').textContent=box.hidden?'直接粘贴':'收起输入';
      if(!box.hidden)box.querySelector('textarea').focus();
      break;
    }
    case 'scan':previewImport($('#paste-md textarea').value);break;
    case 'copyPrompt':{
      const text=$('#capture-prompt'), status=$('#copy-status');
      text.focus();text.select();
      Promise.resolve().then(()=>navigator.clipboard.writeText(text.value)).then(()=>{
        status.textContent='已复制，粘贴到刚才批改的对话即可。';
      }).catch(()=>{status.textContent='请手动复制已选中的文字。'});
      break;
    }
    case 'cancelImport':openPanel('library');break;
    case 'morePreview':previewMore();break;
    case 'importSave':saveImport();break;
    case 'deleteImports':deleteImports();break;
    case 'more':limit+=40;results();break;
    case 'confirm':
      if(!notebook.canSave){toast('请先处理本机存储警告');break}
      state=emptyState();studio.reset();
      try{localStorage.removeItem(storage)}catch{volatile=true}
      history.replaceState(null,'','#home');start('home');toast('学习记录已清除');break;
    case 'navigate':panel.close();location.hash=arg;break;
    case 'jump':jump(arg);break;
    case 'all':chooseFilter('');break;
    case 'tab':
      mode=Number(arg);
      if(page==='translation')showRow(row);else chooseFilter(filter);
      break;
    case 'star':star();break;
    case 'prev':step(-1);break;
    case 'next':step(1);break;
    case 'hard':markWord(true);break;
    case 'know':markWord(false);break;
    case 'shuffle':shuffled=!shuffled;chooseFilter(filter);break;
    case 'reveal':reveal=!reveal;openWords.clear();refreshModule();break;
    case 'speak':speak();break;
    case 'transcript':transcript=!transcript;refreshModule();break;
    case 'point':{
      if(!row?.points?.[Number(arg)]&&!(arg==='-1'&&row?.points?.length&&!row.focus))break;
      pointIndex=Number(arg);openWords.clear();reveal=false;
      studio.arrive(row);render();break;
    }
    case 'topicNext':{
      const topics=topicList(page);
      chooseFilter(topics[(topics.indexOf(filter)+1)%topics.length]);break;
    }
    case 'learn':{
      const done=state.learnt.includes(row.key);
      state.learnt=done?state.learnt.filter(k=>k!==row.key):[...state.learnt,row.key];
      studio.mark(row,'learnt',!done);
      save();refreshModule();toast(done?'已取消已背标记':'已标记为背过');break;
    }
    case 'phrase':{
      const i=Number(arg);
      if(!reveal&&!openWords.has(i)){openWords.add(i);refreshModule()}
      else toast($(`[data-do="phrase:${i}"]`).dataset.pair);
      break;
    }
  }
}
document.addEventListener('click',event=>{
  if(event.target===panel){
    const r=panel.getBoundingClientRect(),{clientX:x,clientY:y}=event;
    if(x<r.left||x>r.right||y<r.top||y>r.bottom)panel.close();
  }
  const target=event.target.closest('[data-do]');
  if(target)action(target.dataset.do);
});
app.addEventListener('change',e=>{
  const field=e.target;
  if(field.matches('.bar select'))chooseFilter(field.value);
  if(field.id==='default-meaning'){
    const useKeys=field.matches(':focus-visible');
    reveal=field.checked;
    studio.remember({showMeaning:reveal});
    render();
    if(useKeys)$('#default-meaning').focus({preventScroll:true});
  }
  if(field.id==='word-position'){
    const useKeys=field.matches(':focus-visible');
    const target=deck[field.valueAsNumber-1];
    if(target&&target!==row)showRow(target);
    if(useKeys)$('#word-position')?.focus({preventScroll:true});
    $('.scrub')?.classList.remove('seeking');
  }
});
app.addEventListener('input',e=>{
  const field=e.target;
  if(field.id==='word-position'){
    const i=field.valueAsNumber, pct=(i-1)*100/Math.max(1,deck.length-1);
    field.style.setProperty('--at',pct+'%');
    field.setAttribute('aria-valuetext',`第 ${i} 个，共 ${deck.length} 个`);
    $('.bar .count').textContent=num(i)+' / '+num(deck.length);
    const preview=$('.scrub output');
    preview.style.setProperty('--loc',pct+'%');
    preview.textContent=i+' · '+deck[i-1].word;
    $('.scrub').classList.add('seeking');
  }
});
app.addEventListener('pointerup',()=>$('.scrub')?.classList.remove('seeking'));
app.addEventListener('pointercancel',()=>{if(page==='words')render()});
document.addEventListener('keydown',e=>{
  if(page==='game'||panel.open||e.defaultPrevented||e.isComposing||e.metaKey||e.altKey||e.ctrlKey||e.shiftKey)return;
  const key=e.key.toLowerCase();
  if(key!=='escape'&&e.target.closest('textarea, input, select, [contenteditable]'))return;
  if(studio.keydown(key,e))return;
  if(key==='/'){e.preventDefault();if(!e.repeat)openPanel('search');return}
  if(page==='home'&&key==='enter'&&!e.target.closest('button,a')){
    e.preventDefault();if(!e.repeat)action(studio.homeAction().cmd);return;
  }
  if(!row)return;
  if(key==='arrowright'||key==='arrowleft'){
    e.preventDefault();step(key==='arrowright'?1:-1);return;
  }
  let command;
  if(key===' '&&!e.target.closest('button,a,summary')){
    if(['words','translation','writing','reading','exam'].includes(page))command='reveal';
    if(page==='listening')command='speak';
  }
  if(page==='words'&&key==='m')command='hard';
  if(page==='words'&&key==='k')command='know';
  if(page==='translation'&&key==='m')command='star';
  if(page==='writing'&&mode!==3&&key==='k')command='learn';
  if(page==='listening'&&key==='r')command='reveal';
  if(command){e.preventDefault();if(!e.repeat)action(command)}
});
window.addEventListener('hashchange',()=>{start(pageKey());window.scrollTo(0,0)});
window.addEventListener('resize',fit);
window.addEventListener('pagehide',stopSpeech);
// Import preview lives only for the lifetime of the dialog.
let pendingImport = null, importGroups = [], removal = null;
function groupsFor(items){
  const groups = new Map();
  for(const {page, data, id} of items){
    const name = data.group || data.topic;
    const key = JSON.stringify([page,name]);
    if (!groups.has(key)) groups.set(key,{page,name,ids:[]});
    groups.get(key).ids.push(id);
  }
  return [...groups.values()];
}
function importBody(type){
  if(type==='manage'){
    importGroups=groupsFor(imported.rows);
    const groups=importGroups.map((g,i)=>`<div class="import-group">
      ${button('jump:'+g.ids[0],`<span>${labels[g.page]}</span><b>${html(g.name)}</b><small>${g.ids.length} 条</small>`+icon('up'),'entry')}
      ${button('forget:'+i,'移除','forget','移除「'+g.name+'」')}</div>`).join('');
    return `<div class="import-footer">${button('openDesk','回到复盘台 '+icon('up'),primary)}${button('plan','复习计划')}</div>
      <p id="import-summary">${html(imported.warning)||'选择分组回看原文。可从资料库备份笔记。'}</p>${groups}
      <div class="import-footer">${button('import','导入 Markdown',primary)}
      ${button('forget:all','清除全部导入','forget')}</div>`;
  }
  if(type==='remove'){
    return `<p>确定移除${removal.all?'全部导入资料':'「'+html(removal.name)+'」'}和对应的学习记录吗？内置资料和原始文件都会保留。</p>
      <div class="import-footer">${button('manage','取消','pill')}${button('deleteImports','确认移除',primary)}</div><p id="import-message" role="alert"></p>`;
  }
  return `<div class="md-import">
    <p>收录词句、原译和批改。确认前不会改变已有笔记。</p>
    <label class="drop-area">
      <input type="file" accept=".md,.markdown" aria-label="选择 Markdown 文件">
      <strong>选择文件 ${icon('up')}</strong><span>也可以把 .md 文件拖到这里</span>
    </label>
    <div class="import-footer"><a href="examples/import-template.md" download>下载六模块模板 ↓</a>
      ${button('paste','直接粘贴')}</div>
    <div id="paste-md" hidden><textarea aria-label="Markdown 文本" spellcheck="false" autocomplete="off" placeholder="- resilience：韧性&#10;- nuance：细微差别"></textarea>
      ${button('scan','预览内容','pill')}</div>
    <details class="capture-help"><summary>让 AI 把今天的批改整理成笔记</summary>
      <p>在可以访问项目的助手中用 <b>$cet6-capture</b>，也可以把下面这段话发到原批改对话。</p>
      <textarea readonly id="capture-prompt" aria-label="整理批改的提示词">请读完我指定的整段聊天或附件，按题区分我的历次作答、AI 讲评和定稿。先集中追问材料中缺失的关键原因，例如我当时为什么这样写，未知可留空。不要臆测经历或保存无关聊天。预告新增、补充、重复和待确认项，再给我六级自习室可直接导入的 UTF-8 Markdown。用 ## 翻译 或 ## 写作 加标准表格，列为 编号 | 主题 | 中文 | 英文 | 搭配 | 提示 | 复盘点 | 日期 | 标签。已有编号沿用，新题可空。各版分行，写作加段落。英文填定稿，提示保留【原译】【亮点】【改进】【个人思考】【AI 推测】【补充】，没有的省略。复盘点从定稿原样摘取唯一出现的完整词或短语，多处用中文分号隔开。搭配最多四组，写成 英文=中文；英文=中文。其余放 ## 单词 的 单词 | 释义 | 分组 表，每句总共最多 10 条短语，不凑数。每张表保留分隔行，不要个人信息、外链、HTML 或代码围栏。</textarea>
      ${button('copyPrompt','复制整理提示','pill')}<p id="copy-status" role="status"></p>
    </details>
    <div id="preview-md" aria-live="polite"></div>
    <p id="import-message" role="alert"></p>
  </div>`;
}
function bindImportPanel(){
  const zone=$('#panel .drop-area'), input=zone.querySelector('input');
  input.onchange=()=>readMarkdown(input.files);
  zone.ondragover=e=>{e.preventDefault();zone.classList.add('drag')};
  zone.ondragleave=()=>zone.classList.remove('drag');
  zone.ondrop=e=>{
    e.preventDefault();
    zone.classList.remove('drag');
    readMarkdown(e.dataTransfer.files);
  };
  $('#paste-md textarea').oninput=clearPreview;
}
function clearPreview(){
  notebook.resetPreview();
  pendingImport=null;
  $('.drop-area').reading=null;
  $('#preview-md').replaceChildren();
  $('#import-message').textContent='';
}
async function readMarkdown(files){
  if(!files.length)return;
  const zone=$('.drop-area'), message=$('#import-message');
  clearPreview();
  const file=files[0];
  if(files.length!==1||!/\.(md|markdown)$/i.test(file.name)){
    message.textContent='请一次选取一个 .md 或 .markdown 文件。';return;
  }
  if(file.size>2*1024*1024){message.textContent='文件超过 2 MB，请拆成小文件再试。';return}
  const marker={};
  zone.reading=marker;
  try{
    const source=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    if(zone.isConnected&&zone.reading===marker&&panel.open){
      $('#paste-md').hidden=true;
      $('#paste-md textarea').value='';
      $('#panel [data-do="paste"]').textContent='直接粘贴';
      previewImport(source);
    }
  }catch{
    message.textContent='无法读取，请检查文件是否为 UTF-8 编码的 Markdown 文本。';
  }finally{
    zone.querySelector('input').value='';
  }
}
function previewImport(source){
  clearPreview();
  const result=imported.preview(source);
  const {items,errors,skipped}=result;
  const merged=items.filter(v=>v.mergeId);
  result.exclude=new Set();
  const totals=groupsFor(items).map(g=>`<span>${labels[g.page]} · ${html(g.name)}　${g.ids.length}</span>`).join('');
  const issues=errors.slice(0,8).map(e=>`<li>第 ${e.line} 行　${html(e.message)}</li>`).join('');
  const note=[skipped?`重复 ${skipped} 条`:'',errors.length?`格式有误 ${errors.length} 条`:''].filter(Boolean).join('，');
  pendingImport=result;
  $('#preview-md').innerHTML=`<h3>预览 · 可导入 ${items.length} 条</h3>
    ${items.length?'<p>新增 '+(items.length-merged.length)+' 条 · 追加 '+merged.length+' 条 · 新复盘点 '+items.reduce((sum,v)=>sum+(v.addedFocuses||0),0)+' 处</p>':''}
    ${merged.length?'<p>同题更新会保留旧版本和排期。请核对下面的合并项。</p>'+merged.map((v,i)=>'<label class="paper-choice"><input type="checkbox" checked data-merge="'+i+'"><span>'+html(v.data.word||v.data.zh||v.data.question)+'<small>追加到「'+html(byKey.get(v.mergeId)?.title)+'」 · '+html(v.mergeId)+'</small></span></label>').join(''):''}
    ${note?`<p>将跳过${note}。</p>`:''}
    ${issues?`<ul>${issues}</ul>`:''}
    ${items.length?`<div class="tally">${totals}</div>
      <details><summary>逐条核对</summary><ol id="md-rows"></ol></details>
      ${studio.importOptions()}
      <div class="import-footer">${button('cancelImport','取消','pill')}${button('importSave','确认导入 '+icon('check'),primary)}</div>`
    :`<p>${skipped&&!errors.length?'这些资料已经导入过了。':'请对照模板检查表头。单词也可以写成「- nuance：细微差别」。'}</p>`}`;
  if(items.length){
    for(const box of document.querySelectorAll('[data-merge]'))box.onchange=()=>{
      const entry=merged[box.dataset.merge];
      result.exclude[box.checked?'delete':'add'](entry);
      $('#preview-md [data-do=importSave]').disabled=result.exclude.size===items.length;
      $('#preview-md h3').textContent='预览 · 可导入 '+(items.length-result.exclude.size)+' 条';
    };
    const details=$('#preview-md details');
    details.ontoggle=()=>{
      if(details.open&&!details.querySelector('li'))previewMore();
    };
  }
  $('#preview-md').scrollIntoView({block:'end'});
}
function previewMore(){
  const list=$('#md-rows'), {items}=pendingImport;
  const start=list.childElementCount;
  $('#preview-md [data-do="morePreview"]')?.remove();
  for(const {page,data,revisions,mergeId} of items.slice(start,start+30)){
    const li=document.createElement('li');
    li.textContent=[mergeId?'同题追加':'新增',labels[page],data.date,data.tags,data.word,data.zh,data.en,data.focus&&'复盘点「'+(data.focuses||[data.focus]).join('、')+'」',data.cn,data.question,...(data.choices||[]),data.note,...(revisions||[]).flatMap(v=>[v.data.en,v.data.note])].filter(Boolean).join(' · ');
    list.append(li);
  }
  if(list.childElementCount<items.length)list.insertAdjacentHTML('afterend',button('morePreview','继续查看','pill'));
}
function saveImport(){
  if(!notebook.canSave){$('#import-message').textContent='请先解决本机存储警告，再保存导入资料。';return}
  if(!pendingImport?.items.length)return;
  let added;
  const when=$('#first-review').value;
  const date=window.studySchedule.today();
  const approved=pendingImport.items.filter(v=>!pendingImport.exclude.has(v));
  if(!approved.length)return;
  const previous=new Set(approved.flatMap(v=>v.mergeId?window.studyVault.targets(byKey.get(v.mergeId)).map(t=>t.key):[]));
  try{added=imported.add(approved,date)}
  catch(e){$('#import-message').textContent=e.message;return}
  indexImports(added);
  const fresh=added.flatMap(x=>window.studyVault.targets(byKey.get(x.id))).map(t=>t.key).filter(k=>!previous.has(k));
  const summary=fresh.length?studio.enroll(fresh,when,date):'已保留历史版本，原有排期未变。';
  notebook.changed();
  notebook.received(!pendingImport.exclude.size);
  const n=added.length;
  pendingImport=null;
  render();
  openPanel('manage');
  $('#panel-title').textContent=`已导入 ${n} 条`;
  $('#import-summary').textContent=summary;
}
function deleteImports(){
  if(!removal||!notebook.canSave)return;
  const ids=new Set(removal.ids);
  try{imported.remove(ids)}
  catch(e){$('#import-message').textContent=e.message;return}
  const pointIds=new Set([...ids].flatMap(id=>window.studyVault.targets(byKey.get(id)).map(r=>r.key)));
  for(const id of ids)byKey.delete(id);
  for(const k of pointIds)byPoint.delete(k);
  studio.remove(pointIds);
  notebook.purge(ids);
  for(const p of sections){
    const keep=lists[p].filter(x=>!ids.has(x.key));
    lists[p].length=0;
    for(const lesson of keep)lists[p].push(lesson);
    if(ids.has(state.pos[p]))delete state.pos[p];
  }
  for(const k of ['history','stars','known','hard','learnt'])state[k]=state[k].filter(id=>!ids.has(id));
  save();
  resultRows=[];importGroups=[];removal=null;
  const current=row?.key;
  if(current&&!byKey.has(current)){
    history.replaceState(null,'','#home');
    start('home');
  }else{
    deck=deck.filter(x=>byKey.has(x.key));
    render();
  }
  openPanel(imported.rows.length?'manage':'library');
}
panel.addEventListener('close',()=>{
  if(panel.open)return;
  pendingImport=null;removal=null;importGroups=[];resultRows=[];
  panel.replaceChildren();
});
studio.init();
notebook.init();
start(pageKey());

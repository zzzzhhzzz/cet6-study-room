'use strict';

// Personal material and review dates are independent of the bundled exercise lists.
const studio = (() => {
  const S=window.studySchedule;
  const storeKey='cet6-study-room.review.v1';
  const preferences={showMeaning:false,focus:false,pace:'normal',wordFilter:'',shuffled:false,translationMode:1,paused:false};
  const cadence={normal:'标准',fast:'密集',slow:'宽松'};
  let cards=Object.create(null), saved=null, warning='', dayIndex=0, pastDays=7, groups=[], session=null;
  let viewDate='', scheduleLimit=40;
  function init(){
    try{
      saved=localStorage.getItem(storeKey);
      const data=JSON.parse(saved||'{}');
      cards=S.clean(data?.cards,key=>byPoint.has(key));
      const opts=data?.preferences||{};
      for(const key of ['showMeaning','focus','shuffled','paused'])if(typeof opts[key]==='boolean')preferences[key]=opts[key];
      if(typeof opts.wordFilter==='string')preferences.wordFilter=opts.wordFilter;
      if([0,1,2,3].includes(opts.translationMode))preferences.translationMode=opts.translationMode;
      if(Object.hasOwn(cadence,opts.pace))preferences.pace=opts.pace;
    }catch{warning='无法读取复习计划。新进度仅保留在当前页面。'}
    // Keep a tab left open overnight up to date without interrupting a recall.
    const refreshDay=()=>{
      if(!panel.open&&['home','review'].includes(page)&&viewDate!==S.today()){
        dayIndex=0;render();
      }
    };
    window.addEventListener('focus',refreshDay);
    setInterval(refreshDay,60000);
  }
  function persist(){
    if(warning||!notebook.canSave)return false;
    try{
      const value=JSON.stringify({preferences,cards});
      if(localStorage.getItem(storeKey)!==saved)warning='其他窗口修改了复习计划。请刷新页面后继续。';
      else{localStorage.setItem(storeKey,value);saved=value;notebook.changed();return true}
    }catch{warning='浏览器没有保存复习进度，请检查存储空间或权限。'}
    showWarning();
    return false;
  }
  function showWarning(){
    const note=$('#save-warning');
    note.textContent=warning;
    note.hidden=!warning;
  }
  function remember(obj){
    if(Object.keys(obj).some(k=>preferences[k]!==obj[k])){Object.assign(preferences,obj);persist()}
  }
  function enroll(keys,when,day=S.today()){
    if(preferences.paused||when==='off')return '已按日期收录，不安排定时复习。随时可从复盘台加入计划。';
    for(const key of keys)if(byPoint.has(key)&&!cards[key])cards[key]=S.seed(day,when);
    if(!persist())return '笔记已保存。'+warning;
    dayIndex=0;
    return '已按日期收录，'+(when==='today'?'今天':'明天')+'开始复习。可在复盘台调整节奏。';
  }
  let arrived=0;
  function arrive(){arrived=Date.now()}
  function elapsed(){return arrived?Math.max(0,Math.round((Date.now()-arrived)/1000)):0}
  function mark(r,kind,value){
    notebook.record(r,{type:'mark',source:'manual',mark:kind,value,seconds:elapsed()});
  }
  function wordMark(key,hard){
    mark(byKey.get(key),'hard',hard);
    if(!preferences.paused&&hard&&!cards[key])enroll([key],'tomorrow');
  }
  function remove(ids){
    for(const key of ids)delete cards[key];
    if(preferences.wordFilter.startsWith('导入 · ')&&
       !imported.rows.some(r=>r.page==='words'&&'导入 · '+r.data.group===preferences.wordFilter)){
      preferences.wordFilter='';
    }
    if(session?.items.some(r=>ids.has(r.key)))session=null;
    persist();
  }
  function reset(){
    cards=Object.create(null);session=null;
    Object.assign(preferences,{translationMode:1,wordFilter:'',shuffled:false});
    notebook.clear();
    persist();
  }
  const dateText=day=>day.slice(5,7)+' 月 '+day.slice(8)+' 日';
  const weekday=day=>'日一二三四五六'[new Date(day+'T12:00:00Z').getUTCDay()];
  const asRows=keys=>window.studyVault.separate(Array.from(new Set(keys),key=>byPoint.get(key)).filter(Boolean));
  const expand=keys=>keys.flatMap(key=>byKey.has(key)?window.studyVault.targets(byKey.get(key)).map(r=>r.key):[]);
  function planned(){
    return Object.keys(cards).sort((a,b)=>cards[a].due.localeCompare(cards[b].due));
  }
  function due(day=S.today()){
    return preferences.paused?[]:asRows(planned().filter(k=>cards[k].due<=day));
  }
  function personal(){
    return asRows([...expand([...state.hard,...imported.rows.map(x=>x.id).reverse(),...state.stars]),...Object.keys(cards)]);
  }
  function homeAction(){
    const n=due().length;
    return n?{cmd:'recap:today',label:'复盘 '+n+' 条'}:{cmd:'import',label:'导入今天的笔记'};
  }
  function home(){
    const {cmd,label}=homeAction(), last=byKey.get(state.history[0]);
    const next=!preferences.paused&&cards[planned()[0]]?.due;
    const subtitle=cmd!=='import'?'今天到期 · 先回忆，再看批改':
      next?'下次复习　'+dateText(next)+'　·　'+planned().filter(k=>cards[k].due===next).length+' 条':
      imported.rows.length?'已收录 '+imported.rows.length+' 条笔记':'把今天的批改，留给明天的自己。';
    return `<p class="subtitle">${subtitle}</p>
      <div class="cover-ops">${button(cmd,label+icon('up'),primary)}
        ${button(cmd==='import'?'openDesk':'import',cmd==='import'?'我的复盘':'导入笔记','home-more')}</div>
      <div class="cover-links">${button('jump:'+(last?.key||WORDS[0].key),last?'继续 · '+labels[last.page]:'开始背词')}
        <span>·</span>${button('play',personal().length?'拾羽游戏':'试玩拾羽')}</div>`;
  }
  function layout(target){
    const canFocus=sections.includes(target)||target==='recall';
    const enabled=canFocus&&preferences.focus;
    document.body.dataset.page=target;
    document.body.classList.toggle('focus-mode',enabled);
    $('#focus-mode').hidden=!canFocus;
    $('#focus-mode').setAttribute('aria-pressed',String(enabled));
    $('#focus-mode span').textContent=enabled?'退出专注':'专注';
    $('.desk-link').classList.toggle('on',target==='review');
    showWarning();
  }
  function importOptions(){
    if(preferences.paused)return '<input id="first-review" type="hidden" value="off"><p>内置排期已暂停。新资料只收录，仍能随时回看。</p>';
    return `<label class="review-start">首次复习<select id="first-review">
      <option value="tomorrow">明天 · 推荐</option><option value="today">今天开始</option><option value="off">只收录</option>
      </select></label><p>按今天的日期归档。当前节奏为${cadence[preferences.pace]}，可在复盘台调整。</p>`;
  }
  function groupByDay(){
    const map=new Map();
    for(const {id,addedOn} of imported.rows){
      const day=S.valid(addedOn)?addedOn:'';
      if(!map.has(day))map.set(day,[]);
      map.get(day).push(id);
    }
    const dates=[...map].sort(([a],[b])=>b.localeCompare(a)).map(([day,keys])=>({
      name:day?(day===S.today()?'今天':day.slice(0,4)===S.today().slice(0,4)?dateText(day):day):'以前导入',items:asRows(expand(keys))
    }));
    for(const [name,keys] of [['不熟词表',state.hard],['我的收藏',state.stars]])if(keys.length)dates.push({name,items:asRows(expand(keys))});
    return dates;
  }
  function collection(g,i){
    const missing=g.items.filter(r=>!cards[r.key]).length;
    const names=[...new Set(g.items.map(r=>r.topic.replace(/^导入 · /,'')))];
    const text=names.slice(0,2).join('、')+(names.length>2?' 等':'');
    return `<div class="collection">
      <button data-do="recap:${i}"><strong>${g.name}</strong>
        <span>${html(text)}</span><small>${g.items.length} 条</small>${icon('up')}</button>
      ${preferences.paused?'<span class="in-plan">已暂停</span>':missing?button('addGroup:'+i,'加入计划','collect-plan'):'<span class="in-plan">计划中</span>'}
      </div>`;
  }
  function dashboard(){
    groups=groupByDay();
    const day=S.today(), keys=preferences.paused?[]:planned();
    const counts=Array.from({length:7},(_,i)=>({day:S.add(day,i),count:0}));
    const done=keys.filter(k=>cards[k].last===day).length;
    const first=keys.length?cards[keys[0]].due:'';
    const today=due(day);
    for(const k of keys){
      const slot=cards[k].due<=day?counts[0]:counts.find(v=>v.day===cards[k].due);
      if(slot)slot.count++;
    }
    const active=counts[dayIndex];
    const status=preferences.paused?'内置排期暂停':dayIndex?dateText(active.day)+'安排':today.length?'今天待复盘':done?'今日已复盘':'今天待复盘';
    const expl=preferences.paused?'仍可按日回看或使用自己的复盘清单。':dayIndex?(active.count?'提前回忆不会推迟原定日期。':'这天还没有到期的笔记。'):today.length?
      (done?'今天已回看 '+done+' 条。':'先回忆，再对照自己的原稿和批改。'):
      first?'下次复习在 '+dateText(first)+'。':groups.length?'把想再看的记录加入计划，明天开始复习。':'导入今天的笔记，明天就能回来复盘。';
    const action=active.count?button(dayIndex?'recap:early':'recap:today',(dayIndex?'提前回看':'开始复盘')+icon('up'),primary):
      button('import','导入笔记'+icon('up'),primary);
    const gameName=personal().length?'拾羽游戏':'试玩拾羽';
    return `<section class="review-desk">
      <div class="desk-top"><h1>我的复盘</h1>
        <span>${dateText(day)}<span class="wide">　星期${weekday(day)}</span></span>
        ${button('plan','复习计划 '+icon('up'))}</div>
      <div class="desk-columns">
        <section class="today">
          <div class="today-count"><span>${status}</span><em>${preferences.paused?'—':num(active.count||(!dayIndex?done:0))}${line}</em><span>${preferences.paused?'':'条'}</span></div>
          <p>${expl}</p>
          <div class="desk-actions">${action}${button('play',gameName+icon('up'))}</div>
          <div class="calendar-strip" ${preferences.paused?'hidden':''}><div class="week-label">未来七天 <small>${cadence[preferences.pace]}节奏 · 到期条数</small></div>
          <div class="week">${counts.map(({day:d,count},i)=>`<button data-do="day:${i}" aria-label="${dateText(d)}，${count} 条" aria-pressed="${dayIndex===i}">
            <span>${i?'周'+weekday(d):'今天'}</span><b>${d.slice(8)}</b><small>${count||'·'}</small>${dayIndex===i?circle:''}</button>`).join('')}</div></div>
          ${notebook.shelf()}
        </section>
        <section class="diary">
          <div class="desk-sub"><h2>按日回看</h2>${button('import','＋ 导入笔记')}</div>
          ${groups.length?groups.slice(0,pastDays).map(collection).join(''):
          `<div class="blank-diary"><img src="assets/pencil.png" alt="">
            <h3>从今天的一处改错开始</h3><p>导入改过的译文或一组生词。明天回来时，先回忆当时写错的那个词。</p>
            ${button('sample','试试批改样例 '+icon('up'))}</div>`}
          <div class="desk-tail">${groups.length>pastDays?button('moreDays','更早的记录 ↓'):''}${imported.rows.length?button('manage','管理导入 '+icon('up')):''}</div>
          ${groups.length>0&&groups.length<4?latestNote(groups[0].items):''}
        </section>
      </div>
    </section>`;
  }
  function latestNote(items){
    const r=items.find(x=>x.focus)||items[0];
    if(!r)return '';
    const context=r.focus?highlight(r,true):html(r.question||r.word||r.zh);
    return `<aside class="diary-quote"><img src="assets/mark.svg" alt=""><span>回忆一下</span>
      <p>${context}</p>
      <details><summary>对照原记录</summary><p>${r.focus?html(r.focus):r.question?html(r.choices[r.answer]):html(r.word?r.zh:r.en)}</p></details>
    </aside>`;
  }
  function settings(){
    const keys=planned();
    return `<section class="plan-panel">
      <div class="pause-line"><b>内置排期 · ${preferences.paused?'已暂停':'已开启'}</b>${button('pausePlan',preferences.paused?'恢复排期':'暂停排期','pill')}</div>
      <p>暂停只保留原日期。清单仍可使用，暂停期间的复盘不会改动排期。</p><p>采用间隔复习。数字表示两次回忆之间相隔的天数。想起来就拉长间隔，没想起就从明天重新开始。</p>
      <div class="paces">${Object.entries(cadence).map(([k,label])=>`<button data-do="pace:${k}" aria-pressed="${preferences.pace===k}"><b>${label}</b><span>${S.intervals[k].join(' · ')} 天</span></button>`).join('')}</div>
      <p>切换节奏从下次复盘生效。提前看、当天再玩都不会跳过下一轮。</p>
      <div class="desk-sub"><h3>计划中 · ${keys.length} 条</h3>${button('openDesk','回到复盘台 '+icon('up'))}</div>
      <p>${keys.length?'移出计划会保留原笔记。':'导入时开启计划，或在复盘台给以前的笔记安排复习。'}</p>
      ${keys.slice(0,scheduleLimit).map(k=>{
        const r=byPoint.get(k),record=cards[k];
        return `<div class="plan-entry"><span>${record.due<=S.today()?'今天':dateText(record.due)}</span><b>${html(r.title)}${r.focus?' · '+html(r.focus):''}</b>${button('unplan:'+k,'移出')}</div>`;
      }).join('')}
      ${keys.length>scheduleLimit?button('morePlan','更多 ↓'):''}</section>`;
  }
  function highlight(r,blank=false){
    const i=window.studyFocusIndex(r.en,r.focus);
    if(i<0)return html(r.en);
    const mark=blank?'<span class="missing" aria-label="待回忆的词">　　　</span>':'<strong>'+html(r.focus)+'</strong>';
    return html(r.en.slice(0,i))+mark+html(r.en.slice(i+r.focus.length));
  }
  function gameRows(){
    const all=personal(), today=S.today();
    // Due cards first, then revisit earlier mistakes before already reviewed material.
    const rank=r=>(cards[r.key]?.due<=today?0:cards[r.key]?.last===today?8:4)+(r.focus?0:r.word?1:2);
    return all.length?all.sort((a,b)=>rank(a)-rank(b)):WORDS.slice(0,5);
  }
  function begin(which){
    const items=which==='today'?due():which==='early'?asRows(planned().filter(k=>cards[k].due===S.add(S.today(),dayIndex))):groups[Number(which)]?.items;
    if(!items?.length){go('review');return}
    arrive();session={items,index:0,shown:false,missed:0};
    go('recall');
  }
  function go(view,replace=false){
    panel.close();
    if(location.hash!=='#'+view)history[replace?'replaceState':'pushState'](null,'','#'+view);
    if(view==='review'){session=null;dayIndex=0}
    start(view);window.scrollTo(0,0);
  }
  function grade(r,remembered,source='review',options={}){
    if(r.whole)options.scope='whole';
    notebook.record(r,{type:'review',source,result:remembered,seconds:elapsed(),...options});
    if(preferences.paused||!cards[r.key]||options.replay||r.whole)return;
    cards[r.key]=S.grade(cards[r.key],remembered,S.today(),preferences.pace);
    persist();
  }
  function past(r){
    const group=r.origin||r.key;
    const versions=(r.revisions||[]).slice().reverse();
    const notes=notebook.events.filter(e=>e.knowledgeId===group&&e.note);
    const entries=versions.map((v,i)=>{
      const x=v.data;
      return '<section><b>'+html(x.date||v.addedOn||'以前')+' · 第 '+(versions.length-i)+' 版</b>'+
        [x.word,x.zh,x.en,x.cn,x.question,x.question&&x.choices[x.answer],x.note].filter(Boolean).map(t=>'<p>'+html(t)+'</p>').join('')+'</section>';
    });
    for(const n of notes)entries.push('<section><b>'+html(n.day)+' · 复盘感想</b><p>'+html(n.note)+'</p></section>');
    return entries.length?'<details class="earlier"><summary>历次记录 · '+entries.length+'</summary>'+entries.join('')+'</details>':'';
  }
  function recall(){
    const {items,index,shown,missed}=session, r=items[index];
    if(!r){
      const first=!preferences.paused&&cards[planned()[0]]?.due;
      return `<div class="round-end"><img src="assets/mark.svg" alt=""><h1>回看了 ${items.length} 条</h1>
        <p>${missed?'还有 '+missed+' 条没想起。':'这一组都想起来了。'}${first?'下次复习在 '+dateText(first)+'。':''}</p>
        ${button('openDesk','回到复盘台 '+icon('up'),primary)}</div>`;
    }
    const mode=r.recallMode||'recall';
    const blank=!!r.focus&&!['compare','phrase'].includes(mode);
    const phrase=mode==='phrase'&&window.studyVault.phrase(r);
    const note=(r.note||'').split(/(?=【[^】]*】)/).map(s=>`<p>${html(s)}</p>`).join('');
    const answer=r.word?html(phrase?r.word:r.zh):r.question?('ABCD'[r.answer]+' · '+html(r.choices[r.answer])):highlight(r);
    const record=!r.whole&&!preferences.paused&&cards[r.key], day=S.today();
    const next=record?S.grade(record,true,day,preferences.pace).due:'';
    const recallLabel=next?next===S.add(day,1)?'明天':dateText(next):'';
    return `<section class="recall">
       <div class="recall-head">${button('openDesk','← 复盘台')}<span>${labels[r.page]}　·　${html(r.topic.replace(/^导入 · /,''))}</span><b>${num(index+1)} / ${num(items.length)}</b></div>
       <div class="recall-body">
        <p class="recall-date">${r.addedOn&&S.valid(r.addedOn)?dateText(r.addedOn)+' 收录　·　':''}${session.title?html(session.title)+' · ':''}${phrase?'回忆相关表达':blank?'回忆上次改过的地方':r.word?'回忆词义和用法':r.question?'回忆当时的判断':'用自己的话回忆一遍'}</p>
        <h1 class="${r.word?'recall-word':''}">${html(phrase&&r.word?r.zh:r.word||r.question||r.zh)}</h1>
        ${blank?`<p class="recall-line" lang="en">${highlight(r,!shown)}</p>`:''}
        ${phrase&&!r.word?`<p class="recall-line">${html(phrase[1])} ${shown?' · '+html(phrase[0]):''}</p>`:''}
        ${r.page==='listening'?button('replayAudio',icon('play')+'播放听力','pill speak'):''}
        ${r.question?`<details class="recall-text"><summary>展开原文和选项</summary><p lang="en">${html(r.en)}</p>
          <ol type="A" lang="en">${r.choices.map(t=>'<li>'+html(t)+'</li>').join('')}</ol></details>`:''}
        ${shown?`<div class="recall-result">
          ${!blank?`<p class="recall-line">${answer}</p>`:''}
          ${r.word&&r.en?`<p>${html(r.en)}</p><p>${html(r.cn)}</p>`:''}
          ${note}${past(r)}
          <details class="memo"><summary>记一句感想</summary><textarea maxlength="1200" aria-label="复盘感想" id="recall-note" placeholder="选填，标记时保存"></textarea></details></div>`:''}
        <div class="recall-controls">
         ${shown?button('rate:no','没想起'+(record?' · 明天':''),'pill')+button('rate:yes','想起了'+(next?' · '+recallLabel:''),primary):button('flip',r.word?'查看释义':'查看原记录',primary)}
         ${r.whole||preferences.paused||record?'':button('addOne','＋ 加入计划')}
        </div>
       </div>
      </section>`;
  }
  function renderPage(view){
    viewDate=S.today();
    if(!['review','game','recall'].includes(view))return false;
    if(view==='recall'&&!session){go('review',true);return true}
    $('footer').replaceChildren();
    document.title=({review:'复盘台',game:'拾羽',recall:'回看笔记'})[view]+' · 六级自习室';
    if(view==='game'){
      window.startFeatherGame({root:app,rows:gameRows(),onExit:()=>go('review',true),onStart:arrive,onGrade:(r,ok,replay)=>grade(r,ok,'game',{replay})});
    }else app.innerHTML=view==='review'?dashboard():recall();
    return true;
  }
  function updatePlan(){
    const top=panel.scrollTop;
    if(page==='review'||page==='home')render();
    openPanel('plan');panel.scrollTop=top;
  }
  function action(cmd,arg){
    if(notebook.act(cmd,arg))return true;
    switch(cmd){
      case 'memory':{
        if(!row||!reveal)return true;
        const point=modulePoint();
        const target=!point&&(row.points?.length||row.focus)?{...row,whole:true}:byPoint.get(point?.id||row.key);
        grade(target,arg==='yes','module');
        step(1);break;
      }
      case 'runPlan':case 'repeatPlan':{
        const p=notebook.plans[Number(arg)],items=notebook.planRows(p,cmd==='repeatPlan');
        if(!items.length){toast('请检查清单中的引用');return true}
        session={items,index:0,shown:false,missed:0,planId:p.id,title:p.title};
        arrive();go('recall');break;
      }
      case 'pausePlan':dayIndex=0; remember({paused:!preferences.paused});updatePlan();break;
      case 'focus':
        remember({focus:!preferences.focus});layout(page);fit();
        if($('#focus-mode').matches(':focus:not(:focus-visible)'))$('#focus-mode').blur();
        break;
      case 'openDesk':go('review',page==='recall');break;
      case 'moreDays':pastDays+=14;render();break;
      case 'plan':scheduleLimit=40;openPanel('plan');break;
      case 'pace':remember({pace:arg});updatePlan();break;
      case 'morePlan':scheduleLimit+=40;updatePlan();break;
      case 'unplan':delete cards[arg];persist();updatePlan();break;
      case 'day':dayIndex=Number(arg);render();$('.week [aria-pressed="true"]').focus({preventScroll:true});break;
      case 'play':go('game');break;
      case 'recap':begin(arg);break;
      case 'addGroup':{
        const items=groups[Number(arg)].items.filter(r=>!cards[r.key]);
        enroll(items.map(r=>r.key),'tomorrow');
        render();toast(warning||items.length+' 条已加入计划 · 明天复习');break;
      }
      case 'addOne':enroll([session.items[session.index].key],'tomorrow');render();break;
      case 'replayAudio':speak(session?.items[session.index]);break;
      case 'flip':stopSpeech();session.shown=true;render();break;
      case 'rate':{
        if(!session?.shown)return true;
        stopSpeech();
        const ok=arg==='yes', r=session.items[session.index];
        const note=$('#recall-note')?.value.trim();
        grade(r,ok,session.planId?'agent':'review',{...(session.planId?{planId:session.planId}:{}),
          ...(note?{note}:{}),mode:r.recallMode||'recall'});
        arrive();
        if(!ok)session.missed++;
        session.index++;session.shown=false;render();window.scrollTo(0,0);break;
      }
      case 'sample':
        openPanel('import');
        $('#paste-md').hidden=false;
        $('#panel [data-do="paste"]').textContent='收起输入';
        $('#paste-md textarea').value=sample;
        previewImport(sample);
        break;
      default:return false;
    }
    return true;
  }
  function keydown(key,e){
    let cmd;
    if(!$('#focus-mode').hidden&&(key==='f'||(key==='escape'&&preferences.focus)))cmd='focus';
    if(page==='recall'&&session?.items[session.index]){
      if(key===' '&&!session.shown&&!e.target.closest('button,summary'))cmd='flip';
      if(session.shown&&key==='m')cmd='rate:no';
      if(session.shown&&key==='k')cmd='rate:yes';
    }
    if(!cmd)return false;
    e.preventDefault();if(!e.repeat)action(...cmd.split(':'));return true;
  }
  // Static example for file:// use. Never import on behalf of a learner.
  const sample="## 翻译\n\n| 主题 | 中文 | 英文 | 搭配 | 提示 | 复盘点 |\n| --- | --- | --- | --- | --- | --- |\n| 城市更新 | 近年来，越来越多的城市把废弃工厂改造成公共空间。 | In recent years, more and more cities have turned abandoned factories into public spaces. | turn … into …=把……改造成……；abandoned factories=废弃工厂；public spaces=公共空间；in recent years=近年来 | 【原译】In recent years, more and more cities have turned abandoned factories to public spaces. 【亮点】用 have turned 表示近几年发生的变化，和 In recent years 呼应。【改进】把工厂改造成公共空间，用 turn A into B，这里的 to 要改成 into。【补充】“越来越多的”也可用 a growing number of。【拓展词卡】旧厂房改造 | into |\n\n## 单词\n\n| 单词 | 释义 | 分组 |\n| --- | --- | --- |\n| a growing number of | 越来越多的，后接可数名词复数 | 旧厂房改造 |";
  return {get cards(){return cards},get warning(){return warning},mark,arrive,history:past,preferences,init,layout,renderPage,home,homeAction,highlight,wordMark,remove,reset,remember,settings,action,keydown,enroll,importOptions};
})();

'use strict';

// The browser owns its records. Files from an Agent may propose knowledge or
// describe an ordered list, never replace history via the inbox.
const notebook=(()=>{
  const V=window.studyVault, S=window.studySchedule, metaKey=V.keys[3];
  const beforeKey='cet6-study-room.before-v2', recoveryKey='cet6-study-room.restore-undo';
  let meta, folder, last=null, blocked='', status='', ready=false, current=null, pendingRestore=null;
  let pageLimit=35, selection=new Set(), shareText='', selectedModule='', selectedTopic='', query='';
  let busy=false, verifiedConflict=null;
  const waiting=new Map(), problems=new Map();
  const day=()=>S.today();
  const now=()=>new Date().toISOString();
  const by=k=>byPoint.get(k);
  const titleOf=r=>r?.word||r?.zh||r?.question||'已移除的条目';
  const modes={recall:'回忆',cloze:'遮盖回忆',compare:'原稿对照',phrase:'短语回顾'};
  const label={words:'单词',translation:'翻译',writing:'写作',reading:'阅读',exam:'真题',listening:'听力'};
  const recommend=()=>meta.plans.filter(p=>!p.date||p.date===day()).slice().reverse();
  function showWarning(msg){
    blocked=msg;
    const alert=$('#library-alert');
    if(alert){alert.hidden=!msg;alert.textContent=msg}
  }
  function raw(){
    return V.keys.map(k=>localStorage.getItem(k));
  }
  function init(){
    meta={libraryId:V.uid('lib'),updatedAt:now(),events:[],plans:[]};
    try{
      const data=raw();
      last=data[3];
      if(last!==null){
        const m=JSON.parse(last);
        if(!V.validMeta(m))throw Error();
        meta=m;
      }else if(data.slice(0,3).some(Boolean)&&!localStorage.getItem(beforeKey)){
        // Keep v1 bytes unchanged so all three stores can be rolled back together.
        localStorage.setItem(beforeKey,JSON.stringify(data));
      }
      if(imported.warning||volatile||studio.warning)throw Error();
      const b=snapshot();
      if(!validate(b))throw Error();
      // Verify raw keys as well. Loading the interface can filter dangling IDs
      // or bad cards for display, but migration must never drop them silently.
      const sourceState=data[1]===null?{}:JSON.parse(data[1]);
      const sourceReview=data[2]===null?{}:JSON.parse(data[2]);
      if(!sourceState||typeof sourceState!=='object'||Array.isArray(sourceState)||
        !sourceReview||typeof sourceReview!=='object'||Array.isArray(sourceReview)||
        !validate({...b,state:{...b.state,...sourceState},review:{...b.review,...sourceReview}}))throw Error();
      ready=true;
      if(last===null)write();
    }catch{
      showWarning('未能安全加载旧资料。请保留当前浏览器数据，检查存储空间或从个人备份恢复。自动同步已暂停。');
    }
    folder=window.createStudyFolder?.({snapshot,validate:b=>ready&&validate(b),restore,receive,notify,
      forget:name=>{waiting.delete(name);problems.delete(name);notify()},
      markdown:rows=>window.studyMarkdown(rows,{history:true})});
    if(ready&&folder)folder.init().catch(e=>{status=e.message;notify()});
    window.addEventListener('storage',e=>{
      if(e.key===null||V.keys.includes(e.key)){
        ready=false;
        showWarning('另一窗口更新了资料。请刷新后继续，避免覆盖新记录。');
      }
    });
  }
  function write(){
    try{
      if(!ready||localStorage.getItem(metaKey)!==last)throw Error();
      const text=JSON.stringify(meta);
      localStorage.setItem(metaKey,text);
      last=text;
    }catch{
      ready=false;
      showWarning('本机记录未能保存，已暂停同步。请下载完整备份并检查空间或其他窗口。');
      return false;
    }
    return true;
  }
  function changed(){
    if(!ready||busy)return;
    meta.updatedAt=now();
    if(write())folder?.changed();
  }
  function record(r,details){
    if(!r||!ready)return;
    const knowledgeId=r.origin||r.key;
    const item={id:V.uid('evt'),knowledgeId,pointId:r.key,at:now(),day:day(),...details};
    if(details.scope==='whole')delete item.pointId;
    if(item.type==='review')item.attempt=1+meta.events.filter(e=>e.type==='review'&&e.knowledgeId===knowledgeId&&e.pointId===item.pointId).length;
    meta.events.push(item);
    changed();
  }
  function purge(ids){
    meta.events=meta.events.filter(e=>!ids.has(e.knowledgeId));
    changed();
  }
  function clear(){
    meta.events=[];meta.plans=[];
    changed();
  }
  function snapshot(){
    const refs=new Set([...Object.values(state.pos),...state.history,...state.hard,...state.known,...state.learnt,...state.stars,
      ...meta.events.map(e=>e.knowledgeId),...meta.plans.flatMap(p=>p.items.map(it=>it.knowledgeId)),...Object.keys(studio.cards)]);
    const catalog=Array.from(refs).filter(k=>builtins.has(k)).map(k=>({...byKey.get(k)}));
    return JSON.parse(JSON.stringify({version:2,kind:'backup',...meta,imports:imported.rows,state,
      review:{cards:studio.cards,preferences:studio.preferences},catalog}));
  }
  const validate=b=>V.validBackup(b,builtins);
  function download(name,content,type='application/json'){
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([content],{type:type+';charset=utf-8'}));
    a.download=name;document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  }
  function restore(b){
    if(!validate(b))throw Error('备份版本或条目有误，原资料未动。');
    const before=raw();
    try{
      localStorage.setItem(recoveryKey,JSON.stringify(before));
      V.replace(localStorage,V.storeValues(b));
    }catch{throw Error('没有足够的本机存储空间恢复备份。原资料已保留。')}
    busy=true;
    location.reload();
    return true;
  }
  function planError(p){return V.planError(p,by)}
  function addPlan(p){
    const err=planError(p);
    if(err)throw Error(err);
    if(!ready)throw Error('请先处理本机存储警告。');
    const old=meta.plans.find(x=>x.id===p.id);
    if(old){
      if(JSON.stringify(old)===JSON.stringify(p))return false;
      throw Error('已有同编号的清单，请改用新编号以保留原清单。');
    }
    meta.plans.push(p);changed();
    if(!ready)throw Error('清单仅在当前页面生效，请先备份。');
    return true;
  }
  function receive(name,text){
    try{
      if(!ready)throw Error('请先处理本机存储警告。');
      let source=text;
      if(/\.json$/i.test(name)){
        const value=JSON.parse(text);
        if(value?.kind==='review-plan'){
          const created=addPlan(value);
          problems.delete(name);waiting.delete(name);
          if(created)toast('清单已送达 · '+value.title);
          notify();
          return true;
        }
        if(value?.kind!=='knowledge-delta'||value.version!==2||typeof value.markdown!=='string')throw Error('收件箱仅接受知识增量或复盘清单。');
        source=value.markdown;
      }
      const result=imported.preview(source);
      if(result.errors.length||!result.items.length&&!result.skipped)throw Error(result.errors[0]?.message||'未识别到笔记。');
      problems.delete(name);
      if(!result.items.length){waiting.delete(name);return true}
      waiting.set(name,{text,source,name,n:result.items.length});
      notify();return false;
    }catch(e){waiting.delete(name);problems.set(name,e instanceof SyntaxError?'JSON 格式不完整。':e.message);notify();return 'retry'}
  }
  async function acknowledge(file){
    if(!file||waiting.get(file.name)!==file)return;
    waiting.delete(file.name);
    try{await folder.acknowledge(file.name,file.text)}
    catch(e){status=e.message}
    notify();
  }
  function beginPreview(file){
    openPanel('import');
    $('#paste-md').hidden=true;
    previewImport(file.source);
    current=file;
    $('#preview-md').insertAdjacentHTML('afterbegin','<p>来自 '+html(file.name)+'</p>');
  }
  function received(all){
    const file=current;current=null;
    if(file&&!all){receive(file.name,file.text);return}
    void acknowledge(file);
  }
  function resetPreview(){current=null}
  function completed(){
    return new Set(meta.events.filter(e=>e.type==='review'&&e.day===day()).map(e=>e.pointId||'whole:'+e.knowledgeId));
  }
  function progress(p,done=completed()){
    const missing=p.items.filter(it=>!done.has(V.whole(it,by(it.knowledgeId))?'whole:'+it.knowledgeId:it.pointId||it.knowledgeId));
    return {left:missing,finished:p.items.length-missing.length};
  }
  function planRows(p,all=false){
    if(!p||planError(p))return [];
    const items=all?p.items:progress(p).left;
    return items.map(it=>{
      const all=V.whole(it,by(it.knowledgeId));
      return {...(all?byKey.get(it.knowledgeId):by(it.pointId||it.knowledgeId)),whole:all,recallMode:it.mode||'recall'};
    });
  }
  function links(){
    return `<div class="paper-tools">${button('vault','个人资料夹 '+icon('up'))}
      ${button('timeline','复盘记录') }${button('pick','专题与分享')}</div>`;
  }
  function shelf(){
    const done=completed(), p=recommend()[0];
    const count=waiting.size+problems.size;
    return `<section class="agent-desk">
      <div class="desk-sub"><h2>复盘清单</h2>${button('plans','全部 · '+meta.plans.length+' '+icon('up'))}</div>
      ${p?planItem(p,done):`<p>让自己的 AI 助手选出今天想再看一遍的词句。</p>`}
      <div class="agent-links">${button('vault',count?'收件箱 · '+count:folder?.status.conflict?'检查同步冲突':folder?.status.linked?'个人资料夹':'连接资料夹')}
        ${button('files','导入清单') }${button('timeline','复盘记录')}</div>
    </section>`;
  }
  function planItem(p,done=completed()){
    const error=planError(p),{finished}=progress(p,done);
    return button('planView:'+meta.plans.indexOf(p),`<b>${html(p.title)}</b><span>${error?'需检查':finished===p.items.length?'今天已回看':finished+' / '+p.items.length}</span>${icon('right')}`,'agent-line');
  }
  function notify(){
    if(!ready)return;
    if(page==='review'&&$('.agent-desk'))$('.agent-desk').outerHTML=shelf();
    if(panel.open&&popup==='vault')panel.querySelector('.vault-body').innerHTML=folderView();
  }
  function sheet(type,title,body){
    popup=type;
    panel.innerHTML=`<div class="panel-head"><h2 id="panel-title">${html(title)}</h2>${button('close',icon('close'),'','关闭')}</div>
    <div class="vault-body">${body}</div>`;
    panel.scrollTop=0;
    if(!panel.open)panel.showModal();
  }
  const actions=(...bits)=>'<div class="sheet-actions">'+bits.join('')+'</div>';
  function confirmSheet(title,body,ok,no,label='确认'){
    sheet('verify',title,body+actions(button(no,'返回','pill'),button(ok,label,'pill blue')));
  }
  function stats(b){
    return `<p>${b.imports.length} 条个人知识 · ${b.events.length} 条记录 · ${b.plans.length} 份清单<br>更新于 ${html(new Date(b.updatedAt).toLocaleString('zh-CN'))}</p>`;
  }
  function folderView(){
    const s=folder?.status||{}, conflict=s.conflict;
    const heading=s.permission==='prompt'?'需要授权':s.linked?'已连接':'本机资料';
    return `<div class="vault-lead"><b>${heading} · ${html(s.name||'六级自习室')}</b>
      <p role="status">${html(status||blocked||s.message||'请选择一个独立的空文件夹，也可以连接以前的个人资料夹。')}</p></div>
      ${conflict?`<section class="warning-panel"><h3>两份资料需要核对</h3>
        <p>本机</p>${stats(snapshot())}<p>资料夹</p>${stats(conflict.backup)}
        ${actions(button('resolve:remote','使用资料夹版本','pill'),button('resolve:local','保留本机版本','pill'))}</section>`:''}
      ${actions(...(ready&&s.available!==false?[button('connect',s.name?'重新连接':'选择资料夹','pill blue')]:[]),
        ...(s.name||s.linked?[button('rescan','立即同步','pill'),button('unlink','断开连接')]:[]))}
      <p>个人目录请放在项目以外。授权后，目录内含完整学习内容和历史，只有你信任的助手才能获得访问权。网页不会上传资料。</p>
      <h3>收件箱 · ${waiting.size}</h3>
      ${Array.from(waiting.values(),(f,i)=>`<div class="incoming">${button('inspect:'+i,html(f.name)+' · '+f.n+' 条 '+icon('up'))}${button('ignore:'+i,'忽略')}</div>`).join('')||'<p>新清单自动出现。新知识和批注会先在这里等待确认。</p>'}
      ${Array.from(problems,([n,m])=>`<p role="alert">${html(n)} · ${html(m)}</p>`).join('')}
      <h3>备份与迁移</h3>
      ${actions(button('backup','完整备份 ↓','pill'),button('files','导入与恢复','pill'),button('pick','专题与分享'))}
      ${[beforeKey,recoveryKey].map((k,i)=>hasKey(k)?button('rollback:'+i,i?'恢复上次还原前的本机数据':'查看升级前快照','vault-link'):'').join('')}
      <p>完整备份包含私人批改、感想和进度。给同学的资料请从「专题与分享」单独生成。</p>`;
  }
  function hasKey(k){try{return !!localStorage.getItem(k)}catch{return false}}
  function openFolder(){sheet('vault','个人资料夹',folderView())}
  function fileSheet(){
    sheet('files','导入与恢复',`<p>选择复盘清单、知识增量、分享包或个人备份。清单直接显示，知识和恢复操作需先确认。</p>
      <label class="drop-area"><input type="file" id="vault-file" accept=".json,.md,.markdown" aria-label="选择资料文件"><strong>选择文件 ${icon('up')}</strong><span>JSON 或 Markdown</span></label>
      <p id="file-result" role="status"></p>${actions(button('vault','个人资料夹'),button('plans','复盘清单'))}`);
    $('#vault-file').onchange=async e=>{
      const file=e.target.files[0], msg=$('#file-result');
      if(!file)return;
      try{
        if(file.size>64*1024*1024)throw Error('文件过大，请拆分后再试。');
        const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
        if(!msg.isConnected)return;
        if(/\.(md|markdown)$/i.test(file.name)){openPanel('import');previewImport(text);return}
        const b=JSON.parse(text);
        if(b.kind==='review-plan'){
          const fresh=addPlan(b);
          notify();showPlans();toast(fresh?'已添加复盘清单':'已有相同清单');return;
        }
        if(b.kind==='knowledge-delta'&&b.version===2&&typeof b.markdown==='string'){
          openPanel('import');previewImport(b.markdown);return;
        }
        if(b?.kind==='library'){
          const {hash,...body}=b;
          const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(body)));
          if(!msg.isConnected)return;
          if(b.version!==2||b.libraryId!==b.backup?.libraryId||!Number.isSafeInteger(b.revision)||b.revision<1||
             hash!==Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join(''))throw Error('资料夹索引不完整，请检查原件或选择另一份备份。');
        }
        const backup=b?.kind==='library'?b.backup:b;
        if(!validate(backup))throw Error('版本或内容不正确，未恢复任何资料。');
        pendingRestore=backup;
        confirmSheet('恢复个人备份',stats(backup)+'<p>替换本机资料、复盘记录和清单。已连接的目录将断开，现有本机资料会保留一份快照。</p>','restore','files','确认恢复');
      }catch(err){msg.textContent=err instanceof SyntaxError?'文件不符合 JSON 格式。':err.message}
      e.target.value='';
    };
  }
  function showPlans(){
    const done=completed();
    sheet('plans','我的复盘清单',actions(button('pick','创建专题','pill blue'),button('files','导入清单','pill'))+
      (meta.plans.length?meta.plans.slice().reverse().map(p=>planItem(p,done)).join(''):
        '<p>你可以自己选几条笔记，也可以让 Agent 把今晚想看的题目列成一份清单。</p>')+
      '<p>清单只引用已有内容。同一个复盘点今天回看一次，就会计入所有引用它的清单。</p>');
  }
  function showPlan(i){
    const p=meta.plans[i];if(!p)return;
    const err=planError(p),{finished,left}=progress(p);
    sheet('list',p.title,`<p>${p.date?html(p.date)+' · ':''}今天已回看 ${finished} / ${p.items.length} 处</p>
      ${p.description?`<p class="plan-description">${html(p.description)}</p>`:''}
      ${err?`<p role="alert">${html(err)}</p>`:actions(left.length?button('runPlan:'+i,finished?'继续复盘':'开始复盘','pill blue'):'',button('repeatPlan:'+i,'回看全部','pill'))}
      <ol class="plan-order">${p.items.map(it=>`<li>${html(titleOf(by(it.knowledgeId)))}<small>${modes[it.mode||'recall']}</small></li>`).join('')}</ol>
      ${actions(button('plans','全部清单'),button('dropPlan:'+i,'移除清单'))}`);
  }
  function timeline(){
    sheet('timeline','复盘记录',`<p>回忆结果与手动标记分开记录。旧版只有排期的条目不会补造历史。</p>
      <input type="search" aria-label="搜索复盘记录" placeholder="输入题目、错处、日期或感想" id="log-search"><div id="log"></div>`);
    pageLimit=35;
    $('#log-search').oninput=()=>{pageLimit=35;drawEvents()};
    drawEvents();
  }
  function drawEvents(){
    const q=$('#log-search').value.toLowerCase().trim();
    const matches=meta.events.slice().reverse().filter(e=>{
      const r=e.pointId?by(e.pointId):byKey.get(e.knowledgeId);
      return !q||[titleOf(r),r?.focus,r?.topic,r?.tags,e.day,e.note].some(t=>t?.toLowerCase().includes(q));
    });
    const details=e=>e.type==='review'?(e.result?'想起了':'没想起')+' · 第 '+e.attempt+' 次 · '+e.seconds+' 秒':
      e.type==='note'?'感想':({hard:e.value?'不熟':'会了',star:e.value?'收藏':'取消收藏',learnt:e.value?'已背':'取消已背'})[e.mark];
    $('#log').innerHTML=matches.slice(0,pageLimit).map(e=>{
      const r=e.pointId?by(e.pointId):byKey.get(e.knowledgeId);
      return `<article class="log-row"><span>${e.day} · ${{manual:'手动',module:'单页',review:'复盘台',agent:'清单',game:'拾羽'}[e.source]}</span>
        <strong>${html(details(e))}</strong>${r?button('jump:'+e.knowledgeId,html(titleOf(r))+(e.scope==='whole'?' · 整句':r.focus?' · '+html(r.focus):'')):'已移除'}
        ${e.note?'<p>'+html(e.note)+'</p>':''}</article>`;
    }).join('')+(matches.length>pageLimit?button('logMore','继续查看','vault-link'):matches.length?'':'<p>还没有匹配的记录。</p>');
  }
  function picker(){
    const options=(data,value)=>data.map(([k,v])=>`<option value="${html(k)}"${k===value?' selected':''}>${html(v)}</option>`).join('');
    const topics=Array.from(new Set(Array.from(byKey.values()).filter(r=>!selectedModule||r.page===selectedModule).map(r=>r.topic)));
    sheet('pick','专题与分享',`<p>选中一组内容，可以留作自己的复盘清单，也可以导出只含知识的文件。</p>
      <div class="pick-filters"><select id="pick-page" aria-label="筛选模块">${options([['','所有模块'],...Object.entries(label)],selectedModule)}</select>
      <select id="pick-topic" aria-label="筛选主题">${options([['','所有主题'],...topics.map(t=>[t,t])],selectedTopic)}</select></div>
      <input type="search" id="pick-query" aria-label="按词句或标签筛选" placeholder="按词句、主题或标签查找" value="${html(query)}">
      ${actions(button('allHits','全选筛选结果'),button('noneHits','清空'),'<small id="picked"></small>')}
      <div id="pick-list"></div>
      ${actions(button('toTopic','创建清单','pill'),button('sharePreview','预览分享包','pill blue'))}`);
    $('#pick-page').onchange=e=>{selectedModule=e.target.value;selectedTopic='';picker()};
    $('#pick-topic').onchange=e=>{selectedTopic=e.target.value;showHits()};
    $('#pick-query').oninput=e=>{query=e.target.value;showHits()};
    $('#pick-list').onchange=e=>{
      if(!e.target.matches('input[type=checkbox]'))return;
      selection[e.target.checked?'add':'delete'](e.target.value);
      showCount();
    };
    showHits();
  }
  function hits(){
    const q=query.toLowerCase().trim();
    return [...byKey.values()].filter(r=>(!selectedModule||r.page===selectedModule)&&(!selectedTopic||r.topic===selectedTopic)&&
      (!q||[titleOf(r),r.zh,r.en,r.tags,r.topic].some(t=>t?.toLowerCase().includes(q)))).sort((a,b)=>Number(!!b.imported)-Number(!!a.imported));
  }
  function showCount(){
    $('#picked').textContent='已选 '+selection.size+' 条';
    for(const cmd of ['toTopic','sharePreview'])panel.querySelector('[data-do="'+cmd+'"]').disabled=!selection.size;
  }
  function showHits(more=false){
    if(!more)pageLimit=50;
    const entries=hits(),area=$('#pick-list'),top=area.scrollTop;
    area.innerHTML=entries.slice(0,pageLimit).map(r=>`<label class="paper-choice">
      <input type="checkbox" value="${html(r.key)}" ${selection.has(r.key)?'checked':''}>
      <span>${html(titleOf(r))}<small>${label[r.page]} · ${html(r.topic)}</small></span></label>`).join('')+
      (entries.length>pageLimit?button('pickMore','查看更多','vault-link'):!entries.length?'<p>没有匹配的笔记。</p>':'');
    area.scrollTop=more?top:0;showCount();
  }
  function makeTopic(){
    const title=$('#topic-name').value.trim();
    const items=V.separate([...selection].flatMap(k=>V.targets(byKey.get(k)))).map(r=>({
      knowledgeId:r.origin||r.key,pointId:r.key,mode:r.focus?'cloze':'recall'}));
    try{addPlan({version:2,kind:'review-plan',id:V.uid('set'),title,items});showPlans();notify()}
    catch(e){$('#topic-error').textContent=e.message}
  }
  function previewShare(){
    const items=[...selection].map(k=>byKey.get(k));
    shareText=window.studyMarkdown(items,{share:true});
    const result=window.parseStudyMarkdown(shareText);
    const valid=result.items.length===items.length&&!result.errors.length;
    sheet('public','分享前核对',`<p>只导出选中的 ${items.length} 条知识。已去掉编号、原稿、批注、记录和个人计划。请核对题目、答案与搭配本身也适合公开。</p>
      <textarea class="share-source" readonly aria-label="将要分享的完整内容">${html(shareText)}</textarea>
      ${valid?'':'<p role="alert">条目有冲突或无法完整导出，请减少选中项或检查资料。</p>'}
      ${actions(button('backPick','返回选择','pill'),valid?button('downloadShare','导出知识包 ↓','pill blue'):'')}`);
  }
  async function operation(fn){
    try{status='';await fn()}
    catch(e){status=e.message||'操作未完成，请重新打开资料夹检查。';toast(status)}
    if(!busy)openFolder();
  }
  function act(cmd,arg){
    const i=Number(arg), file=[...waiting.values()][i];
    switch(cmd){
      case 'vault':status='';openFolder();break;
      case 'files':fileSheet();break;
      case 'plans':showPlans();break;
      case 'planView':showPlan(i);break;
      case 'dropPlan':confirmSheet('移除这份清单？','<p>已收录的知识和复盘记录会保留。</p>','dropYes:'+i,'planView:'+i,'移除');break;
      case 'dropYes':meta.plans.splice(i,1);changed();showPlans();notify();break;
      case 'timeline':timeline();break;
      case 'logMore':pageLimit+=35;drawEvents();break;
      case 'inspect':if(file)beginPreview(file);break;
      case 'ignore':if(file)void operation(()=>acknowledge(file));break;
      case 'backup':download('六级自习室-个人备份-'+day()+'.json',JSON.stringify(snapshot(),null,2));break;
      case 'restore':if(pendingRestore)void operation(async()=>{await folder?.disconnect();restore(pendingRestore)});break;
      case 'rollback':confirmSheet('切换到旧快照？','<p>将断开同步并替换本机资料。请先下载一份最新备份。</p>','applyOld:'+i,'vault','确认恢复');break;
      case 'applyOld':void operation(async()=>{
        const old=JSON.parse(localStorage.getItem(i?recoveryKey:beforeKey));
        if(!Array.isArray(old)||old.length!==V.keys.length)throw Error('快照不可用');
        await folder?.disconnect();
        localStorage.setItem(recoveryKey,JSON.stringify(raw()));
        V.replace(localStorage,old);busy=true;location.reload();
      });break;
      case 'connect':void operation(()=>folder.connect());break;
      case 'rescan':void operation(()=>folder.scan());break;
      case 'unlink':void operation(()=>folder.disconnect());break;
      case 'resolve':verifiedConflict=folder.status.conflict?.hash;confirmSheet('确认采用'+(arg==='local'?'本机':'资料夹')+'版本？',
        '<p>另一份资料将先备份。请先核实目录归属，避免把私人数据放到共享目录。</p>','choose:'+arg,'vault','确认采用');break;
      case 'choose':void operation(()=>{
        if(!verifiedConflict||verifiedConflict!==folder.status.conflict?.hash)throw Error('资料夹又有更新，请重新核对。');
        return folder.resolve(arg);
      });break;
      case 'pick':selection.clear();selectedTopic=selectedModule=query='';picker();break;
      case 'backPick':picker();break;
      case 'allHits':for(const r of hits())selection.add(r.key);showHits();break;
      case 'noneHits':selection.clear();showHits();break;
      case 'pickMore':pageLimit+=50;showHits(true);break;
      case 'toTopic':confirmSheet('创建复盘清单','<p>已选择 '+selection.size+' 条知识，多个复盘点分开回忆。</p><input id="topic-name" maxlength="96" type="text" aria-label="专题名称" placeholder="例如　旅行与交通"><p role="alert" id="topic-error"></p>','saveTopic','backPick','保存');break;
      case 'saveTopic':makeTopic();break;
      case 'sharePreview':previewShare();break;
      case 'downloadShare':download('六级自习室-知识包-'+day()+'.md',shareText,'text/markdown');break;
      default:return false;
    }
    return true;
  }
  return {init,changed,record,clear,purge,shelf,links,act,planRows,received,resetPreview,by,planError,
    get plans(){return meta.plans},get canSave(){return ready},get events(){return meta.events}};
})();

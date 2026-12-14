'use strict';

// Pure format checks shared by the UI and the offline Agent validator.
window.studyVault=(()=>{
  const plain=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
  const own=(x,fields)=>plain(x)&&Object.keys(x).every(k=>fields.includes(k));
  const text=(x,max=200)=>typeof x==='string'&&x.trim()&&x.length<=max&&!/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(x);
  const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
  const uid=prefix=>prefix+'-'+Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('');
  const modes=['recall','cloze','compare','phrase'];
  const keys=['cet6-study-room.imports.v1','cet6-study-room.v1','cet6-study-room.review.v1','cet6-study-room.personal.v2'];
  const day=x=>window.studySchedule.valid(x);
  const pages=['words','translation','writing','reading','exam','listening'];
  // The first target inherits the lesson key, including old v1 schedules.
  function targets(r){
    const base=r.key||r.id;
    if(!r.points?.length)return [r];
    return r.points.map(p=>{
      const old=p.en!==r.en&&r.revisions?.findLast(v=>v.data.en===p.en);
      const data=old?{...old.data,page:r.page,imported:r.imported,addedOn:r.addedOn,points:r.points,
        revisions:r.revisions.filter(v=>v!==old).concat({data:r,addedOn:r.updatedOn||r.addedOn})}:r;
      return {...data,title:data.zh||data.title,origin:base,key:p.id,focus:p.text,en:p.en};
    });
  }
  function separate(rows){
    const groups=new Map();
    for(const r of rows){
      const k=r.origin||r.key;
      if(!groups.has(k))groups.set(k,[]);
      groups.get(k).push(r);
    }
    if(groups.size===rows.length)return rows.slice();
    // Distribute the longest groups across alternating slots, stable for ties.
    const lists=[...groups.values()].sort((a,b)=>b.length-a.length);
    const result=new Array(rows.length);
    let at=0;
    for(const list of lists)for(const item of list){
      if(at>=rows.length)at=1;
      result[at]=item;at+=2;
    }
    return result;
  }
  function phrase(r){
    if(r.word)return [r.word,r.zh];
    return r.focus?r.phrases?.find(([en])=>en.toLowerCase().includes(r.focus.toLowerCase())):r.phrases?.[0];
  }
  function whole(it,row){return !it.pointId&&it.mode==='compare'&&!!(row?.points?.length||row?.focus)}
  function planError(p,lookup){
    if(!own(p,['kind','version','id','title','date','description','items'])||p.kind!=='review-plan'||p.version!==2||
      !id(p.id)||!text(p.title,96)||('date' in p&&!day(p.date))||('description'in p&&!text(p.description,4096))||
      !Array.isArray(p.items)||!p.items.length||p.items.length>10000)return '清单须含版本 2、有效编号、标题和 1 至 10,000 条引用。';
    const used=new Set();
    for(const [i,it] of p.items.entries()){
      const at='清单第 '+(i+1)+' 项';
      if(!own(it,['knowledgeId','pointId','mode'])||!id(it.knowledgeId)||('pointId'in it&&!id(it.pointId))||
        ('mode'in it&&!modes.includes(it.mode)))return at+'格式或回忆方式无效。';
      const k=it.pointId||it.knowledgeId;
      const slot=!it.pointId&&it.mode==='compare'&&(!lookup||whole(it,lookup(k)))?'whole:'+k:k;
      if(used.has(slot))return at+'重复引用了同一复盘点。';
      used.add(slot);
      if(!lookup)continue;
      const r=lookup(k);
      if(!r||(r.origin||r.key)!==it.knowledgeId)return at+'找不到对应知识或复盘点。请先收录材料。';
      if(it.mode==='cloze'&&!r.focus)return at+'没有可遮盖的复盘点。';
      if(it.mode==='phrase'&&!phrase(r))return at+'没有与该复盘点对应的搭配，请改为回忆或遮盖。';
    }
    return '';
  }
  function validEvent(e){
    if(!own(e,['id','knowledgeId','pointId','type','source','day','at','seconds','result','attempt','planId','mode','note','mark','value','replay','scope'])||
       !id(e.id)||!id(e.knowledgeId)||(e.scope==='whole'?e.pointId!==undefined||e.type!=='review':e.scope!==undefined||!id(e.pointId))||!day(e.day)||typeof e.at!=='string'||!Number.isFinite(Date.parse(e.at))||
       !['review','module','agent','game','manual'].includes(e.source)||
       (e.planId!==undefined&&!id(e.planId))||(e.mode!==undefined&&!modes.includes(e.mode))||
       (e.note!==undefined&&(typeof e.note!=='string'||e.note.length>4096)))return false;
    if(e.seconds!==undefined&&(!Number.isFinite(e.seconds)||e.seconds<0))return false;
    if(e.replay!==undefined&&(e.source!=='game'||typeof e.replay!=='boolean'))return false;
    if(e.type==='review')return e.source!=='manual'&&e.mark===undefined&&e.value===undefined&&Number.isInteger(e.attempt)&&e.attempt>0&&typeof e.result==='boolean'&&Number.isFinite(e.seconds)&&e.seconds>=0;
    if(e.attempt!==undefined||e.result!==undefined||e.replay!==undefined||e.planId!==undefined)return false;
    if(e.type==='mark')return e.source==='manual'&& ['star','learnt','hard'].includes(e.mark)&&typeof e.value==='boolean';
    return e.type==='note'&&!!e.note;
  }
  function validMeta(m){
    return plain(m)&&id(m.libraryId)&&typeof m.updatedAt==='string'&&Number.isFinite(Date.parse(m.updatedAt))&&
      Array.isArray(m.events)&&m.events.every(validEvent)&&new Set(m.events.map(e=>e.id)).size===m.events.length&&
      Array.isArray(m.plans)&&m.plans.every(p=>!planError(p))&&new Set(m.plans.map(p=>p.id)).size===m.plans.length;
  }
  function validBackup(b,bundled){
    if(!own(b,['libraryId','version','kind','updatedAt','events','plans','state','imports','review','catalog'])||
      !validMeta(b)||b.version!==2||b.kind!=='backup'||!window.validStudyImports(b.imports)||
      !Array.isArray(b.catalog)||!b.catalog.every(r=>plain(r)&&bundled.get(r.key)===r.page&&bundled.has(r.key)))return false;
    const ids=new Map(bundled), points=new Map([...ids.keys()].map(k=>[k,k]));
    for(const r of b.imports){
      if(ids.has(r.id))return false;
      ids.set(r.id,r.page);points.set(r.id,r.id);
      for(const point of r.points||[])points.set(point.id,r.id);
    }
    if(!b.events.every(e=>ids.has(e.knowledgeId)&&(e.scope==='whole'||points.get(e.pointId)===e.knowledgeId)))return false;
    const st=b.state,lists=['stars','history','hard','known','learnt'];
    if(!own(st,['pos',...lists])||!own(st.pos,pages)||!Object.entries(st.pos).every(([p,k])=>ids.get(k)===p)||
       !lists.every(k=>Array.isArray(st[k])&&st[k].every(v=>ids.has(v))))return false;
    if(!own(b.review,['cards','preferences'])||!plain(b.review.cards)||!plain(b.review.preferences))return false;
    const opts=b.review.preferences;
    if(!own(opts,['showMeaning','focus','pace','wordFilter','shuffled','translationMode','paused'])||
      !['showMeaning','focus','shuffled','paused'].every(k=>!(k in opts)||typeof opts[k]==='boolean')||
      ('wordFilter' in opts&&typeof opts.wordFilter!=='string')||
      ('translationMode' in opts&&![0,1,2,3].includes(opts.translationMode))||
      ('pace' in opts&&!Object.hasOwn(window.studySchedule.intervals,opts.pace)))return false;
    const filtered=window.studySchedule.clean(b.review.cards,k=>points.has(k));
    return Object.keys(filtered).length===Object.keys(b.review.cards).length;
  }
  const storeValues=b=>[b.imports,b.state,b.review,{libraryId:b.libraryId,updatedAt:b.updatedAt,events:b.events,plans:b.plans}].map(obj=>JSON.stringify(obj));
  // Local snapshots are also usable for rollback on browsers without directory access.
  function replace(store,values){
    const previous=keys.map(k=>store.getItem(k));
    function set(list){
      keys.forEach(k=>store.removeItem(k));
      list.forEach((v,i)=>{if(v!==null)store.setItem(keys[i],v)});
    }
    try{set(values)}
    catch(e){set(previous);throw e}
  }
  return {id,uid,keys,modes,targets,whole,phrase,separate,planError,validMeta,validBackup,storeValues,replace};
})();

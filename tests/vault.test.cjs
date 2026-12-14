'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {join,resolve}=require('node:path');
const {tmpdir}=require('node:os');
const {createHash}=require('node:crypto');
const {spawnSync}=require('node:child_process');
const root=resolve(__dirname,'..'),sample=join(root,'examples/sample-library');
const cli=join(root,'.agents/skills/cet6-library/scripts/library.cjs');
const ctx={window:{}};
for(const name of ['markdown','imports','schedule','vault'])vm.runInNewContext(fs.readFileSync(join(root,name+'.js'),'utf8'),ctx);
const V=ctx.window.studyVault;
const library=JSON.parse(fs.readFileSync(join(sample,'library.json'),'utf8'));
const delta=JSON.parse(fs.readFileSync(join(root,'examples/one-point.json'),'utf8'));
const original=library.backup;
test('示例库含六模块、两份有效清单，无个人记录，十份镜像的内容摘要可核对',()=>{
  const {b,index}=require(cli).load(sample);
  assert.equal(new Set(b.imports.map(v=>v.page)).size,6);
  assert.equal(b.events.length,0);
  assert.equal(b.plans.length,2);
  assert.equal(Object.keys(library.files).length,10);
  for(const [name,hash] of Object.entries(library.files)){
    assert.equal(createHash('sha256').update(fs.readFileSync(join(sample,name))).digest('hex'),hash);
  }
  for(const p of b.plans)assert.equal(V.planError(p,k=>index.get(k)),'');
  for(const page of new Set(b.imports.map(r=>r.page))){
    const rows=b.imports.filter(r=>r.page===page);
    assert.equal(fs.readFileSync(join(sample,'knowledge',page+'.md'),'utf8'),ctx.window.studyMarkdown(rows,{history:true}));
  }
});
test('禁止指定其他题的复盘点、错配的搭配、重复引用及伪造结果。旧单点可单独整句回顾',()=>{
  const {index}=require(cli).load(sample);
  const old={key:'old',focus:'into'};
  const pt=original.imports.find(r=>r.id==='urban-reuse').points[1].id;
  const check=(...items)=>V.planError({...delta,items},k=>k==='old'?old:index.get(k));
  assert.ok(check({knowledgeId:'urban-count',pointId:pt}));
  assert.ok(check({knowledgeId:'urban-reuse',pointId:pt,mode:'phrase'}));
  assert.equal(check({knowledgeId:'urban-reuse',mode:'phrase'}),'');
  assert.ok(check(...delta.items,...delta.items));
  assert.ok(check({knowledgeId:'words-0',result:true}));
  assert.equal(check({knowledgeId:'old',mode:'compare'},{knowledgeId:'old',mode:'cloze'}),'');
  assert.equal(check({knowledgeId:'words-0',mode:'recall'}),'');
});
test('早期复盘点保留所属版本的题目和批改，能穿插时不连续展示同一题',()=>{
  const older={en:'Turn A into B.',zh:'早期题目',note:'介词',topic:'改造'};
  const rows=V.targets({key:'A',zh:'新题目',en:'Look back.',note:'新批改',revisions:[{data:older}],
    points:[{id:'A',text:'into',en:older.en},{id:'A2',text:'back',en:'Look back.'}]});
  assert.equal(rows[0].note,older.note);
  assert.equal(rows[0].zh,older.zh);
  assert.equal(rows[1].note,'新批改');
  const order=V.separate([{key:'B'},{key:'C'},...rows,{key:'A3',origin:'A'}]);
  assert.equal(order.map(r=>r.origin||r.key).join(''),'ABACA');
});
test('备份损坏时禁止恢复，存储写至中途失败时还原所有旧键',()=>{
  assert.equal(V.validBackup(original,new Map()),true);
  for(const patch of [{version:1},{review:{cards:{},preferences:{paused:42}}},
    {review:{cards:{none:{due:'2026-03-16',step:0}},preferences:{}}},{state:{...original.state,stars:['unknown']}},
    {events:[{id:'f',at:original.updatedAt,day:'2026-03-16',knowledgeId:'urban-count',pointId:'urban-reuse',type:'review',source:'review',seconds:2,result:true,attempt:1}]}]){
    assert.equal(V.validBackup({...original,...patch},new Map()),false);
  }
  const map=new Map(V.keys.map((k,i)=>[k,'old'+i]));
  const before=Array.from(map);
  const store={getItem:k=>map.get(k)??null,removeItem:k=>map.delete(k),setItem:(k,v)=>{
    if(v==='overflow')throw Error('quota');
    map.set(k,v);
  }};
  assert.throws(()=>V.replace(store,['a','b','overflow','d']),/quota/);
  assert.deepEqual(Array.from(map),before);
});
test('Agent 只读检查及安全投递，不能写行为历史、破损索引或通过链接改外部目录',t=>{
  const dir=fs.mkdtempSync(join(tmpdir(),'cet6-check-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const lib=join(dir,'library.json'),file=join(dir,'in.json'),inbox=join(dir,'inbox');
  fs.copyFileSync(join(sample,'library.json'),lib);
  const before=fs.readFileSync(lib,'utf8');
  fs.mkdirSync(inbox);
  function run(obj,cmd='deliver'){
    fs.writeFileSync(file,JSON.stringify(obj));
    return spawnSync(process.execPath,[cli,cmd,dir,file],{encoding:'utf8'}).status;
  }
  assert.equal(run(delta,'check'),0);
  assert.equal(fs.readdirSync(inbox).length,0);
  assert.equal(run(delta),0);
  assert.equal(run({kind:'knowledge-delta',version:2,markdown:'- opportunity：机会'}),0);
  assert.notEqual(run({kind:'records',version:2,events:[]}),0);
  assert.equal(fs.readdirSync(inbox).length,2);
  assert.equal(fs.readFileSync(lib,'utf8'),before);
  fs.renameSync(inbox,join(dir,'elsewhere'));
  fs.symlinkSync(join(dir,'elsewhere'),inbox,'junction');
  assert.notEqual(run(delta),0);
  fs.writeFileSync(lib,before.replace('城市更新','随意改动'));
  assert.notEqual(run(delta,'check'),0);
});

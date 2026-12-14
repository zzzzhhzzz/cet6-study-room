'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const url=pathToFileURL(path.join(root,'index.html')).href+'#review';
const source=path.join(root,'examples/knowledge-v2.md'), planFile=path.join(root,'examples/agent-plan.json');
const cli=path.join(root,'.agents/skills/cet6-library/scripts/library.cjs');
const cmd=(...args)=>JSON.parse(execFileSync(process.execPath,[cli,...args],{encoding:'utf8'}));
const click=(p,action)=>p.locator(':is(dialog[open],body:not(:has(dialog[open]))) [data-do="'+action+'"]').first().click();
const here=async p=>p.evaluate(()=>Object.fromEntries(studyVault.keys.map((key,i)=>[['imports','state','review','personal'][i],JSON.parse(localStorage.getItem(key))])));
const json=data=>({name:'one.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
let browser;
before(async()=>{browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||undefined})});
after(async()=>browser?.close());
async function open(t,width=1366){
  const c=await browser.newContext({viewport:{width,height:820},timezoneId:'Asia/Shanghai',offline:true});
  const p=await c.newPage(),errors=[];
  p.setDefaultTimeout(5000);
  p.on('pageerror',err=>errors.push(err.message));
  t.after(async()=>{await c.close();assert.deepEqual(errors,[])});
  await p.clock.setFixedTime(new Date('2026-03-16T18:00:00+08:00'));
  await p.goto(url);
  return p;
}
async function choose(p,file){
  await click(p,'files');
  await p.setInputFiles('#vault-file',file);
}
const close=p=>click(p,'close');
async function collect(p){
  await choose(p,source);
  await p.selectOption('#first-review','today');
  assert.match(await p.innerText('#preview-md'),/新增 2 条.*2 处/);
  assert.equal((await here(p)).imports,null);
  await click(p,'importSave');
  await close(p);
}
async function backup(p){
  await click(p,'vault');
  const [d]=await Promise.all([p.waitForEvent('download'),click(p,'backup')]);
  const file=await d.path();
  await close(p);
  return {file,b:JSON.parse(fs.readFileSync(file,'utf8'))};
}
test('批改 → 私人知识 → Agent 组单 → 回忆与手记 → 读取结果，早到与同日回看不跳期',async t=>{
  const p=await open(t);
  await collect(p);
  const {imports,review}=await here(p);
  const [{id},translation]=imports, point=translation.points[1].id;
  assert.equal(id,'urban-count');
  assert.equal(translation.revisions.length,1);
  assert.equal(Object.keys(review.cards).length,3);
  assert.equal(cmd('check',(await backup(p)).file,planFile).items,2);
  await choose(p,planFile);
  await click(p,'planView:0');
  await click(p,'runPlan:0');
  assert.equal(await p.locator('.missing').count(),1);
  assert.doesNotMatch(await p.innerText('.recall-body'),/个人思考/);
  await click(p,'flip');
  await p.locator('.earlier summary').click();
  assert.match(await p.innerText('.earlier'),/个人思考/);
  await p.locator('.memo summary').click();
  await p.fill('#recall-note','我这次记起了用途的变化');
  await click(p,'rate:yes');
  await click(p,'flip');
  await click(p,'rate:no');
  await click(p,'openDesk');
  const {b,file}=await backup(p);
  assert.equal(b.events.length,2);
  assert.equal(cmd('events',file,'用途的变化')[0].planId,'urban-evening');
  assert.equal(cmd('find',file,'urban-reuse').personal.length,1);
  assert.equal(b.review.cards[point].due,'2026-03-16');
  assert.equal(b.review.cards['urban-reuse'].due,'2026-03-18');
  assert.equal(b.review.cards[id].due,'2026-03-17');
  assert.match(await p.innerText('.agent-line'),/今天已回看/);
  await click(p,'planView:0');
  await click(p,'repeatPlan:0');
  await click(p,'flip');
  await click(p,'rate:yes');
  await click(p,'openDesk');
  const next=await here(p);
  assert.equal(next.personal.events.at(-1).attempt,2);
  assert.equal(next.review.cards['urban-reuse'].step,1);
  await click(p,'timeline');
  await p.fill('#log-search','这次');
  assert.equal(await p.locator('#log article').count(),1);
  await close(p);
  await choose(p,source);
  await p.getByText('这些资料已经导入过了。').waitFor();
  await close(p);
  assert.deepEqual((await here(p)).imports,imports);
});
test('暂停内置计划，回看全部不冒充词句错点。用户确认恢复完整备份，损坏备份被拒',async t=>{
  const p=await open(t);
  await collect(p);
  const before=await here(p);
  await click(p,'plan');await click(p,'pausePlan');await close(p);
  assert.match(await p.innerText('.today-count'),/暂停/);
  const other={kind:'review-plan',version:2,id:'practice',title:'逐条对照',items:[
    {knowledgeId:'urban-reuse',mode:'compare'},{knowledgeId:'urban-reuse',pointId:'urban-reuse',mode:'cloze'}]};
  await choose(p,json(other));await click(p,'planView:0');await click(p,'runPlan:0');
  await click(p,'flip');await click(p,'rate:yes');
  await click(p,'openDesk');
  assert.match(await p.innerText('.agent-line'),/1 \/ 2/);
  const {b}=await backup(p);
  assert.equal(b.events[0].scope,'whole');
  assert.deepEqual(b.review.cards,before.review.cards);
  const fresh=await open(t);
  await choose(fresh,json({...b,state:{pos:null}}));
  await fresh.locator('#file-result:not(:empty)').waitFor();
  assert.equal((await here(fresh)).imports,null);
  await fresh.setInputFiles('#vault-file',json(b));
  await fresh.locator('[data-do=restore]').waitFor();
  assert.equal((await here(fresh)).imports,null);
  await Promise.all([fresh.waitForEvent('load'),click(fresh,'restore')]);
  const restored=await here(fresh);
  assert.deepEqual(restored.imports,b.imports);
  assert.deepEqual(restored.personal.events,b.events);
  assert.equal(restored.review.preferences.paused,true);
  assert.equal(await fresh.isVisible('#library-alert'),false);
});
test('个人专题与隐私分享，手机能筛选和预览，下载结果不含个人数据且可复用',async t=>{
  const p=await open(t,360);
  await collect(p);
  await click(p,'library');await click(p,'pick');
  await p.selectOption('#pick-page','translation');
  await p.fill('#pick-query','旧厂房');
  await click(p,'allHits');
  assert.equal(await p.innerText('#picked'),'已选 1 条');
  await click(p,'sharePreview');
  const text=await p.inputValue('.share-source');
  assert.doesNotMatch(text,/urban-reuse|个人思考|2026|原译|AI 推测|标签|亮点|pt-|批注/);
  assert.match(text,/into；have turned/);
  const [d]=await Promise.all([p.waitForEvent('download'),click(p,'downloadShare')]);
  assert.equal(fs.readFileSync(await d.path(),'utf8'),text);
  assert.ok(await p.locator('#panel').evaluate(el=>el.clientWidth>=el.scrollWidth-1));
  await click(p,'backPick');await click(p,'toTopic');
  await p.fill('#topic-name','周末回看');await click(p,'saveTopic');
  assert.equal((await here(p)).personal.plans[0].items.length,2);
  const q=await open(t);
  await choose(q,{name:'shared.md',mimeType:'text/markdown',buffer:Buffer.from(text)});
  await click(q,'importSave');
  const [item]=(await here(q)).imports;
  assert.equal(item.points.length,2);
  assert.equal(item.data.note,'');
});
test('旧浏览器升级保留原始快照、收藏和计划，不编造历史，可恢复原始存储',async t=>{
  const p=await open(t);
  const original=await p.evaluate(()=>{
    localStorage.clear();
    const db=createStudyImports(localStorage);
    db.add(db.preview('- amber：琥珀').items);
    const id=db.rows[0].id;
    localStorage.setItem(studyVault.keys[1],JSON.stringify({pos:{words:id},hard:[id],stars:[id],known:[],learnt:[],history:[id]}));
    localStorage.setItem(studyVault.keys[2],JSON.stringify({preferences:{pace:'slow'},cards:{[id]:{due:'2026-03-17',step:2}}}));
    return studyVault.keys.map(k=>localStorage.getItem(k));
  });
  await p.reload();
  const after=await here(p),key=after.imports[0].id;
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('cet6-study-room.before-v2'))),original);
  assert.deepEqual(after.personal.events,[]);
  assert.equal(after.review.cards[key].step,2);
  assert.deepEqual(after.state.stars,[key]);
  await click(p,'vault');await click(p,'rollback:0');
  await Promise.all([p.waitForEvent('load'),click(p,'applyOld:0')]);
  assert.deepEqual((await here(p)).imports,after.imports);
});
test('失效清单和伪造记录不入库',async t=>{
  const p=await open(t);
  await choose(p,planFile);
  await p.locator('#file-result:not(:empty)').waitFor();
  assert.match(await p.innerText('#file-result'),/找不到/);
  await p.setInputFiles('#vault-file',json({kind:'records',version:2,events:[]}));
  await p.getByText(/未恢复任何资料/).waitFor();
  assert.equal((await here(p)).personal.plans.length,0);
});

test('原始示例目录完整恢复，混合清单可按给定顺序复盘六模块',async t=>{
  const p=await open(t,390);
  await choose(p,path.join(root,'examples/sample-library/library.json'));
  await p.locator('[data-do=restore]').waitFor();
  await Promise.all([p.waitForEvent('load'),click(p,'restore')]);
  const {personal,imports}=await here(p);
  assert.equal(imports.length,16);
  assert.equal(personal.events.length,0);
  await click(p,'planView:1');
  await click(p,'runPlan:1');
  const ids=[];
  for(const entry of personal.plans[1].items){
    if(imports.find(r=>r.id===entry.knowledgeId)?.page==='listening'){
      assert.ok(await p.isVisible('[data-do="replayAudio"]'));
      await p.click('.recall-text summary');
      assert.equal(await p.locator('.recall-text li').count(),4);
    }
    await click(p,'flip');
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await click(p,'rate:yes');
    ids.push(entry.pointId||entry.knowledgeId);
  }
  assert.deepEqual((await here(p)).personal.events.map(e=>e.pointId),ids);
  assert.equal(new Set(ids.map(id=>imports.find(r=>r.id===id||r.points?.some(pt=>pt.id===id)).page)).size,6);
});
test('会了只做标记，实际回忆才会同时结清清单和内置任务',async t=>{
  const p=await open(t);
  await collect(p);
  await choose(p,planFile);await close(p);
  async function word(){
    await click(p,'library'); await click(p,'manage');
    await click(p,'jump:urban-count');
  }
  await word();
  await click(p,'know');
  let {review,personal}=await here(p);
  assert.equal(review.cards['urban-count'].step,0);
  assert.equal(personal.events.at(-1).type,'mark');
  await word();
  await p.click('.word');
  await click(p,'memory:yes');
  ({review,personal}=await here(p));
  assert.equal(review.cards['urban-count'].step,1);
  assert.equal(personal.events.at(-1).attempt,1);
  await click(p,'navigate:review');
  await p.waitForSelector('.agent-line');
  assert.match(await p.innerText('.agent-line'),/1 \/ 2/);
});
test('升级时原始排期损坏会阻止保存和连接，不覆盖原数据',async t=>{
  const p=await open(t);
  const old=await p.evaluate(()=>{
    localStorage.clear();
    const damaged=JSON.stringify({cards:{'words-0':{due:'bad',step:1}}});
    localStorage.setItem(studyVault.keys[2],damaged);
    return damaged;
  });
  await p.reload();
  assert.ok(await p.isVisible('#library-alert'));
  await click(p,'vault');
  assert.equal(await p.locator('[data-do=connect]').count(),0);
  assert.equal(await p.evaluate(()=>localStorage.getItem(studyVault.keys[2])),old);
  assert.equal((await here(p)).personal,null);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {webcrypto} = require('node:crypto');

const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const context = {window:{}, crypto:webcrypto};
for (const name of ['markdown.js', 'imports.js']) vm.runInNewContext(read(name), context);
const {createStudyImports, parseStudyMarkdown, studyMarkdown, validStudyImport, validStudyImports} = context.window;
const plain = x => JSON.parse(JSON.stringify(x));

function start(initial) {
  let text = initial && JSON.stringify(initial);
  const storage = {
    getItem:() => text ?? null, setItem:(_,s) => { text=s; }, removeItem:() => { text=null; }
  };
  return {db:createStudyImports(storage), load:()=>createStudyImports(storage)};
}

function add(db, md, day='2026-03-26') {
  const {items,errors} = db.preview(md);
  assert.deepEqual(plain(errors), []);
  return db.add(items,day);
}
const sentence = 'They have turned a factory into a library.';
const table = (...rows) => ['## 翻译','编号|日期|标签|主题|中文|英文|复盘点|提示',
  '---|---|---|---|---|---|---|---', ...rows.map(row=>'|'+row+'|')].join('\n');

test('批改版本支持显式编号、标签、日期及同条多个复盘点，预览不落盘', () => {
  const {db,load} = start();
  const md = table(
    'train_a|2026-03-25|语法，时态|阅读|改造|' + sentence + '|INTO；into|【原译】第一次',
    'train_a|2026-03-26|介词|城市|改造|' + sentence + '|have turned；into|【改进】第二次'
  );
  const {items,errors} = db.preview(md);
  assert.deepEqual(plain(errors), []);
  assert.equal(items.length, 1);
  assert.equal(items[0].id, 'train_a');
  assert.equal(items[0].addedFocuses, 2);
  assert.equal(items[0].data.date, '2026-03-26');
  assert.equal(items[0].data.tags, '介词');
  assert.equal(items[0].data.focus, 'have turned');
  assert.deepEqual(plain(items[0].data.focuses), ['have turned','into']);
  assert.equal(load().rows.length, 0);
  const [record] = db.add(items, '2026-03-26');
  assert.equal(record.points.length, 2);
  assert.equal(record.points[0].id, 'train_a');
  assert.equal(record.points[0].text, 'into');
  assert.match(record.points[1].id, /^pt-[a-f0-9]{24}$/);
  assert.equal(record.revisions[0].data.note, '【原译】第一次');
  assert.equal(load().preview(md).skipped, 2);
  assert.equal(load().preview(md).items.length, 0);
  const again = start().db;
  const [copy] = add(again,studyMarkdown([record],{history:true}));
  assert.deepEqual(plain(copy.data),plain(record.data));
  assert.deepEqual(plain(copy.revisions),plain(record.revisions));
});

test('旧单点自动保留原编号和收录日，新增点沿用自己的编号，修订稿不抹去旧语境', () => {
  const old = {page:'translation',id:'md-aabbccddaabbccddaabbccdd-0',addedOn:'2026-01-01',
    data:{zh:'改造',en:sentence,focus:'into',topic:'城市',note:'原稿',phrases:[['a factory','一座工厂']]}};
  const {db,load} = start([old]);
  const md = table('||||改造|'+sentence+'|have turned|时态');
  const preview = db.preview(md);
  assert.equal(preview.items[0].mergeId, old.id);
  assert.equal(preview.items[0].addedFocuses, 1);
  assert.deepEqual(plain(load().rows), [old]);
  const [first] = db.add(preview.items,'2026-02-01');
  assert.equal(first.id, old.id);
  assert.equal(first.addedOn, '2026-01-01');
  assert.equal(first.points[0].id, old.id);
  assert.equal(first.points[1].text, 'have turned');
  assert.equal(first.data.topic, '城市');
  assert.deepEqual(plain(first.data.phrases),old.data.phrases);
  const [second] = add(db, table(old.id+'|||文化|改造后的图书馆|The building is now a library.|building|新稿'), '2026-03-01');
  assert.equal(second.updatedOn, '2026-03-01');
  assert.deepEqual(plain(second.revisions.map(r=>r.addedOn)), ['2026-01-01','2026-02-01']);
  assert.deepEqual(plain(second.points.slice(0,2)), plain(first.points));
  assert.equal(second.points[0].en, sentence);
  assert.equal(second.points.length, 3);
  assert.equal(load().rows.length, 1);
  assert.equal(load().rows[0].id, old.id);
  assert.equal(load().preview(studyMarkdown([second],{history:true})).items.length,0);
  assert.equal(load().preview(table(old.id+'|||城市|改造|'+sentence+'|into|原稿')).items.length,0);
});

test('显式编号优先；无编号时唯一原题给出合并候选，重名和跨模块冲突要求消歧', () => {
  const {db} = start();
  const [a,b] = add(db,table('rec1||||同题|First answer.|First|批注','rec2||||同题|Second answer.|Second|批注'));
  assert.notEqual(a.id,b.id);
  assert.equal(db.preview(table('||||同题|First answer.|answer|新批注')).items[0].mergeId,a.id);
  const mixed = db.preview(table('||||同题|Another answer.|Another|批注'));
  assert.equal(mixed.items.length,0);
  assert.match(mixed.errors[0].message,/编号/);
  const cross = db.preview('## 单词\n编号|单词|释义\n---|---|---\nrec1|city|城市');
  assert.equal(cross.items.length,0);
  assert.equal(cross.errors[0].line,4);
  const {errors} = parseStudyMarkdown(table('r1||||同题|Answer.|Answer|批注')+
    '\n## 单词\n编号|单词|释义\n---|---|---\nr1|city|城市');
  assert.equal(errors[0].line,8);
  const {db: fresh} = start();
  const [row] = add(fresh,table('||||同题|New answer.|New|一','||||同题|Revised answer.|Revised|二'));
  assert.equal(fresh.rows.length,1);
  assert.equal(row.revisions[0].data.note,'一');
  assert.equal(row.data.note,'二');
  assert.equal(row.points[0].id,row.id);
  assert.equal(row.points.length,2);
});

test('保留多个词义、不同批注及有依据的作答变化，当前版本可独立回读', () => {
  const {db} = start();
  const md = ['## 单词','单词|释义|提示|搭配|标签','---|---|---|---|---',
    'bank|银行|提示一|local bank=当地银行|日常','bank|河岸|提示二|river bank=河岸|自然',
    '## 阅读','原文|问题|A|B|C|D|答案|解析|提示','---|---|---|---|---|---|---|---|---',
    'Blue.|What?|red|blue|pink|gold|A|解析一|学生选项','Blue.|What?|red|blue|pink|gold|B|解析二|修订'].join('\n');
  const [w,q] = add(db,md);
  assert.equal(w.revisions[0].data.zh,'银行');
  assert.equal(w.data.note,'提示二');
  assert.equal(q.data.answer,1);
  assert.equal(q.revisions[0].data.note,'解析一 学生选项');
  assert.equal(db.preview(md).items.length,0);
  const again = start().db;
  const round = add(again,studyMarkdown(db.rows));
  assert.equal(round.length,2);
  assert.equal(round[0].id,w.id);
  assert.equal(round[1].data.note,'解析二 修订');
});

test('六模块可读写，分享包按公开字段重建，保留复盘点，去掉私人数据和未知字段', () => {
  const {db} = start();
  const source = read('examples/import-template.md');
  const originals = add(db,source);
  const mirror = studyMarkdown(originals);
  assert.equal(db.preview(mirror).items.length,0);
  const privacy = '私密字段';
  const draft = plain(originals).map(r=> {
    r.data.note=privacy; r.data.tags=privacy; r.data.date='2026-02-01'; r.data.topic=privacy;
    for (const pair of r.data.phrases || []) pair.push(privacy);
    r.originalDraft=privacy; r.revisions=[{data:{...r.data,zh:privacy}}];
    if (r.page === 'words') {
      r.data.cn=privacy; r.data.en=privacy; r.data.phonetic=privacy; r.data.pos=privacy; r.data.group=privacy;
    }
    return r;
  });
  const md = studyMarkdown(draft,{share:true,history:true});
  for (const item of draft) assert.ok(!md.includes(item.id));
  assert.doesNotMatch(md,/私密字段|2026-02-01|提示|解析|编号|标签|日期|英文例句|中文例句/);
  const copy = add(start().db,md);
  assert.equal(copy.length,originals.length);
  for (const i of originals.keys()) {
    assert.equal(copy[i].page,originals[i].page);
    const d = copy[i].data;
    assert.equal(d.topic,'共享知识');
    assert.equal(d.answer,originals[i].data.answer);
    assert.equal(d.focus,originals[i].data.focus);
    assert.deepEqual(plain(d.phrases || []),plain(originals[i].data.phrases || []));
  }
});

test('编号与备份校验拒绝冒名系统记录、原型键、非法日期、跨行文本和伪造的复盘点', () => {
  const bad = ['words-42','exam-0','pt-other','constructor','prototype','__proto__','bad:id','x/y','too long'];
  const {items,errors} = parseStudyMarkdown(table(...bad.map(id=>id+'||||句|One.|One|错'),
    'ok|2025-02-29|||句|One.|One|错','v1|2024-02-29|||句|One.|On|错','v2|2024-02-29|||句|One.|One|对'));
  assert.equal(items.length,1);
  assert.equal(errors.length,bad.length+2);
  const db = start().db;
  const [ok] = add(db,table('abc||||改造|'+sentence+'|into；factory|说明'));
  assert.equal(validStudyImport(plain(ok)),true);
  assert.equal(validStudyImports([ok,ok]),false);
  for (const change of [
    x=>x.data.en='<b>bad</b>', x=>x.data.note='hello\n## 翻译', x=>x.data.tags='abc@example.com',
    x=>x.data.date='2025-02-29', x=>x.page='unknown', x=>x.id='words-7', x=>x.data.score=100,
    x=>x.points[1].id=x.id, x=>x.points[1].text='another', x=>x.points[1].en='A different factory.',
    x=>x.data.focuses=[x.data.focus,x.data.focus], x=>x.revisions=[{data:x.data,score:100}],
    x=>x.data.note='hello\u2028## 单词',x=>Object.setPrototypeOf(x.data,{injected:'yes'}),
    x=>Object.defineProperty(x.data,'__proto__',{value:{},enumerable:true})
  ]) {
    const bad=plain(ok);
    change(bad);
    assert.equal(validStudyImport(bad),false);
  }
  assert.equal(start([{...ok,score:100}]).db.rows.length,0);
  assert.equal(validStudyImport(null),false);
});

test('含竖线、日期、标签和长数字的系统编号可以往返，不将编号当作联系方式', () => {
  const db = start().db;
  const [row] = add(db,table('md-123456789012345678901234-0|2026-03-01|笔记|日常|甲\\|乙|Two words.|Two|【对照】甲\\|乙'));
  assert.equal(row.data.zh,'甲|乙');
  assert.equal(row.data.note,'【对照】甲|乙');
  assert.equal(db.preview(studyMarkdown([row])).items.length,0);
});

test('全套内置题可以同时分享并离线重新导入，无编号冲突或缺失', () => {
  const builtins = {window:{}};
  for (const source of ['words','sentences','drills']) vm.runInNewContext(read('content/'+source+'.js'), builtins);
  const {WORDS, TRANSLATIONS, WRITING, DRILLS} = builtins.window;
  const rows = Object.entries({words:WORDS, translation:TRANSLATIONS, writing:WRITING, ...DRILLS})
    .flatMap(([page, list]) => list.map(data => ({page, ...data})));
  const md = studyMarkdown(rows,{share:true});
  const imported = add(start().db,md);
  assert.equal(imported.length, rows.length);
  assert.ok(imported.every(row=>row.id.startsWith('md-')));
});

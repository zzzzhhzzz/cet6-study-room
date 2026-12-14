'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const {spawnSync} = require('node:child_process');
const {createHash, webcrypto} = require('node:crypto');

const project = path.resolve(__dirname, '../../../..');
const read = name => fs.readFileSync(path.join(project,name), 'utf8');
const example = 'examples/knowledge-v2.md';
function check(args, input, code = 0) {
  const {status, stdout, stderr} = spawnSync(process.execPath, [path.join(__dirname,'check.cjs'), ...args],
    {cwd:project, encoding:'utf8', input});
  assert.equal(status,code,stdout + stderr);
  return stdout + stderr;
}

test('旧模板、标准输入和 JSON 增量共用网页预览，不把两轮批改算成两题', () => {
  assert.match(check(['examples/import-template.md','--project','.']), /可导入 14 条/);
  assert.match(check(['-'],read('examples/translation-review.md')), /新增 2 条.*新复盘点 1 处/);
  assert.match(check([example]), /新增 2 条.*1 个早期版本.*新复盘点 2 处/);
  const delta = {version:2,kind:'knowledge-delta',markdown:read(example)};
  assert.match(check(['-'],JSON.stringify(delta)), /单词 1 · 翻译 1/);
  check(['-'],JSON.stringify({...delta,version:1}),1);
  check(['-'],JSON.stringify({...delta,kind:'records'}),1);
  const error = check(['-'],'- blocked：private@example.org',1);
  assert.match(error,/第 1 行/);
  assert.doesNotMatch(error,/private/);
});

test('用已有资料夹和完整备份比对，跳过重复、识别更新、拒绝坏索引，不写磁盘', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'cet6-check-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const context = {window:{},crypto:webcrypto};
  for (const file of ['markdown.js','imports.js']) vm.runInNewContext(read(file),context);
  const db = context.window.createStudyImports({getItem:()=>null,setItem(){}});
  const imports = db.add(db.preview(read(example)).items);
  const backup = {version:2,kind:'backup',libraryId:'demo',imports};
  const body = {version:2,kind:'library',libraryId:'demo',backup};
  const hash = createHash('sha256').update(JSON.stringify(body)).digest('hex');
  const copy = path.join(dir,'backup.json'), index = path.join(dir,'library.json');
  fs.writeFileSync(copy,JSON.stringify(backup));
  fs.writeFileSync(index,JSON.stringify({...body,hash}));
  const repeat = check([example,'--library',dir]);
  assert.match(repeat,/可导入 0 条.*重复 3 条/);
  const changed = read(example).replace('into 用对了','介词改对了');
  for (const file of [copy,index]) {
    const preview = check(['-','--library',file,'--project','.'],changed);
    assert.match(preview,/新增 0 条，追加 1 条.*新复盘点 0 处/);
    assert.doesNotMatch(preview,/介词改对了/);
  }
  assert.equal(fs.readFileSync(copy,'utf8'),JSON.stringify(backup));
  assert.equal(fs.readFileSync(index,'utf8'),JSON.stringify({...body,hash}));
  assert.deepEqual(fs.readdirSync(dir).sort(),['backup.json','library.json']);
  fs.writeFileSync(index,JSON.stringify({...body,hash:'changed'}));
  check([example,'--library',dir],undefined,2);
  imports[0].data.note = '<script>bad</script>';
  fs.writeFileSync(copy,JSON.stringify(backup));
  check([example,'--library',copy],undefined,2);
});

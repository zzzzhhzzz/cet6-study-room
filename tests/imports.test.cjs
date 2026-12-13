const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {webcrypto} = require('node:crypto');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const context = {window:{}, crypto:webcrypto};
for (const file of ['markdown.js','imports.js']) vm.runInNewContext(read(file),context);
const create = context.window.createStudyImports;
function local(){
  const items = new Map();
  return {
    getItem:key=>items.get(key)??null,
    setItem:(key,value)=>items.set(key,value),
    removeItem:key=>items.delete(key),
    size:()=>items.size
  };
}

test('预览不落盘，确认后保存六个模块，重载不会重复导入', () => {
  const disk = local(), first = create(disk);
  const source = read('examples/import-template.md');
  const preview = first.preview(source);
  assert.equal(disk.size(),0);
  const added = first.add(preview.items);
  assert.equal(added.length,14);
  const second = create(disk);
  assert.equal(second.rows.length,14);
  assert.equal(second.preview(source).skipped,14);
  assert.equal(second.preview(source).items.length,0);
  assert.equal(new Set(second.rows.map(r=>r.id)).size,14);
  second.remove(new Set(added.filter(r=>r.page==='words').map(r=>r.id)));
  assert.equal(create(disk).rows.length,8);
  assert.equal(second.preview(source).items.length,6);
  second.remove(new Set(second.rows.map(r=>r.id)));
  assert.equal(disk.size(),0);
});

test('只保存识别出的学习字段，不保存正文外的笔记', () => {
  const disk = local(), store = create(disk);
  const {items}=store.preview('# 词汇\n\n其他笔记\n- nuance：细微差别\n');
  store.add(items);
  const saved = JSON.stringify(create(disk).rows);
  assert.match(saved,/nuance/);
  assert.doesNotMatch(saved,/其他笔记/);
});

test('存储空间不足或另一个标签页已写入时不覆盖其他数据', () => {
  const disk=local(), first=create(disk), second=create(disk);
  const {items}=first.preview('- insight：洞见');
  first.add(items);
  assert.throws(()=>second.add(items),/刷新/);
  disk.setItem=()=>{throw new Error('quota')};
  assert.throws(()=>first.add(first.preview('- develop：发展').items),/保存失败/);
  assert.equal(first.rows.length,1);
  assert.equal(create(disk).rows[0].data.word,'insight');
});

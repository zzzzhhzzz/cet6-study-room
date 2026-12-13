const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const data = {};
for (const file of ['words', 'sentences', 'drills']) {
  const source = fs.readFileSync(path.join(__dirname, '..', 'content', file + '.js'), 'utf8');
  vm.runInNewContext(source, {window: data}, {timeout: 2000});
}

function filled(...values) {
  for (const s of values) assert.ok(typeof s === 'string' && s.trim().length > 0);
}
function phrases(row, size) {
  assert.equal(row.phrases.length, size);
  assert.equal(new Set(row.phrases.map(pair => pair[0])).size, size);
  for (const [en, zh] of row.phrases) filled(en, zh);
}

test('词条唯一，例句与翻译成对出现', () => {
  const seen = new Set();
  for (const entry of data.WORDS) {
    filled(entry.word, entry.zh, entry.group);
    const id = entry.word.toLowerCase().trim();
    assert.ok(!seen.has(id), id);
    seen.add(id);
    assert.equal(Boolean(entry.en), Boolean(entry.cn));
  }
  assert.ok(seen.size >= 6);
});

test('每条翻译有四组搭配，每篇作文覆盖三个段落', () => {
  for (const item of data.TRANSLATIONS) {
    filled(item.en, item.zh, item.note, item.topic);
    phrases(item, 4);
  }
  const topics = new Set(data.WRITING.map(item => item.topic));
  for (const topic of topics) {
    const article = data.WRITING.filter(item => item.topic === topic);
    assert.deepEqual([...new Set(article.map(item => item.paragraph))], [1, 2, 3]);
    for (const item of article) {
      filled(item.zh, item.en, item.note);
      assert.ok(item.phrases.length >= 3);
    }
  }
});

test('阅读、模拟、听力的四个选项互不重复，答案下标有效', () => {
  for (const name of ['reading', 'exam', 'listening']) {
    assert.ok(data.DRILLS[name].length);
    for (const item of data.DRILLS[name]) {
      filled(item.topic, item.en, item.question, item.note, ...item.choices);
      assert.equal(item.choices.length, 4);
      assert.equal(new Set(item.choices).size, 4);
      assert.ok(Number.isInteger(item.answer) && item.answer >= 0 && item.answer < 4);
      phrases(item, 4);
    }
  }
});

test('学习数据不包含路径、联系方式、外链和嵌入标记', () => {
  assert.doesNotMatch(JSON.stringify(data), /https?:|file:\/\/|\/(?:Users|home)\/|[\w.+-]+@[\w.-]+\.[a-z]+|\d{8,}|<\/?[a-z]+[\s>]/i);
});

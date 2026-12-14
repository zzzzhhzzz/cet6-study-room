const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const context = {window: {}};
vm.runInNewContext(read('markdown.js'), context, {timeout: 1000});
const parse = text => JSON.parse(JSON.stringify(context.window.parseStudyMarkdown(text)));
const focusIndex = context.window.studyFocusIndex;
const lines = (...rows) => parse(rows.join('\n'));
const drillHeader = '原文 | 问题 | A | B | C | D | 答案';
const drillDivider = '--- | --- | --- | --- | --- | --- | ---';

test('示例在没有 DOM、网络、文件和存储接口的环境中可完整导入', () => {
  const {items, errors, skipped} = parse(read('examples/import-template.md'));
  assert.deepEqual(errors, []);
  assert.equal(skipped, 0);
  assert.deepEqual([...new Set(items.map(i => i.page))].sort(),
    ['exam', 'listening', 'reading', 'translation', 'words', 'writing']);
  for (const {page, data} of items) {
    assert.ok(data.topic);
    assert.ok(!('key' in data || 'page' in data || 'id' in data));
    if (page === 'words') {
      assert.ok(data.zh && data.word && data.group === data.topic);
    } else {
      assert.ok(data.en && Array.isArray(data.phrases) && data.phrases.length <= 4);
    }
  }
  assert.deepEqual(items.filter(r => r.page === 'writing').map(r => r.data.paragraph), [1, 2, 3]);
});

test('无标题词表、无外框表格、对齐标记、转义竖线和快捷列表可混排', () => {
  const {items, errors, skipped} = parse('\uFEFF' + [
    '释义 | 单词 | 未知列', ':---|---:|:---:', '甲\\|乙 | **either** | 无关内容',
    '', '- Either：任一个', '- either：任一个', '- data: 数据', '- try out | 试用', '- **follow-up**：后续的'
  ].join('\r\n'));
  assert.deepEqual(errors, []);
  assert.equal(skipped, 1);
  assert.deepEqual(items.map(r => r.data.word), ['either', 'Either', 'data', 'try out', 'follow-up']);
  assert.deepEqual(items[0].data, {word: 'either', zh: '甲|乙', group: '我的导入', topic: '我的导入',
    en: '', cn: '', pos: '', phonetic: ''});
});

test('只读取白名单字段，未知列无法设置页面、记录标识或原型', () => {
  const {items, errors} = lines('## 单词闪卡', '|单词|释义|分组|__proto__|key|page|constructor|',
    '|---|---|---|---|---|---|---|', '|first|第一|顺序|x|id|reading|x|');
  assert.deepEqual(errors, []);
  assert.deepEqual(items, [{page: 'words', data: {word: 'first', zh: '第一', group: '顺序',
    topic: '顺序', pos: '', phonetic: '', en: '', cn: ''}}]);
});

test('忽略元数据、注释、带围栏和缩进的代码、HTML 区块及普通笔记', () => {
  const {items, errors} = lines('---', '- title：未公开', '---', '# 练习',
    '<!--', '## 单词', '- hidden：不应出现', '-->',
    '````markdown', '```', '- code：不应出现', '````', '~~~', '- code：不应出现', '~~~',
    '    - indented：不应出现', '\t- tab：不应出现', '<pre>', '- code：不应出现', '</pre>',
    '## 日记', '- plan：明天的活动', '待办事项和其他段落', '## 词汇',
    '- visible：可见<!--隐藏片段-->', '<!--先隐藏-->- public：公开');
  assert.deepEqual(errors, []);
  assert.deepEqual(items.map(i => [i.data.word, i.data.zh]), [['visible', '可见'], ['public', '公开']]);
});

test('防止链接、图片、HTML、路径或联系方式进入输出，报错不回显内容', () => {
  const rejected = ['<b>标签</b>', '![截图](pic.png)', '[[个人资料]]', '[链接](destination)',
    '[引用][id]', 'https' + '://example.invalid/path', 'name' + '@example.invalid',
    'file' + ':///notes', 'javascript' + ':void(0)', '1234' + '5678'];
  const {errors, items} = lines('## 单词', '|单词|释义|', '|---|---|',
    ...rejected.map(s => '|blocked|' + s + '|'), '|safe|安全的|');
  assert.deepEqual(errors.map(e => e.line), rejected.map((_, i) => i + 4));
  assert.equal(items.length, 1);
  assert.equal(items[0].data.word, 'safe');
  assert.ok(rejected.every(s => !JSON.stringify({errors, items}).includes(s)));
});

test('翻译与作文共享可选搭配和提示，句对按模块去重，段落可留空', () => {
  const {items, errors, skipped} = lines('## 翻译练习', '中文|英文|搭配|提示', '---|---|---|---',
    '春天来了。|Spring is here.|spring=春天；is here=来了|注意时态',
    '春天来了。|SPRING IS HERE.|spring=春天；is here=来了|注意时态', '下雨了。|It rains.', '## 作文', '中文|英文|段落', '---|---|---',
    '春天来了。|Spring is here.', '花开了。|Flowers bloom.|主体', '草绿了。|Grass turns green.|结尾');
  assert.deepEqual(errors, []);
  assert.equal(skipped, 1);
  assert.deepEqual(items[0].data.phrases, [['spring', '春天'], ['is here', '来了']]);
  assert.deepEqual(items[1].data, {zh: '下雨了。', en: 'It rains.', topic: '我的导入', phrases: [], note: ''});
  assert.deepEqual(items.slice(2).map(i => i.data.paragraph), [1, 2, 3]);
});

test('批改样例的遮盖位置来自纠错点，保留其余语境和原译', () => {
  const {items, errors} = parse(read('examples/translation-review.md'));
  assert.deepEqual(errors, []);
  const {en, focus, note} = items.find(item => item.page === 'translation').data;
  assert.equal(focus, 'into');
  const start = focusIndex(en, focus);
  assert.equal(en.slice(0, start) + '___' + en.slice(start + focus.length),
    'In recent years, more and more cities have turned abandoned factories ___ public spaces.');
  assert.match(note, /factories to public spaces/);
});

test('翻译和写作从参考英文保留复盘点原貌，空列保持旧数据结构', () => {
  const {items, errors} = lines('## 翻译', '中文|英文|复盘点', '---|---|---',
    '桥|A bridge is here.|BRIDGE', '门|A door is here.|',
    '## 写作', '复盘点|中文|英文', '---|---|---',
    'to take|通勤|Many choose to take the subway to work.');
  assert.deepEqual(errors, []);
  assert.equal(items[0].data.focus, 'bridge');
  assert.ok(!('focus' in items[1].data));
  assert.equal(items[2].data.focus, 'to take');
  assert.equal(focusIndex(items[2].data.en, 'TO TAKE'), 12);
  assert.equal(focusIndex('Into the city.', 'into'), 0);
  assert.equal(focusIndex('“It’s ready.”', 'it’s'), 1);
  assert.equal(focusIndex('Not into Into.', 'into'), -1);
  assert.equal(focusIndex('had had had', 'had had'), -1);
  assert.equal(focusIndex('He cannot go.', ''), -1);
  assert.equal(focusIndex('high-speed', 'high'), -1);
  assert.equal(focusIndex("don't", 'don'), -1);
  assert.equal(focusIndex('today, to work', 'to'), 7);
  assert.equal(focusIndex('go', undefined), -1);
});

test('不确定的复盘点只报对应行，不静默改挖其他词或回显敏感字段', () => {
  const {items, errors} = lines('## 翻译', '中文|英文|复盘点', '---|---|---',
    '重复|To be or not to be.|to',
    '片段|They worked together.|work',
    '省略|Turn it into a park.|turn … into',
    '链接|Time flies.|https://example.invalid',
    '完整|Turn it into a park.|into');
  assert.deepEqual(errors.map(e => e.line), [4, 5, 6, 7]);
  assert.ok(errors.every(e => e.message.includes('复盘点')));
  assert.ok(!JSON.stringify(errors).includes('example.invalid'));
  assert.equal(items.length, 1);
  assert.equal(items[0].data.focus, 'into');
});

test('部分行出错时只保留合法行，报告实际行号', () => {
  const {errors, items} = lines('## 作文', '中文|英文|搭配|段落', '---|---|---|---',
    '甲|One|bad|主体', '乙|Two|a=甲；b=乙；c=丙；d=丁；e=戊|主体',
    '丙|Three||结束', '丁|||结尾', '戊|Five|five=五|主体|多余',
    '己|Six|six=六|开头', '## 单词', '|单词|词性|', '|---|---|', '|other|adj.|',
    '', '单词|单词|释义', '---|---|---', '', '- okay：好的');
  assert.deepEqual(errors.map(e => e.line), [4, 5, 6, 7, 8, 11, 15]);
  assert.ok(errors.every(e => /[\u3400-\u9fff]/.test(e.message)));
  assert.deepEqual(items.map(i => i.data.zh), ['己', '好的']);
});

test('阅读、模拟和听力四选一答案转下标，题目不混淆', () => {
  const sample = 'The book is blue.|What color?|Red|Blue|Green|Yellow|B';
  const {items, errors, skipped} = lines('## 仔细阅读', drillHeader, drillDivider,
    sample, sample, 'Same.|Which?|One|Two|Three|Four|A', 'Same.|Who?|One|Two|Three|Four|D',
    'Same.|Error?|One|Two|Three|Four|AB', 'Same.|Error?|One|Two|Three|Three|A',
    '## 模拟', drillHeader, drillDivider, sample, '## 听力练习', drillHeader, drillDivider,
    'Same.|Which?|One|Two|Three|Four|C');
  assert.equal(skipped, 1);
  assert.deepEqual(errors.map(e => e.line), [8, 9]);
  assert.deepEqual(items.map(i => i.data.answer), [1, 0, 3, 1, 2]);
  assert.deepEqual(items.map(i => i.page), ['reading', 'reading', 'reading', 'exam', 'listening']);
  assert.deepEqual(items[0].data, {topic: '我的导入', en: 'The book is blue.', question: 'What color?',
    choices: ['Red', 'Blue', 'Green', 'Yellow'], answer: 1, note: '', phrases: []});
});

test('长篇阅读保留全文，超限行不会损坏后续条目', () => {
  const passage = 'A long sentence. '.repeat(700).trim();
  const {items, errors} = lines('## 阅读', drillHeader, drillDivider, 'a'.repeat(32769),
    passage + '|Which?|One|Two|Three|Four|A');
  assert.equal(items[0].data.en, passage);
  assert.deepEqual(errors.map(e => e.line), [4]);
  assert.ok(parse('a'.repeat(2 * 1024 * 1024 + 1)).errors.length);
  assert.ok(parse(null).errors.length);
  assert.deepEqual(parse(''), {items: [], errors: [], skipped: 0});
});

test('记录上限只统计新条目，重复项和结尾说明不误报超限', () => {
  const words = Array.from({length: 10000}, (_, i) => 'word' + i + '|单词');
  const source = ['单词|释义', '---|---', ...words, '', '- Test：练习'].join('\n');
  const {items, errors} = parse(source);
  assert.equal(items.length, 10000);
  assert.equal(errors[0].line, 10004);
  const atLimit = lines('单词|释义', '---|---', ...words, words[0], '', '练习完毕。');
  assert.equal(atLimit.skipped, 1);
  assert.deepEqual(atLimit.errors, []);
});

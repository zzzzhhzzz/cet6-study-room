// Optional integration tests. Install Playwright separately, then run
// BROWSER_CHANNEL=msedge node tests/review.browser.js (or omit channel for Chromium).
const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const path = require('node:path');
const {pathToFileURL} = require('node:url');

const root = path.join(__dirname, '..');
const url = pathToFileURL(path.join(root, 'index.html')).href;
let browser;
before(async () => {
  browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || undefined});
});
after(async () => { await browser?.close(); });

// Five minutes after midnight in Shanghai, while UTC is still on the previous date.
const setDay = (page, day) => page.clock.setFixedTime(new Date(day + 'T00:05:00+08:00'));
const click = (page, action, scope = '') => page.locator(scope + ' [data-do="' + action + '"]').click();
const play = (page, action) => page.locator('[data-fg="' + action + '"]').click();
const stored = (page, key) => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
const rows = page => stored(page, 'cet6-study-room.imports.v1');
const plan = async page => (await stored(page, 'cet6-study-room.review.v1'))?.cards ?? {};

async function open(t, route) {
  const context = await browser.newContext({
    timezoneId: 'Asia/Shanghai', offline: true, viewport: {width: 1366, height: 768}
  });
  const errors = [];
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', e => errors.push(e.message));
  await setDay(page, '2026-12-31');
  await page.goto(url + '#' + route);
  await page.locator('body[data-page="' + route + '"]').waitFor();
  return page;
}

test('批改样例只在确认后入库，按日期回看，跨年到期后按回忆结果排期', async t => {
  const page = await open(t, 'review');
  await click(page, 'sample');
  assert.equal(await rows(page), null);
  assert.equal(await page.inputValue('#first-review'), 'tomorrow');
  await page.click('#preview-md summary');
  await page.locator('#md-rows li').first().waitFor();
  assert.match(await page.innerText('#md-rows'), /复盘点「into」/);
  await click(page, 'importSave');
  assert.match(await page.innerText('#import-summary'), /明天/);
  const [translation, word] = await rows(page);
  assert.equal(translation.data.focus, 'into');
  assert.equal(word.addedOn, '2026-12-31');
  const beforeReview = await plan(page);
  assert.deepEqual(beforeReview[translation.id], {due:'2027-01-01', step:0});
  await click(page, 'openDesk', '#panel');
  assert.match(await page.innerText('.collection'), /今天/);
  assert.equal(await page.innerText('.today-count em'), '00');
  await click(page, 'day:1');
  assert.equal(await page.innerText('.today-count em'), '02');
  await click(page, 'recap:0');
  assert.match(await page.innerText('.recall-line'), /abandoned factories\s+public spaces/);
  assert.doesNotMatch(await page.innerText('.recall-line'), /\binto\b/i);
  await click(page, 'flip');
  assert.equal(await page.innerText('.recall-line strong'), 'into');
  assert.match(await page.innerText('.recall-result'), /【原译】.*factories to public spaces/);
  await click(page, 'rate:yes');
  assert.equal((await plan(page))[translation.id].step, 0);
  await click(page, 'openDesk', '.recall');
  await setDay(page, '2027-01-01');
  await page.reload();
  assert.equal(await page.innerText('.today-count em'), '02');
  assert.match(await page.innerText('.collection'), /2026-12-31/);
  await click(page, 'recap:today');
  await click(page, 'flip');
  await click(page, 'rate:yes');
  assert.equal(await page.innerText('.recall-word'), word.data.word);
  await click(page, 'flip');
  await click(page, 'rate:no');
  await page.locator('.round-end').waitFor();
  const result = await plan(page);
  assert.deepEqual(result[translation.id], {step:1, due:'2027-01-03', last:'2027-01-01', ok:true});
  assert.deepEqual(result[word.id], {step:0, due:'2027-01-02', last:'2027-01-01', ok:false});
  await click(page, 'openDesk', '.round-end');
  assert.equal(await page.innerText('.week [data-do="day:0"] small'), '·');
  assert.equal(await page.innerText('.week [data-do="day:1"] small'), '1');
  assert.equal(await page.innerText('.week [data-do="day:2"] small'), '1');
});

test('真实文件导入，搭配回忆遮住原错，拾羽只用第一次结果排期，移除导入同步清理', async t => {
  const page = await open(t, 'home');
  await click(page, 'import', '.cover');
  await page.setInputFiles('.drop-area input', path.join(root,'examples','translation-review.md'));
  await page.selectOption('#first-review', 'today');
  await click(page, 'importSave');
  const [translation, word] = await rows(page);
  await click(page, 'jump:'+translation.id, '#panel');
  await click(page, 'tab:1');
  assert.doesNotMatch(await page.innerText('.sentences .english'), /\binto\b/);
  await page.click('.gap');
  assert.equal(await page.innerText('.sentences .english strong'), 'into');
  assert.equal(await page.locator('.art .feather').count(), 4);
  await page.click('.phrase-list summary');
  assert.match(await page.innerText('.phrase-list'), /a growing number of/);
  assert.ok(await page.isVisible('.phrase-list [data-do="jump:'+word.id+'"]'));
  await click(page, 'star');
  await click(page, 'navigate:review');
  await click(page, 'plan');
  await click(page, 'pace:slow');
  await click(page, 'openDesk', '#panel');
  await click(page, 'play');
  assert.equal(await page.locator('.fg-blank').count(), 1);
  await page.fill('.fg-fill input', 'to');
  await play(page, 'check');
  assert.equal(await page.innerText('.fg-feedback h2'), 'into');
  await play(page, 'next');
  await page.fill('.fg-fill input', word.data.word);
  await page.press('.fg-fill input', 'Enter');
  await play(page, 'next');
  const result = await plan(page);
  assert.deepEqual(result[translation.id], {due:'2027-01-01', step:0, last:'2026-12-31', ok:false});
  assert.equal(result[word.id].due, '2027-01-03');
  await play(page, 'retry');
  for (const letter of 'into') await page.getByRole('button', {name:letter, exact:true}).click();
  await play(page, 'check');
  assert.equal(await page.locator('.fg-lit').count(), 2);
  await play(page, 'next');
  await play(page, 'done');
  assert.deepEqual(await plan(page), result);
  await click(page, 'manage');
  await click(page, 'jump:'+word.id, '#panel');
  assert.equal(await page.innerText('.word span'), word.data.word);
  await click(page, 'library');
  await click(page, 'manage', '#panel');
  await click(page, 'forget:all');
  await click(page, 'deleteImports');
  await page.reload();
  assert.equal(await rows(page), null);
  assert.deepEqual(await plan(page), {});
  assert.equal((await stored(page, 'cet6-study-room.review.v1')).preferences.wordFilter, '');
  assert.doesNotMatch(JSON.stringify(await stored(page,'cet6-study-room.v1')), /md-/);
  assert.equal(await page.locator('.collection').count(), 0);
});

test('单词释义设置和专注模式能跨刷新保留，拖动与方向键准确跳词', async t => {
  const page = await open(t, 'words');
  assert.equal(await page.isChecked('#default-meaning'), false);
  assert.equal(await page.isVisible('.meaning'), false);
  await page.click('#default-meaning');
  assert.equal(await page.isChecked('#default-meaning'), true);
  assert.ok(await page.isVisible('.meaning'));
  await page.click('#default-meaning');
  assert.equal(await page.isVisible('.meaning'), false);
  await page.keyboard.press('f');
  assert.equal(await page.getAttribute('#focus-mode','aria-pressed'), 'true');
  assert.equal(await page.isVisible('.flash .art'), false);
  await page.keyboard.press('Escape');
  assert.equal(await page.getAttribute('#focus-mode','aria-pressed'), 'false');
  await page.click('.word');
  assert.ok(await page.isVisible('.meaning'));
  await click(page, 'next');
  assert.equal(await page.isVisible('.meaning'), false);
  await click(page, 'focus');
  await page.reload();
  assert.equal(await page.getAttribute('#focus-mode','aria-pressed'), 'true');
  assert.equal(await page.isChecked('#default-meaning'), false);
  assert.equal(await page.isVisible('.meaning'), false);
  await page.keyboard.press('Escape');
  assert.equal(await page.getAttribute('#focus-mode','aria-pressed'), 'false');
  const range = page.locator('#word-position');
  const {x, y, width, height} = await range.boundingBox();
  await page.mouse.move(x + 7, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width / 2, y + height / 2, {steps:8});
  const chosen = Number(await range.inputValue());
  assert.ok(Math.abs(chosen - Number(await range.getAttribute('max')) / 2) < 3);
  const preview = await page.textContent('.scrub output');
  await page.mouse.up();
  const word = await page.innerText('.word span');
  assert.equal(preview, chosen + ' · ' + word);
  assert.equal((await stored(page,'cet6-study-room.v1')).pos.words, 'words-' + (chosen-1));
  await range.press('ArrowRight');
  assert.equal(Number(await range.inputValue()), chosen+1);
  await range.press('Home');
  assert.equal(await range.inputValue(), '1');
  await page.click('#default-meaning');
  await page.reload();
  assert.equal(await page.isChecked('#default-meaning'), true);
  assert.ok(await page.isVisible('.meaning'));
});

test('翻译切换模式不跳题，整句回忆先只显示原文，揭晓后对照批改', async t => {
  const page = await open(t, 'translation');
  await click(page, 'tab:2');
  await click(page, 'next');
  await click(page, 'next');
  const original = await page.innerText('.source');
  assert.equal(await page.locator('.sentences :is(.english, .note, textarea)').count(), 0);
  await page.keyboard.press('Space');
  assert.match(await page.innerText('.english'), /doctor discusses/);
  assert.ok(await page.isVisible('[data-do="memory:no"]'));
  assert.ok(await page.isVisible('[data-do="memory:yes"]'));
  await click(page, 'tab:3');
  assert.equal(await page.innerText('.source'), original);
  assert.match(await page.innerText('.note'), /discuss/);
  await click(page, 'tab:2');
  await click(page, 'next');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.innerText('.source'), original);
  assert.equal(await page.locator('.sentences .english').count(), 0);
  await page.reload();
  assert.equal(await page.innerText('.source'), original);
  assert.equal(await page.locator('.sentences :is(.english, textarea)').count(), 0);
});

test('多个复盘点按切换后的项目记录，其他项目保留原排期', async t => {
  const page = await open(t, 'home');
  await click(page, 'import', '.cover');
  await click(page, 'paste');
  await page.fill('#paste-md textarea', [
    '## 翻译', '',
    '| 主题 | 中文 | 英文 | 搭配 | 提示 | 复盘点 | 标签 |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    '| 城市更新 | 工厂改造成了博物馆。 | They have turned a factory into a museum. | turn A into B=把 A 改成 B | 留意时态。 | into；have turned | 现在完成时 |'
  ].join('\n'));
  await click(page, 'scan');
  await page.selectOption('#first-review', 'today');
  await click(page, 'importSave');
  const [entry] = await rows(page);
  const [first, second] = entry.points;
  const beforeReview = await plan(page);
  await click(page, 'jump:'+entry.id, '#panel');
  assert.doesNotMatch(await page.innerText('.english'), /into/);
  await click(page, 'point:1');
  assert.doesNotMatch(await page.innerText('.english'), /have turned/);
  await page.click('.gap');
  assert.equal(await page.innerText('.english strong'), 'have turned');
  assert.match(await page.innerText('.lesson-tags'), /现在完成时/);
  await click(page, 'memory:yes');
  const afterReview = await plan(page);
  assert.deepEqual(afterReview[first.id], beforeReview[first.id]);
  assert.equal(afterReview[second.id].step, 1);
  await page.keyboard.press('/');
  await page.fill('#panel input[type="search"]', '现在完成时');
  assert.ok(await page.isVisible('#results [data-do="jump:'+entry.id+'"]'));
});

test('同一题保留多次学习记录，旧复盘点使用当时的参考译文', async t => {
  const page = await open(t, 'home');
  await click(page, 'import', '.cover');
  await click(page, 'paste');
  await page.fill('#paste-md textarea', [
    '## 翻译', '',
    '| 中文 | 英文 | 提示 | 复盘点 |',
    '| --- | --- | --- | --- |',
    '| 孩子们能上网了。 | Children have access to the Internet. | 留意介词。 | access to |',
    '| 孩子们能上网了。 | Children can now go online. | 补上时间信息。 | go online |'
  ].join('\n'));
  await click(page, 'scan');
  await click(page, 'importSave');
  const saved = await rows(page);
  assert.equal(saved.length, 1);
  await click(page, 'jump:'+saved[0].id, '#panel');
  assert.match(await page.innerText('.english'), /can now/);
  await page.click('.gap');
  assert.match(await page.innerText('.lesson-note'), /时间信息/);
  await page.click('.earlier summary');
  assert.match(await page.innerText('.earlier'), /留意介词/);
  await click(page, 'point:0');
  assert.match(await page.innerText('.point-picker'), /早期版本/);
  assert.doesNotMatch(await page.innerText('.english'), /access to/);
  await page.click('.gap');
  assert.equal(await page.innerText('.english strong'), 'access to');
  assert.match(await page.innerText('.lesson-note'), /留意介词/);
});

test('作文分段回忆，主题搭配和已背标记随英文揭晓', async t => {
  const page = await open(t, 'writing');
  assert.ok(await page.isVisible('.writing .source'));
  assert.equal(await page.locator('.writing .english').count(), 0);
  assert.ok(await page.isVisible('.pencil .hidden-pair'));
  await click(page, 'reveal', '.actions');
  assert.ok(await page.isVisible('.writing .english'));
  assert.ok(await page.isVisible('.phrase-list summary'));
  await click(page, 'learn');
  assert.match(await page.innerText('.learn-mark'), /已背/);
  await click(page, 'tab:3');
  assert.ok(await page.isVisible('.writing .article'));
  assert.equal(await page.locator('.writing .learn-mark').count(), 0);
});

for (const route of ['reading', 'exam', 'listening']) {
  test(route + ' 在手机上可回看选项、对照答案，无选择题操作和自动判分', async t => {
    const page = await open(t, route);
    await page.setViewportSize({width:390, height:844});
    assert.equal(await page.locator('.drill :is(textarea,.reference,.note,[data-do^="option:"])').count(), 0);
    await page.keyboard.press('a');
    assert.equal(await page.locator('.drill .reference').count(), 0);
    await page.click('.old-options summary');
    assert.equal(await page.locator('.old-options li:visible').count(), 4);
    if (route === 'listening') {
      assert.equal(await page.locator('.passage').count(), 0);
      await click(page, 'transcript');
      assert.ok(await page.isVisible('.passage'));
      assert.equal(await page.locator('.reference').count(), 0);
    }
    await page.locator('.drill h2').click();
    await page.keyboard.press(route === 'listening' ? 'r' : 'Space');
    assert.ok(await page.isVisible('.reference'));
    assert.equal(await page.locator('.old-options li:visible').count(), 4);
    assert.ok(await page.isVisible('.lesson-note'));
    assert.ok(await page.isVisible('.drill [data-do="memory:yes"]'));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await click(page, 'next');
    assert.equal(await page.locator('.drill .reference').count(), 0);
  });
}

test('旧版无收录日期、无复盘点的笔记保留原始进度，手动加入计划', async t => {
  const page = await open(t, 'home');
  const old = {page:'translation', id:'md-abcdef0123456789abcdef01-0',
    data:{topic:'春天', zh:'春天到了。', en:'Spring is here.', phrases:[], note:'旧笔记'}};
  await page.evaluate(entry => {
    localStorage.setItem('cet6-study-room.imports.v1', JSON.stringify([entry]));
    localStorage.setItem('cet6-study-room.v1', JSON.stringify({pos:{translation:entry.id}, stars:[entry.id]}));
  }, old);
  await page.reload();
  await click(page, 'navigate:review');
  assert.match(await page.innerText('.diary .collection'), /以前导入/);
  assert.deepEqual(await plan(page), {});
  await click(page, 'addGroup:0');
  assert.equal((await plan(page))[old.id].due, '2027-01-01');
  await click(page, 'recap:0');
  assert.equal(await page.innerText('.recall h1'), old.data.zh);
  await click(page, 'flip');
  assert.match(await page.innerText('.recall-result'), /Spring is here\./);
  assert.deepEqual((await stored(page, 'cet6-study-room.v1')).stars, [old.id]);
  assert.deepEqual(await rows(page), [old]);
});

test('窄屏只收录的笔记可回看、后补计划或移出，原文保持不变', async t => {
  const page = await open(t, 'review');
  await page.setViewportSize({width:390, height:844});
  await click(page, 'import', '.diary');
  await click(page, 'paste');
  await page.fill('#paste-md textarea', '- keep pace with：跟上……的步伐');
  await click(page, 'scan');
  await page.selectOption('#first-review', 'off');
  await click(page, 'importSave');
  await click(page, 'openDesk', '#panel');
  const saved = await rows(page);
  assert.equal(saved.length, 1);
  await click(page, 'recap:0');
  await click(page, 'flip');
  await click(page, 'rate:no');
  await click(page, 'openDesk', '.round-end');
  assert.deepEqual(await plan(page), {});
  await click(page, 'addGroup:0');
  assert.equal((await plan(page))[saved[0].id].due, '2027-01-01');
  await click(page, 'plan');
  await click(page, 'unplan:' + saved[0].id);
  await click(page, 'openDesk', '#panel');
  await page.reload();
  assert.deepEqual(await plan(page), {});
  assert.deepEqual(await rows(page), saved);
  assert.ok(await page.isVisible('[data-do="addGroup:0"]'));
});

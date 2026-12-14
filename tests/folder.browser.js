// Optional integration test. BROWSER_CHANNEL=chrome node --test tests/folder.browser.js
// Playwright supplies an isolated secure origin offline. Only the picker is
// replaced. Native OPFS streams, file handles, permissions and IndexedDB run
// inside a disposable browser context and never touch a user's directories.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const path = require('node:path');

const base = path.join(__dirname, '..');
const origin = 'https://study-room.invalid';
const click = (page, key) => page.locator('[data-do="' + key + '"]').first().click();
const manifest = page => page.evaluate(() => window.tempVault.index());
async function readUntil(page, condition) {
  // Check committed data in the actual directory, not the UI loading state.
  for (let i=0;i<100;i++) {
    const doc = await manifest(page);
    if (condition(doc.backup)) return doc;
    await new Promise(resolve => setTimeout(resolve,80));
  }
  assert.fail('没有等到新版 library.json');
}
const synced = page => page.locator('#panel [role="status"]').filter({hasText:'已同步'}).waitFor();

async function open(browser, errors) {
  const page = await browser.newPage({offline:true, timezoneId:'Asia/Shanghai'});
  page.setDefaultTimeout(8000);
  page.on('pageerror', err => errors.push(err.message));
  // Chrome disallows OPFS on file: pages. Serve only local project assets
  // via Playwright interception, with no server or external network requests.
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const file = path.resolve(base, '.' + decodeURIComponent(url.pathname));
    if (url.origin !== origin || !file.startsWith(base + path.sep) ||
        !/\.(html|js|css|woff2?|ttf|svg|png|webp|jpg)$/i.test(file)) return route.abort();
    return route.fulfill({path:file}).catch(() => route.abort());
  });
  await page.addInitScript(() => {
    window.showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle('study',{create:true});
    window.tempVault = {
      async file(group, name, create) {
        const dir = await window.showDirectoryPicker();
        const parent = group ? await dir.getDirectoryHandle(group,{create}) : dir;
        return parent.getFileHandle(name,{create});
      },
      async read(group, name) {
        return (await (await this.file(group,name,false)).getFile()).text();
      },
      async write(group, name, body) {
        const stream = await (await this.file(group,name,true)).createWritable();
        await stream.write(body);
        await stream.close();
      },
      async index() { return JSON.parse(await this.read('','library.json')); },
      async copy() {
        const files = [];
        for await (const [group,handle] of (await window.showDirectoryPicker()).entries()) {
          if (handle.kind === 'file') files.push(['',group,await this.read('',group)]);
          else for await (const name of handle.keys()) files.push([group,name,await this.read(group,name)]);
        }
        return files;
      }
    };
  });
  await page.goto(origin + '/index.html#review');
  await page.locator('body[data-page="review"]').waitFor();
  return page;
}

test('离线目录接收清单和批改，刷新记住授权，复制资料夹到全新浏览器后确认恢复', async t => {
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined});
  const errors = [];
  t.after(async () => { await browser.close(); assert.deepEqual(errors,[]); });
  const page = await open(browser,errors);
  for (const key of ['sample','importSave','openDesk','vault','connect']) await click(page,key);
  await synced(page);
  const initial = await manifest(page);
  assert.equal(initial.revision,1);
  const row = initial.backup.imports.find(r => r.page === 'translation');
  const plan = {kind:'review-plan',version:2,id:'demo',title:'翻译复盘',
    items:[{knowledgeId:row.id,mode:'cloze'}]};
  await page.evaluate(async plan => {
    await window.tempVault.write('inbox','today.json',JSON.stringify(plan));
    await window.tempVault.write('inbox','new.md','- keep pace with：跟上……的步伐');
  },plan);
  await click(page,'rescan');
  await page.locator('[data-do="inspect:0"]').waitFor();
  const second = await readUntil(page, b => b.plans.length === 1);
  assert.deepEqual(second.backup.plans,[plan]);
  assert.deepEqual(second.backup.imports,initial.backup.imports);
  await click(page,'inspect:0');
  assert.match(await page.innerText('#preview-md'),/new\.md/);
  await click(page,'importSave');
  const third = await readUntil(page, b => b.imports.length > initial.backup.imports.length);
  assert.equal(third.backup.imports.length,initial.backup.imports.length+1);

  await click(page,'openDesk');
  await click(page,'vault');
  await page.evaluate(async () => {
    const vault = window.tempVault;
    const original = await vault.read('knowledge','translation.md');
    await vault.write('knowledge','translation.md',original.replace('【亮点】','【亮点】已补充说明。'));
    window.dispatchEvent(new Event('focus'));
  });
  await page.locator('[data-do="inspect:0"]').waitFor();
  assert.deepEqual((await manifest(page)).backup.imports,third.backup.imports);
  await click(page,'inspect:0');
  assert.match(await page.innerText('#preview-md'),/translation\.md/);
  await click(page,'importSave');
  const fourth = await readUntil(page, b => b.imports.some(r => r.data.note?.includes('已补充说明')));
  const updated = fourth.backup.imports.find(r => r.id === row.id);
  assert.match(updated.data.note,/已补充说明/);
  assert.equal(updated.revisions.length,1);
  await page.reload();
  await click(page,'vault');
  await synced(page);
  assert.equal(await page.locator('[data-do="inspect:0"]').count(),0);
  assert.equal((await manifest(page)).hash,fourth.hash);
  const files = await page.evaluate(() => window.tempVault.copy());
  await page.close();

  const fresh = await open(browser,errors);
  await fresh.evaluate(async files => {
    for (const file of files) await window.tempVault.write(...file);
  },files);
  await click(fresh,'vault');
  await click(fresh,'connect');
  await click(fresh,'resolve:remote');
  assert.equal(await fresh.evaluate(() => localStorage.getItem('cet6-study-room.imports.v1')),null);
  await Promise.all([fresh.waitForEvent('load'), click(fresh,'choose:remote')]);
  await click(fresh,'vault');
  await synced(fresh);
  assert.deepEqual(await fresh.evaluate(() =>
    JSON.parse(localStorage.getItem('cet6-study-room.imports.v1'))),fourth.backup.imports);
  assert.deepEqual(await fresh.evaluate(() =>
    JSON.parse(localStorage.getItem('cet6-study-room.personal.v2')).plans),[plan]);
  assert.equal((await manifest(fresh)).hash,fourth.hash);
});

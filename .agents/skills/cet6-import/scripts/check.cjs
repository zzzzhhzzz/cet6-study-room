'use strict';

const fs = require('node:fs');
const {createHash} = require('node:crypto');
const path = require('node:path');
const vm = require('node:vm');

const markers = ['markdown.js', 'imports.js', 'examples/import-template.md', 'index.html'];
const isProject = dir => markers.every(file =>
  fs.statSync(path.join(dir, file), {throwIfNoEntry: false})?.isFile());

function findProject(dir) {
  while (!isProject(dir)) {
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
  return dir;
}

function fail(message) {
  console.error(message);
  return 2;
}

// Read only the saved knowledge snapshot. The application is still responsible
// for real restore validation, permissions, the current queue and local edits.
function existingImports(location) {
  const name = fs.statSync(location).isDirectory() ? path.join(location, 'library.json') : location;
  const stat = fs.statSync(name);
  if (!stat.isFile() || stat.size > 64 * 1024 * 1024) throw Error();
  const raw = new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(name));
  let value = JSON.parse(raw);
  if (value?.kind === 'library') {
    const {hash, ...body} = value;
    if (value.version !== 2 || !value.libraryId || value.backup?.libraryId !== value.libraryId ||
        createHash('sha256').update(JSON.stringify(body)).digest('hex') !== hash) throw Error();
    value = value.backup;
  }
  if (value?.kind !== 'backup' || value.version !== 2 || !Array.isArray(value.imports)) throw Error();
  return JSON.stringify(value.imports);
}

async function main([file, ...flags]) {
  const usage = '用法  node check.cjs <Markdown 文件、知识增量 JSON 或 -> [--project <项目目录>] [--library <个人资料夹、library.json 或完整备份>]';
  if (!file || (file !== '-' && file.startsWith('-')) || flags.length % 2) return fail(usage);
  const options = new Map();
  for (let i=0; i<flags.length; i+=2) {
    const key = flags[i], value = flags[i+1];
    if (!['--project','--library'].includes(key) || !value || options.has(key)) return fail(usage);
    options.set(key, value);
  }
  const project = options.get('--project'), library = options.get('--library');
  const root = project ? path.resolve(project) :
    findProject(process.cwd()) || findProject(path.dirname(fs.realpathSync(__filename)));
  if (!root || !isProject(root)) return fail('找不到六级自习室项目，请用 --project 指定项目根目录。');

  // Bound stdin and regular files alike, including files that grow while being read.
  const limit = 2 * 1024 * 1024;
  const chunks = [];
  let bytes = 0;
  try {
    if (file !== '-' && (!/\.(md|markdown|json)$/i.test(file) || !fs.statSync(file).isFile())) {
      return fail('请指定一个 .md、.markdown 或 .json 文件，也可用 - 从标准输入读取。');
    }
    for await (const chunk of file === '-' ? process.stdin : fs.createReadStream(file)) {
      bytes += chunk.length;
      if (bytes > limit) return fail('内容超过 2 MiB，请拆分后再检查。');
      chunks.push(chunk);
    }
  } catch {
    return fail('无法读取输入，请检查文件是否存在且可读。');
  }

  let text;
  try {
    text = new TextDecoder('utf-8', {fatal: true}).decode(Buffer.concat(chunks, bytes));
  } catch {
    return fail('内容不是有效的 UTF-8 文本，请转换编码后再检查。');
  }

  if (/\.json$/i.test(file) || (file === '-' && text.trimStart().startsWith('{'))) {
    try {
      const delta = JSON.parse(text);
      if (delta?.kind !== 'knowledge-delta' || delta.version !== 2 || typeof delta.markdown !== 'string') throw Error();
      text = delta.markdown;
    } catch {
      console.log('请提供版本 2 的知识增量 JSON，含 kind、version 和 markdown。完整备份请传给 --library。');
      return 1;
    }
  }

  let seed = '[]';
  if (library) {
    try { seed = existingImports(library); }
    catch { return fail('无法读取个人资料，或索引校验失败。请检查资料夹、library.json 或完整备份。'); }
  }

  // Load the target project's parser and merge logic. Files are plain input
  // values. No real browser storage or writable file handle is supplied.
  const source = ['markdown.js', 'imports.js'].map(name =>
    fs.readFileSync(path.join(root, name), 'utf8')).join('\n');
  const context = {window:{}, text, seed};
  const preview = vm.runInNewContext(source + '\n' +
    'typeof window.validStudyImports === "function" ? window.createStudyImports({getItem:()=>seed}) : null',
    context, {timeout: 5000, contextCodeGeneration: {strings:false, wasm:false}});
  if (!preview && library) return fail('此项目版本不支持知识增量。请使用 2.0 版自习室。');
  if (preview?.warning) return fail('已有知识未通过格式检查。请核对资料夹中的保存版本。');
  context.preview = preview;
  const {items, skipped, errors} = vm.runInContext(
    'preview ? preview.preview(text) : window.parseStudyMarkdown(text)', context, {timeout: 5000});
  const modules = {words: '单词', translation: '翻译', writing: '写作', reading: '阅读', exam: '真题', listening: '听力'};
  const appended = items.filter(item => item.mergeId).length;
  const priorVersions = items.reduce((total,row) => total + (row.revisions?.length || 0), 0);
  const newPoints = items.reduce((total,row) => total + (row.addedFocuses || 0), 0);
  console.log(`可导入 ${items.length} 条，${library?'已有或文件内':'文件内'}重复 ${skipped} 条，格式错误 ${errors.length} 条。`);
  if (preview) {
    console.log(`新增 ${items.length-appended} 条，追加 ${appended} 条，同批还保留 ${priorVersions} 个早期版本，新复盘点 ${newPoints} 处。`);
    console.log(library ? '已对照指定快照。未同步的浏览器改动请在网页预览时核对。' : '只核对输入文件。如需检查已有知识，请加 --library。');
  } else console.log('此项目使用旧版解析器，请留意不受支持的列。');
  console.log(Object.entries(modules).map(([page, label]) =>
    label + ' ' + items.filter(item => item.page === page).length).join(' · '));
  const sentences = items.filter(item => item.page === 'translation' || item.page === 'writing');
  if (sentences.length) {
    if (context.window.studyFocusIndex) {
      const count = sentences.filter(item => item.data.focus).length;
      console.log(`翻译和写作共 ${sentences.length} 条，其中 ${count} 条指定了复盘点。`);
    } else if (text.includes('复盘点')) console.log('此项目的解析器不支持「复盘点」列。');
  }
  for (const {line, message} of errors.slice(0, 8)) console.log(`第 ${line} 行　${message}`);
  if (errors.length > 8) console.log(`另有 ${errors.length - 8} 处错误，请修正后再检查。`);
  if (skipped && !items.length && !errors.length) console.log('资料已收录，无需追加。');
  if (!items.length && !skipped && !errors.length) console.log('未找到练习，请检查模块标题、表头和分隔行。');
  return (items.length || skipped) && !errors.length ? 0 : 1;
}

main(process.argv.slice(2)).then(code => { process.exitCode = code; }).catch(() => {
  process.exitCode = fail('无法运行项目解析器，请检查项目文件和 Node.js 环境。');
});

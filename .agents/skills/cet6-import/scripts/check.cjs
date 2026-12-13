'use strict';

const fs = require('node:fs');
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

async function main(args) {
  const [file, option, project] = args;
  if (!file || (file !== '-' && file.startsWith('-')) ||
      !(args.length === 1 || (args.length === 3 && option === '--project' && project))) {
    return fail('用法  node check.cjs <Markdown 文件或 -> [--project <项目目录>]');
  }
  const root = project ? path.resolve(project) :
    findProject(process.cwd()) || findProject(path.dirname(fs.realpathSync(__filename)));
  if (!root || !isProject(root)) return fail('找不到六级自习室项目，请用 --project 指定项目根目录。');

  // Bound stdin and regular files alike, including files that grow while being read.
  const limit = 2 * 1024 * 1024;
  const chunks = [];
  let bytes = 0;
  try {
    if (file !== '-' && (!/\.(md|markdown)$/i.test(file) || !fs.statSync(file).isFile())) {
      return fail('请指定一个 .md 或 .markdown 文件，也可用 - 从标准输入读取。');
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

  // Run only the project's parser. Markdown enters the context as data, never code.
  const parser = fs.readFileSync(path.join(root, 'markdown.js'), 'utf8');
  const context = {text};
  const {items, skipped, errors} = vm.runInNewContext(
    'globalThis.window = {};\n' + parser + '\nwindow.parseStudyMarkdown(text)',
    context, {timeout: 5000, contextCodeGeneration: {strings: false, wasm: false}}
  );
  const modules = {words: '单词', translation: '翻译', writing: '写作', reading: '阅读', exam: '真题', listening: '听力'};
  console.log(`可导入 ${items.length} 条，文件内重复 ${skipped} 条，格式错误 ${errors.length} 条。`);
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
  if (!items.length && !errors.length) console.log('未找到练习，请检查模块标题、表头和分隔行。');
  return items.length && !errors.length ? 0 : 1;
}

main(process.argv.slice(2)).then(code => { process.exitCode = code; }).catch(() => {
  process.exitCode = fail('无法运行项目解析器，请检查项目文件和 Node.js 环境。');
});

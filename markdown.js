'use strict';

// A small, data-only Markdown dialect. Never render the source or look up a link.
(() => {
  const aliases = new Map();
  for (const [page, names] of Object.entries({
    words: ['单词', '单词闪卡', '词汇', '词汇闪卡', '生词', '单词表'],
    translation: ['翻译', '翻译练习', '翻译训练', '汉译英'],
    writing: ['写作', '作文', '写作练习', '作文练习', '作文素材'],
    reading: ['阅读', '阅读理解', '仔细阅读', '阅读练习'],
    exam: ['真题', '模拟', '模拟题', '模拟练习', '真题与模拟', '真题练习', '原创模拟'],
    listening: ['听力', '听力练习', '听力训练']
  })) for (const name of names) aliases.set(name, page);

  const choices = ['A', 'B', 'C', 'D'];
  const paragraphs = new Map([['开头', 1], ['主体', 2], ['结尾', 3], ['1', 1], ['2', 2], ['3', 3]]);
  const words = {required: ['单词', '释义'], optional: ['词性', '音标', '英文例句', '中文例句', '分组', '搭配', '提示']};
  const sentences = {required: ['中文', '英文'], optional: ['主题', '搭配', '提示', '复盘点']};
  const drills = {required: ['原文', '问题', ...choices, '答案'], optional: ['主题', '搭配', '解析', '提示']};
  const schema = {
    words, translation: sentences, writing: {...sentences, optional: [...sentences.optional, '段落']},
    reading: drills, listening: drills, exam: drills
  };
  const defaultGroup = '我的导入';
  const normalize = text => text.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
  const clean = text => {
    text = text.trim();
    for (const mark of ['**', '__', '~~', '*', '_', '`']) {
      if (text.length > 2 * mark.length && text.startsWith(mark) && text.endsWith(mark)) {
        text = text.slice(mark.length, -mark.length).trim();
      }
    }
    return text;
  };

  // Non-rendering is the primary safety boundary. Also keep links, markup, file
  // locations and contact details out of the saved plain-text fields.
  const unsafe = /[<>@\u0000-\u0008\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]|&(?:lt|gt|#0*6[02]|#x0*3[ce]);|!\s*\[|\[\[|\]\s*[(\[]|\]\s*:|\/\/|\\\\|(?:https?|ftp|file|javascript|vbscript|data|blob|mailto|tel|obsidian)\s*:|www\.|\.(?:com|org|net|cn|edu|gov|io|info|dev)\b|[a-z]:[\\/]|\/(?:users|home|private|var|tmp)\/|\d{8,}/i;
  const risk = text => unsafe.test(text.normalize('NFKC'));

  // Numbered rows can make explicit revisions. Reserve all built-in keys, the
  // separate point namespace and Object keys that cannot safely key a record.
  function validId(id) {
    return typeof id === 'string' && /^[a-zA-Z0-9_-]{1,96}$/.test(id) &&
      !/^(?:pt-|(?:words|translation|writing|reading|exam|listening)-\d+$)/i.test(id) &&
      !Object.hasOwn(Object.prototype, id) && id !== 'prototype';
  }
  function validDate(day) {
    return typeof day === 'string' && /^\d{4}-\d\d-\d\d$/.test(day) &&
      Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day;
  }
  function safeText(value) {
    return typeof value === 'string' && value.length <= 32768 && !/[\n\r\u2028\u2029]/.test(value) && !risk(value);
  }
  window.studyFields = {validId, validDate, safeText, normalize};

  // A backslash can escape a pipe or another backslash. Outer bars are optional.
  function splitRow(line) {
    const fields = [];
    let field = '', lastPipe = -1;
    for (let i = line[0] === '|' ? 1 : 0; i < line.length; i++) {
      const char = line[i];
      if (char === '\\' && (line[i + 1] === '|' || line[i + 1] === '\\')) {
        field += line[++i];
      } else if (char === '|') {
        fields.push(field.trim());
        field = '';
        lastPipe = i;
      } else field += char;
    }
    if (lastPipe !== line.length - 1) fields.push(field.trim());
    return fields;
  }

  function makeTable(page, headers, row) {
    if (!page && !headers.includes('单词')) return null;
    page ||= 'words';
    const {required, optional} = schema[page];
    const allowed = [...required, ...optional, '编号', '日期', '标签'];
    const columns = new Map();
    for (let i = 0; i < headers.length; i++) {
      const name = headers[i];
      if (!allowed.includes(name)) continue;
      if (columns.has(name)) throw new Error('表头中的「' + name + '」重复了，请只保留一列。');
      columns.set(name, i);
    }
    if (!columns.size) return null;
    const missing = required.filter(name => !columns.has(name));
    if (missing.length) throw new Error('表头缺少「' + missing.join('、') + '」列。');
    if (row.length !== headers.length) throw new Error('分隔行和表头的列数不一致。');
    return {page, columns, required, width: headers.length};
  }

  // Inspect token boundaries in the original text so the offset can be used
  // directly for slicing. A compound or a contraction counts as one word.
  function studyFocusIndex(en, focus) {
    if (typeof en !== 'string' || typeof focus !== 'string' || !focus.trim()) return -1;
    const tokens = [...en.matchAll(/[\p{L}\p{N}_][\p{L}\p{M}\p{N}_]*(?:['’‐‑-][\p{L}\p{N}_][\p{L}\p{M}\p{N}_]*)*/gu)];
    const ends = new Set(tokens.map(token => token.index + token[0].length));
    const target = focus.toLowerCase();
    let found = -1;
    for (const {index} of tokens) {
      const end = index + focus.length;
      if (!ends.has(end) || en.slice(index, end).toLowerCase() !== target) continue;
      if (found !== -1) return -1;
      found = index;
    }
    return found;
  }
  window.studyFocusIndex = studyFocusIndex;

  // Share by constructing public cells, never by deleting known private fields
  // from a record. This intentionally omits example sentences and revision history.
  const headings = {words:'单词',translation:'翻译',writing:'写作',reading:'阅读',exam:'真题',listening:'听力'};
  const titles = ['', '开头', '主体', '结尾'];
  function serializeData(page, id, d, share) {
    const cells = {};
    if (!share) cells.编号 = id;
    if (page === 'words') {
      cells.单词 = d.word;
      cells.释义 = d.zh;
      if (!share) {
        cells.词性 = d.pos;
        cells.音标 = d.phonetic;
        cells.英文例句 = d.en;
        cells.中文例句 = d.cn;
      }
      cells.分组 = share ? '共享知识' : d.group;
    } else {
      cells.主题 = share ? '共享知识' : d.topic;
      if (page === 'translation' || page === 'writing') {
        if (page === 'writing') cells.段落 = titles[d.paragraph];
        cells.中文 = d.zh;
        cells.英文 = d.en;
        cells.复盘点 = d.focuses ? d.focuses.join('；') : d.focus;
      } else {
        cells.原文 = d.en;
        cells.问题 = d.question;
        choices.forEach((name, i) => { cells[name] = d.choices[i]; });
        cells.答案 = choices[d.answer];
      }
    }
    cells.搭配 = d.phrases?.map(([english, chinese]) => english + '=' + chinese).join('；');
    if (!share) {
      cells[d.question ? '解析' : '提示'] = d.note;
      cells.日期 = d.date;
      cells.标签 = d.tags;
    }
    return cells;
  }
  const lineOf = values => '| ' + values.map(value => String(value ?? '')
    .replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/[\r\n]/g,' ')).join(' | ') + ' |';
  window.studyMarkdown = function studyMarkdown(rows, {share=false, history=false}={}) {
    const tables = new Map();
    for (const row of rows) {
      const {page} = row;
      const id = row.id ?? (validId(row.key) ? row.key : undefined);
      if (!Object.hasOwn(headings,page)) throw new Error('不支持的资料模块。');
      if (!tables.has(page)) tables.set(page, []);
      const table = tables.get(page);
      if (history && !share) {
        for (const revision of row.revisions || []) table.push(serializeData(page,id,revision.data,false));
      }
      const d = row.data || row;
      const cells = serializeData(page, id, d, share);
      // A share has no history. Include all retained targets that still fit
      // the public sentence without disclosing any earlier private wording.
      if (share && row.points?.length && (page === 'translation' || page === 'writing')) {
        cells.复盘点 = row.points.filter(p => studyFocusIndex(d.en,p.text) >= 0)
          .slice(0,10).map(p => p.text).join('；');
      }
      table.push(cells);
    }
    const sections = [];
    for (const [page, table] of tables) {
      const names = Object.keys(table[0]);
      const lines = ['## ' + headings[page], '', lineOf(names), lineOf(names.map(()=>'---'))];
      for (const cells of table) lines.push(lineOf(names.map(k => cells[k])));
      sections.push(lines.join('\n'));
    }
    return sections.join('\n\n') + (sections.length ? '\n' : '');
  };

  function makeItem(page, fields) {
    const phrases = [];
    if (fields.搭配) {
      for (const pair of fields.搭配.split(/[；;]/)) {
        if (!pair.trim()) continue;
        const parts = pair.split(/[=＝]/).map(clean);
        if (parts.length !== 2 || !parts.every(Boolean)) throw new Error('请把搭配写成「英语=中文」，多组之间用分号隔开。');
        if (phrases.length === 4) throw new Error('每行最多填写 4 组搭配。');
        phrases.push(parts);
      }
    }
    if (page === 'words') {
      const group = fields.分组 || defaultGroup;
      const data = {word: fields.单词, zh: fields.释义, pos: fields.词性 || '', phonetic: fields.音标 || '',
        en: fields.英文例句 || '', cn: fields.中文例句 || '', group, topic: group};
      if (phrases.length) data.phrases = phrases;
      if (fields.提示) data.note = fields.提示;
      return data;
    }
    const topic = fields.主题 || defaultGroup;
    if (page === 'translation' || page === 'writing') {
      const data = {topic, zh: fields.中文, en: fields.英文, phrases, note: fields.提示 || ''};
      if (fields.复盘点) {
        const points = [];
        const supplied = new Set(fields.复盘点.split(/[；;]/).map(s => s.trim().toLowerCase()).filter(Boolean));
        if (supplied.size > 10) throw new Error('每句最多 10 个复盘点。');
        for (const point of supplied) {
          const index = studyFocusIndex(data.en, point);
          if (index < 0) throw new Error('每个「复盘点」须是英文中只出现一次的完整词或连续短语。重复时请连同相邻词一起填写。');
          const exact = data.en.slice(index, index + point.length);
          if (!points.includes(exact)) points.push(exact);
        }
        if (!points.length) throw new Error('请填写「复盘点」或留空。');
        data.focus = points[0];
        if (points.length > 1) data.focuses = points;
      }
      if (page === 'writing') {
        data.paragraph = paragraphs.get(fields.段落 || '开头');
        if (!data.paragraph) throw new Error('段落请填「开头」「主体」或「结尾」。');
      }
      return data;
    }
    const answer = choices.indexOf(fields.答案.toUpperCase());
    if (answer < 0) throw new Error('请用 A、B、C 或 D 填写答案。');
    const options = choices.map(key => fields[key]);
    if (new Set(options).size < 4) throw new Error('请为这道题填写四个不同的选项。');
    return {topic, en: fields.原文, question: fields.问题, choices: options, answer, note: [fields.解析, fields.提示].filter(Boolean).join(' '), phrases};
  }

  function parseRow(table, row) {
    const {page, columns, required, width} = table;
    if (row.length > width) throw new Error('这一行列数过多，正文中的竖线请写成 \\|。');
    const fields = Object.create(null);
    for (const [name, i] of columns) {
      if (name === '编号') {
        fields.编号 = (row[i] || '').trim();
        if (fields.编号 && !validId(fields.编号)) throw new Error('「编号」需为 1～96 位字母、数字、横线或下划线，不能使用保留编号。');
        continue;
      }
      fields[name] = clean(row[i] || '');
      if (name === '日期' && fields.日期 && !validDate(fields.日期)) throw new Error('「日期」请填写有效日期（YYYY-MM-DD）。');
      if (!safeText(fields[name])) throw new Error('「' + name + '」请使用纯文本，去掉链接、图片、网页标签或个人信息。');
    }
    const missing = required.filter(name => !fields[name]);
    if (missing.length) throw new Error('请填写「' + missing.join('、') + '」。');
    const data = makeItem(page, fields);
    if (fields.日期) data.date = fields.日期;
    if (fields.标签) data.tags = fields.标签;
    const item = {page, data};
    if (fields.编号) item.id = fields.编号;
    return item;
  }

  // Do not consume arbitrary bullets as vocabulary. Only accept a Latin word or
  // expression on the left with a Chinese gloss on the right.
  function quickWord(line) {
    if (!/^[-*+]\s/.test(line)) return null;
    const body = line.slice(1).trim();
    const cut = body.search(/[：:|]/);
    if (cut < 1) return null;
    const word = clean(body.slice(0, cut)), zh = clean(body.slice(cut + 1));
    if (!/^[A-Za-z][A-Za-z '’….\-]*$/.test(word)) return null;
    if (!safeText(word) || !safeText(zh)) throw new Error('请去掉快捷单词里的链接、图片、网页标签或个人信息。');
    if (!zh) throw new Error('请在单词后填写中文释义。');
    if (zh.includes('|')) throw new Error('快捷单词只需两列，请删除多余的竖线或使用单词表。');
    if (!/[\u3400-\u9fff]/.test(zh)) return null;
    return makeItem('words', {单词: word, 释义: zh});
  }

  window.parseStudyMarkdown = function parseStudyMarkdown(text) {
    const result = {items: [], errors: [], skipped: 0};
    const fail = (line, message) => result.errors.push({line, message});
    if (typeof text !== 'string' || text.length > 2 * 1024 * 1024) {
      fail(1, '请导入纯文本 Markdown，单次不超过 2,097,152 个字符。');
      return result;
    }
    let lineNumber = 0, allowBullets = true, limited = false;
    const byId = new Map(), versions = new Set();
    // This pass removes identical lines only. The import preview groups new
    // revisions with the right record against the actual, current library.
    const add = item => {
      const {id, page, data} = item;
      if (id && byId.has(id) && byId.get(id) !== page) throw new Error('同一个「编号」不能跨模块使用。');
      if (id) byId.set(id, page);
      const signature = JSON.stringify([page, id, ...Object.entries(data).map(([k, v]) =>
        [k, typeof v === 'string' ? normalize(v) : v])]);
      if (versions.has(signature)) { result.skipped++; return; }
      if (result.items.length === 10000) {
        fail(lineNumber, '单次最多导入 10,000 条，请将其余内容分批导入。');
        limited = true;
        return;
      }
      versions.add(signature);
      // Keep line numbers for merge diagnostics without altering serialized data.
      Object.defineProperty(item, 'line', {value:lineNumber});
      result.items.push(item);
    };

    let page = '', table = null, pending = null;
    let atStart = true, front = '', fence = '', comment = false, html = '';
    for (const match of text.matchAll(/[^\n\r]*(?:\r\n?|\n|$)/g)) {
      if (limited) break;
      lineNumber++;
      let raw = match[0].replace(/[\r\n]+$/, '');
      if (lineNumber === 1) raw = raw.replace(/^\uFEFF/, '');
      const trimmed = raw.trim();
      if (atStart && trimmed) {
        atStart = false;
        if (trimmed === '---' || trimmed === '+++') {
          front = trimmed;
          continue;
        }
      }
      if (front) {
        if (trimmed === front || (front === '---' && trimmed === '...')) front = '';
        continue;
      }
      if (fence) {
        if (trimmed.startsWith(fence) && /^(`+|~+)$/.test(trimmed)) fence = '';
        continue;
      }
      if (html) {
        if (trimmed.toLowerCase().includes(html)) html = '';
        continue;
      }
      if (!comment && /^(?: {4}| *\t)/.test(raw)) {
        table = pending = null;
        continue;
      }
      const opening = !comment && /^(`{3,}|~{3,})/.exec(trimmed);
      if (opening) {
        fence = opening[1];
        table = pending = null;
        continue;
      }
      if (comment || raw.includes('<!--')) {
        const parts = [];
        let offset = 0;
        while (offset < raw.length) {
          const index = raw.indexOf(comment ? '-->' : '<!--', offset);
          if (!comment) parts.push(raw.slice(offset, index < 0 ? raw.length : index));
          if (index < 0) break;
          offset = index + (comment ? 3 : 4);
          comment = !comment;
        }
        raw = parts.join('');
        if (!raw.trim()) continue;
      }
      const line = raw.trim();
      if (!line) { table = pending = null; continue; }
      const block = /^<(script|style|pre|code|div|textarea|template|details|table|section|iframe|html)\b/i.exec(line);
      if (block && !(table && line.includes('|'))) {
        const end = '</' + block[1].toLowerCase() + '>';
        if (!line.toLowerCase().includes(end)) html = end;
        table = pending = null;
        continue;
      }
      if (line.length > 32768) {
        fail(lineNumber, '这一行超过 32,768 个字符，请拆成较短的练习。');
        continue;
      }
      const heading = /^#{1,6}\s+(.+)$/.exec(line);
      if (heading) {
        const label = clean(heading[1].split('#', 1)[0]);
        page = aliases.get(label) || '';
        allowBullets = page === 'words' || (!page && line.startsWith('# '));
        table = pending = null;
        continue;
      }
      let faultLine = lineNumber;
      try {
        const quick = allowBullets && quickWord(line);
        if (quick) {
          add({page:'words',data:quick});
          table = pending = null;
          continue;
        }
        if (!line.includes('|')) { table = pending = null; continue; }
        const row = splitRow(line);
        if (pending && row.length && row.every(cell => /^:?-+:?$/.test(cell))) {
          faultLine = pending.line;
          table = makeTable(page, pending.fields, row);
          pending = null;
        } else if (table) add(parseRow(table, row));
        else pending = {fields: row.map(clean), line: lineNumber};
      } catch (error) {
        fail(faultLine, error.message);
        pending = null;
      }
    }
    return result;
  };
})();

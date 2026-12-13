'use strict';

// Keep imported material separate from bundled lessons and from usage history.
window.createStudyImports = function createStudyImports(storage) {
  const key = 'cet6-study-room.imports.v1';
  const modules = ['words', 'translation', 'writing', 'reading', 'exam', 'listening'];
  const identity = ({page, data}) => {
    const fields = page === 'words' ? [data.word] :
      data.question ? [data.en, data.question] : [data.zh, data.en];
    return JSON.stringify([page, ...fields.map(s => s.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase())]);
  };

  function valid(item) {
    const {page, data: d, id} = item || {};
    if (!modules.includes(page) || !/^md-[a-f0-9]{24}-\d+$/.test(id) || !d) return false;
    const strings = (...values) => values.every(s => typeof s === 'string');
    if (page === 'words') return strings(d.word,d.zh,d.group,d.phonetic,d.en,d.pos,d.cn) && d.group && d.word && d.zh;
    if (!strings(d.topic,d.en,d.note) || !d.topic || !d.en || !Array.isArray(d.phrases) ||
        !d.phrases.every(pair => Array.isArray(pair) && pair.length === 2 && strings(...pair))) return false;
    if (page === 'writing' || page === 'translation') {
      if (d.focus != null && (!strings(d.focus) || window.studyFocusIndex(d.en,d.focus)<0)) return false;
      return strings(d.zh) && d.zh && (page !== 'writing' || [1,2,3].includes(d.paragraph));
    }
    return strings(d.question) && d.question && Array.isArray(d.choices) && d.choices.length === 4 &&
      strings(...d.choices) && [0,1,2,3].includes(d.answer);
  }

  let rows = [], snapshot = null, warning = '';
  try {
    snapshot = storage.getItem(key);
    const parsed = JSON.parse(snapshot ?? '[]');
    if (!Array.isArray(parsed) || !parsed.every(valid)) throw new Error();
    rows = parsed;
  } catch {
    warning = '无法读取本机导入库。请允许浏览器保存本地数据，或检查已有数据。';
  }
  function commit(next) {
    if (warning && next.length) throw new Error(warning);
    let nextText = null;
    try {
      if (storage.getItem(key) !== snapshot) throw new Error('changed');
      if (next.length) {
        nextText = JSON.stringify(next);
        storage.setItem(key, nextText);
      } else storage.removeItem(key);
    } catch (error) {
      if (error.message === 'changed') throw new Error('另一个窗口已修改资料库，请刷新后再操作。');
      throw new Error('保存失败，原资料未更改。请检查浏览器存储权限或剩余空间。');
    }
    snapshot = nextText;
    rows = next;
    warning = '';
  }
  function preview(source) {
    const result = window.parseStudyMarkdown(source);
    const known = new Set(rows.map(identity));
    result.items = result.items.filter(item => {
      const fingerprint = identity(item);
      if (known.has(fingerprint)) { result.skipped++; return false; }
      known.add(fingerprint);
      return true;
    });
    return result;
  }
  function add(entries, addedOn) {
    const token = Array.from(crypto.getRandomValues(new Uint8Array(12)), b=>b.toString(16).padStart(2,'0')).join('');
    const added = entries.map(({page, data}, i)=>({page, data, id:`md-${token}-${i}`,...(addedOn?{addedOn}:{})}));
    if (!added.length || !added.every(valid)) throw new Error('这批内容没有通过格式检查，请核对模板。');
    commit(rows.concat(added));
    return added;
  }
  function remove(ids) {
    commit(rows.filter(item=>!ids.has(item.id)));
  }
  return {preview, add, remove, get rows(){return rows}, get warning(){return warning}};
};

'use strict';

// Study IDs belong to the imported record. The first recall target keeps this
// same ID so v1 schedules, bookmarks and navigation survive the upgrade.
(() => {
  const {normalize, validId, validDate, safeText} = window.studyFields;
  const modules = ['words', 'translation', 'writing', 'reading', 'exam', 'listening'];
  const isSentence = page => page === 'translation' || page === 'writing';
  const token = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
  const focuses = data => data.focuses || (data.focus ? [data.focus] : []);
  const nonEmpty = s => safeText(s) && !!s.trim();
  function only(obj, allowed) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
    const proto = Object.getPrototypeOf(obj);
    return (!proto || !Object.getPrototypeOf(proto)) && Object.keys(obj).every(k => allowed.includes(k));
  }
  const optionalDate = day => day === undefined || validDate(day);

  // Validate restored JSON with the same vocabulary and text rules as Markdown.
  // Never take navigation state, scores, keys for other objects or HTML from it.
  function validData(page, d) {
    const common = ['topic','note','en','tags','date','phrases'];
    const extra = page === 'words' ? ['word','zh','group','phonetic','pos','cn'] :
      isSentence(page) ? ['zh','focus','focuses',...(page === 'writing' ? ['paragraph'] : [])] :
      ['question','answer','choices'];
    if (!only(d, common.concat(extra)) || !nonEmpty(d.topic) || !safeText(d.en) ||
        !optionalDate(d.date) || (d.tags !== undefined && !safeText(d.tags))) return false;
    if (page !== 'words' || d.note !== undefined) {
      if (!safeText(d.note)) return false;
    }
    if (page !== 'words' || d.phrases !== undefined) {
      if (!Array.isArray(d.phrases) || d.phrases.length > 4 ||
          !d.phrases.every(pair => Array.isArray(pair) && pair.length === 2 &&
            pair.every(s => nonEmpty(s) && !/[=＝；;]/.test(s)))) return false;
    }
    if (page === 'words') return nonEmpty(d.word) && nonEmpty(d.zh) && d.group === d.topic &&
      [d.phonetic,d.pos,d.cn].every(safeText);
    if (!d.en.trim()) return false;
    if (isSentence(page)) {
      if (!nonEmpty(d.zh) || (page === 'writing' && ![1,2,3].includes(d.paragraph))) return false;
      if (d.focus !== undefined && !nonEmpty(d.focus)) return false;
      if (d.focuses !== undefined && (!Array.isArray(d.focuses) || d.focuses.length < 2 ||
          d.focuses.length > 10 || d.focuses[0] !== d.focus)) return false;
      const list = focuses(d);
      return list.every(s => nonEmpty(s) && window.studyFocusIndex(d.en,s) >= 0) &&
        new Set(list.map(normalize)).size === list.length;
    }
    return nonEmpty(d.question) && Array.isArray(d.choices) && d.choices.length === 4 &&
      d.choices.every(nonEmpty) && new Set(d.choices).size === 4 && [0,1,2,3].includes(d.answer);
  }

  function valid(item) {
    if (!only(item, ['id','page','data','addedOn','updatedOn','revisions','points'])) return false;
    const {id, page, data, addedOn, revisions, points} = item;
    if (!modules.includes(page) || !validId(id) || !optionalDate(addedOn) ||
        !optionalDate(item.updatedOn) || !validData(page, data)) return false;
    if (revisions !== undefined && (!Array.isArray(revisions) || !revisions.every(r =>
      only(r, ['data','addedOn']) && optionalDate(r.addedOn) && validData(page, r.data)))) return false;
    if (points === undefined) return !data.focuses && !revisions?.some(r => r.data.focus);
    if (!isSentence(page) || !Array.isArray(points) || !points.length) return false;
    const references = new Map();
    for (const version of [...(revisions || []), item]) {
      for (const text of focuses(version.data)) {
        const name = normalize(text);
        if (!references.has(name)) references.set(name, new Set());
        references.get(name).add(version.data.en);
      }
    }
    if (points.length !== references.size) return false;
    const ids = new Set();
    return points.every((p,i) => {
      if (!only(p, ['id','text','en']) || typeof p.id !== 'string' || ids.has(p.id) ||
          (i === 0 ? p.id !== id : !/^pt-[a-f0-9]{24}$/.test(p.id)) ||
          !nonEmpty(p.text) || !nonEmpty(p.en)) return false;
      ids.add(p.id);
      const name = normalize(p.text);
      if (!references.get(name)?.has(p.en) || window.studyFocusIndex(p.en,p.text) < 0) return false;
      references.delete(name);
      return true;
    });
  }

  function validList(rows) {
    const ids = new Set();
    return Array.isArray(rows) && rows.every(item => {
      if (!valid(item) || ids.has(item.id)) return false;
      ids.add(item.id);
      for (const point of item.points?.slice(1) || []) {
        if (ids.has(point.id)) return false;
        ids.add(point.id);
      }
      return true;
    });
  }
  window.validStudyImport = valid;
  window.validStudyImports = validList;

  function source({page, data}) {
    const fields = page === 'words' ? [data.word] : isSentence(page) ? [data.zh] : [data.en,data.question];
    return JSON.stringify([page, ...fields.map(normalize)]);
  }
  function sameAnswer(page, a, b) {
    if (page === 'words') return normalize(a.zh) === normalize(b.zh);
    if (isSentence(page)) return normalize(a.en) === normalize(b.en);
    return a.answer === b.answer && a.choices.every((s,i) => normalize(s) === normalize(b.choices[i]));
  }
  // Prefer a complete match to the source alone. If two versions are plausible,
  // keep both untouched and ask for an ID rather than guessing which to update.
  function candidate(keys, item) {
    if (!keys?.size) return;
    if (keys.size === 1) return keys.values().next().value;
    const same = [...keys].filter(k => sameAnswer(item.page, k.data, item.data));
    if (same.length === 1) return same[0];
    throw new Error('有多条相同原题，请在「编号」列指定要补充的记录。');
  }

  // Partial additions should not erase an example, annotation or group. A new
  // reference sentence keeps its own wording and its own set of recall targets.
  function supplement(old, data) {
    const next = {...data};
    for (const k of ['tags','note','group','topic','cn','en','pos','phonetic','phrases']) {
      if (old[k] && (!data[k]?.length || (['topic','group'].includes(k) && data[k] === '我的导入'))) next[k] = old[k];
    }
    if (!next.focus && old.focus && next.en === old.en) {
      next.focus = old.focus;
      if (old.focuses) next.focuses = old.focuses;
    }
    return next;
  }
  const signature = data => JSON.stringify(Object.keys(data).sort().map(k =>
    [k, typeof data[k] === 'string' ? normalize(data[k]) : data[k]]));

  function previewAgainst(rows, text) {
    const result = window.parseStudyMarkdown(text);
    const byId = new Map(), bySource = new Map(), changes = new Map();
    function index(key, item) {
      const match = source(item);
      if (!bySource.has(match)) bySource.set(match, new Set());
      bySource.get(match).add(key);
      if (item.id) byId.set(item.id, key);
    }
    for (const row of rows) index(row, row);
    for (const input of result.items) {
      try {
        const {id,page} = input;
        const key = id ? byId.get(id) : candidate(bySource.get(source(input)), input);
        if (key && key.page !== page) throw new Error('这个编号已属于另一个模块，不能跨模块合并。');
        const base = key && !changes.has(key) ? key : null;
        let change = key && changes.get(key);
        if (!change) {
          const incoming = {page, data:input.data};
          if (base) incoming.mergeId = base.id;
          else if (id) incoming.id = id;
          const previous = base ? [...(base.revisions || []), base] : [];
          change = {
            incoming, latest:base?.data, earlier:[],
            known:new Set(previous.map(v => signature(v.data))),
            targets:new Set(previous.flatMap(v => focuses(v.data)).map(normalize)),
            addedFocuses:0
          };
          changes.set(key || incoming, change);
        }
        const {latest, incoming, earlier, known, targets} = change;
        const data = latest ? supplement(latest, input.data) : input.data;
        if (known.has(signature(input.data)) || known.has(signature(data))) { result.skipped++; continue; }
        known.add(signature(data));
        for (const point of focuses(data)) {
          if (!targets.has(normalize(point))) change.addedFocuses++;
          targets.add(normalize(point));
        }
        if (change.changed) earlier.push({data:latest});
        change.changed = true;
        change.latest = incoming.data = data;
        index(key || incoming, input);
      } catch (e) {
        result.errors.push({line:input.line || 1, message:e.message});
      }
    }
    result.items = [];
    for (const {changed,incoming,earlier,addedFocuses} of changes.values()) {
      if (!changed) continue;
      if (earlier.length) incoming.revisions = earlier;
      incoming.addedFocuses = addedFocuses;
      result.items.push(incoming);
    }
    return result;
  }

  function materialize(old, entry, id, day) {
    const {page, data} = entry;
    const added = day ? {addedOn:day} : {};
    const revisions = [...(old?.revisions || [])];
    if (old) {
      const priorDate = old.updatedOn || old.addedOn;
      revisions.push({data:old.data, ...(priorDate ? {addedOn:priorDate} : {})});
    }
    for (const version of entry.revisions || []) revisions.push({data:version.data, ...added});
    const result = {page, data, id, ...(old ? (old.addedOn ? {addedOn:old.addedOn} : {}) : added)};
    if (old && day) result.updatedOn = day;
    if (revisions.length) result.revisions = revisions;
    // Old releases stored only data.focus and scheduled the item ID directly.
    const points = new Map((old?.points || []).map(p => [normalize(p.text), p]));
    for (const version of [...revisions, result]) {
      for (const text of focuses(version.data)) {
        const name = normalize(text);
        const pointId = points.get(name)?.id || (points.size ? 'pt-' + token() : id);
        points.set(name, {id:pointId, text, en:version.data.en});
      }
    }
    if (points.size) result.points = [...points.values()];
    return result;
  }

  window.createStudyImports = function createStudyImports(storage) {
    const key = 'cet6-study-room.imports.v1';
    let rows = [], snapshot = null, warning = '';
    try {
      snapshot = storage.getItem(key);
      const parsed = JSON.parse(snapshot ?? '[]');
      if (!validList(parsed)) throw new Error();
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
    function preview(text) { return previewAgainst(rows, text); }
    function add(entries, addedOn) {
      const positions = new Map(rows.map((item, i) => [item.id,i]));
      const next = rows.slice(), changed = [], ids = new Set();
      const batch = token();
      for (const entry of entries) {
        const id = entry.mergeId || entry.id || 'md-' + batch + '-' + changed.length;
        const at = positions.get(id), old = rows[at];
        if (ids.has(id) || (entry.mergeId ? !old || old.page !== entry.page : old)) {
          throw new Error('合并目标已变化，请重新预览。');
        }
        ids.add(id);
        const item = materialize(old,entry,id,addedOn);
        if (old) next[at] = item;
        else next.push(item);
        changed.push(item);
      }
      if (!changed.length || !validList(next)) throw new Error('这批内容没有通过格式检查，请核对模板。');
      commit(next);
      return changed;
    }
    function remove(ids) { commit(rows.filter(item => !ids.has(item.id))); }
    return {preview, add, remove, get rows(){return rows}, get warning(){return warning}};
  };
})();

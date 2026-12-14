'use strict';

// The manifest is the recovery point. Files below knowledge/, records/ and
// plans/ are projections that people and local tools can read independently.
(() => {
  const pages = ['words','translation','writing','reading','exam','listening'];
  const directories = ['knowledge','records','plans','inbox','exports','backups'];
  const mirrors = [...pages.map(p => 'knowledge/' + p + '.md'),
    'records/events.json','records/marks.json','plans/schedule.json','plans/lists.json'];
  const manifestName = 'library.json';
  const mode = {mode:'readwrite'};
  const asJSON = value => JSON.stringify(value, null, 2) + '\n';
  const hex = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
  const issue = text => Object.assign(new Error(text), {userMessage:text});
  const changedOutside = () => issue('文件在同步中发生了变化。已停止写入，请重新检查资料夹。');
  const invalid = () => issue('资料夹索引或备份校验失败。原文件已保留，请检查 library.json 或从 backups 恢复。');

  async function hash(text) {
    const bytes = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('');
  }

  // updatedAt is the time the export was generated; re-exporting alone
  // must not make the library look newer or trigger a conflict.
  function content(value) {
    const {updatedAt, ...data} = value;
    return JSON.stringify(data);
  }

  async function load(dir, name, limit = 64 * 1024 * 1024) {
    try {
      const file = await (await dir.getFileHandle(name)).getFile();
      if (file.size > limit) throw issue('文件过大，请把知识增量拆成小文件再同步。');
      return new TextDecoder('utf-8', {fatal:true}).decode(await file.arrayBuffer());
    } catch (error) {
      if (error.name === 'NotFoundError') return null;
      throw error;
    }
  }

  async function put(dir, name, value, expected) {
    if (await load(dir,name) !== expected) throw changedOutside();
    let stream;
    try {
      const file = await dir.getFileHandle(name, {create:true});
      stream = await file.createWritable({mode:'exclusive'});
      await stream.write(value);
      // File System Access uses a temporary stream until close().
      if (await load(dir,name) !== (expected ?? '')) throw changedOutside();
      await stream.close();
    } catch (error) {
      try { await stream?.abort(); } catch {}
      if (expected === null) {
        try { if (await load(dir,name) === '') await dir.removeEntry(name); } catch {}
      }
      throw error;
    }
  }

  // Keep separate remembered handles for different copies of the offline app.
  // The browser may implement file: pages as a shared storage origin.
  function remembered(action, value) {
    const key = window.location?.pathname || 'index';
    return new Promise((resolve,reject) => {
      const request = window.indexedDB.open('cet6-study-room.folder.v2',1);
      request.onupgradeneeded = () => request.result.createObjectStore('connections');
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error());
      request.onsuccess = () => {
        const db = request.result;
        try {
          const tx = db.transaction('connections', action === 'load' ? 'readonly' : 'readwrite');
          const store = tx.objectStore('connections');
          const operation = action === 'save' ? store.put(value,key) :
            action === 'erase' ? store.delete(key) : store.get(key);
          tx.oncomplete = () => { db.close(); resolve(operation.result); };
          tx.onabort = () => { db.close(); reject(tx.error); };
        } catch (error) { db.close(); reject(error); }
      };
    });
  }

  async function inspectRoot(dir) {
    let hasManifest = false, unknown = false;
    for await (const [name,entry] of dir.entries()) {
      if (['index.html','app.js','.git','.agents','package.json'].includes(name.toLowerCase())) {
        throw issue('请在项目之外新建一个独立空文件夹，避免把学习资料放入公开项目。');
      }
      if (name === manifestName && entry.kind === 'file') hasManifest = true;
      else if (!directories.includes(name) && !['.DS_Store','Thumbs.db','desktop.ini'].includes(name)) unknown = true;
    }
    if (!hasManifest && unknown) throw issue('请选择空文件夹或已有 library.json 的个人资料夹。');
  }

  window.createStudyFolder = function createStudyFolder({snapshot, validate, restore, markdown, receive, forget, notify}) {
    let root = null, base = null, conflict = null, acknowledged = new Map();
    const waiting = new Map();
    const retries = new Set();
    let pending = false, permission = '', message = '', busy = false, transient = false, timer;
    let work = Promise.resolve(), counter = 0, initialized = false;
    const available = typeof window.showDirectoryPicker === 'function' && !!globalThis.crypto?.subtle;

    function clearDelivery(name) {
      if (waiting.delete(name) || retries.has(name)) forget?.(name);
      acknowledged.delete(name);
      retries.delete(name);
    }
    function clearDeliveries() {
      for (const name of [...waiting.keys(),...retries]) clearDelivery(name);
      acknowledged.clear();
    }

    function status() {
      return {available, linked:!!root, name:root?.name || '', permission, busy, pending, conflict,
        waiting:waiting.size, revision:base?.revision || 0, message:message +
          (root && transient ? ' 本次连接无法记住，下次请重新选择。' : '')};
    }
    const report = () => notify?.(status());
    async function saveConnection() {
      try {
        if (root) await remembered('save',{handle:root,base,acknowledged:[...acknowledged]});
        else await remembered('erase');
        transient = false;
      } catch { transient = true; }
    }

    // Only one writer per browser origin. A second tab must re-check the
    // remote generation, even when its local storage has just changed.
    function run(task) {
      const attempt = async () => {
        busy = true;
        try {
          const locks = window.navigator?.locks;
          if (locks) await locks.request('cet6-study-room.folder-write', task);
          else await task();
          return true;
        } catch (error) {
          if (error?.name === 'NotAllowedError' || error?.name === 'SecurityError') permission = 'prompt';
          message = error?.userMessage || (error?.name === 'AbortError' ? '已取消连接。' :
            permission === 'prompt' ? '请点「重新连接」恢复资料夹权限。' :
            '无法完成同步。请检查权限、磁盘空间和文件格式，保留本机数据后再试。');
          return false;
        } finally { busy = false; report(); }
      };
      work = work.then(attempt,attempt);
      return work;
    }

    async function readManifest(raw) {
      if (raw === null) return null;
      let info;
      try { info = JSON.parse(raw); } catch { throw invalid(); }
      const {hash:checksum, ...body} = info || {};
      if (!hex(checksum) || body.version !== 2 || body.kind !== 'library' ||
          !Number.isSafeInteger(body.revision) || body.revision <= 0 ||
          !body.libraryId || body.libraryId !== body.backup?.libraryId ||
          !body.files || Object.keys(body.files).length !== mirrors.length ||
          !mirrors.every(path => hex(body.files[path])) ||
          checksum !== await hash(JSON.stringify(body)) || !validate(body.backup)) throw invalid();
      return info;
    }

    async function once(dir, name, raw) {
      const old = await load(dir,name);
      if (old === null) await put(dir,name,raw,null);
      else if (old !== raw) throw issue('备份目录中已有同名文件。请先保存这份备份再同步。');
    }
    async function deliver(name, raw) {
      const key = await hash(raw);
      if (acknowledged.get(name) === key) {
        if (waiting.has(name) || retries.has(name)) {
          waiting.delete(name); retries.delete(name);
          forget?.(name);
        }
        return true;
      }
      if (waiting.get(name) === key) return false;
      const result = await receive(name,raw);
      waiting.delete(name);
      retries.delete(name);
      if (result === true) {
        // A parser can report “no new rows” even when an editor changed
        // comments or formatting. That is not permission to rewrite a file.
        if (name.startsWith('knowledge/')) return 'unchanged';
        acknowledged.set(name,key);
        return true;
      }
      if (result === 'retry') retries.add(name);
      else waiting.set(name,key);
      return false;
    }

    function makeMirrors(backup) {
      const {libraryId,events,state,review,plans} = backup;
      const wrap = (kind,fields) => asJSON({kind,version:2,libraryId,...fields});
      const data = {
        'records/events.json': wrap('records',{events}),
        'records/marks.json': wrap('marks',{state}),
        'plans/schedule.json': wrap('schedule',{review}),
        'plans/lists.json': wrap('plans',{plans})
      };
      for (const page of pages) {
        const rows = backup.imports.filter(r => r.page === page);
        data['knowledge/' + page + '.md'] = rows.length ? markdown(rows) : '';
      }
      return data;
    }

    async function publish(dirs, raw, info, local, changes, files, force) {
      if (await load(root,manifestName) !== raw) throw changedOutside();
      if (info) {
        const day = new Date().toISOString().slice(0,10);
        const daily = day + '.json';
        if (force) await once(dirs.backups,'before-' + info.hash + '.json',asJSON(info.backup));
        else if (await load(dirs.backups,daily) === null) await put(dirs.backups,daily,asJSON(info.backup),null);
      }
      const descriptor = {kind:'library',version:2,libraryId:local.libraryId,
        revision:(info?.revision || 0)+1,updatedAt:new Date().toISOString(),files,backup:local};
      const next = {...descriptor,hash:await hash(JSON.stringify(descriptor))};
      const complete = asJSON(next);
      if (new TextEncoder().encode(complete).byteLength > 64 * 1024 * 1024) {
        throw issue('个人资料超过 64 MiB，请先导出备份，整理后再同步。');
      }
      const written = [];
      try {
        for (const change of changes) {
          const {dir,name,previous,value} = change;
          await put(dir,name,value,previous);
          written.push(change);
        }
        // Commit the self-contained restore point last. Interrupted writes
        // can never become the active library by overwriting one projection.
        await put(root,manifestName,complete,raw);
      } catch (error) {
        for (const {dir,name,previous,value} of written.reverse()) {
          try {
            if (await load(dir,name) !== value) continue;
            if (previous === null) await dir.removeEntry(name);
            else await put(dir,name,previous,value);
          } catch { /* Manifest and daily backup remain available. */ }
        }
        throw error;
      }
      return next;
    }

    const baseline = info => ({libraryId:info.libraryId,revision:info.revision,hash:info.hash});
    function review(info, reason) {
      conflict = {...baseline(info), backup:info.backup, reason};
      message = reason;
      pending = true;
    }

    // A valid manifest may survive a process interruption or a moved
    // projection. Only after explicit selection can those files be rebuilt.
    async function restoreMirrors(info, raw) {
      const projected = makeMirrors(info.backup);
      const backups = await root.getDirectoryHandle('backups',{create:true});
      for (const path of mirrors) {
        const [folder,name] = path.split('/');
        const dir = await root.getDirectoryHandle(folder,{create:true});
        const previous = await load(dir,name);
        if (previous === projected[path] || (previous !== null && folder === 'knowledge')) continue;
        if (await hash(projected[path]) !== info.files[path]) continue;
        if (previous !== null) await once(backups,(await hash(previous))+'-'+name,previous);
        if (await load(root,manifestName) !== raw) throw changedOutside();
        await put(dir,name,projected[path],previous);
      }
      if (await load(root,manifestName) !== raw) throw changedOutside();
    }

    async function synchronize(choice, expectedHash) {
      if (!root) return;
      permission = await root.queryPermission(mode);
      if (permission !== 'granted') {
        message = '本机资料已保留，请重新连接以同步。';
        return;
      }
      await inspectRoot(root);
      const raw = await load(root,manifestName);
      const info = await readManifest(raw);
      if (!info && (base || choice)) throw invalid();
      if (choice && info.hash !== expectedHash) {
        review(info,'资料夹又有更新，请重新核对再选择。');
        return;
      }
      if (choice === 'remote') {
        await restoreMirrors(info,raw);
        const previous = base;
        base = baseline(info);
        await saveConnection();
        try {
          if (await restore(info.backup) === false) throw new Error();
        } catch {
          base = previous;
          await saveConnection();
          throw issue('未能恢复资料，请先导出本机备份并检查空间。');
        }
        conflict = null;
        pending = false;
        message = '已使用资料夹中的版本。';
        return;
      }
      const local = JSON.parse(JSON.stringify(snapshot()));
      if (!validate(local)) throw issue('本机快照未通过校验，已暂停同步，请先检查资料完整性。');
      const generation = counter;
      const differs = !info || content(local) !== content(info.backup);
      const force = choice === 'local';
      if (info && !force && differs && (info.hash !== base?.hash || info.libraryId !== local.libraryId)) {
        review(info,local.libraryId !== info.libraryId ? '这是另一份个人资料库，请先核对内容。' :
          '资料夹和本机的版本不同，请选择保留哪一份。');
        return;
      }

      const dirs = {};
      for (const name of directories) dirs[name] = await root.getDirectoryHandle(name,{create:true});
      const projection = makeMirrors(local);
      const files = {}, changes = [];
      conflict = null;
      for (const path of mirrors) {
        const [folder,name] = path.split('/');
        const dir = dirs[folder], previous = await load(dir,name);
        const digest = previous === null ? null : await hash(previous);
        const expected = info?.files[path] ?? null;
        const value = projection[path];
        if (digest !== expected && previous !== value) {
          if (!info) throw issue('这个目录已有同名资料。请使用新建的空文件夹。');
          if (folder === 'knowledge' && previous !== null) {
            // Leave the edited original in place until explicitly accepted
            // or rejected. Unrelated changes (e.g. review events) still sync.
            const result = await deliver(path,previous);
            if (!result || (result === 'unchanged' && await hash(value) === expected && !force)) {
              files[path] = expected;
              continue;
            }
            if (result === 'unchanged' && !force) {
              review(info,path+' 的格式或备注已改动。选择本机版本会备份原文后重建该文件。');
              return;
            }
          } else if (!force) {
            review(info,'资料夹的 '+path+' 已改动或缺失。选择本机版本可从本机副本重建。');
            return;
          }
          if (previous !== null) await once(dirs.backups,digest+'-'+name,previous);
        }
        // If the editor reverted to the saved version, any outstanding
        // preview no longer applies. Do not let it overwrite newer work.
        if (digest === expected || previous === value) clearDelivery(path);
        if (previous !== value) changes.push({dir,name,previous,value});
        files[path] = await hash(value);
      }
      const update = differs || changes.length || mirrors.some(path => info.files[path] !== files[path]);
      let current = info;
      if (update) {
        pending = true;
        current = await publish(dirs,raw,info,local,changes,files,force);
        for (const {dir,name} of changes) if (dir === dirs.knowledge) acknowledged.delete('knowledge/'+name);
      }
      base = baseline(current);
      pending = generation !== counter;
      await saveConnection();

      // Do not open other attachments or recurse into directory trees.
      let skipped = 0;
      const present = new Set();
      for await (const [name,entry] of dirs.inbox.entries()) {
        if (entry.kind !== 'file' || !/\.(md|markdown|json)$/i.test(name) || /^[.~]/.test(name)) continue;
        const path = 'inbox/' + name;
        present.add(path);
        try {
          const body = await load(dirs.inbox,name,2*1024*1024);
          if (body !== null) await deliver(path,body);
        } catch { skipped++; }
      }
      for (const name of [...acknowledged.keys(),...waiting.keys(),...retries]) {
        if (name.startsWith('inbox/') && !present.has(name)) {
          clearDelivery(name);
        }
      }
      await saveConnection();
      message = (pending ? '有新记录等待同步。' : '已同步 · 第 ' + base.revision + ' 版') +
        (waiting.size ? '　'+waiting.size+' 份文件待核对。' : '') +
        (skipped ? '　'+skipped+' 份收件未读取，请检查格式及 2 MiB 限制。' : '');
    }

    function scan() {
      clearTimeout(timer);
      return run(() => synchronize());
    }
    function changed() {
      counter++;
      if (!root) return;
      pending = true;
      clearTimeout(timer);
      timer = setTimeout(scan,600);
    }

    async function init() {
      if (initialized) return;
      initialized = true;
      if (!available) {
        message = '当前浏览器不支持直接连接资料夹，请使用文件导入与备份。';
        report();
        return;
      }
      window.addEventListener('focus',() => { if (root && !busy) scan(); });
      window.addEventListener('pagehide',() => { if (root && pending) scan(); });
      return run(async () => {
        let saved;
        try { saved = await remembered('load'); } catch { transient = true; }
        if (!saved?.handle) return;
        root = saved.handle;
        base = saved.base;
        acknowledged = new Map(saved.acknowledged || []);
        await synchronize();
      });
    }
    function connect() {
      if (!available) return Promise.resolve(false);
      // Must come directly from the initiating user gesture.
      const request = async () => root ? root.requestPermission(mode) :
        window.showDirectoryPicker({...mode,id:'cet6-library'});
      const prompt = request().then(selected=>({selected}),error=>({error}));
      return run(async () => {
        const {selected,error} = await prompt;
        if (error) throw error;
        if (typeof selected === 'string') {
          permission = selected;
          if (permission !== 'granted') {
            message = '未获读写权限，本机资料不受影响。';
            return;
          }
        } else {
          await inspectRoot(selected);
          root = selected;
          base = null;
          clearDeliveries();
        }
        await synchronize();
      });
    }
    function disconnect() {
      clearTimeout(timer);
      return run(async () => {
        root = null;
        base = null;
        conflict = null;
        permission = '';
        pending = false;
        clearDeliveries();
        await saveConnection();
        message = transient ? '未能清除记住的连接，请在浏览器中撤销权限。' :
          '已断开。个人文件和本机副本都已保留。';
      });
    }
    function resolve(choice) {
      if (!conflict || !['local','remote'].includes(choice)) return Promise.resolve(false);
      const expected = conflict.hash;
      return run(() => synchronize(choice,expected));
    }
    function acknowledge(name, raw) {
      return run(async () => {
        if (!root) return;
        const digest = await hash(raw);
        if (waiting.get(name) !== digest) throw changedOutside();
        acknowledged.set(name,digest);
        waiting.delete(name);
        await saveConnection();
        await synchronize();
      });
    }

    return {init,connect,disconnect,scan,changed,resolve,acknowledge,get status(){return status()}};
  };
})();

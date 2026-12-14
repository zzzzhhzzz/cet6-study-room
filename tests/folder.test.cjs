const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {webcrypto} = require('node:crypto');
const source = fs.readFileSync(path.join(__dirname,'../folder.js'),'utf8');

function missing() {
  throw Object.assign(new Error('absent'), {name:'NotFoundError'});
}

// FileSystemHandle mock with close-to-commit semantics. A second client can
// use the same map across page reloads, revoked permissions and failed writes.
function disk() {
  const files = new Map(), dirs = new Set();
  const media = {files,dirs,permission:'granted'};
  const directory = (prefix='') => ({
    kind:'directory',name:prefix || 'mock',
    queryPermission:async()=>media.permission,
    requestPermission:async()=>media.permission='granted',
    async *entries() {
      for (const dir of dirs) if (!prefix) yield [dir,directory(dir+'/')];
      for (const file of files.keys()) {
        const name = file.slice(prefix.length);
        if (file.startsWith(prefix) && !name.includes('/')) yield [name,{kind:'file'}];
      }
    },
    getDirectoryHandle: async (name,opts={}) => {
      if (!opts.create && !dirs.has(name)) missing();
      dirs.add(name);
      return directory(name+'/');
    },
    getFileHandle:async(name,opts={})=>{
      const filename=prefix+name;
      if(!files.has(filename)){
        if(!opts.create) missing();
        files.set(filename,'');
      }
      return {
        async getFile() {
          const bytes=new TextEncoder().encode(files.get(filename));
          return {size:bytes.length,arrayBuffer:async()=>bytes.buffer};
        },
        async createWritable() {
          let value;
          return {
            async write(raw) {
              if (media.hook) media.hook(filename);
              if (media.fail === filename) throw new Error('no space');
              value=raw;
            },
            async close(){ files.set(filename,value); },
            async abort(){}
          };
        }
      };
    },
    async removeEntry(name){files.delete(prefix+name);}
  });
  media.root=directory();
  return media;
}

function memory(){
  let session;
  return {open:()=>{
    const op={};
    op.result={close(){},transaction(){
      const tx={objectStore(){return {
        get(){return {result:session};},
        put(state){session=state;return {};},
        delete(){session=undefined;return {};}
      }}};
      queueMicrotask(()=>tx.oncomplete());
      return tx;
    }};
    queueMicrotask(()=>op.onsuccess());
    return op;
  }};
}

function fixture(media=disk(), id='student', db=memory()) {
  const data={
    kind:'backup',version:2,libraryId:id,updatedAt:'2026-12-13T00:00:00Z',
    imports:[{id:'doc-1',page:'translation',data:{en:'Old answer'},revisions:[{data:{en:'Draft'}}]}],
    state:{hard:['doc-1']},review:{cards:{},preferences:{}},events:[],plans:[]
  };
  const callbacks={}, received=[], forgotten=[];
  let time=0, restored;
  const window={
    showDirectoryPicker:async()=>media.root, indexedDB:db,
    addEventListener:(event,fn)=>{ callbacks[event]=fn; }
  };
  vm.runInNewContext(source,{window,TextEncoder,TextDecoder,crypto:webcrypto,setTimeout,clearTimeout});
  const folder=window.createStudyFolder({
    snapshot:()=>({...data,updatedAt:new Date(time++).toISOString()}),
    validate:b=>b.kind==='backup' && b.version===2 && Array.isArray(b.imports),
    markdown:rows=>rows.map(row=>row.id+' '+row.data.en).join('\n'),
    receive:(name,text)=>{
      received.push({name,text});
      if (text==='retry') return 'retry';
      return text==='same rows' || name.endsWith('.json');
    },
    forget:name=>forgotten.push(name),
    restore:backup=>{ restored=backup; Object.assign(data,backup); }
  });
  return {folder,media,db,data,callbacks,received,forgotten,get restored(){return restored;}};
}

test('同步到空文件夹，生成可恢复的原件、阅读副本和可查询的记录，时间戳变化不产生新版本',async()=>{
  const {folder,media:{files,dirs},data}=fixture();
  await folder.init();
  assert.equal(await folder.connect(),true);
  assert.equal(folder.status.revision,1);
  assert.equal(folder.status.pending,false);
  const doc=JSON.parse(files.get('library.json'));
  assert.equal(doc.backup.imports[0].revisions[0].data.en,'Draft');
  assert.equal(files.get('knowledge/translation.md'),'doc-1 Old answer');
  assert.deepEqual(JSON.parse(files.get('records/marks.json')).state,data.state);
  assert.deepEqual(JSON.parse(files.get('plans/schedule.json')).review,data.review);
  assert.ok(dirs.has('exports') && dirs.has('inbox') && dirs.has('backups'));
  assert.ok((await folder.scan()) && folder.status.revision===1);
  data.events.push({type:'review',result:false});
  folder.changed();
  assert.equal(folder.status.pending,true);
  await folder.scan();
  assert.equal(folder.status.revision,2);
  assert.equal(JSON.parse(files.get('records/events.json')).events[0].result,false);
  assert.equal(JSON.parse(files.get('library.json')).backup.events.length,1);
  assert.equal([...files.keys()].filter(n=>n.startsWith('backups/')).length,1);
});

test('换浏览器必须确认恢复原件，确认后可继续同步，同一路径刷新也会检查收件',async()=>{
  const a=fixture();
  await a.folder.connect();
  const old=a.media.files.get('library.json');
  const b=fixture(a.media,'another');
  await b.folder.connect();
  assert.equal(b.restored,undefined);
  assert.equal(a.media.files.get('library.json'),old);
  assert.equal(b.folder.status.conflict.backup.libraryId,'student');
  await b.folder.resolve('remote');
  assert.equal(b.restored.libraryId,'student');
  assert.equal(b.folder.status.conflict,null);
  await b.folder.scan();
  assert.equal(a.media.files.get('library.json'),old);
  a.media.files.set('inbox/today.json','{"title":"介词"}');
  a.media.files.set('inbox/new.md','Study');
  a.media.files.set('inbox/archive.pdf','unused');
  const c=fixture(a.media,'student',b.db);
  await c.folder.init();
  assert.equal(c.folder.status.linked,true);
  assert.deepEqual(c.received.map(r=>r.name),['inbox/today.json','inbox/new.md']);
  assert.equal(c.folder.status.waiting,1);
  await c.folder.acknowledge('inbox/new.md','Study');
  await c.folder.scan();
  assert.equal(c.received.length,2);
  assert.equal(c.folder.status.waiting,0);
  a.media.files.set('inbox/new.md','Changed');
  c.callbacks.focus();
  await c.folder.scan();
  assert.equal(c.received.at(-1).text,'Changed');
  assert.equal(c.received.length,3);
  await c.folder.disconnect();
  const d=fixture(a.media,'student',b.db);
  await d.folder.init();
  assert.equal(d.folder.status.linked,false);
});

test('手工修改 Markdown 后需要逐份确认，重复扫描与同时产生的新复盘记录不会冲掉修改',async()=>{
  const {folder,media:{files},data,received}=fixture();
  const path='knowledge/translation.md';
  await folder.connect();
  files.set(path,'Edited');
  await folder.scan();
  assert.equal(received[0].text,'Edited');
  data.events.push({type:'review'});
  await folder.scan();
  assert.equal(received.length,1);
  assert.equal(files.get(path),'Edited');
  assert.equal(JSON.parse(files.get('library.json')).backup.events.length,1);
  files.set(path,'Edited again');
  await folder.acknowledge(path,'Edited');
  assert.equal(received.length,2);
  assert.equal(files.get(path),'Edited again');
  data.imports[0].data.en='Merged';
  await folder.acknowledge(path,received[1].text);
  assert.equal(folder.status.waiting,0);
  assert.equal(files.get(path),'doc-1 Merged');
  assert.ok([...files].some(([name,body])=>name.startsWith('backups/') && body==='Edited again'));
});

test('权限丢失时保留本机进度，重新授权后保存；授权取消不会写入',async()=>{
  const {folder,media,data}=fixture();
  await folder.connect();
  const before=media.files.get('library.json');
  media.permission='prompt';
  data.events.push({type:'mark'});
  folder.changed();
  await folder.scan();
  assert.equal(folder.status.permission,'prompt');
  assert.equal(folder.status.pending,true);
  assert.equal(media.files.get('library.json'),before);
  await folder.connect();
  assert.equal(folder.status.pending,false);
  assert.equal(JSON.parse(media.files.get('library.json')).backup.events.length,1);
});

test('两个副本发生分歧时不覆盖，冲突预览失效需再确认，采用本机前自动保存远端',async()=>{
  const a=fixture(),b=fixture(a.media);
  await a.folder.connect();
  await b.folder.connect();
  a.data.events.push({type:'mark'});
  await a.folder.scan();
  b.data.events.push({type:'review'});
  await b.folder.scan();
  assert.equal(b.folder.status.conflict.revision,2);
  a.data.events.push({type:'note'});
  await a.folder.scan();
  await b.folder.resolve('local');
  assert.equal(b.folder.status.conflict.revision,3);
  assert.equal(JSON.parse(a.media.files.get('library.json')).backup.events.length,2);
  await b.folder.resolve('local');
  assert.equal(b.folder.status.conflict,null);
  assert.equal(b.folder.status.revision,4);
  assert.equal(JSON.parse(a.media.files.get('library.json')).backup.events[0].type,'review');
  assert.ok([...a.media.files].some(([name,body])=>name.startsWith('backups/before-') && JSON.parse(body).events.length===2));
});

test('中断发生在提交索引前，恢复已有资料及所有投影，重试后才算成功', async()=>{
  const {folder,media,data}=fixture();
  await folder.connect();
  const original=new Map(media.files);
  data.imports[0].data.en='New';
  data.events.push({type:'note'});
  media.fail='library.json';
  folder.changed();
  assert.equal(await folder.scan(),false);
  for (const [name,body] of original) assert.equal(media.files.get(name),body,name);
  assert.ok(folder.status.pending);
  media.fail=undefined;
  assert.equal(await folder.scan(),true);
  assert.equal(folder.status.revision,2);
  assert.equal(media.files.get('knowledge/translation.md'),'doc-1 New');
});

test('写入期间出现外部编辑时中止，损坏的索引无法被刷新或强行恢复', async()=>{
  const {folder,media,data}=fixture();
  await folder.connect();
  const original=media.files.get('library.json');
  data.imports[0].data.en='New';
  media.hook=name=>{if(name==='knowledge/translation.md') media.files.set(name,'Another editor');};
  assert.equal(await folder.scan(),false);
  assert.equal(media.files.get('library.json'),original);
  assert.equal(media.files.get('knowledge/translation.md'),'Another editor');
  const broken=original.replace('Old answer','Tampered');
  media.files.set('library.json',broken);
  assert.equal(await folder.scan(),false);
  assert.equal(media.files.get('library.json'),broken);
  assert.match(folder.status.message,/校验失败/);
});

test('拒绝项目目录或已有无关文件的目录，不读取无关文件正文，也不创建资料',async()=>{
  for(const name of ['index.html','.git','unrelated.docx']){
    const {folder,media}=fixture();
    media.files.set(name,'keep');
    assert.equal(await folder.connect(),false);
    assert.equal(folder.status.linked,false);
    assert.equal(media.files.size,1);
    assert.equal(media.dirs.size,0);
    assert.equal(media.files.get(name),'keep');
  }
});

test('暂时无法处理的清单每次重试，撤回或删除待核对资料会通知收件界面',async()=>{
  const {folder,media:{files},received,forgotten}=fixture();
  await folder.connect();
  const original=files.get('knowledge/translation.md');
  files.set('inbox/future.json','retry');
  files.set('inbox/notes.md','New note');
  files.set('knowledge/translation.md','Pending');
  await folder.scan();
  await folder.scan();
  assert.equal(received.filter(r=>r.text==='retry').length,2);
  assert.equal(received.filter(r=>r.text==='Pending').length,1);
  assert.equal(folder.status.waiting,2);
  files.set('knowledge/translation.md',original);
  files.delete('inbox/notes.md');
  files.delete('inbox/future.json');
  await folder.scan();
  assert.equal(folder.status.waiting,0);
  assert.deepEqual(forgotten.sort(),['inbox/future.json','inbox/notes.md','knowledge/translation.md']);
  files.set('inbox/future.json','retry');
  await folder.scan();
  await folder.disconnect();
  assert.equal(forgotten.at(-1),'inbox/future.json');
});

test('即使没有新知识也保留外部格式编辑，重建前需要明确确认', async()=>{
  const {folder,media:{files},data}=fixture();
  const path='knowledge/translation.md';
  await folder.connect();
  files.set(path,'same rows');
  data.events.push({type:'review'});
  await folder.scan();
  assert.equal(files.get(path),'same rows');
  assert.equal(JSON.parse(files.get('library.json')).backup.events.length,1);
  data.imports[0].data.en='New answer';
  await folder.scan();
  assert.match(folder.status.conflict.reason,/格式或备注/);
  assert.equal(files.get(path),'same rows');
  await folder.resolve('local');
  assert.equal(files.get(path),'doc-1 New answer');
  assert.ok([...files].some(([name,body])=>name.startsWith('backups/') && body==='same rows'));
});

test('检测记录副本被改写或丢失，确认后从索引恢复并保留手动编辑的原文',async()=>{
  const {folder,media:{files}}=fixture();
  await folder.connect();
  const before=files.get('records/marks.json');
  const schedule=files.get('plans/schedule.json');
  files.set('records/marks.json','Changed');
  files.delete('plans/schedule.json');
  await folder.scan();
  assert.match(folder.status.conflict.reason,/records\/marks/);
  assert.equal(files.get('records/marks.json'),'Changed');
  assert.equal(files.has('plans/schedule.json'),false);
  await folder.resolve('remote');
  assert.equal(folder.status.conflict,null);
  assert.equal(files.get('records/marks.json'),before);
  assert.equal(files.get('plans/schedule.json'),schedule);
  assert.ok([...files].some(([name,body])=>name.startsWith('backups/') && body==='Changed'));
});

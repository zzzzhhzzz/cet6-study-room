'use strict';
// A small offline adapter. Only run code shipped with the app, never from a library.
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createHash,randomUUID,webcrypto}=require('node:crypto');
const root=path.resolve(__dirname,'../../../..');
const ctx={window:{},crypto:webcrypto};
for(const name of ['markdown','imports','schedule','vault','content/words','content/drills','content/sentences']){
  vm.runInNewContext(fs.readFileSync(path.join(root,name+'.js'),'utf8'),ctx,{filename:name+'.js'});
}
const {studyVault:V, WORDS, TRANSLATIONS, WRITING, DRILLS, createStudyImports}=ctx.window;
const builtins=new Map();
for(const [page,list] of Object.entries({words:WORDS,translation:TRANSLATIONS,writing:WRITING,...DRILLS})){
  for(const r of list)builtins.set(r.id,{...r,key:r.id,page});
}
function read(file,max=64){
  const n=fs.statSync(file);
  if(!n.isFile()||n.size>max*1024*1024)throw Error('文件大小或类型不符。');
  return new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(file));
}
function load(source){
  const folder=fs.statSync(source).isDirectory();
  const file=folder?path.join(source,'library.json'):source;
  const obj=JSON.parse(read(file));
  let b=obj;
  if(obj.kind==='library'){
    const {hash,...base}=obj;
    if(base.version!==2||base.libraryId!==base.backup?.libraryId||
       !Number.isSafeInteger(base.revision)||base.revision<1||
       createHash('sha256').update(JSON.stringify(base)).digest('hex')!==hash)throw Error('索引不完整，请先在网页检查同步。');
    b=base.backup;
  }
  if(!V.validBackup(b,new Map([...builtins].map(([key,row])=>[key,row.page]))))throw Error('个人备份校验失败。');
  const index=new Map(builtins);
  for(const r of b.imports){
    const row={...r.data,key:r.id,points:r.points,page:r.page};
    for(const p of V.targets(row))index.set(p.key,p);
  }
  return {b,index,dir:folder&&obj.kind==='library'?path.resolve(source):null};
}
const print=obj=>console.log(JSON.stringify(obj,null,2));
function main([cmd,source,arg,extra]){
  if(!cmd||!source||extra)throw Error('用法  node library.cjs summary|find|events|check|deliver 个人目录或备份 [关键词、编号或文件]');
  const {b,index,dir}=load(source);
  const match=obj=>!arg||JSON.stringify(obj).toLowerCase().includes(arg.toLowerCase());
  if(cmd==='summary')return print({updatedAt:b.updatedAt,knowledge:b.imports.length,events:b.events.length,
    paused:b.review.preferences.paused===true,scheduled:Object.keys(b.review.cards).length,
    plans:b.plans.map(({id,title,date})=>({id,title,date}))});
  if(cmd==='events')return print(b.events.filter(match));
  if(cmd==='find')return print({personal:b.imports.filter(match),bundled:(b.catalog||[]).filter(match)});
  if(!['check','deliver'].includes(cmd)||!arg)throw Error('请选择 summary、find、events、check 或 deliver，后两项需要文件路径。');
  let content=read(arg,2),ext=path.extname(arg).toLowerCase();
  if(!['.md','.markdown','.json'].includes(ext))throw Error('只接受 Markdown 或 JSON 文件。');
  const payload=ext==='.json'?JSON.parse(content):{kind:'knowledge-delta',version:2,markdown:content};
  let summary;
  if(payload?.kind==='review-plan'){
    const err=V.planError(payload,id=>index.get(id));
    if(err)throw Error(err);
    if(b.plans.some(p=>p.id===payload.id))throw Error('清单编号已存在，请勿重复投递。');
    summary={kind:payload.kind,items:payload.items.length};
  }else if(payload?.kind==='knowledge-delta'&&typeof payload.markdown==='string'&&payload.version===2){
    const db=createStudyImports({getItem:()=>JSON.stringify(b.imports)});
    const {items,errors,skipped}=db.preview(payload.markdown);
    if(errors.length)throw Error('请先修正第 '+errors[0].line+' 行，详见 cet6-import。');
    const changed=items.filter(r=>r.mergeId).length;
    if(!items.length)throw Error('没有待确认的新知识或批改。');
    summary={kind:payload.kind,added:items.length-changed,changed,skipped};
  }else throw Error('收件箱仅接受知识增量或清单。');
  if(cmd==='deliver'){
    if(!dir)throw Error('投递需要网页已连接的个人目录。');
    const inbox=path.join(dir,'inbox');
    if(!fs.lstatSync(inbox).isDirectory()||fs.realpathSync(inbox)!==path.join(fs.realpathSync(dir),'inbox'))throw Error('收件箱路径异常。');
    const file=randomUUID()+ext;
    fs.writeFileSync(path.join(inbox,file),content,{flag:'wx',mode:0o600});
    summary.inbox=file;
  }
  print(summary);
}
if(require.main===module)try{main(process.argv.slice(2))}
catch(e){console.error(e instanceof SyntaxError?'JSON 格式不正确。':e.code?'请检查本地文件、路径和读写权限。':e.message);process.exitCode=1}
module.exports={load,main};

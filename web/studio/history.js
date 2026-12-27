'use strict';
// A timeline always belongs to a local document uid. Two drafts can target
// the same watch face and still have independent labels and checkpoints.
const StudioHistory=(()=>{
 const F=StudioFiles,M=StudioModel,{check}=M;
 const period=15*60*1000,autoLimit=6,autoBytes=96*1024*1024,manualLimit=12;
 const clean=(v,n)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,n):'';
 const labels=o=>({favorite:o?.favorite===true,folder:clean(o?.folder,20),note:clean(o?.note,120)});
 const fingerprint=bytes=>bytes.length+'-'+Packager.crc(bytes);
 async function list(uid){
   return (await F.revisions('versions',uid))
    .filter(v=>v?.uid===uid&&M.validID(v.key)&&typeof v.label==='string'&&Number.isFinite(v.stamp)&&['auto','named','safety'].includes(v.kind))
    .sort((a,b)=>b.stamp-a.stamp||b.key.localeCompare(a.key));
 }
 async function save(uid,label,kind='named',previous=null){
   check(['auto','named','safety'].includes(kind));
   label=clean(label,32);check(label,'请给这个版本起个名字');
   const old=previous||await F.info(uid);check(old?.uid===uid,'找不到要保存的工程');
   const entries=await list(uid);
   if(kind==='named'){
     check(entries.filter(o=>o.kind==='named').length<manualLimit,'已保存 12 个命名版本，请先导出或移除不再需要的版本');
     check(!entries.some(v=>v.kind==='named'&&v.label===label),'已有同名版本，请换一个名称');
   }
   let size=old.size,signature=old.signature;
   if(!size||!signature){
     const bytes=await F.raw(uid);size=bytes.length;signature=fingerprint(bytes);
   }
   if(kind==='auto'&&entries[0]?.signature===signature)return;
   const version={uid,key:M.uuid(),name:old.name,suffix:old.suffix,count:old.count,colors:old.colors,
     preview:old.preview,size,signature,kind,label,stamp:Math.max(Date.now(),(entries[0]?.stamp||0)+1)};
   await F.revisions('snapshot',uid,version.key,version);
   // Write first. Neither a full disk nor a cancelled recovery can discard
   // a named checkpoint. Only the rolling auto/safety pool is trimmed.
   if(kind!=='named'){
     let bytes=0,n=0;
     for(const item of [version,...entries])if(item.kind!=='named'){
       bytes+=item.size;
       if(++n>autoLimit||bytes>autoBytes)await F.revisions('forget',uid,item.key)
     }
   }
   return version
 }
 async function prepare(old,d,raw,preview,options){
   const now=Date.now(),signature=fingerprint(raw);
   const same=old?.signature===signature;
   let baseline=old?.baseline||old?.updated||now;
   if(options.restoring)baseline=now;
   else if(old&&!same&&(options.protect||now-baseline>=period)){
     try{
       await save(d.uid,options.protect||'自动保存',options.protect?'safety':'auto',old);
       baseline=now;
     }catch(e){
       if(options.protect)throw e;
       FaceIO.toast('自动版本保存失败，仍将尝试保存当前工程。可另存工程文件备份。')
     }
   }
   return {uid:d.uid,name:d.name,suffix:d.suffix,preview,count:d.layers.length,colors:d.variants.length,
     updated:same?old.updated:now,created:old?.created||old?.updated||now,baseline,size:raw.length,
     signature,...labels({...old,...options.details})}
 }
 async function read(uid,key){
   const v=(await list(uid)).find(o=>o.key===key);
   check(v,'版本已移除，请刷新项目库');
   const bytes=await F.revisions('past',uid,key);
   check(bytes?.length===v.size&&fingerprint(bytes)===v.signature,'本机版本不完整，当前工程未更改');
   const {design}=F.parse(bytes);
   check(design?.uid===uid&&design.suffix===v.suffix,'该版本与工程不匹配');
   return bytes
 }
 async function recover(uid,key){
   const bytes=await read(uid,key),old=await F.info(uid);
   const {design,assets}=await F.decode(bytes);
   check(design.uid===uid&&old?.suffix===design.suffix,'当前工程不存在或表盘 ID 已变更');
   await save(uid,'恢复前的工程','safety',old);
   await F.storeDoc(design,assets,undefined,{restoring:true});
   return {design,assets}
 }
 async function forget(uid,key){
   check((await list(uid)).some(v=>v.key===key),'该版本已经移除');
   await F.revisions('forget',uid,key)
 }
 return {list,save,read,recover,forget,prepare,labels,manualLimit,autoLimit};
})();

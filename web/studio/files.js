'use strict';
const StudioFiles=(()=>{
 const {check,clean,validID}=StudioModel,P=Packager,encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
 const maxProject=32*1024*1024, maxMedia=24*1024*1024;
 function dimensions(bytes){
   const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
   check(bytes.length>=33&&view.getUint32(0)===0x89504e47&&view.getUint32(4)===0x0d0a1a0a&&view.getUint32(12)===0x49484452,'不是有效的 PNG 素材');
   return {width:view.getUint32(16),height:view.getUint32(20)}
 }
 // Older editors silently discard unknown fields such as alternate artwork.
 // Keep v3 for projects they can edit without losing any of the design.
 function version(d){
   const modern=d.assets.length>32||d.layers.some(o=>o.type==='cycle'||o.byVariant||o.compactHand||
     o.type==='hand'&&(o.material!=='plain'||!['sword','baton','leaf','hair','arrow'].includes(o.style)));
   return modern?4:3
 }
 function encode(project,assets){
   const d=clean(project),json=encoder.encode(JSON.stringify({v:version(d),design:d})),parts=[['design.json',json]];
   StudioDigits.verify(d,assets);
   StudioFonts.verify(d,assets);
   let size=0,pixels=0;
   check(json.length<512*1024,'工程描述过大');
   for(const file of d.assets){
     const asset=assets.get(file.id);
     check(asset?.png,'图片丢失，请重新导入 '+file.name);
     check(asset.png.length<=8*1024*1024,'单张图片素材超过 8 MB，请缩小图片');
     const {width,height}=dimensions(asset.png);
     pixels+=width*height;
     check(pixels<=StudioModel.maxPixels,'工程图片合计超过 2000 万像素，请移除闲置素材或缩小图片');
     size+=asset.png.length;
     check(size<=maxMedia,'工程中的图片共超过 24 MB，请移除闲置素材或缩小底图');
     parts.push(['asset_'+file.id+'.png',asset.png]);
   }
   for(const f of d.fonts){
     const bytes=assets.get(f.id).bytes;
     size+=bytes.length;check(size<=maxMedia,'图片和字体合计最多 24 MB，请先移除闲置素材');
     parts.push(['font_'+f.id+'.'+f.ext,bytes])
   }
   return P.zip(parts)
 }
 // Fixed flat ZIP schema with bounded metadata, no compression, paths or embedded code.
 function parse(bytes){
   const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u=k=>v.getUint32(k,true),s=k=>v.getUint16(k,true);
   const end=bytes.length-22;
   check(bytes.length<=maxProject&&end>=30&&u(end)===0x06054b50&&s(end+20)===0&&u(end+4)===0,'请打开完整的时盘工程文件');
   const n=s(end+10),dir=u(end+16);
   check(n>0&&n<=1+StudioModel.maxAssets+8&&s(end+8)===n&&dir+u(end+12)===end);
   let off=0,head=dir,design,sizeTotal=0;const media=new Map(),fonts=new Map();
   for(let i=0;i<n;i++){
     check(off+30<=dir&&head+46<=end&&u(off)===0x04034b50&&u(head)===0x02014b50);
     check(u(off+6)===0&&u(head+8)===0&&s(off+28)===0&&u(head+30)===0&&u(head+42)===off);
     const len=u(off+18),nl=s(off+26),pos=off+30+nl;
     const isFont=i&&i>design.assets.length;
     if(i)sizeTotal+=len;
     check(len>0&&sizeTotal<=maxMedia&&(i?isFont||len<=8*1024*1024:len<=512*1024)&&nl>0&&nl<=64&&pos+len<=dir&&head+46+nl<=end);
     check(s(head+28)===nl&&u(off+22)===len&&u(head+20)===len&&u(head+24)===len&&u(head+16)===u(off+14));
     const key=decoder.decode(bytes.subarray(off+30,pos)),data=bytes.subarray(pos,pos+len);
     check(key===decoder.decode(bytes.subarray(head+46,head+46+nl))&&P.crc(data)===u(off+14),'工程校验失败，请使用原文件');
     if(!i){
       check(key==='design.json');
       const meta=JSON.parse(decoder.decode(data));
       if(meta.v===1)return {legacy:true,...P.decode(bytes)};
       check([2,3,4].includes(meta.v),'暂不支持这个工程版本');design=clean(meta.design);
       check(design.assets.length+design.fonts.length===n-1&&(!design.fonts.length||meta.v>=3));
     }else if(isFont){
       const font=design.fonts[i-1-design.assets.length];
       check(key==='font_'+font.id+'.'+font.ext);
       StudioFonts.inspect(data,font.ext);fonts.set(font.id,data.slice());
     }else{
       const asset=design.assets[i-1];check(key==='asset_'+asset.id+'.png');
       const size=dimensions(data);check(size.width&&size.height&&size.width<=1440&&size.height<=1440,'素材图尺寸过大');
       media.set(asset.id,data.slice());
     }
     head+=46+nl;off=pos+len;
   }
   check(off===dir&&head===end);
   return {design,media,fonts}
 }
 async function fromPNG(bytes){
   const bmp=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
   try{const c=Faces.canvas(bmp.width,bmp.height);c.getContext('2d').drawImage(bmp,0,0);return {canvas:c,png:bytes}}
   finally{bmp.close()}
 }
 async function decode(bytes){
   const result=parse(bytes);if(result.legacy)return result;
   const assets=new Map();
   let pixels=0,sz=0;
   for(const [id,bytes] of result.media){
     const {width,height}=dimensions(bytes);
     pixels+=width*height;sz+=bytes.length;
     check(pixels<=StudioModel.maxPixels&&sz<=maxMedia,'工程素材总量过大');
     assets.set(id,await fromPNG(bytes));
   }
   StudioDigits.verify(result.design,assets);
   for(const file of result.design.fonts)assets.set(file.id,await StudioFonts.load(file,result.fonts.get(file.id)));
   StudioFonts.mount(assets);
   return {design:result.design,assets}
 }
 async function importImage(blob,name,maxEdge=1440){
   check(blob.size>0&&blob.size<=24*1024*1024,'请选择小于 24 MB 的图片');
   const b=new Uint8Array(await blob.slice(0,16).arrayBuffer());
   check((b[0]===137&&b[1]===80&&b[2]===78)||(b[0]===255&&b[1]===216)||String.fromCharCode(...b.slice(8,12))==='WEBP','支持 PNG、JPG 和 WebP 图片');
   const img=await createImageBitmap(blob);
   try{
     const scale=Math.min(1,maxEdge/Math.max(img.width,img.height)),canvas=Faces.canvas(Math.max(1,Math.round(img.width*scale)),Math.max(1,Math.round(img.height*scale)));
     const c=canvas.getContext('2d');c.imageSmoothingQuality='high';c.drawImage(img,0,0,canvas.width,canvas.height);
     return {item:{id:StudioModel.uuid(),name:(name||blob.name||'图片').slice(0,128)},canvas,png:P.png(canvas)};
   }finally{img.close()}
 }
 const native=window.TimeplateDesktop&&window.chrome?.webview;
 const stores=new Map();
 function database(legacy){
   const name=legacy?'TimeplateDesignStudio':'TimeplateDesignStudio-v3';
   if(!stores.has(name))stores.set(name,new Promise((resolve,reject)=>{
     const r=indexedDB.open(name,1);
     r.onupgradeneeded=()=>{for(const s of ['meta','files'])r.result.createObjectStore(s)};
     r.onsuccess=()=>resolve(r.result);
     r.onerror=()=>reject(Error('无法使用本地项目库，请把工程保存到磁盘'));
   }));
   return stores.get(name);
 }
 async function access(legacy,action,id,meta,bytes){
   const db=await database(legacy);
   return new Promise((resolve,reject)=>{
     const tx=db.transaction(['meta','files'],['list','read','meta'].includes(action)?'readonly':'readwrite');
     const info=tx.objectStore('meta'),files=tx.objectStore('files');
     let req;
     if(action==='put'||action==='annotate'){
       const current=info.get(id);
       current.onsuccess=()=>{
         if(current.result?.archived||action==='annotate'&&!current.result){tx.abort();return}
         info.put(meta,id);if(action==='put')files.put(bytes,id);
       }
     }
     else if(action==='hide'||action==='restore'){
       const item=info.get(id);
       item.onsuccess=()=>{if(item.result)info.put({...item.result,archived:action==='hide'},id);else tx.abort()}
     }
     else if(action==='read')req=files.get(id);
     else if(action==='meta')req=info.get(id);
     else req=info.getAll();
     tx.oncomplete=()=>resolve(req?.result);
     tx.onabort=tx.onerror=()=>reject(Error('无法写入本地项目库，请保存一份工程文件'));
   });
 }
 async function web(action,id,meta,bytes){
   const local=(...args)=>access(false,...args);
   if(action==='put')return local(action,id,meta,bytes);
   const list=action==='list',active=await local(list?'list':'meta',id);
   if(!list&&active)return action==='meta'?active:local(action,id,meta);
   const present=typeof indexedDB.databases==='function'&&(await indexedDB.databases()).some(v=>v.name==='TimeplateDesignStudio');
   if(!present)return list?active:local(action,id,meta);
   if(list){
     const ids=new Set(active.map(o=>o.uid)),old=await access(true,'list');
     return [...active,...old.filter(item=>!ids.has(item.uid))]
   }
   const item=await access(true,'meta',id);
   if(action==='meta')return item;
   const raw=await access(true,'read',id);
   if(action==='read')return raw;
   check(item&&raw);
   if(action==='annotate')return local('put',id,meta,raw);
   return local('put',id,{...item,archived:action==='hide'},raw)
 }
 const pending=new Map();
 let seq=0;
 if(native)native.addEventListener('message',e=>{
   if(typeof e.data!=='string'||!e.data.startsWith('studio:'))return;
   const [,key,status,body]=e.data.split(':',4),request=pending.get(key);
   if(!request)return;
   pending.delete(key);clearTimeout(request.timer);
   if(status!=='ok'){request.reject(Error('无法访问电脑项目库，请检查磁盘空间或改用工程文件'));return}
   request.resolve(body)
 });
 function nativeCall(action,id='',meta,bytes){
   const seqKey=String(++seq),msg=['studio',seqKey,action,id,meta?P.to64(encoder.encode(JSON.stringify(meta))):'',bytes?P.to64(bytes):''].join(':');
   return new Promise((resolve,reject)=>{
     const timer=setTimeout(()=>{pending.delete(seqKey);reject(Error('项目库响应超时，请保存工程文件'))},30000);
     pending.set(seqKey,{timer,resolve,reject});native.postMessage(msg);
   });
 }
 function unbase(s){
   const raw=atob(s),bytes=new Uint8Array(raw.length);
   for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
   return bytes
 }
 function unpack(entries,field){
   const out=[];
   for(const entry of entries)if(entry){
     const [id,payload]=entry.split('.');
     try{
       const meta=JSON.parse(decoder.decode(unbase(payload)));
       if(validID(id)&&meta?.[field]===id)out.push(meta);
     }catch(_){/* A damaged thumbnail must not hide the other projects. */}
   }
   return out
 }
 function readable(a){
   return a&&validID(a.uid)&&typeof a.name==='string'&&typeof a.preview==='string'&&
     /^data:image\/png;base64,[\w+/=]+$/.test(a.preview)&&/^[A-F0-9]{10}$/.test(a.suffix)
 }
 async function list(archived=false){
   let l=[];
   if(native){
     for(let start=0;;start+=40){
       const batch=(await nativeCall(archived?'archived':'list',String(start))).split(',');
       l.push(...unpack(batch,'uid'));
       if(batch.length<40)break;
     }
   }else l=(await web('list')).filter(o=>!!o.archived===archived);
   return l.filter(readable).map(o=>({...o,archived})).sort((a,b)=>b.updated-a.updated);
 }
 async function info(id){
   check(validID(id));let item;
   if(native){
     const payload=await nativeCall('meta',id);
     if(payload)item=JSON.parse(decoder.decode(unbase(payload)));
   }else item=await web('meta',id);
   if(item)check(readable(item)&&item.uid===id&&!item.archived,'项目记录已变更，请重新打开项目库');
   return item;
 }
 async function annotate(id,fields){
   const old=await info(id);check(old,'找不到这个项目');
   const meta={...old,...StudioHistory.labels({...old,...fields})};
   if(native)await nativeCall('annotate',id,meta);
   else await web('annotate',id,meta);
   return meta
 }
 async function raw(id){
   check(validID(id));const bytes=native?unbase(await nativeCall('read',id)):await web('read',id);
   check(bytes&&bytes.length,'项目不存在，请打开磁盘上的工程');return bytes
 }
 async function load(id){
   const parsed=await decode(await raw(id));
   check(parsed.design?.uid===id,'工程与项目记录不匹配');return parsed
 }
 // Browser history uses a separate database. Older editors can still open v3.
 let vault;
 async function revisions(action,uid,key,meta){
   check(validID(uid)&&(action==='versions'||validID(key)));
   if(native){
     const value=await nativeCall(action,key?uid+'.'+key:uid,meta);
     if(action==='versions')return unpack(value.split(','),'key').filter(readable);
     if(action==='past')return unbase(value);
     return
   }
   if(!vault)vault=new Promise((accept,reject)=>{
     const r=indexedDB.open('TimeplateStudioHistory',1);
     r.onupgradeneeded=()=>{for(const store of ['entries','payloads'])r.result.createObjectStore(store)};
     r.onsuccess=()=>accept(r.result);r.onerror=()=>reject(Error('无法打开本地版本库'));
   });
   const db=await vault,bytes=action==='snapshot'?await raw(uid):null;
   return new Promise((resolve,reject)=>{
     const tx=db.transaction(['entries','payloads'],['past','versions'].includes(action)?'readonly':'readwrite');
     const prefix=uid+'.',id=prefix+key,entries=tx.objectStore('entries'),payloads=tx.objectStore('payloads');
     let result;
     if(action==='versions')result=entries.getAll(IDBKeyRange.bound(prefix,prefix+'\uffff'));
     else if(action==='past')result=payloads.get(id);
     else if(action==='snapshot'){entries.add(meta,id);payloads.add(bytes,id)}
     else if(action==='forget'){entries.delete(id);payloads.delete(id)}
     else tx.abort();
     tx.oncomplete=()=>resolve(result?.result);
     tx.onabort=tx.onerror=()=>reject(Error('无法保存版本，请检查本机可用空间'));
   })
 }
 async function storeDoc(d,assets,bytes,options={}){
   const raw=bytes||encode(d,assets);
   const old=await info(d.uid);
   check(!old||old.suffix===d.suffix,'工程与原表盘 ID 不一致，请另存为副本');
   const thumb=StudioDraw.render(d,assets,Faces.canvas(132,132),StudioModel.date(),StudioModel.sim());
   const meta=await StudioHistory.prepare(old,d,raw,thumb.toDataURL(),options);
   if(native)await nativeCall('put',d.uid,meta,raw);
   else await web('put',d.uid,meta,raw);
   return raw;
 }
 async function hide(id,restore=false){
   check(validID(id));
   const action=restore?'restore':'hide';
   return native?nativeCall(action,id):web(action,id)
 }
 const nativeFonts=native?async()=>decoder.decode(unbase(await nativeCall('fonts'))).split('\n'):null;
 return {encode,parse,decode,fromPNG,importImage,storeDoc,list,load,hide,nativeFonts,info,annotate,raw,revisions};
})();

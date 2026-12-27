'use strict';
// Imported faces live only in this WebView and in the editable project file.
// The watch receives the same rasterised glyphs as the desktop preview.
const StudioFonts=(()=>{
 const M=StudioModel,limit=24*1024*1024,known=new Set();
 const validName=s=>typeof s==='string'&&s.length>0&&s.length<=120&&!/[\x00-\x1f\x7f"\\]/.test(s);
 const match=f=>/\.(?:ttf|otf|woff2?)$/i.test(f.name);
 function inspect(bytes,ext){
   M.check(bytes instanceof Uint8Array&&bytes.length>=48&&bytes.length<=limit,'单个字体文件不能超过 24 MB');
   const h=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),sig=h.getUint32(0);
   const tag=({[0x00010000]:'ttf',[0x74727565]:'ttf',[0x4f54544f]:'otf',[0x774f4646]:'woff',[0x774f4632]:'woff2'})[sig];
   M.check(tag&&tag===ext,'请选择有效的 TTF、OTF、WOFF 或 WOFF2 字体');
   if(tag.startsWith('woff'))M.check(h.getUint32(8)===bytes.length&&h.getUint32(16)<=64*1024*1024,'字体压缩包损坏或解压后过大')
 }
 async function load(item,bytes){
   inspect(bytes,item.ext);
   const family='TP_'+M.uuid();
   try{
     const face=await new FontFace(family,bytes).load();
     return {kind:'font',bytes,item,face,family}
   }catch(_){throw Error('无法解析字体「'+item.name+'」，请检查文件后重新导入')}
 }
 function mount(assets){
   for(const x of assets.values())if(x.kind==='font'&&!known.has(x.face)){document.fonts.add(x.face);known.add(x.face)}
 }
 function sync(assets){
   const used=new Set();
   for(const x of assets.values())if(x.kind==='font')used.add(x.face);
   for(const f of known)if(!used.has(f)){document.fonts.delete(f);known.delete(f)}
   mount(assets)
 }
 function family(a,assets){
   const ref=a.fontRef&&assets?.get(a.fontRef),name=ref?.family||a.systemFont;
   return (name?JSON.stringify(name)+', ':'')+M.fonts[a.family]
 }
 function title(d,a){
   return a.fontRef?d.fonts.find(f=>f.id===a.fontRef)?.name:a.systemFont
 }
 function assign(o,ref,name){
   o.fontRef=ref||'';o.systemFont=name||'';
   if(o.family==='segments')o.family='human'
 }
 function total(assets){
   let count=0;
   for(const x of assets.values())count+=(x.bytes||x.png).length;
   return count
 }
 function verify(d,assets){
   for(const a of d.fonts){
     const item=assets.get(a.id);
     M.check(item?.kind==='font'&&item.face?.status==='loaded','缺少工程字体「'+a.name+'」');
     inspect(item.bytes,a.ext)
   }
 }
 async function importFiles(files,target){
   const W=StudioWorkspace,{s}=W,d=s.doc;
   if(!files.length)return;
   M.check(files.every(match),'请选择 TTF、OTF、WOFF 或 WOFF2 字体');
   M.check(d.fonts.length+files.length<=8,'每份工程最多嵌入 8 款字体');
   M.check(total(s.assets)+files.reduce((n,f)=>n+f.size,0)<=limit,'图片和字体合计最多 24 MB，请先移除闲置素材');
   const incoming=[];
   for(const f of files){
     const ext=f.name.split('.').at(-1).toLowerCase();
     const item={id:M.uuid(),name:f.name.slice(0,-ext.length-1).trim().slice(0,128)||'字体',ext};
     incoming.push(await load(item,new Uint8Array(await f.arrayBuffer())))
   }
   const layer=d.layers.find(a=>a.id===target&&'family' in a&&!a.locked);
   M.check(s.doc===d&&!s.busy&&!s.drag&&!s.sorting&&d.fonts.length+files.length<=8&&total(s.assets)+files.reduce((n,f)=>n+f.size,0)<=limit,'工程已更改，请重新选择字体');
   W.mutate(()=>{
     for(const f of incoming){d.fonts.push(f.item);s.assets.set(f.item.id,f)}
     mount(s.assets);
     if(layer)assign(layer,incoming[0].item.id);
     else s.tab='assets'
   });
   FaceIO.toast('已导入 '+incoming.length+' 款字体'+(layer?'并应用到当前图层':''))
 }
 function remove(id){
   const W=StudioWorkspace,{s}=W;
   M.check(!s.doc.layers.some(a=>a.fontRef===id),'请先替换仍在使用这款字体的图层');
   W.mutate(()=>{s.doc.fonts=s.doc.fonts.filter(a=>a.id!==id);s.assets.delete(id);sync(s.assets)})
 }
 let catalog=null;
 async function system(refresh=false){
   if(catalog&&!refresh)return catalog;
   if(refresh)available.clear();
   let names;
   if(StudioFiles.nativeFonts)names=await StudioFiles.nativeFonts();
   else if(typeof window.queryLocalFonts==='function')names=(await window.queryLocalFonts()).map(f=>f.family);
   else throw Error('请在时盘桌面版中读取本机字体，或直接导入字体文件');
   const list=[...new Set(names.filter(validName))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
   M.check(list.length,'未读取到系统字体，可直接导入字体文件');
   catalog=list;return catalog
 }
 // Resolving a listed name is a separate check from enumerating it. A file
 // may come from a different computer, or a font may have been uninstalled.
 const available=new Map();
 async function checkSystem(d){
   const names=new Set(d.layers.filter(o=>o.systemFont&&(o.lit||o.aod)).map(o=>o.systemFont));
   for(const name of names){
     if(available.has(name))continue;
     if(StudioFiles.nativeFonts&&(await system()).includes(name)){available.set(name,true);continue}
     try{await new FontFace('TPProbe','local('+JSON.stringify(name)+')').load();available.set(name,true)}
     catch(_){throw Error('本机缺少「'+name+'」，请在文字样式中改选系统字体或导入对应文件')}
   }
 }
 return {validName,match,inspect,load,mount,sync,family,title,assign,total,verify,importFiles,remove,system,checkSystem}
})();

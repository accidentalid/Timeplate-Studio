'use strict';
const Packager=(()=>{
 const utf=s=>new TextEncoder().encode(s);
 const text=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
 const runtime=__WATCH_SCRIPT__;
 const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
 function from64(s){
   const str=atob(s),a=new Uint8Array(str.length);
   for(let i=0;i<a.length;i++)a[i]=str.charCodeAt(i);
   return a;
 }
 function to64(bytes){
   let out='';
   for(let k=0;k<bytes.length;k+=24576)out+=btoa(String.fromCharCode(...bytes.subarray(k,k+24576)));
   return out;
 }
 const png=c=>from64(c.toDataURL('image/png').split(',')[1]);
 function suffix(){return Array.from(crypto.getRandomValues(new Uint8Array(5)),n=>n.toString(16).padStart(2,'0')).join('').toUpperCase()}
 async function build(s,bg,onprogress=()=>{},renderer=Art){
   await window.TimeplateFontsReady;
   const e=Engine,entries=[], put=(name,data)=>entries.push({name:'bin/'+name,data});
   const name=s.name.trim()||(s.mode==='analog'?'时盘·指针':'时盘·照片');
   const {id,packageName}=e.identity(s.suffix);
   if(s.mode==='data')throw Error('多数据款仅供交互预览');
   entries.push(...e.titleEntries(name));
   const time=new Date(2026,11,26,10,9,34);
   for(const dim of [false,true]){
     const prefix=dim?'aod/':'';
     const {items,sprites}=renderer.layers(s,time,dim,true);
     const base=Faces.canvas(),p=base.getContext('2d');
     p.fillStyle='#000';p.fillRect(0,0,468,468);
     if(!dim)p.drawImage(bg,0,0);
     for(const it of items)it.ids=it.ids.map(n=>n+1);
     items.unshift({type:'static',key:'background',ids:[0],x:0,y:0});
     const scene={name:'wf'+s.suffix.slice(0,6),packageName,dim,items};
     const asset=JSON.stringify(scene);
     const main=dim?'var sceneAod = '+asset+';\n'+runtime.replace(/\bscene\b/g,'sceneAod'):runtime;
     const pics=[png(base)];
     for(let i=0;i<sprites.length;i++){
       pics.push(png(sprites[i]));
       if(i%24===0){onprogress((dim?45:0)+Math.floor(i/sprites.length*43));await tick()}
     }
     put(prefix+'res/drawable/pic.bin',e.packAtlas(pics,468,468));
     put(prefix+'script/js_asset.js',utf('var scene = '+asset+';\n'));
     put(prefix+'script/main.js',utf(main));
     put(prefix+'setting.bin',e.makeSetting(id));
   }
   return finish(entries,id,packageName,name,renderer.compose(s,bg,time),onprogress);
 }
 async function finish(entries,id,packageName,name,preview,onprogress=()=>{}){
   const e=Engine,put=(key,data)=>entries.push({name:'bin/'+key,data});
   onprogress(91);await tick();
   function scaled(w,h,size,x){
     const c=Faces.canvas(w,h),g=c.getContext('2d');
     g.fillStyle='#000';g.fillRect(0,0,w,h);g.drawImage(preview,x,0,size,size);return c;
   }
   put('preview.bin',e.makePreview(png(scaled(288,280,280,4))));
   put('view_img.bin',e.makeViewImg(scaled(480,468,466,0).getContext('2d').getImageData(0,0,480,468).data));
   entries.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
   const bytes=e.pack([{version:1,entries}]);
   const report=e.inspect(bytes);
   if(report.issues.length||!report.oronReady||report.id!==id||report.packageName!==packageName)
     throw Error('回读校验失败。'+report.issues.join(' '));
   if(report.title!==name||report.titleLayout!=='complete')throw Error('表盘名称回读不一致，请检查作品名称。');
   onprogress(100);
   return {bytes,report,file:packageName+'.bin'};
 }
 // .wface v1 is a stored ZIP with a strictly bounded, flat two-file schema.
 const crcTable=Uint32Array.from({length:256},(_,v)=>{for(let i=0;i<8;i++)v=(v>>>1)^((v&1)?0xedb88320:0);return v>>>0});
 function crc(bytes){let n=-1;for(const b of bytes)n=crcTable[(n^b)&255]^(n>>>8);return (n^-1)>>>0}
 function zip(files){
   const locals=[],dirs=[];let offset=0;
   for(const [key,bytes] of files){
     const name=utf(key),head=new Uint8Array(30+name.length),v=new DataView(head.buffer);
     v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(12,0x5d9a,true);
     v.setUint32(14,crc(bytes),true);v.setUint32(18,bytes.length,true);v.setUint32(22,bytes.length,true);v.setUint16(26,name.length,true);head.set(name,30);
     const dir=new Uint8Array(46+name.length),d=new DataView(dir.buffer);
     d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);dir.set(head.subarray(4,30),6);d.setUint32(42,offset,true);dir.set(name,46);
     locals.push(head,bytes);dirs.push(dir);offset+=head.length+bytes.length;
   }
   const end=new Uint8Array(22),t=new DataView(end.buffer);
   t.setUint32(0,0x06054b50,true);t.setUint16(8,files.length,true);t.setUint16(10,files.length,true);
   t.setUint32(12,dirs.reduce((n,b)=>n+b.length,0),true);t.setUint32(16,offset,true);
   const result=new Uint8Array(offset+t.getUint32(12,true)+22);
   let cur=0;for(const part of locals.concat(dirs,[end])){result.set(part,cur);cur+=part.length}
   return result;
 }
 function project(s,photo){
   const parts=[['design.json',utf(JSON.stringify({v:1,design:s,photo:!!photo}))]];
   if(photo)parts.push(['image.png',png(photo)]);
   return zip(parts);
 }
 function decode(bytes){
   const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
   const u=n=>v.getUint32(n,true),h=n=>v.getUint16(n,true),end=bytes.length-22;
   function check(ok){if(!ok)throw Error('工程已损坏，或不是时盘 v1 工程')}
   check(end>30&&bytes.length<=12*1024*1024&&u(end)===0x06054b50&&h(end+20)===0);
   const count=h(end+10),dir=u(end+16);check((count===1||count===2)&&dir<end&&dir+u(end+12)===end);
   let p=0,q=dir;const blobs=[];
   for(let j=0;j<count;j++){
     check(p+30<=dir&&u(p)===0x04034b50&&h(p+8)===0&&h(p+6)===0&&h(p+28)===0);
     const n=u(p+18),nl=h(p+26),at=p+30+nl,filename=j?'image.png':'design.json';
     check(at+n<=dir&&u(p+22)===n&&text(bytes.subarray(p+30,at))===filename);
     check(q+46+nl<=end&&u(q)===0x02014b50&&h(q+28)===nl&&u(q+42)===p&&u(q+20)===n&&u(q+16)===u(p+14)&&text(bytes.subarray(q+46,q+46+nl))===filename);
     const part=bytes.subarray(at,at+n);check(crc(part)===u(p+14)&&(j||n<8192));
     blobs.push(part);p=at+n;q+=46+nl;
   }
   check(q===end&&p===dir);
   const meta=JSON.parse(text(blobs[0]));
   check(meta.v===1&&meta.photo===(count===2)&&meta.design&&typeof meta.design==='object');
   return {data:meta.design,image:blobs[1]};
 }
 return {project,decode,suffix,to64,build,zip,crc,png,finish};
})();

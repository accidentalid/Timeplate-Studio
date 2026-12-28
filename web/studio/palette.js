'use strict';
// Each colourway stores the surface, paint and optional image references.
// Layer geometry stays shared.
const StudioPalette=(()=>{
 const M=StudioModel,{check,hex}=M;
 const keys=['color','accent','fill','nightColor','strokeColor'];
 const ground=['surface','texture','shade','intensity','density','tilt'];
 const max=5;
 // surface, contrasting window, track, small type, ink, accent
 const presets=[
   ['墨玉','#0e3530','#082320','#456c5b','#acccba','#f6ecd3','#efb262'],
   ['霜银','#c9d1ce','#eef1e9','#85908f','#4f5e60','#19292e','#b42720'],
   ['石榴','#551e2b','#35141b','#864253','#d7ad9d','#fff0cf','#ffa872'],
   ['极夜','#141c28','#080e19','#384960','#859fb8','#e1f1ff','#48deec'],
   ['陶土','#cdad8c','#ecd2ac','#9c795b','#654938','#372822','#a2371c'],
   ['鸢尾','#302944','#1f1b32','#665d89','#b1a9d3','#f4eeff','#ed9ab4'],
   ['山岩','#222326','#111215','#4b4e50','#a2a8ac','#efece4','#f6df60'],
   ['苍海','#123546','#0a1923','#456070','#9db7c1','#f7f1db','#ff7949']
 ];
 const rgb=hex=>Number.parseInt(hex.slice(1),16);
 function luminance(color){
   const n=rgb(color);return ((n>>16)*.2126+((n>>8)&255)*.7152+(n&255)*.0722)/255
 }
 const attrs=(v,list)=>Object.fromEntries(list.filter(k=>v[k]!==undefined).map(k=>[k,v[k]]));
 const layerPaint=a=>a.byVariant?{...attrs(a,keys),asset:a.asset}:attrs(a,keys);
 const snapshot=d=>({...attrs(d,ground),layers:Object.fromEntries(d.layers.map(a=>[a.id,layerPaint(a)]))});
 function readGround(v,d){
   check(v&&hex(v.surface)&&Object.hasOwn(StudioSurfaces.names,v.texture),'配色的底纹或背景不完整');
   d.surface=v.surface;d.texture=v.texture;
   for(const k of ['shade','intensity','density','tilt'])if(v[k]!==undefined){
     check(Number.isFinite(v[k]));d[k]=M.clamp(Math.round(v[k]),...M.ranges[k])
   }
 }
 function read(v,d,media){
   readGround(v,d);
   if(v.variants===undefined)return;
   check(Array.isArray(v.variants)&&v.variants.length>=1&&v.variants.length<=max,'支持 1 至 5 套配色');
   check(Number.isInteger(v.current)&&v.current>=0&&v.current<v.variants.length&&typeof v.bundle==='boolean','配色选择无效');
   d.current=v.current;d.bundle=v.bundle;
   d.variants=v.variants.map((a,i)=>{
     check(a&&typeof a.name==='string'&&a.name.trim()&&a.name.length<=16&&(!a.marker||hex(a.marker)),'请检查配色名称和标记色');
     const out={name:a.name.trim(),marker:a.marker||''};
     if(i!==d.current){
       const b=a.paint;
       check(b&&b.layers&&typeof b.layers==='object'&&!Array.isArray(b.layers),'工程缺少一套配色的数据');
       const paint=out.paint={...attrs(d,ground),layers:{}};
       readGround(b,paint);
       for(const o of d.layers){
         const q=b.layers[o.id];check(q&&typeof q==='object','配色图层不完整');
         const part=paint.layers[o.id]={};
         if(o.byVariant){
           check(media.has(q.asset)||o.type==='hand'&&q.asset==='','配色引用了缺失的图片');
           part.asset=q.asset
         }
         for(const k of keys)if(k in o||k==='nightColor'){
           if(k==='nightColor'&&q[k]===undefined)continue;
           check(hex(q[k]),'配色图层颜色无效');part[k]=q[k]
         }
       }
     }
     return out;
   })
 }
 function attach(d,items,original=[]){
   for(const v of d.variants)if(v.paint)items.forEach((o,i)=>{
     const old=original[i]&&v.paint.layers[original[i].id];
     v.paint.layers[o.id]=old?{...old}:layerPaint(o)
   })
 }
 function prune(d,items){
   for(const v of d.variants)if(v.paint)for(const o of items)delete v.paint.layers[o.id]
 }
 function setByVariant(d,o,on){
   if(!('asset' in o)||o.byVariant===on)return;
   o.byVariant=on;
   for(const v of d.variants)if(v.paint){
     const part=v.paint.layers[o.id];
     if(on)part.asset=o.asset;
     else delete part.asset
   }
 }
 function withPaint(d,paint){
   const layers=d.layers.map(o=>{
     const a={...o};delete a.nightColor;return Object.assign(a,paint.layers[o.id]||layerPaint(o))
   });
   return {...d,...attrs(paint,ground),layers}
 }
 function resolve(d,i){
   check(Number.isInteger(i)&&i>=0&&i<d.variants.length,'找不到这套配色');
   if(i===d.current)return d;
   const copy=withPaint(d,d.variants[i].paint);
   copy.variants=d.variants.map((v,k)=>k===d.current?{...v,paint:snapshot(d)}:k===i?{name:v.name,marker:v.marker}:v);
   copy.current=i;return copy
 }
 function choose(d,i){Object.assign(d,resolve(d,i))}
 function add(d,index=-1){
   check(d.variants.length<max,'每份工程最多 5 套配色');
   const copy=snapshot(d),base=d.variants[d.current],originalDark=luminance(d.surface)<.54;
   let name=base.name.slice(0,10)+' 副本',marker='';
   if(index!==-1){
     check(Number.isInteger(index)&&!!presets[index],'找不到这个色板');
     const [label,bg,panel,track,sub,ink,hot]=presets[index];
     name=label;copy.surface=bg;
     const swatch=v=>{
       const n=rgb(v),ch=[n>>16,(n>>8)&255,n&255],y=luminance(v);
       if(Math.max(...ch)-Math.min(...ch)>76&&y>.29&&y<.79&&v!==d.surface)return hot;
       const tone=originalDark?y:1-y;
       return tone<.14?panel:tone<.26?bg:tone<.48?track:tone<.76?sub:ink
     };
     for(const o of d.layers){
       const c=copy.layers[o.id];
       for(const k of keys)if(k in c)c[k]=swatch(c[k]);
       if(o.type==='hand'&&o.hand==='sec'||o.type==='meter')c.color=hot;
       if(o.type==='ticks'||o.type==='pin')c.accent=hot;
       if(o.type==='pin')c.fill=hot;
       if(o.type==='hand'&&o.hand!=='sec'){c.color=ink;c.fill=panel}
       if(o.type==='meter'){c.fill=track;c.accent=ink}
       if(o.type==='shape'&&o.solid&&o.w<245&&o.h<155){c.fill=panel;c.color=track}
       if(['value','date','time','weekday','numbers'].includes(o.type))c.color=ink;
       if(o.aod&&luminance(c.color)<.42)c.nightColor=luminance(ink)>.5?ink:'#d5dce0'
     }
   }
   const start=name;
   for(let i=2;d.variants.some(v=>v.name===name);i++)name=start.slice(0,13)+' '+i;
   d.variants.push({name,marker,paint:copy});choose(d,d.variants.length-1)
 }
 function remove(d){
   check(d.variants.length>1,'工程中至少保留一套配色');
   const old=d.current;choose(d,old?old-1:1);
   d.variants.splice(old,1);if(!old)d.current=0
 }
 function swatches(d){
   const counts=new Map();
   const add=(v,n=1)=>{if(v){v=v.toLowerCase();counts.set(v,(counts.get(v)||0)+n)}};
   add(d.surface,100);
   for(const o of d.layers){
     if(o.type==='image'||o.type==='cycle'){if(o.strokeWidth)add(o.strokeColor);continue}
     if(o.type==='hand'&&o.asset)continue;
     if(o.type!=='shape'||o.thickness||o.face==='line')add(o.color,o.type==='ticks'?3:o.hand==='sec'?4:1);
     if(['pin','meter'].includes(o.type)||o.type==='hand'&&['sword','baton'].includes(o.style)||o.type==='shape'&&o.solid&&o.face!=='line'||o.marks==='index')add(o.fill);
     if(o.type==='ticks'&&o.highlight||o.type==='shape'&&o.solid&&o.gradient!=='solid'||o.dial==='pointer')add(o.accent);
     if(o.strokeWidth)add(o.strokeColor);
     if(o.aod&&o.nightColor)add(o.nightColor);
   }
   return [...counts.keys()].sort((a,b)=>counts.get(b)-counts.get(a))
 }
 function recolor(d,from,to,source){
   if(!hex(from)||!hex(to))return;
   if(source.surface.toLowerCase()===from)d.surface=to;
   for(const [i,o] of d.layers.entries())if(!o.locked)for(const k of keys)if(source.layers[i][k]?.toLowerCase()===from)o[k]=to;
 }
 const order=d=>[d.current,...(d.bundle?d.variants.map((_,i)=>i).filter(i=>i!==d.current):[])];
 function chips(d,i){
   const v=resolve(d,i),colors=swatches(v);
   return [v.variants[i].marker||v.surface,...colors.filter(c=>c!==v.surface.toLowerCase()).slice(0,3)]
 }
 // The watch style picker uses four ARGB swatches per row, with the first
 // acting as the event key. Equal backgrounds need distinct picker keys.
 function markers(d){
   const taken=new Set();
   return d.variants.map((_,i)=>{
     const [main,...others]=chips(d,i),a=[main,...others,'#f2efe4','#778080','#f19252'].slice(0,4).map(rgb);
     let k=a[0];
     for(const col of a){if(!taken.has(col)){k=col;break}}
     while(taken.has(k))k=(k+1)&0xffffff;
     taken.add(k);
     const index=a.indexOf(k);
     if(index>0)a[index]=a[0];
     a[0]=k;return a
   })
 }
 const hexColor=n=>'#'+n.toString(16).padStart(6,'0');
 function table(d){
   const rows=markers(d);
   return order(d).map(i=>rows[i])
 }
 function descriptor(rows){
   check(rows.length>=2&&rows.length<=max);
   const bytes=new Uint8Array(220+48*rows.length),data=new DataView(bytes.buffer);
   const word=(offset,value)=>data.setUint32(offset,value,true);
   word(4,1);word(8,bytes.length-24);word(24,1);word(36,bytes.length-24);
   word(60,7);bytes.fill(255,92,164);bytes[175]=rows.length;word(188,rows.length);
   const swatch=(offset,colors)=>[0,0xffffff,...colors].forEach((c,j)=>word(offset+j*4,0xff000000|c));
   swatch(68,rows[0]);
   rows.forEach((colors,i)=>{
     const start=220+48*i;word(start,0xff000000|colors[0]);swatch(start+24,colors)
   });
   return bytes
 }
 function proof(d,assets,t,stats){
   const count=d.variants.length,cell=528,width=cell*count+96,height=1050;
   const canvas=Faces.canvas(width,height),g=canvas.getContext('2d'),badges=markers(d);
   const type=(size,weight=500)=>weight+' '+size+'px "Segoe UI", "Microsoft YaHei UI", sans-serif';
   const text=(txt,x,y,size,ink,align='left',weight=500,max=width)=>{
     g.fillStyle=ink;g.font=type(size,weight);g.textAlign=align;g.textBaseline='middle';g.fillText(txt,x,y,max)
   };
   g.fillStyle='#181a1e';g.fillRect(0,0,width,height);
   g.fillStyle='#ff8853';g.fillRect(76,59,7,42);
   text(d.name,106,78,42,'#f4f3ee','left',600,width-640);
   text('OPPO Watch S2    /    468 × 468',width-76,78,26,'#bec4ca','right',500);
   g.fillStyle='#393d43';g.fillRect(76,141,width-152,2);
   for(let i=0;i<count;i++){
     const look=resolve(d,i),x=48+cell*(i+.5);
     for(const dim of [false,true]){
       const y=dim?833:415,r=dim?95:234;
       const face=StudioDraw.render(look,assets,Faces.canvas(),t,stats,dim);
       g.save();g.beginPath();g.arc(x,y,r+1,0,Math.PI*2);
       g.shadowBlur=20;g.shadowOffsetY=7;g.shadowColor='#070911c4';g.fillStyle='#44484b';g.fill();
       g.restore();g.save();g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.clip();g.imageSmoothingQuality='high';
       g.drawImage(face,x-r,y-r,r*2,r*2);g.restore()
     }
     const name=look.variants[i].name;g.font=type(30,600);
     const labelWidth=Math.min(398,g.measureText(name).width);
     g.beginPath();g.arc(x-labelWidth/2-9,699,11,0,Math.PI*2);g.lineWidth=1.6;g.strokeStyle='#ffffff61';
     g.fillStyle=hexColor(badges[i][0]);g.fill();g.stroke();
     text(name,x+14,698,30,'#f0eee8','center',600,398);
   }
   g.fillStyle='#393d43';g.fillRect(76,967,width-152,2);
   text('时盘 Studio',76,1005,24,'#dddfe4','left',600);
   text(count+' 套配色    /    亮屏与息屏',width-76,1005,23,'#a9b0ba','right');
   return canvas
 }
 return {keys,max,presets,read,attach,prune,setByVariant,choose,add,remove,resolve,swatches,recolor,order,chips,markers,hexColor,table,descriptor,proof}
})();

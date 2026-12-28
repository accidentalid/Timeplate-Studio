'use strict';
const StudioPack=(()=>{
 const M=StudioModel,D=StudioDraw,P=Packager,watch=__STUDIO_WATCH__,utf=new TextEncoder();
 // Yield between sprite batches without accumulating background timer delays.
 const pause=()=>globalThis.scheduler?.yield?.()||new Promise(r=>{
   const bridge=new MessageChannel();
   bridge.port1.onmessage=()=>{bridge.port1.close();bridge.port2.close();r()};
   bridge.port2.postMessage(1);
 });
 function fields(d,dim){
   const seen=new Set(['time']);
   for(const a of d.layers.filter(o=>D.visible(o,dim))){
     if(a.type==='date'||a.type==='weekday'||a.type==='cycle'&&a.period!=='day')seen.add('date');
     if(a.source)seen.add(a.source);
   }
   return [...seen]
 }
 function frameRange(a){
   return a.type==='weekday'?[0,6]:a.source==='steps'?[0,100]:M.readings[a.source]
 }
 function maskable(a){
   return ['value','glyph','weekday'].includes(a.type)&&(!a.strokeWidth||a.digits||a.family==='segments')&&(!a.digits||a.recolor)||
     a.type==='meter'&&a.dial!=='pointer'&&(a.dial!=='segments'||a.opacity===100);
 }
 const dynamic=a=>a.type==='glyph'?!!a.key:['value','meter','weekday','hand','cycle'].includes(a.type);
 const cycleBorder=a=>a.strokeWidth&&a.strokeAlpha?a.strokeColor:'';
 function estimate(doc,dim,baseOnly=false){
   const extra=baseOnly?0:StudioPalette.order(doc).length-1;
   let frames=0,items=0,backdrop=true;
   for(const layer of doc.layers)if(D.visible(layer,dim))for(const a of D.split(layer)){
     if(!dynamic(a)){backdrop=true;continue}
     if(backdrop){frames+=1+extra;items++;backdrop=false}
     if(a.type==='hand')frames+=(a.hand==='hour'?a.hourFrames:60)+extra;
     else if(a.type==='cycle')frames+=StudioCycles.count(a)*(cycleBorder(a)?1+extra:1);
     else {
       const count=a.type==='value'&&a.source==='steps'?11:a.type==='glyph'?10:
         extra&&a.dial==='segments'&&a.source==='steps'?Math.min(102,a.count+2):frameRange(a)[1]-frameRange(a)[0]+2;
       frames+=count+(extra&&maskable(a)?count+(a.type==='meter'?extra:0):count*extra)
     }
     items++
   }
   return {frames:frames+Number(backdrop)*(1+extra),items:items+Number(backdrop)}
 }
 function preflight(doc){
   const errors=[];
   for(const dim of [false,true]){
     const visible=doc.layers.filter(a=>D.visible(a,dim)),tag=dim?'息屏':'亮屏';
     const slots=new Set(),cost=estimate(doc,dim,true);
     if(cost.frames>1600)errors.push(tag+'预计需要 '+cost.frames+' 帧，超过 1600 帧上限。可降低时针精度，或减少重复的数据窗。');
     if(cost.items>96)errors.push(tag+'拆分后超过 96 个绘图项，可把相邻的装饰层放在一起。');
     for(const o of visible){
       if(!o.opacity||!o.night&&dim||o.type==='time'&&!o.fillAlpha&&!(o.strokeWidth&&o.strokeAlpha&&!o.digits&&o.family!=='segments'))continue;
       if(o.type==='time')for(const glyph of D.split(o))if(glyph.key){
         const b=D.bounds(glyph,M.date());
         const dx=Math.max(0,b.left-234,234-b.right),dy=Math.max(0,b.top-234,234-b.bottom);
         if(Math.hypot(dx,dy)<234)slots.add(glyph.key.split('_')[0]);
         else errors.push(tag+'「'+o.name+'」有时间数字在圆屏外，请调整位置或字号。')
       }
       if(o.type==='hand')slots.add(o.hand);
       if(o.type==='value'&&o.source==='steps'&&o.rotation)errors.push('「'+o.name+'」的步数数字需要水平排列，请将角度改为 0°');
       if(o.type==='hand'&&Math.max(o.w,o.h,o.tail)>416)errors.push('「'+o.name+'」超出可旋转范围，请缩短指针');
       if(o.type==='hand'&&Math.hypot(o.x-234,o.y-234)>234)errors.push('请将「'+o.name+'」的轴心移入圆屏');
     }
     if(!slots.has('hour')||!slots.has('min'))errors.push(tag+'缺少时或分。可添加数字时间，或开启时针和分针。');
   }
   return [...new Set(errors)];
 }
 function source(doc,assets){
   function mode(dim){
     return {fields:fields(doc,dim),draw:(canvas,t,d)=>D.render(doc,assets,canvas,t,d,dim)};
   }
   return {title:doc.name,kind:'自由设计',origin:'当前工程',lit:mode(false),dim:mode(true),sweep:doc.layers.some(a=>a.lit&&D.smooth(a)),dispose(){}}
 }
 function crop(canvas){
   const pixels=canvas.getContext('2d').getImageData(0,0,468,468).data;
   let l=468,t=468,r=-1,b=-1;
   for(let j=0;j<468;j++)for(let i=0;i<468;i++)if(pixels[(j*468+i)*4+3]){
     if(i<l)l=i;if(i>r)r=i;if(j<t)t=j;if(j>b)b=j;
   }
   if(r<l)return null;
   const trimmed=Faces.canvas(r-l+1,b-t+1);
   trimmed.getContext('2d').drawImage(canvas,-l,-t);
   return {canvas:trimmed,x:l,y:t}
 }
 // A rotation-capable watch draws the original 12 o'clock sprite. Keep a
 // compact, full set of angles for older screens and non-rotating firmware.
 // Average within colour bins to preserve the tint of the source and alpha
 // of very faint hands. Trim only empty margins, never the pivot.
 function compactFrame(f){
   const {canvas}=f,w=canvas.width,h=canvas.height;
   const g=canvas.getContext('2d'),im=g.getImageData(0,0,w,h),p=im.data;
   const bins=new Map();
   const bin=i=>((p[i]>>6)<<6)|((p[i+1]>>6)<<4)|((p[i+2]>>6)<<2)|p[i+3]>>6;
   let l=w,t=h,r=-1,b=-1;
   for(let j=0;j<h;j++)for(let x=0;x<w;x++){
     const i=(j*w+x)*4;
     if(p[i+3]<16)continue;
     l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,j);b=Math.max(b,j);
     const k=bin(i);
     if(!bins.has(k))bins.set(k,[0,0,0,0,0]);
     const q=bins.get(k);
     for(let c=0;c<4;c++)q[c]+=p[i+c];
     q[4]++;
   }
   if(r<l)return f;
   for(const q of bins.values())for(let c=0;c<4;c++)q[c]=Math.round(q[c]/q[4]);
   for(let i=0;i<p.length;i+=4){
     if(p[i+3]<16){p[i]=p[i+1]=p[i+2]=p[i+3]=0;continue}
     const q=bins.get(bin(i));
     for(let c=0;c<4;c++)p[i+c]=q[c];
   }
   const out=Faces.canvas(r-l+1,b-t+1);
   out.getContext('2d').putImageData(im,-l,-t);
   return {canvas:out,x:f.x+l,y:f.y+t}
 }
 function atlas(name,multi){
   const pics=[],masks=new Map(),known=new Map();let size=0,pixels=0;
   function emit(canvas,unique=false){
     const bytes=P.png(canvas);
     if(multi&&!unique){
       const key=P.crc(bytes)+'/'+bytes.length;
       const prior=known.get(key);
       if(prior!==undefined&&bytes.every((v,i)=>pics[prior][i]===v))return prior;
       known.set(key,pics.length);
     }
     size+=bytes.length;pixels+=canvas.width*canvas.height;
     const suggest=multi?'请减少配色或动态组件，也可取消「合并为一个表盘包」。':'请减少动态图片帧数、降低指针精度或缩小仪表尺寸。';
     if(pics.length>=1600)throw Error(name+'图集超过 1600 张。'+suggest);
     if(pixels>48*1024*1024)throw Error(name+'图集像素总量过大。'+suggest);
     if(size>31*1024*1024)throw Error(name+'图集过大。'+suggest);
     pics.push(bytes);return pics.length-1
   }
   return {pics,masks,cycles:new Map(),emit}
 }
 async function compile(d,assets,dim,onprogress,bank,variant,count){
   const items=[],name=dim?'息屏':'亮屏',{emit,masks}=bank;
   const nodes=d.layers.filter(o=>D.visible(o,dim)).flatMap(a=>D.split(a));
   let paintCost=0,i=0,last=0;
   function add(a,w,h,cost=1){
     if(a.x< -468||a.y< -468||a.x>468||a.y>468)throw Error(name+'有动态层超出手表可用坐标，请将组件移回画面');
     if(items.length>=96)throw Error(name+'拆分后超过 96 个绘图项，请精简动态层');
     paintCost+=w*h*cost;
     if(paintCost>8*1024*1024)throw Error(name+'重叠图像过多，请隐藏未使用的素材');
     items.push(a);return a;
   }
   async function step(k){
     const pc=Math.floor((dim?45:0)+(variant+(i+k)/nodes.length)*44/count);
     if(pc>last){last=pc;onprogress(pc)}
     await pause();
   }
   let image=Faces.canvas(),ctx=image.getContext('2d',{willReadFrequently:true}),dirty=true;
   ctx.fillStyle='#000';ctx.fillRect(0,0,468,468);
   if(!dim)ctx.drawImage(D.background(d),0,0);
   function flush(){
     if(!dirty)return;
     const q=items.length?crop(image):{canvas:image,x:0,y:0};
     if(q){
       const part={type:'static',ids:[emit(q.canvas)],x:q.x,y:q.y};
       if(!items.length)part.key='background';
       add(part,q.canvas.width,q.canvas.height)
     }
     ctx.clearRect(0,0,468,468);dirty=false
   }
   for(;i<nodes.length;i++){
     let a=nodes[i];const type=a.type;
     if(!dynamic(a)){
       D.paint(ctx,a,a.rotation,null,dim,assets);dirty=true;continue;
     }
     flush();
     // Default sprites remain fully coloured and usable by the build-10 phone
     // reader. Alternate colours share neutral glyphs and progress masks.
     let ink=null;
     if(variant&&count>2&&maskable(a)){
       const tint=parseInt((dim&&a.nightColor||a.color).slice(1),16);
       ink={tint};
       if(type==='meter'){
         const base=D.picture(a,a.rotation,null,dim,assets);
         ink.track=emit(base.canvas);ink.warning=a.source==='battery'?a.highlight:-1
       }
       if(masks.has(i)){items.push({...masks.get(i),...ink});continue}
       a={...a,color:'#ffffff',nightColor:'#ffffff',mask:true}
     }
     function animated(item,w,h,slots){
       if(ink){masks.set(i,item);item={...item,...ink}}
       return add(item,w,h,slots)
     }
     const frame=(v,deg=a.rotation)=>D.picture(a,deg,v,dim,assets);
     if(type==='cycle'){
       // Only the border can vary between palettes. Avoid re-encoding a
       // full-screen sequence for every colour choice.
       const key=i+'/'+cycleBorder(a);
       let entry=bank.cycles.get(key);
       if(!entry){
         const n=StudioCycles.count(a),q=frame(0);
         // Native date selectors work in build-10 phone previews. Other
         // sequences need a unique fallback ID for desktop substitution.
         const selector=StudioCycles.selector(a),frames=[emit(q.canvas,!selector)];
         for(let j=1;j<n;j++){
           frames.push(emit(frame(j).canvas));
           if(j%4===0)await step(j/n)
         }
         const item=selector?{type:'select',key:selector,ids:frames,x:q.x,y:q.y}:
           {type:'static',ids:[frames[0]],x:q.x,y:q.y};
         // The watch handles weekday directly but uses its cycle for month.
         if(selector!=='weekday')item.cycle={period:a.period,times:a.times,frames};
         entry={item,w:q.canvas.width,h:q.canvas.height};
         bank.cycles.set(key,entry)
       }
       add(entry.item,entry.w,entry.h);continue;
     }
     if(type==='hand'){
       const n=variant?1:a.hand==='hour'?a.hourFrames:60;
       const item={type:'hand',key:a.hand,x:a.x,y:a.y,offs:[],ids:[]};
       if(variant||a.compactHand)item.turn=a.hand==='hour'?a.hourFrames:60;
       if(!dim&&D.smooth(a))item.sweep=true;
       let cost=0;
       for(let j=0;j<n;j++){
         const source=frame(null,a.rotation+360*j/n);
         const f=a.compactHand&&j?compactFrame(source):source,x=f.x-a.x,y=f.y-a.y;
         if(Math.abs(x)>468||Math.abs(y)>468)throw Error('请缩小指针或调整旋转轴位置');
         item.offs.push([x,y]);item.ids.push(emit(f.canvas));cost=Math.max(cost,f.canvas.width*f.canvas.height);
         if(j%20===0)await step(j/n)
       }
       add(item,cost,1);continue;
     }
     if(type==='value'&&a.source==='steps'){
       const adv=D.stepsWidth(a),g={...a,type:'glyph',size:Math.min(a.size,a.h),w:adv,h:a.h,spacing:0,key:'',x:Math.round(a.x-a.slots*adv/2)+adv/2};
       const digits=Array.from('0123456789-',content=>D.picture({...g,content},0,null,dim,assets)),q=digits[0];
       animated({type:'group',key:'steps',ids:digits.slice(0,10).map(p=>emit(p.canvas)),missing:emit(digits[10].canvas),
         slots:a.slots,advance:adv,align:a.align,x:q.x,y:q.y},q.canvas.width,q.canvas.height,a.slots);
       continue
     }
     if(type==='glyph'){
       const q=frame(0),ids=Array.from({length:10},(_,j)=>emit(j?frame(j).canvas:q.canvas));
       const [field,part]=a.key.split('_');
       animated({type:'digits',key:a.key,x:q.x,y:q.y,field,tens:part==='hi',ids},q.canvas.width,q.canvas.height);
       continue;
     }
     const weekday=type==='weekday',battery=a.source==='battery';
     const [start,end]=frameRange(a);
     const n=end-start+1;
     const empty=frame(null),missing=emit(empty.canvas,!variant&&!weekday&&!battery),ids=[];
     for(let j=0;j<n;j++){
       ids.push(emit(frame(j+start).canvas));
       if(j%24===0)await step(j/n);
     }
     // Older viewers can play the whole clock using a neutral placeholder for
     // fields they do not know. Only the watch reads live values.
     const item={x:empty.x,y:empty.y};
     if(weekday||battery)Object.assign(item,{type:'select',key:weekday?'weekday':'battery_num',ids,missing});
     else Object.assign(item,{type:'static',ids:[missing],live:{field:a.source,goal:a.goal||0,start,frames:ids}});
     animated(item,empty.canvas.width,empty.canvas.height);
   }
   flush();
   return items;
 }
 async function build(input,assets,onprogress=()=>{}){
   await window.TimeplateFontsReady;
   const d=M.clean(input),errors=preflight(d);
   StudioDigits.verify(d,assets);
   StudioFonts.verify(d,assets);await StudioFonts.checkSystem(d);StudioFonts.mount(assets);
   if(errors.length)throw Error(errors.join(' '));
   const {packageName,id}=Engine.identity(d.suffix),entries=Engine.titleEntries(d.name);
   const order=StudioPalette.order(d),multi=order.length>1;
   const rows=multi?StudioPalette.table(d):null;
   if(multi)entries.push({name:'bin/edit.bin',data:StudioPalette.descriptor(rows)});
   for(const dim of [false,true]){
     const pool=atlas(dim?'息屏':'亮屏',multi),sets=[];
     for(let k=0;k<order.length;k++){
       const variant=StudioPalette.resolve(d,order[k]);
       const items=await compile(variant,assets,dim,onprogress,pool,k,order.length);
       if(k)M.check(items.length===sets[0].length&&items.every((q,i)=>q.type===sets[0][i].type&&q.key===sets[0][i].key),'各套配色的图层结构不一致，请检查透明素材');
       sets.push(items)
     }
     const layout={name:'wf'+d.suffix.slice(0,6),packageName,dim,studio:2,items:sets[0]};
     if(multi){layout.palette=rows.map(a=>a[0]);layout.alternates=sets.slice(1)}
     const scene=JSON.stringify(layout),pics=pool.pics;
     M.check(scene.length<524260,'多套配色数据过大，请精简组件');
     const insert=(path,data)=>entries.push({name:(dim?'bin/aod/':'bin/')+path,data});
     insert('res/drawable/pic.bin',Engine.packAtlas(pics,468,468));
     insert('script/js_asset.js',utf.encode('var scene = '+scene+';\n'));
     insert('script/main.js',utf.encode(dim?'var sceneAod = '+scene+';\n'+watch.replace(/\bscene\b/g,'sceneAod'):watch));
     insert('setting.bin',Engine.makeSetting(id));
   }
   const preview=D.render(d,assets,Faces.canvas(),M.date(),M.sim());
   const result=await P.finish(entries,id,packageName,d.name,preview,onprogress);
   M.check(result.bytes.length<=32*1024*1024,'表盘包超过 32 MB。请减少动态图片数量、缩小图片窗口或关闭不必要的息屏图层。');
   return result
 }
 return {source,preflight,build,fields,estimate};
})();

'use strict';
const StudioWorkspace=(()=>{
 const root=document.getElementById('studio'),$=id=>document.getElementById('st-'+id);
 const M=StudioModel,D=StudioDraw,F=StudioFiles,P=StudioPanels,{toast}=FaceIO;
 const s={doc:M.flagship(),assets:new Map(),tab:'layers',selected:[],dim:false,grid:false,guides:false,snap:true,
   fold:new Set(),zoom:1,panX:0,panY:0,when:M.date(),speed:1,mock:M.sim(),playing:false,simulating:false,missing:false,
   past:[],future:[],dirty:false,busy:false,recording:false,drag:null};
 const selected=()=>s.doc.layers.filter(a=>s.selected.includes(a.id));
 const idsFor=id=>s.doc.layers.filter(a=>a.id===id||a.group===id).map(a=>a.id);
 const sim=()=>s.missing?Object.fromEntries(Object.keys(M.fields).map(k=>[k,null])):s.mock;
 const active=()=>!root.hidden&&document.getElementById('inspect').hidden;
 const clone=o=>JSON.parse(JSON.stringify(o));
 let revision=0,autoTimer,storage=Promise.resolve(),writeCount=0,assetRequest=null;
 function thumbnail(asset){
   if(asset.kind==='font')return asset;
   if(!asset.thumb){
     const {canvas:c}=asset,z=96/Math.max(c.width,c.height),v=Faces.canvas(Math.max(1,Math.round(c.width*z)),Math.max(1,Math.round(c.height*z)));
     v.getContext('2d').drawImage(c,0,0,v.width,v.height);asset.thumb=v.toDataURL()
   }
   return asset;
 }
 function notify(message,state=''){
   $('status').textContent=message;$('status').dataset.state=state;
 }
 function persist(){
   clearTimeout(autoTimer);
   const doc=clone(s.doc),media=new Map(s.assets),rev=revision;
   writeCount++;notify('正在保存到项目库');
   const promise=storage.then(()=>F.storeDoc(doc,media));
   storage=promise.catch(()=>{});
   return promise.then(bytes=>{
     if(doc.uid===s.doc.uid&&rev===revision){s.dirty=false;notify('已存入项目库')}
     return bytes;
   },e=>{if(doc.uid===s.doc.uid&&rev===revision)notify('请保存工程文件','bad');throw e}).finally(()=>{writeCount--})
 }
 function saveIdle(){
   if(!s.dirty)return;
   if(s.drag||s.busy){autoTimer=setTimeout(saveIdle,550);return}
   persist().catch(e=>toast(e.message))
 }
 function changed(){
   revision++;s.dirty=true;notify('正在编辑','dirty');
   clearTimeout(autoTimer);autoTimer=setTimeout(saveIdle,950)
 }
 async function leave(){
   if(s.dirty)await persist();
   await storage
 }
 const snapshot=()=>({doc:clone(s.doc),selected:[...s.selected],assets:new Map(s.assets)});
 function remember(){
   s.past.push(snapshot());s.future=[];
   if(s.past.length>64)s.past.shift();
   const photos=new Set();let pixels=0;
   for(let i=s.past.length-1;i>=0;i--){
     for(const asset of s.past[i].assets.values())if(!photos.has(asset)){
       photos.add(asset);pixels+=asset.kind==='font'?asset.bytes.length/4:asset.canvas.width*asset.canvas.height
     }
     if(i>0&&pixels>42e6){s.past.splice(0,i);break}
   }
 }
 function undo(redo=false){
   const src=redo?s.future:s.past,dest=redo?s.past:s.future;
   if(!src.length||s.busy||s.drag)return;
   dest.push(snapshot());Object.assign(s,src.pop());StudioFonts.sync(s.assets);s.editing=null;changed();refresh();
 }
 const pressed=(id,state)=>$(id).setAttribute('aria-pressed',!!state);
 function status(){
   $('title').textContent=s.doc.name;
   $('undo').disabled=!s.past.length;$('redo').disabled=!s.future.length;
   $('play').innerHTML=ico(s.playing?'pause':'play',14);
   $('rate').textContent=s.speed+'×';
   const switcher=$('variants');
   switcher.hidden=s.doc.variants.length<2;
   if(!switcher.hidden){
    const marks=StudioPalette.markers(s.doc);
    switcher.innerHTML=s.doc.variants.map((v,i)=>{
     const marker=StudioPalette.hexColor(marks[i][0]);
     return '<button data-cmd="variant" data-id="'+i+'" aria-pressed="'+(i===s.doc.current)+'" aria-label="切换为'+P.esc(v.name)+'" title="'+P.esc(v.name)+'"><i style="background:'+marker+'"></i></button>'
    }).join('');
   }
   pressed('design',!s.simulating);pressed('simulate',s.simulating);
   pressed('lit',!s.dim);pressed('dim',s.dim);
   for(const name of ['snap','guides','grid'])pressed(name,s[name]);
   $('hint').textContent=s.simulating?'模拟数据仅用于排版预览':s.selected.length>1?'已选 '+s.selected.length+' 层   ·   拖动整体移动   ·   Ctrl+G 编组':s.selected.length?'拖动图层排序   ·   右键平移   ·   方向键微调':'滚轮缩放   ·   右键平移   ·   Shift 多选';
   root.querySelectorAll('[data-st-tab]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.stTab===s.tab));
 }
 function readout(){
   const str=M.stamp(s.when);
   for(const id of ['clock','time','date'])if($(id)&&$(id)!==document.activeElement)$(id).value=id==='date'?P.timeValue(s.when):str;
   const info=$('cycle-readout');
   if(info){
     const a=selected()[0];if(a?.type!=='cycle')return;
     const i=StudioCycles.index(a,s.when);
     const summary=P.timeValue(s.when)+'  '+str.slice(0,5)+' · 第 '+(i+1)+' / '+StudioCycles.count(a)+' 张';
     if(info.textContent!==summary)info.textContent=summary;
     if(info.dataset.index!==String(i)){
       info.dataset.index=i;
       if($('cycle-scrub'))$('cycle-scrub').value=i;
       for(const b of $('props').querySelectorAll('[data-cmd=cycle-preview]'))b.setAttribute('aria-pressed',+b.dataset.id===i);
     }
   }
 }
 function paint(){
   if(root.hidden)return;
   D.render(s.doc,s.assets,$('face'),s.when,sim(),s.dim);
   readout();$('empty').hidden=!!s.doc.layers.length||s.simulating;
   s.overlay?.()
 }
 const swatches=new Map();
 const sample=StudioDesigns.sample;
 function shelf(reset=false){
   const area=$('shelf'),old=area.firstElementChild?.classList.contains('st-scroll')?area.firstElementChild:area.querySelector('.st-layerlist');
   const y=reset?0:old?.scrollTop||0;
   area.innerHTML=P.shelf(s);
   const scroll=area.querySelector('.st-layerlist,.st-scroll');if(scroll)scroll.scrollTop=y;
   for(const c of area.querySelectorAll('[data-sample]')){
     const i=Number(c.dataset.sample);
     if(!swatches.has(i))swatches.set(i,D.render(sample(i),new Map(),Faces.canvas(156,156),M.date(),M.sim()));
     c.getContext('2d').drawImage(swatches.get(i),0,0);
   }
   for(const c of area.querySelectorAll('[data-texture-thumb]')){
     const z=c.dataset.textureThumb,t={...s.doc,texture:z};
     if(z!==s.doc.texture)t.intensity=Math.max(80,t.intensity);
     const id=[z,t.surface,t.intensity,t.density,t.tilt,t.shade].join('/');
     if(!swatches.has(id)){
       if(swatches.size>85)swatches.clear();
       const tile=Faces.canvas(c.width,c.height),ctx=tile.getContext('2d'),crop=StudioSurfaces.isNew(z)?248:468;
       ctx.imageSmoothingQuality='high';
       ctx.drawImage(D.background(t),(468-crop)/2,(468-crop)/2,crop,crop,0,0,c.width,c.height);
       swatches.set(id,tile)
     }
     c.getContext('2d').drawImage(swatches.get(id),0,0)
   }
   for(const c of area.querySelectorAll('[data-variant-thumb]')){
     const d=StudioPalette.resolve(s.doc,+c.dataset.variantThumb);
     D.render(d,s.assets,c,M.date(),M.sim(),s.dim)
   }
 }
 function handThumbnails(){
   for(const c of $('props').querySelectorAll('.st-hand-styles canvas')){
     const a=selected()[0],style=c.parentNode.dataset.id,g=c.getContext('2d');
     g.clearRect(0,0,c.width,c.height);
     const w=style==='hair'&&a.material==='plain'?6:26;
     D.paint(g,{...a,style,x:24,y:116,w,h:108,tail:16,opacity:100},0,null,false,s.assets)
   }
 }
 function inspector(reset=false){
   const target=$('props'),scroll=reset?0:target.scrollTop;
   const offset=reset||target.dataset.layer!==s.selected[0]?0:target.querySelector('.st-frames')?.scrollTop;
   $('inspector-title').textContent=s.simulating?'动态模拟':s.selected.length?'图层属性':'画布属性';
   target.innerHTML=P.inspector(s);target.scrollTop=scroll;
   const frames=target.querySelector('.st-frames');
   if(frames)frames.scrollTop=offset||0;
   target.dataset.layer=s.selected[0]||'';
   handThumbnails();
   for(const c of target.querySelectorAll('[data-sky]')){
     const pic=StudioCelestial.frame(c.dataset.sky,+c.parentNode.dataset.id);
     c.getContext('2d').drawImage(pic,0,0,c.width,c.height)
   }
   readout()
 }
 function refresh(reset=false){shelf(reset);inspector(reset);status();paint()}
 function mutate(fn,reset=false){
   if(s.busy||s.drag)return;
   remember();fn();changed();refresh(reset)
 }
 function select(ids,append=false,open=true){
   if(append){
     const remove=ids.every(id=>s.selected.includes(id));
     s.selected=remove?s.selected.filter(id=>!ids.includes(id)):[...new Set([...s.selected,...ids])]
   }else s.selected=[...ids];
   if(open&&s.tab!=='colors')s.tab='layers';
   const first=selected()[0];
   if(first?.group&&s.selected.length===1)s.fold.delete(first.group);
   s.simulating=s.missing=false;refresh(false);$('props').scrollTop=0;
   const row=$('shelf').querySelector('.st-layer.st-active');
   if(row)row.scrollIntoView({block:'nearest'});
 }
 async function activate(doc,assets=new Map(),save=true){
   await leave();
   for(const a of assets.values())thumbnail(a);
   StudioFonts.sync(assets);
   Object.assign(s,{doc,assets,dim:false,selected:[],tab:doc.layers.length?'layers':'add',fold:new Set(doc.layers.map(l=>l.group).filter(Boolean)),
     past:[],future:[],playing:false,simulating:false,dirty:false,when:M.date(),mock:M.sim(),missing:false,editing:null,drag:null});
   $('coords').hidden=true;
   revision++;s.fit();refresh(true);if(save)changed();else notify('已存入项目库');
   s.fontWarning='';
   StudioFonts.checkSystem(doc).catch(e=>{
     if(doc===s.doc){s.fontWarning=e.message;inspector();toast(e.message)}
   });
 }
 function slide(nodes,dx,dy){
   for(const a of nodes)if(!a.locked){
     a.x=M.clamp(Math.round(a.x+dx),-468,936);a.y=M.clamp(Math.round(a.y+dy),-468,936)
   }
 }
 function resizeSet(nodes,baseline,ratio,box){
   const b=box||D.union(baseline,s.when);
   for(const o of nodes){
     const src=baseline.find(a=>a.id===o.id);if(!src||o.locked)continue;
     for(const key of ['w','h','thickness','strokeWidth','length','mini','gap','radius','tail','size','spacing']){
       if(src[key]!==undefined)o[key]=M.clamp(Math.round(src[key]*ratio),...M.ranges[key]);
     }
     for(const k of ['x','y'])o[k]=M.clamp(Math.round(b[k]+(src[k]-b[k])*ratio),...M.ranges[k])
   }
 }
 function bindWindow(nodes,source){
   const value=nodes.find(a=>a.type==='value'),meter=nodes.find(a=>a.type==='meter');
   if(!value||!M.fields[source]||meter&&!['battery','steps'].includes(source))return;
   const old=value.source;
   if(value.name===M.fields[old]+'读数'||value.name==='数据读数')value.name=M.fields[source]+'读数';
   value.unit=!['steps','heart'].includes(source);
   if(source==='steps')value.rotation=0;
   value.source=source;
   if(meter){
     if(meter.name===M.fields[old]+'指针')meter.name=M.fields[source]+'指针';
     meter.source=source
   }
   for(const member of nodes){
     if(member.type==='text'&&member.name==='窗口标签'&&member.content===M.captions[old])member.content=M.captions[source];
     if(member.groupName===M.fields[old]+(meter?'仪表':'窗口'))member.groupName=M.fields[source]+(meter?'仪表':'窗口')
   }
 }
 function adjust(key,v,nodes=selected()){
   if(!nodes.length){s.doc[key]=v;return}
   if(nodes.some(o=>o.locked))return;
   const a=nodes[0];
   if(key==='gx'||key==='gy'){
     const rect=D.union(nodes,s.when);
     slide(nodes,key==='gx'?v-rect.x:0,key==='gy'?v-rect.y:0);return
   }
   if(key==='gw'||key==='gh'){
     const baseline=s.past.at(-1).doc.layers.filter(o=>s.selected.includes(o.id));
     const box=D.union(baseline,s.when);
     return resizeSet(nodes,baseline,v/box[key.slice(1)],box)
   }
   if(key==='windowSource')return bindWindow(nodes,v);
   if(key==='groupOpacity'){nodes.forEach(o=>o.opacity=v);return}
   if(key==='groupLit'||key==='groupAod'){
     nodes.forEach(o=>o[key==='groupLit'?'lit':'aod']=v);return
   }
   if(key==='groupName'){s.doc.layers.filter(o=>o.group===a.group).forEach(o=>o.groupName=v);return}
   if((key==='w'||key==='h')&&(a.type==='pin'||a.ratio)){
     const other=key==='w'?'h':'w';a[other]=M.clamp(Math.round(a[other]*v/a[key]),2,1404);
   }
   if(key==='source'&&a.type==='value'){
     if(a.name===M.fields[a.source]||a.name===M.fields[a.source]+'读数'||a.name==='数据读数')a.name=M.fields[v]+'读数';
     a.unit=v!=='steps';if(v==='steps')a.rotation=0;
   }
   if(key==='dial'&&a.type==='meter'){
     if(v==='bar'&&a.dial!=='bar')a.h=12;
     if(v!=='bar'&&a.dial==='bar')a.h=a.w
   }
   if(key==='byVariant')return StudioPalette.setByVariant(s.doc,a,v);
   if(key==='asset'&&!a.byVariant&&v&&s.assets.has(v)){
     const src=s.assets.get(v).canvas,ratio=src.width/src.height;
     if(a.type==='image'){if(a.fit==='stretch')a.h=M.clamp(Math.round(a.w/ratio),2,1404)}
     else{a.w=M.clamp(Math.round(a.h*ratio),2,468);a.axisX=50;a.axisY=86}
   }
   if(key==='hand'&&nickKey(a.name))a.name=({hour:'时针',min:'分针',sec:'秒针'})[v];
   if(a.type==='hand'&&a.hand==='sec'){
     if(key==='style'&&['facet','twist','skeleton'].includes(v))a.w=Math.max(11,a.w);
     if(key==='material'&&v!=='plain')a.w=Math.max(5,a.w);
   }
   if(key==='period'){
     if(!StudioCycles.valid(v,a.frames.length,[]))return;
     a.times=[]
   }
   if(key==='family'){
     if(v.startsWith('file:')){StudioFonts.assign(a,v.slice(5));return}
     if(v==='system')return;
     StudioFonts.assign(a)
   }
   a[key]=v;
 }
 function nickKey(n){return ['时针','分针','秒针'].includes(n)}
 function editEvent(el,done){
   const key=el.dataset.k||el.dataset.slider;if(!key||el.disabled)return;
   const nodes=selected(),item=nodes[0]||s.doc;
   const value=k=>{
     if(['gx','gy','gw','gh'].includes(k))return Math.round(D.union(nodes,s.when)[k.slice(1)]);
     if(k==='groupLit'||k==='groupAod')return nodes.every(o=>o[k==='groupLit'?'lit':'aod']);
     if(k==='groupOpacity')return nodes.every(o=>o.opacity===item.opacity)?item.opacity:'';
     if(k==='family')return item.fontRef?'file:'+item.fontRef:item.systemFont?'system':item.family;
     if(k==='windowSource')return nodes.find(o=>o.type==='value')?.source;
     if(k==='nightColor')return item.nightColor||item.color;
     return item[k]
   };
   const restore=()=>{if(done){el.value=value(key);s.editing=null}};
   let v=el.type==='checkbox'?el.checked:el.value;
   if(el.type==='number'||el.type==='range'||key==='weight'||key==='hourFrames'){
     if(el.value===''||!Number.isFinite(+v))return restore();
     const [lo,hi]=M.ranges[key]||[+el.min,+el.max];
     if(!done&&(+v<lo||+v>hi))return;
     v=M.clamp(Math.round(+v),lo,hi)
   }else if(el.classList.contains('st-hex')){
     if(v.length===6)v='#'+v;
     if(!M.hex(v))return restore();
   }else if(key==='name'||key==='groupName'){
     if(!v.trim())return restore();
     v=v.trim()
   }
   if(value(key)!==v){
     if(s.editing!==el){remember();s.editing=el}
     adjust(key,v);changed();paint();status();
     if(item.type==='hand'&&(key==='color'||key==='fill'))handThumbnails();
     if(s.tab==='layers'&&['name','lit','aod','groupName','groupLit','groupAod','windowSource','source','color','surface'].includes(key))shelf();
     for(const control of $('props').querySelectorAll('input[data-k],input[data-slider]')){
       if(control===el||control.type==='checkbox')continue;
       const k=control.dataset.k||control.dataset.slider;
       if(k!==key&&!(key==='w'&&k==='h'||key==='h'&&k==='w'||key==='color'&&k==='nightColor'||['gw','gh'].includes(key)&&['gx','gy','gw','gh'].includes(k)))continue;
       const linked=value(k);control.value=control.classList.contains('st-hex')?linked.toUpperCase():linked;
     }
     if(key==='strokeWidth')$('props').querySelector('.st-border small').textContent=v?v+' px':'关闭';
   }
   if(done){
     s.editing=null;
     // Keep the next pointer target and the Tab order intact during a blur.
     if(s.tab==='colors'||s.tab==='assets'&&['texture','surface','density','tilt','intensity','shade'].includes(key))shelf();
     if(el.type==='select-one'||el.type==='checkbox'||key==='strokeWidth'&&el.type==='range')inspector();
     else el.value=el.classList.contains('st-hex')?value(key).toUpperCase():value(key);
     status()
   }
 }
 function align(idx){
   const picked=selected();if(!picked.length||picked.some(o=>o.locked))return;
   const together=picked.length===1||picked[0].group&&picked.every(o=>o.group===picked[0].group);
   const dest=together?{left:0,top:0,right:468,bottom:468,x:234,y:234}:D.union(picked,s.when);
   const key=['left','x','right','top','y','bottom'][idx];
   mutate(()=>{
     for(const group of (together?[picked]:picked.map(a=>[a]))){
       const b=group.length===1&&group[0].type==='hand'&&['x','y'].includes(key)?group[0]:D.union(group,s.when);
       const dt=dest[key]-b[key];slide(group,idx<3?dt:0,idx>=3?dt:0);
     }
   })
 }
 function addItems(nodes,appendAsset,point,keepVisibility=false,original=[],behind=false){
   if(!nodes.length)return;
   if(s.doc.layers.length+nodes.length>72)throw Error('每份工程最多保存 72 个图层');
   if(point)slide(nodes,point.x-nodes[0].x,point.y-nodes[0].y);
   mutate(()=>{
     if(appendAsset)appendAsset();
     if(s.dim&&!keepVisibility)nodes.forEach(a=>{a.aod=true;a.lit=false});
     StudioPalette.attach(s.doc,nodes,original);
     if(behind)s.doc.layers.unshift(...nodes);else s.doc.layers.push(...nodes);
     s.selected=nodes.map(o=>o.id);s.simulating=s.missing=false;
     if(!point||!['assets','add'].includes(s.tab))s.tab='layers';
     for(const o of nodes)if(o.group)s.fold.add(o.group);
   },!point);
   if(behind)$('shelf').querySelector('.st-layer.st-active')?.scrollIntoView({block:'nearest'});
   $('props').scrollTop=0
 }

 function insert(key,point){
   const add=nodes=>addItems(nodes,null,point);
   const windows={bWindow:['battery',234,320],sWindow:['steps',364,234],tWindow:['temp',102,234],hWindow:['heart',234,144],rhWindow:['humidity',234,308]};
   if(windows[key])return add(M.makeWindow(...windows[key]));
   if(key==='image'||key==='sticker'||key==='cycle')return importPrompt(key==='image'?false:key);
   if(key==='moon'||key==='sun'){
     const moon=key==='moon';
     return add([M.layer('cycle',{preset:key,period:moon?'moon':'day',name:moon?'月相':'日照',y:moon?326:144})])
   }
   if(key==='surface')return select([]);
   if(key==='hands')return add(M.hands());
   if(['hour','min','sec'].includes(key))return add([M.hands().find(o=>o.hand===key)]);
   if(['circle','rect','line'].includes(key))return add([M.layer('shape',{face:key,name:({circle:'圆形',rect:'矩形',line:'线条'})[key],h:key==='circle'?112:key==='line'?6:54})]);
   if(key==='bar')return add([M.layer('meter',{name:'电量进度条',w:180,h:10,dial:'bar',y:335})]);
   const node=M.layer(key);
   if(['value','meter','date','weekday'].includes(key))node.y=key==='meter'?327:292;
   else if(key==='text')node.y=147;
   add([node])
 }
 function applyFont(id,name=''){
   const items=selected().filter(o=>'family' in o&&!o.locked);
   if(id&&!s.doc.fonts.some(f=>f.id===id))throw Error('请重新选择字体');
   if(items.length)return mutate(()=>items.forEach(o=>StudioFonts.assign(o,id,name)));
   const layer=M.layer('text',{name:'文字',y:145});StudioFonts.assign(layer,id,name);
   addItems([layer])
 }
 function clearGroup(id){
   if(!id)return;
   for(const o of s.doc.layers)if(o.group===id){o.group='';o.groupName=''}
   s.fold.delete(id)
 }
 function entire(nodes){
   const all=new Set(nodes.map(o=>o.id)),keys=new Set(nodes.map(o=>o.group).filter(Boolean));
   return s.doc.layers.filter(o=>all.has(o.id)||keys.has(o.group));
 }
 function group(){
   const parts=selected();if(parts.some(o=>o.locked)||!parts.length)return;
   const one=parts[0].group;
   if(one&&parts.every(o=>o.group===one))return mutate(()=>clearGroup(one));
   if(parts.length<2)return toast('按住 Shift 选择两个或更多图层');
   if(entire(parts).some(o=>o.locked))return toast('请先解锁组内图层');
   mutate(()=>{
     const arr=s.doc.layers,last=arr.indexOf(parts.at(-1)),at=last+1-parts.length;
     for(const o of parts)clearGroup(o.group);
     s.doc.layers=arr.filter(o=>!parts.includes(o));
     const pack=M.setGroup(parts,'组合 '+parts.length+' 层');s.fold.add(pack[0].group);
     s.doc.layers.splice(at,0,...pack)
   })
 }
 function duplicate(){
   const parts=selected(),names=new Map();
   if(!parts.length)return;
   const copies=parts.map(a=>{
     const b={...clone(a),id:M.uuid(),name:a.name.slice(0,23)+' 副本',x:M.clamp(a.x+10,-468,936),y:M.clamp(a.y+10,-468,936),locked:false};
     if(b.group&&parts.filter(c=>c.group===a.group).length>1){
       if(!names.has(a.group))names.set(a.group,M.uuid());
       b.group=names.get(a.group);b.groupName=(a.groupName||'组合').slice(0,23)+' 副本'
     }else b.group=b.groupName='';
     return b;
   });
   addItems(copies,null,null,true,parts)
 }
 function remove(){
   const chosen=selected().filter(o=>!o.locked);if(!chosen.length)return;
   mutate(()=>{
     s.doc.layers=s.doc.layers.filter(o=>!chosen.includes(o));
     StudioPalette.prune(s.doc,chosen);
     const ids=new Set(chosen.map(o=>o.group).filter(Boolean));
     for(const id of ids)if(s.doc.layers.filter(o=>o.group===id).length<=1)clearGroup(id);
     s.selected=[]
   })
 }
 function arrangement(dragIds,target,before){
   if(!dragIds.length||!target.length)return;
   const all=s.doc.layers;
   let parts=all.filter(o=>dragIds.includes(o.id)),dest=all.filter(o=>target.includes(o.id));
   const inside=parts[0]?.group&&parts.concat(dest).every(o=>o.group===parts[0].group);
   if(!inside){parts=entire(parts);dest=entire(dest)}
   if(!dest.length||!parts.length||parts.some(o=>o.locked||dest.includes(o)))return;
   const rest=all.filter(o=>!parts.includes(o)),at=before?rest.indexOf(dest.at(-1))+1:rest.indexOf(dest[0]);
   if(at<0)return;
   rest.splice(at,0,...parts);
   if(rest.every((v,i)=>v===all[i]))return;
   return {rest,parts,dest,inside,before}
 }
 function reorder(dragIds,target,before){
   const plan=arrangement(dragIds,target,before);
   if(!plan)return;
   mutate(()=>{s.doc.layers=plan.rest;s.selected=plan.parts.map(o=>o.id)});
   const rows=Array.from($('shelf').querySelectorAll('.st-layer.st-active'));
   (before?rows[0]:rows.at(-1))?.scrollIntoView({block:'nearest'})
 }
 function move(dir){
   const parts=selected();if(!parts.length)return;
   const arr=s.doc.layers,edge=parts[dir>0?parts.length-1:0],neighbor=arr[arr.indexOf(edge)+dir];
   if(neighbor)reorder(s.selected,[neighbor.id],dir>0)
 }
 function toggle(id,key){
   const members=id?idsFor(id):s.selected;
   const objs=s.doc.layers.filter(o=>members.includes(o.id));
   if(!objs.length)return;
   const flag=key==='locked'?!objs.some(a=>a.locked):!objs.some(a=>a[key]);
   mutate(()=>{objs.forEach(a=>a[key]=flag)})
 }
 function importPrompt(use){
   const key=use===true?'asset':use;
   assetRequest=key?{key,layer:['asset','digits','cycle-replace','cycle-append'].includes(key)?s.selected[0]:null}:null;
   $('import').multiple=!['asset','digits'].includes(key);$('import').click()
 }
 function place(item,asset,index=0,sticker=false){
   const c=asset.canvas,k=Math.min(1,(sticker?96:300)/Math.max(c.width,c.height));
   const title=item.name.replace(/\.[^.]+$/,'')||'图片';
   return M.layer('image',{name:(sticker?'贴纸 · '+title:title).slice(0,28),asset:item.id,x:234+index*5,y:234+index*5,
     w:Math.max(2,Math.round(c.width*k)),h:Math.max(2,Math.round(c.height*k))})
 }
 async function images(files,target=null,point=null){
   if(!files.length)return;
   const d=s.doc,rev=revision,key=target?.key,cycle=key?.startsWith('cycle'),more=key==='cycle-append';
   const orig=target?.layer&&d.layers.find(a=>a.id===target.layer&&!a.locked);
   if(target?.layer&&!orig)throw Error('图层已更改，请重新选择图片');
   if(cycle){
     const period=orig?.period||'day',max=StudioCycles.limits[period];
     const n=files.length+(more?orig.frames.length:0);
     M.check(StudioCycles.valid(period,n,[]),period==='week'?'每周换图需要 7 张图片，请从周日开始排序':'当前周期需 2 至 '+max+' 张图片，请重新选择');
     files=[...files].sort((a,b)=>a.name.localeCompare(b.name,'zh-CN',{numeric:true}));
   }
   M.check(d.assets.length+files.length<=M.maxAssets,'每份工程最多 '+M.maxAssets+' 张图片，请移除闲置素材');
   const photos=[];let total=0,pixels=0;
   for(const asset of s.assets.values()){
     if(asset.kind==='font'){total+=asset.bytes.length;continue}
     total+=asset.png.length;pixels+=asset.canvas.width*asset.canvas.height
   }
   for(const file of files){
     const asset=thumbnail(await F.importImage(file,null,cycle?468:1440));photos.push(asset);
     total+=asset.png.length;pixels+=asset.canvas.width*asset.canvas.height;
     M.check(total<=24*1024*1024&&pixels<=M.maxPixels,'素材总量过大，请移除闲置素材或缩小图片')
   }
   M.check(d===s.doc&&rev===revision&&!s.busy&&!s.drag&&!s.sorting,'工程已更改，请重新选择图片');
   const append=()=>{for(const a of photos){s.doc.assets.push(a.item);s.assets.set(a.item.id,a)}};
   if(cycle){
     const frames=photos.map(p=>p.item.id);
     if(orig){
       const times=more?[...orig.times]:[];
       if(times.length){
         const last=times.at(-1),span=1440-last;
         M.check(span>frames.length,'最后一个时段太短，请先调整时刻或恢复均分');
         frames.forEach((_,i)=>times.push(last+Math.floor(span*(i+1)/(frames.length+1))));
       }
       return mutate(()=>{
         append();orig.preset='custom';orig.times=times;
         orig.frames=more?orig.frames.concat(frames):frames;
       })
     }
     const bg=key==='cycle-bg',a=M.layer('cycle',{name:bg?'动态背景':'动态图片',preset:'custom',period:'day',frames,
       fit:bg?'cover':'contain',w:bg?468:180,h:bg?468:180,clip:'none',strokeWidth:0});
     return addItems([a],append,point,false,[],bg);
   }
   if(target?.key==='digits')M.check(StudioDigits.valid(photos[0].canvas),'数字图条请按 0 至 9 横向排成 10 格，宽度为 10 的倍数。');
   if(orig)mutate(()=>{append();adjust(target.key,photos[0].item.id,[orig])});
   else addItems(photos.map((p,i)=>place(p.item,p,i,key==='sticker')),append,point)
 }
 function cycleAction(cmd,i,value){
   const [a]=selected(),C=StudioCycles;
   if(!a||a.locked||a.type!=='cycle')return;
   if(cmd==='cycle-preview'){
     s.playing=false;s.when=C.preview(a,i,s.when);status();paint();return
   }
   if(a.preset!=='custom')return;
   if(cmd==='cycle-equal')return mutate(()=>{a.times=[]});
   if(cmd==='cycle-time'){
     const times=a.frames.map((_,j)=>C.start(a,j));
     times[i]=value;
     if(!C.valid(a.period,times.length,times)){
       inspector();return toast('请按时间先后设置，第一张从 00:00 开始')
     }
     if(value!==C.start(a,i)){
       // Keep the time input mounted while editing hours and minutes.
       remember();a.times=times;changed();paint();status();
       $('props').querySelector('[data-cmd=cycle-equal]').hidden=false
     }
     return
   }
   if(cmd==='cycle-remove'&&C.valid(a.period,a.frames.length-1,[]))return mutate(()=>{
     a.frames.splice(i,1);
     if(a.times.length){a.times.splice(i,1);a.times[0]=0}
   });
   if(cmd!=='cycle-up'&&cmd!=='cycle-down')return;
   const j=i+(cmd==='cycle-up'?-1:1);
   if(j>=0&&j<a.frames.length)mutate(()=>{[a.frames[i],a.frames[j]]=[a.frames[j],a.frames[i]]})
 }
 function asset(cmd,id,point){
   const item=s.doc.assets.find(a=>a.id===id);if(!item)return;
   if(cmd==='place')return addItems([place(item,s.assets.get(id))],null,point);
   if(s.doc.layers.some(a=>a.asset===id||a.digits===id||a.frames?.includes(id)))return toast('请先移除仍在使用这张图片的图层');
   const variant=s.doc.variants.find(v=>v.paint&&Object.values(v.paint.layers).some(o=>o.asset===id));
   if(variant)return toast('配色「'+variant.name+'」仍在使用这张图片，请先更换');
   mutate(()=>{s.doc.assets=s.doc.assets.filter(a=>a.id!==id);s.assets.delete(id)})
 }
 function asBackground(){
   const [a]=selected();if(!a||!['image','cycle'].includes(a.type)||a.locked)return;
   mutate(()=>{
     const group=a.group;
     Object.assign(a,{fit:'cover',x:234,y:234,w:468,h:468,rotation:0,cropZoom:100,cropX:50,cropY:50,clip:'none',lit:true,group:'',groupName:''});
     if(a.type==='cycle')a.strokeWidth=0;
     if(group&&s.doc.layers.filter(o=>o.group===group).length<=1)clearGroup(group);
     s.doc.layers=s.doc.layers.filter(o=>o!==a);s.doc.layers.unshift(a);s.tab='layers';
   });
   $('shelf').querySelector('.st-layer.st-active')?.scrollIntoView({block:'nearest'});
 }
 function init(){
   $('import').oncancel=()=>{assetRequest=null};
   $('import').onchange=async e=>{
     const f=Array.from(e.target.files),target=assetRequest;e.target.value='';assetRequest=null;
     try{await images(f,target)}catch(err){toast(err.message)}
   };
   for(const k of s.doc.layers)if(k.group){s.fold.add(k.group);if(k.name==='电量指针')s.selected.push(k.id)}
   const a=selected()[0];if(a)s.fold.delete(a.group);
   notify('示例工程');refresh(true);s.fit();
 }
 return {root,$,s,M,D,F,P,init,selected,idsFor,active,sim,clone,thumbnail,persist,leave,remember,undo,changed,status,paint,readout,inspector,shelf,refresh,mutate,select,activate,slide,resizeSet,adjust,editEvent,align,insert,applyFont,group,duplicate,remove,arrangement,reorder,move,toggle,importPrompt,images,asset,asBackground,cycleAction,sample,pending:()=>writeCount>0};
})();

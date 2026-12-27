'use strict';
(()=>{
 const $=id=>document.getElementById(id), all=(sel,root=document)=>Array.from(root.querySelectorAll(sel));
 const on=(id,fn)=>$(id).onclick=fn,pressed=(b,v)=>b.setAttribute('aria-pressed',!!v);
 const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi)),zero=v=>String(v).padStart(2,'0');
 const {esc}=Panels;
 const stamp=()=>new Date(2026,11,26,10,9,34);
 const demo={steps:6580,heart:76,kcal:350,battery:82,temp:23,weather:0,distance:5.13},d={...demo};
 const m={preview:false,showCase:true,dim:false,guides:false,playing:false,when:stamp(),speed:1,anchor:'top',drag:'text',dirty:false};
 const bands=[['#fa7638','跃动橙'],['#e8dfd0','陶瓷白'],['#424449','曜石黑'],['#a5b69a','青苔绿'],['#e6bbb2','蔷薇粉'],['#8299b8','雾霾蓝']];
 const presets=Art.presets.map((a,i)=>Art.design(i)),drafts=new Map();
 let s={...presets[0]},img=null,bg,band=0,zoom=100,pane='templates',filter='all',past=[],future=[],editing=null;
 let toastTimer,drag=null,tickTime=performance.now(),lastWheel=0;
 function toast(msg){clearTimeout(toastTimer);$('notice').textContent=msg;$('notice').hidden=false;toastTimer=setTimeout(()=>$('notice').hidden=true,3450)}
 const desktop=window.TimeplateDesktop===true&&!!window.chrome?.webview;
 let saving=null;
 if(desktop){
   window.chrome.webview.addEventListener('message',e=>{
     if(!saving||!['saved:ok','saved:cancel','saved:error'].includes(e.data))return;
     saving(e.data==='saved:ok');saving=null;
     if(e.data==='saved:error')toast('保存失败，请检查文件位置和磁盘空间');
   });
   window.TimeplateCloseState=()=>{
     if(saving||$('packing')||$('phoneTransfer').matches('[open]:is([data-stage=sending],[data-stage=watch],[data-stage=preflight])'))return 'busy';
     const modified=m.dirty||[...drafts].some(([i,v])=>i!==s.original&&v.dirty)||(!$('inspect').hidden&&$('bv-revert')?.disabled===false);
     return modified?'dirty':'clean'
   }
 }
 async function save(name,type,bytes){
   if(saving){toast('正在保存上一个文件');return false}
   const a=document.createElement('a'),url=URL.createObjectURL(new Blob([bytes],{type}));
   const result=desktop?new Promise(resolve=>saving=resolve):true;
   a.download=name;a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
   return result
 }
 window.FaceIO={toast,save};
 all('[data-ic]').forEach(i=>i.innerHTML=ico(i.dataset.ic,+(i.dataset.z||18)));
 const photo=()=>!!(img&&s.photoOn)||s.texture==='lake';
 const timing=()=>m.when.toTimeString().slice(0,8);
 function bounds(v){
   if(v.mode!=='digital')return;
   const p=v.size=clamp(v.size,v.stack?68:46,v.stack?155:126);
   const w=Math.ceil(p*.595)+1,h=Math.ceil(p*1.3)/2;
   const w2=v.stack?w:2*w+Math.ceil((Math.ceil(p*.33)+2)/2);
   const top=h+p*(v.stack?.49:.14),bottom=Math.max(h+p*(v.stack?.39:-.14),v.showDate?p*(v.stack?1.01:.67)+Math.ceil(Math.round(p*(v.stack?.22:.37))*1.3)/2:0);
   v.tx=clamp(Math.round(v.tx),Math.max(65,w2+1),Math.min(403,467-w2));
   v.ty=clamp(Math.round(v.ty),Math.max(55,Math.ceil(top)+1),Math.min(413,467-Math.ceil(bottom)));
 }
 function draw(){
   if(!$('inspect').hidden)return;
   Art.compose(s,bg,m.when,m.dim,d,$('face'));
   if(document.activeElement!==$('readout'))$('readout').value=timing();
   const st=$('simTime'),dt=$('simDate');
   if(st&&st!==document.activeElement)st.value=timing();
   if(dt&&dt!==document.activeElement)dt.value=m.when.getFullYear()+'-'+zero(m.when.getMonth()+1)+'-'+zero(m.when.getDate());
   all('[data-set="at"]').forEach(b=>pressed(b,b.dataset.value===timing().slice(0,5)));
 }
 function repaint(){bounds(s);bg=Art.background(s,img);draw()}
 function setBand(i){
   band=i;$('frame').innerHTML=window.s2Case(bands[i][0]);
   all('[data-band]').forEach(b=>pressed(b,+b.dataset.band===i));
 }
 $('strap').innerHTML=bands.map(([c,l],i)=>'<button title="'+l+'" aria-label="'+l+'" data-band="'+i+'" style="--paint:'+c+'"></button>').join('');
 all('[data-band]').forEach(b=>b.onclick=()=>setBand(+b.dataset.band));setBand(0);
 function status(){
   $('sendUsb').disabled=s.mode==='data';
   $('sendUsb').title=s.mode==='data'?'多数据模板仅供模拟，请先选择机械或电子表盘':'通过 USB 传到手机预览，并在电脑确认安装到手表';
   $('undo').disabled=!past.length;$('redo').disabled=!future.length;
   $('projectTitle').textContent=s.name;$('dirtyDot').hidden=!m.dirty;
   $('runState').textContent=s.mode==='data'?'模拟数据':'本地编辑';
 }
 function tools(){
   status();pressed($('goDesign'),!m.preview);pressed($('goPreview'),m.preview);
   pressed($('guides'),m.guides);pressed($('caseToggle'),m.showCase);
   $('workbench').classList.toggle('plain',!m.showCase);
   $('alignment').hidden=!m.guides;$('strap').style.visibility=m.showCase?'visible':'hidden';
   all('[data-dim]').forEach(b=>pressed(b,Boolean(+b.dataset.dim)===m.dim));
   $('play').innerHTML=ico(m.playing?'pause':'play',13);$('rate').textContent=m.speed+'×';
   const canMove=!m.preview&&!m.dim&&(s.mode==='digital'||(s.mode==='analog'&&photo()));
   $('face').style.cursor=canMove?'grab':'default';
   $('contextHint').textContent=s.mode==='data'?(m.dim?'息屏精简显示 · 仅保留时间和日期':'拖动右侧模拟数据，查看仪表变化'):m.preview?'左右键切换表盘 · 空格暂停走时':m.dim?'息屏仅显示低亮时间与已启用的日期':s.mode==='digital'?'拖动时间调整位置 · 滚轮缩放底图':photo()?'拖动底图对齐指针 · 滚轮缩放':'拖入无指针底图，搭配自己的指针';
 }
 function inspector(top=false){
   const box=$('inspector'),scroll=box.scrollTop;
   const closed=top?[]:all('details:not([open])',box).map(x=>x.id);
   $('propTitle').textContent=m.preview?'动态预览':s.mode==='data'?'数据与配色':'设计属性';
   $('reset').title=m.preview?'还原模拟时间和数据':'重置当前模板，可撤销';
   box.innerHTML=Panels.inspect(s,img,m,d);
   closed.forEach(id=>{if($(id))$(id).open=false});box.scrollTop=top?0:scroll;
 }
 function refresh(top=false){
   repaint();tools();inspector(top);if(pane==='layers')layers();if(pane==='materials')materials();
   all('[data-preset]').forEach(b=>pressed(b,+b.dataset.preset===s.original));
 }
 function snapshot(){return {s:{...s},img,dirty:m.dirty}}
 function keep(){past.push(snapshot());if(past.length>35)past.shift();future=[];m.dirty=true;status()}
 function recover(what){
   editing=null;
   const from=what?future:past,to=what?past:future;
   if(!from.length)return;
   to.push(snapshot());const item=from.pop();s={...item.s};img=item.img;m.dirty=item.dirty;refresh();
 }
 function cache(){drafts.set(s.original,{...snapshot(),past,future})}
 function choose(i){
   if(i<0||i>=presets.length)return;
   cache();const item=drafts.get(i);
   s={...(item?item.s:presets[i])};img=item?.img||null;m.dirty=!!item?.dirty;
   past=item?.past||[];future=item?.future||[];editing=null;m.drag='text';m.anchor=anchor();
   $('desk').classList.remove('drawer');refresh(true);
 }
 function anchor(){return s.ty<178?'top':s.ty>290?'bottom':'mid'}
 function gallery(){
   const list=$('presets'),a=presets.map((v,i)=>i).filter(i=>(filter==='all'||presets[i].mode===filter)&&presets[i].name.includes($('search').value.trim()));
   $('count').textContent=zero(a.length);
   list.innerHTML=a.map(i=>'<button class="tpl" data-preset="'+i+'" aria-pressed="'+(i===s.original)+'"><canvas width="468" height="468"></canvas><span>'+presets[i].name+'</span><span class="mark">'+ico('check',11)+'</span></button>').join('')||( '<p class="muted" style="grid-column:span 2">没有找到模板，请换个名称或分类。</p>');
   all('.tpl',list).forEach(el=>{const i=+el.dataset.preset,v=presets[i];Art.compose(v,Art.background(v,null),stamp(),false,demo,el.firstChild);el.onclick=()=>choose(i)});
 }
 function cycle(offset){
   let opts=all('[data-preset]').map(b=>+b.dataset.preset);
   if(!opts.length)opts=presets.map((v,i)=>i);
   const x=opts.indexOf(s.original),next=opts[((x<0?(offset===1?-1:0):x)+offset+opts.length)%opts.length];
   choose(next);document.querySelector('[data-preset="'+next+'"]')?.scrollIntoView({block:'nearest'});
 }
 all('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;all('[data-filter]').forEach(c=>pressed(c,c===b));gallery()});
 on('searchToggle',()=>{const e=$('search');e.hidden=!e.hidden;if(e.hidden){e.value='';gallery()}else e.focus()});
 $('search').oninput=gallery;
 on('prev',()=>cycle(-1));on('next',()=>cycle(1));
 function left(title,html){const section=$(pane),y=section.querySelector('.scroll')?.scrollTop||0;section.innerHTML='<div class="shelfHead"><h2>'+title+'</h2></div><div class="scroll">'+html+'</div>';section.lastChild.scrollTop=y}
 function layers(){
   const line=(id,icon,name,sub,key='')=>'<div class="layer"><button data-jump="'+id+'">'+ico(icon)+'<span><strong>'+name+'</strong><small>'+esc(sub)+'</small></span></button>'+(key?'<button class="square" title="切换可见性" aria-label="'+name+'" aria-pressed="'+!!s[key]+'" data-toggle="'+key+'">'+ico(s[key]?'preview':'hide',16)+'</button>':'')+'</div>';
   const a=s.mode==='analog';
   let stack=s.mode==='data'?line('data','speed','运动与天气','模拟数据')+line('accent','droplet','界面配色','主题色'):(a?
    line('hands','clock','秒针','秒针颜色与开关','showSec')+line('hands','clock','时针 · 分针','款式、长度、粗细')+line('date','calendar','日历窗','日期与位置','showDate')+line('name','text','表盘签名',s.inscription||'主标与副标','showLogo')+line('markers','digital','时标','数字或夜光条','showNums')+line('markers','guides','刻度','外圈轨道','showTicks'):
    line('digital','digital','数字时间','字号、排列与颜色')+line('digital','calendar','日期','月 / 日','showDate')+line('position','move','文字位置','时间与日期整体移动'))+line('background','image','表盘背景',photo()?'图片素材':'颜色与纹理');
   left('图层',stack+'<p class="muted">点图层跳到对应属性。眼睛图标可切换图层的显示状态。</p>');
 }
 function materials(){
   const opts=[[0,'象牙白 · 细砂'],[2,'深海蓝 · 放射纹'],[3,'暮色湖光 · 风景'],[4,'松绿色 · 放射纹'],[6,'紫雾 · 渐变光带'],[7,'曜石黑 · 纯色']];
   left('图片素材','<button class="dashed" data-do="image">'+ico('upload',16)+'导入本地图片</button><p class="muted">JPG、PNG、WebP · 上限 24 MB<br>机械款请使用无指针的底图。</p>'+(img?'<button class="asset" data-texture="own"><canvas></canvas>我的图片</button>':'')+'<h3 style="font-size:13px;margin:23px 0 10px">内置底图</h3>'+opts.map(([i,l])=>'<button class="asset" data-texture="'+i+'"><canvas></canvas><span>'+l+'</span></button>').join(''));
   all('[data-texture]').forEach(b=>{let k=b.dataset.texture;const src=k==='own'?img:Art.ground(presets[+k],null);b.firstChild.replaceWith(src.cloneNode());b.firstChild.getContext('2d').drawImage(src,0,0)})
 }
 function drawer(p){
   const old=pane;pane=p;all('[data-pane]').forEach(b=>pressed(b,p===b.dataset.pane));
   all('.leftpage').forEach(el=>el.hidden=el.id!==p);
   if(p==='layers')layers();else if(p==='materials')materials();
   if(innerWidth<=900)$('desk').classList.toggle('drawer',old!==p||!$('desk').classList.contains('drawer'));
 }
 all('[data-pane]').forEach(b=>b.onclick=()=>drawer(b.dataset.pane));
 $('workbench').addEventListener('pointerdown',()=>$('desk').classList.remove('drawer'));
 function switchMode(mode){
   m.preview=mode; m.playing=mode;tickTime=performance.now();refresh(true)
 }
 function play(v=!m.playing){m.playing=v;tickTime=performance.now();tools();inspector()}
 function speed(v){m.speed=v;play(true)}
 function timeInput(value){
   if(!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value)){toast('请按 10:09:34 的格式输入时间');$('readout').value=timing();return}
   const [h,i,j=0]=value.split(':').map(Number);m.when.setHours(h,i,j,0);play(false);draw();
 }
 on('goDesign',()=>switchMode(false));on('goPreview',()=>switchMode(true));
 on('play',()=>play());on('rate',()=>{const v=[1,10,60,600];speed(v[(v.indexOf(m.speed)+1)%4])});
 $('readout').onchange=e=>timeInput(e.target.value);
 $('readout').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
 $('readout').onfocus=e=>e.target.select();
 function viewZoom(v){zoom=clamp(v,60,180);$('workbench').style.setProperty('--zoom',zoom/100);$('zoomRead').textContent=zoom+'%'}
 on('smaller',()=>viewZoom(zoom-10));on('larger',()=>viewZoom(zoom+10));on('zoomRead',()=>viewZoom(100));
 on('focusView',()=>{pressed($('focusView'),$('desk').classList.toggle('focus'))});
 on('guides',()=>{m.guides=!m.guides;tools();inspector()});on('caseToggle',()=>{m.showCase=!m.showCase;tools();inspector()});
 all('[data-dim]').forEach(b=>b.onclick=()=>{m.dim=!!+b.dataset.dim;refresh()});
 on('undo',()=>recover(false));on('redo',()=>recover(true));
 on('reset',()=>{
   if(m.preview||s.mode==='data'){m.when=stamp();m.speed=1;m.playing=false;Object.assign(d,demo);m.dim=false}
   if(!m.preview){keep();s={...presets[s.original],suffix:s.suffix};img=null;m.drag='text';m.anchor=anchor()}
   refresh(true)
 });
 setInterval(()=>{
   const now=performance.now(),delta=now-tickTime;tickTime=now;
   if(!m.playing||!$('inspect').hidden||$('pop').open||$('tryOn').open||UsbClient.isOpen())return;
   const old=timing();m.when=new Date(m.when.getTime()+Math.round(delta*m.speed));if(old!==timing()||delta*m.speed>=1000)draw();
 },85);

 function resetPhoto(){Object.assign(s,{zoom:1,rotate:0,dx:0,dy:0,tint:0})}
 function applyPhoto(){
   s.photoOn=true;resetPhoto();m.dim=false;m.preview=false;
   if(s.mode==='analog'){
     Object.assign(s,{showTicks:false,showNums:false,showLogo:false,showDate:false});
     m.drag='photo';toast('已隐藏原有刻度、签名和日期，可在图层中恢复')
   }else{m.drag='text';s.tint=15;s.ink='#ffffff'}
 }
 function forPhoto(){
   if(s.mode==='data'){choose(3);toast('已在电子模板中打开图片，原数据款仍保留')}
   keep();m.preview=false;m.dim=false;
 }
 function command(k,v){
   if(k==='at'){timeInput(v);return}
   if(k==='speed'){speed(+v);return}
   if(k==='drag'){m.drag=v;inspector();return}
   keep();
   if(k==='mode'){
     s.mode=v;
     if(v==='analog'){
       if(photo())Object.assign(s,{showTicks:false,showNums:false,showLogo:false,showDate:false});
       else Object.assign(s,{showTicks:true,showNums:true,showLogo:true,hands:s.ink});
     }else if(photo())Object.assign(s,{ink:'#ffffff',showDate:true});
     m.drag='text';m.anchor=anchor()
   }else if(k==='stack'){
     s.stack=v==='true';s.ty=s.stack?220:135;s.tx=234;s.size=s.stack?134:87;m.anchor=anchor();
   }else if(k==='anchor'){
     m.anchor=v;s.tx=234;s.ty={top:118,mid:225,bottom:340}[v];
   }else{s[k]=v}
   refresh()
 }
 const actions={image:()=>$('inputPhoto').click(),resetPhoto:()=>{keep();resetPhoto();refresh()},removePhoto:()=>{
   keep();s.photoOn=false;if(s.texture==='lake'){s.texture='plain';s.surface='#1c2127'}resetPhoto();m.drag='text';refresh()
 },play:()=>play(),live:()=>{m.when=new Date();m.speed=1;play(true);draw()},design:()=>switchMode(false)};
 $('desk').addEventListener('click',e=>{
   const b=e.target.closest('button');if(!b)return;
   const a=b.dataset;
   if(a.do)actions[a.do]();
   if(a.set)command(a.set,a.value);
   if(a.toggle){keep();s[a.toggle]=!s[a.toggle];refresh()}
   if(a.jump){
     m.preview=false;$('desk').classList.remove('drawer');tools();inspector();
     const row=$('sec-'+a.jump);if(row){row.open=true;row.scrollIntoView({behavior:'smooth',block:'nearest'});row.animate([{backgroundColor:'#ff784622'},{backgroundColor:'transparent'}],{duration:800})}
   }
   if(a.texture){
     const source=img;forPhoto();
     if(a.texture==='own'){img=source;applyPhoto()}
     else{
       const v=presets[+a.texture];resetPhoto();
       Object.assign(s,{surface:v.surface,texture:v.texture,photoOn:false,ink:v.ink,hands:v.mode==='digital'?v.ink:v.hands,inlay:v.inlay,accent:v.accent});
     }
     $('desk').classList.remove('drawer');refresh(true)
   }
 });
 function slider(el,v){
   el.value=v;el.style.setProperty('--percent',100*(el.value-el.min)/(el.max-el.min)+'%');el.nextElementSibling.textContent=el.value+el.dataset.unit;
 }
 const ranges=()=>all('input[type=range]',$('inspector')).forEach(el=>{let k=el.dataset.key;if(!k.startsWith('d.'))slider(el,k==='scale'?Math.round(s.zoom*100):s[k])});
 $('inspector').oninput=e=>{
   const el=e.target,k=el.dataset.key;if(!k)return;
   const v=el.type==='range'?+el.value:el.type==='checkbox'?el.checked:el.value;
   if(el.type==='range')slider(el,v);
   if(k.startsWith('d.')){
     d[k.slice(2)]=+v;if(k==='d.steps')d.distance=d.steps*.00078;draw();return
   }
   if(['case','dim','guides'].includes(k)){m[k==='case'?'showCase':k]=v;tools();draw();return}
   if(editing!==el){keep();editing=el}
   if(el.type==='color'){
     all('[data-key="'+k+'"]',$('inspector')).forEach(p=>{
       p.value=v;if(!p.parentElement.classList.contains('multi')){
         p.parentElement.style.background=v;const hex=p.parentElement.nextElementSibling;
         if(hex?.tagName==='SPAN')hex.textContent=v.toUpperCase();
       }
     });
     all('[data-set="'+k+'"]').forEach(b=>pressed(b,b.dataset.value===v))
   }
   if(k==='scale')s.zoom=v/100;else s[k]=v;
   if(k==='ty'||k==='tx')m.anchor='';
   repaint();if(s.mode==='digital')ranges();if(pane==='layers')layers();
 };
 $('inspector').onchange=e=>{
   const el=e.target;editing=null;
   if(el.id==='simTime'&&el.value)timeInput(el.value);
   if(el.id==='simDate'&&el.value&&el.validity.valid){
     const [y,mo,day]=el.value.split('-').map(Number);
     m.when.setFullYear(y,mo-1,day);draw()
   }
   if(['markers','tx','ty'].includes(el.dataset.key))inspector();
 };
 const face=$('face');
 face.onpointerdown=e=>{
   if(e.button!==0||m.preview||m.dim||s.mode==='data'||drag)return;
   const image=photo()&&(s.mode==='analog'||m.drag==='photo'||e.shiftKey);
   if(!image&&s.mode==='analog')return;
   drag={id:e.pointerId,image,x:e.clientX,y:e.clientY,start:{...s},diff:false};
   face.setPointerCapture(e.pointerId);face.style.cursor='grabbing'
 };
 face.onpointermove=e=>{
   if(drag?.id!==e.pointerId)return;
   const unit=468/face.getBoundingClientRect().width,x=Math.round((e.clientX-drag.x)*unit),y=Math.round((e.clientY-drag.y)*unit);
   if(!drag.diff){if(!x&&!y)return;keep();drag.diff=true}
   const start=drag.start;
   if(drag.image){s.dx=clamp(start.dx+x,-1200,1200);s.dy=clamp(start.dy+y,-1200,1200)}
   else{s.tx=start.tx+x;s.ty=start.ty+y;m.anchor=''}
   repaint();ranges()
 };
 face.onlostpointercapture=()=>{drag=null;tools();inspector()};
 face.addEventListener('wheel',e=>{
   if(!photo()||m.preview||m.dim||s.mode==='data'||e.ctrlKey)return;
   e.preventDefault();const now=Date.now();if(now-lastWheel>450)keep();lastWheel=now;
   s.zoom=clamp(Math.round(s.zoom*100)-Math.sign(e.deltaY)*5,55,320)/100;repaint();ranges()
 },{passive:false});
 function modal(title,content){$('popTitle').textContent=title;$('popBody').innerHTML=content;$('pop').showModal()}
 const close=()=>$('pop').close();on('closePop',close);
 on('rename',()=>{
   modal('作品名称','<input type="text" id="newTitle" maxlength="18" aria-label="作品名称" value="'+esc(s.name)+'"><p>导出时会将名称写入表盘包。改名会保留原来的表盘 ID。</p><button class="fire" id="applyName">确定</button>');
   $('newTitle').select();
   on('applyName',()=>{const name=$('newTitle').value.trim();if(!name){$('newTitle').focus();return}
     if(name!==s.name){keep();s.name=name;refresh()}close()});
   $('newTitle').onkeydown=e=>{if(e.key==='Enter')$('applyName').click()}
 });
 function openBin(){ $('inspect').hidden=false;$('desk').inert=true;BinView.init() }
 const previewOptions=()=>({bands,band,when:m.when,speed:m.speed,stats:d,dim:m.dim});
 on('tryDesign',()=>TryOn.open(FaceSources.design({...s},bg),previewOptions()));
 window.previewImported=(doc,sec)=>{
   const when=new Date(2026,8,24,0,0,sec);
   TryOn.open(FaceSources.fromBin(doc),{...previewOptions(),when,dim:!!doc.atlas?.dim,speed:1})
 };
 window.closeBinView=()=>{$('inspect').hidden=true;$('desk').inert=false;draw()};
 on('parseBin',openBin);on('shelfBin',()=>$('inputBin').click());
 on('openFile',()=>$('inputOpen').click());
 async function asCanvas(blob){
   if(blob.size>24*1024*1024)throw Error('请选择 24 MB 以内的图片');
   const h=new Uint8Array(await blob.slice(0,16).arrayBuffer());
   if(!(h[0]===137&&h[1]===80||h[0]===255&&h[1]===216||String.fromCharCode(...h.slice(8,12))==='WEBP'))throw Error('请选择 JPG、PNG 或 WebP 图片');
   const url=URL.createObjectURL(blob);
   try{
     const im=new Image();im.src=url;await im.decode();
     const r=Math.min(1,1440/Math.max(im.width,im.height));
     const c=Faces.canvas(Math.max(1,Math.round(im.width*r)),Math.max(1,Math.round(im.height*r)));
     const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(im,0,0,c.width,c.height);return c
   }finally{URL.revokeObjectURL(url)}
 }
 const limits={hourLen:[65,155],minLen:[115,202],handWidth:[45,160],tint:[0,95],zoom:[.55,3.2],rotate:[-180,180],dx:[-1200,1200],dy:[-1200,1200],size:[46,155],tx:[65,403],ty:[55,413],aod:[25,80],markSize:[65,115],brandY:[132,178]};
 const enums={style:['sword','baton','thin','leaf'],track:['classic','fine','dive'],texture:['lake','mist','paper','plain','sun'],font:['bold','thin','mono','serif','wide'],markers:['arabic','roman','index','four'],datePos:['right','bottom']};
 const isColor=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
 function sanitize(a){
   const legacy=a.studio!==1;
   const id=legacy?(a.demo==='pine'?4:a.mode==='digital'?3:0):a.original;
   if(!Number.isInteger(id)||!presets[id])throw Error('无法识别工程中的模板');
   const v=Art.design(id);
   if(v.mode!=='data'&&['analog','digital'].includes(a.mode))v.mode=a.mode;
   for(const [key,def] of Object.entries(v)){
     const x=a[key];
     if(typeof x!==typeof def)continue;
     if(typeof def==='boolean')v[key]=x;
     else if(limits[key]&&Number.isFinite(x))v[key]=clamp(x,...limits[key]);
     else if(enums[key]?.includes(x))v[key]=x;
     else if(isColor(def)&&isColor(x))v[key]=x;
     else if(key==='suffix'&&/^[A-F0-9]{10}$/.test(x))v[key]=x;
     else if(['name','inscription','dialText'].includes(key))v[key]=x.slice(0,key==='name'?18:key==='inscription'?14:15)
   }
   if(!v.name.trim())v.name='未命名表盘';
   if(legacy&&isColor(a.color))v[v.mode==='analog'?'hands':'ink']=a.color;
   bounds(v);return v
 }
 async function loadFile(f){
   if(!f)return;
   try{
     if(f.size>32*1024*1024)throw Error('文件超过 32 MB');
     if(/\.bin$/i.test(f.name)){openBin();await BinView.load(new Uint8Array(await f.arrayBuffer()),f.name);return}
     if(/\.(s2face|wface)$/i.test(f.name)){
       const {data,image}=Packager.decode(new Uint8Array(await f.arrayBuffer()));
       const v=sanitize(data),pic=image?await asCanvas(new Blob([image],{type:'image/png'})):null;
       if(v.photoOn&&!pic)throw Error('工程缺少底图');
       choose(v.original);keep();s=v;img=pic;m.dirty=false;
       if(data.studio!==1&&pic)applyPhoto();
       if(Number.isInteger(data.band)&&bands[data.band])setBand(data.band);
       m.preview=false;m.dim=false;m.playing=false;m.anchor=anchor();refresh(true);
       toast(data.studio===1?'已打开工程，可继续编辑':'已迁移旧工程，请检查新样式与文字位置');return
     }
     const pic=await asCanvas(f);forPhoto();img=pic;applyPhoto();$('desk').classList.remove('drawer');refresh(true);
   }catch(error){toast('打开失败 · '+error.message)}
 }
 for(const id of ['inputPhoto','inputOpen','inputBin'])$(id).onchange=e=>{const file=e.target.files[0];e.target.value='';loadFile(file)};
 const canDrop=()=>!$('desk').hidden&&!$('pop').open&&!$('tryOn').open&&!UsbClient.isOpen()&&$('inspect').hidden;
 document.ondragover=e=>{e.preventDefault();if(canDrop()&&e.dataTransfer.types.includes('Files'))$('dropMask').hidden=false};
 document.ondragleave=e=>{if(!e.relatedTarget)$('dropMask').hidden=true};
 document.ondrop=e=>{e.preventDefault();$('dropMask').hidden=true;if(canDrop())loadFile(e.dataTransfer.files[0])};

 const safeName=()=>s.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_');
 async function saveProject(){
   const draft=JSON.stringify(s),photo=img;
   const bytes=Packager.project({...s,studio:1,band},s.photoOn?img:null);
   if(!await save(safeName()+'.s2face','application/octet-stream',bytes))return;
   if(draft===JSON.stringify(s)&&photo===img){m.dirty=false;status()}
   toast('已保存可重新编辑的 .s2face 工程');
 }
 on('save',saveProject);
 $('sendUsb').innerHTML=UsbClient.phone+'<span>传输与安装</span>';
 on('sendUsb',()=>{
   if(s.mode==='data')return;
   const model={...s},photo=img;
   UsbClient.open({title:model.name,thumbnail:$('face'),secondary:()=>$('export').click(),
     build:async progress=>(await Packager.build(model,Art.background(model,photo),progress)).bytes})
 });
 function exportPNG(){
   const c=Faces.canvas(),g=c.getContext('2d');
   g.beginPath();g.arc(234,234,234,0,Math.PI*2);g.clip();g.drawImage(face,0,0);
   c.toBlob(b=>save(safeName()+(m.dim?'-息屏':'-亮屏')+'.png','image/png',b),'image/png')
 }
 const fmt=(id,icon,title,sub,disable=false)=>'<button class="formatRow" id="'+id+'" '+(disable?'disabled':'')+'>'+ico(icon,22)+'<span><strong>'+title+'</strong><small>'+sub+'</small></span>'+ico('right',16)+'</button>';
 on('export',()=>{
   const demo=s.mode==='data';
   modal('导出表盘','<p>时盘限非商业使用，分享前请确认字体和图片等素材的授权范围。</p>'+fmt('outBin','box','S2 表盘包 · BIN',demo?'此模板使用模拟数据，暂不打包':'实验性 · 包含亮屏与息屏资源',demo)+fmt('outPng','image','当前预览图 · PNG','透明圆形画布，不包含表壳和表带')+fmt('outPrj','save','可编辑工程 · S2FACE','保留本款的素材与设计参数')+
    (demo?'<p>多数据款用于试排界面，未接入真实传感器。</p>':'<p>新包尚未在 S2 真机上验证。请保留完整包名。'+(s.mode==='analog'&&s.showSec?'设备未提供秒值时将隐藏秒针。':'')+'</p><label class="row" style="font-size:12px"><input id="fresh" type="checkbox">分配新表盘 ID，保留原来的版本</label>'));
   on('outPng',()=>{exportPNG();close()});
   on('outPrj',()=>{saveProject();close()});
   on('outBin',async()=>{
     const fresh=$('fresh').checked,model={...s};if(fresh)model.suffix=Packager.suffix();
     $('popBody').innerHTML='<p id="packing">正在生成表盘…</p><progress style="width:100%;accent-color:#ff7846" max="100" id="progress"></progress>';
     $('closePop').disabled=true;$('pop').oncancel=e=>e.preventDefault();
     try{
       const out=await Packager.build(model,Art.background(model,img),n=>{$('progress').value=n;$('packing').textContent=n>90?'正在回读表盘包…':'生成亮屏与息屏资源 · '+n+'%'});
       if(!await save(out.file,'application/octet-stream',out.bytes)){$('popBody').textContent='未保存表盘包。';return}
       if(fresh){keep();s.suffix=model.suffix}
       $('popBody').innerHTML='<h3>已生成并通过结构回读</h3><p>大小 '+(out.bytes.length/1048576).toFixed(2)+' MB · 已保存到电脑</p><div class="fileInfo">'+esc(out.file)+'</div><p>请保留完整包名。传到手机后，仍需在电脑端确认才会发送到手表。</p><button class="fire" id="reviewBin">在解析器里检查</button><button class="secondary" id="finishBin">完成</button>';
       $('reviewBin').insertAdjacentHTML('beforebegin','<button class="fire" id="sendPacked">'+UsbClient.phone+'传输与安装</button><button class="secondary" id="tryPacked">上手预览 · 查看导出效果</button>');
       on('sendPacked',()=>UsbClient.open({title:model.name,thumbnail:$('face'),build:()=>out.bytes}));
       $('reviewBin').className='secondary';
       on('tryPacked',()=>{close();TryOn.open(FaceSources.fromBin(BinView.prepare(out.bytes,out.file)),previewOptions())});
       on('reviewBin',()=>{close();openBin();BinView.load(out.bytes,out.file)});on('finishBin',close)
     }catch(error){$('popBody').textContent='打包失败 · '+error.message}
     finally{$('closePop').disabled=false;$('pop').oncancel=null}
   })
 });
 on('help',()=>{
   modal('时盘 Studio · OPPO Watch S2','<h3>选模板，试走时</h3><p>左右键切换，空格播放。W 隐藏表壳，G 对齐圆心，F 进入沉浸预览。点击时分秒可以改时间。表壳颜色与模拟读数仅用于预览。</p><h3>用自己的照片</h3><p>把无指针底图拖到机械表上，拖动底图对准轴心。电子款可拖动时间，按住 Shift 拖动照片。滚轮缩放图片。点击上方作品名可改名。</p><h3>继续制作</h3><p>Ctrl + S 保存当前工程，Ctrl + O 打开图片、工程或 BIN。用 Ctrl + Z / Y 撤销和重做。各模板的修改只保留到页面关闭，建议分别保存。</p><h3>导出与解析</h3><p>按 S2 圆屏预览，打包沿用 468 × 468 资源坐标。模拟时间不会写入表盘。请使用自己拥有或获准修改的素材，只读取可信来源的包。解析页会保留原有程序，仅对支持的素材和布局开放编辑。</p><p>通过 TimeplateStudio.exe 启动后，连接已授权 USB 调试的手机，点击「传输与安装」并核对设备和表盘。手机仅用于预览和显示进度。请在电脑上点「安装到手表」，核对覆盖风险并确认。检查和传输时电脑会临时调整配件认证设置，传输前会暂时停止 OPPO 健康。网页单独打开时仅支持离线编辑与导出。</p><details><summary>软件许可与第三方声明</summary><pre style="white-space:pre-wrap;word-break:break-word;font-size:11px">'+esc(window.NOTICES)+'</pre></details>')
 });
 document.addEventListener('keydown',e=>{
   if($('desk').hidden&&$('inspect').hidden)return;
   if($('pop').open||$('tryOn').open||UsbClient.isOpen())return;
   if(e.target.closest('input,select,textarea,[contenteditable=true]'))return;
   let key=e.key.toLowerCase();
   if(key==='p'&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.repeat){
     const b=$('inspect').hidden?$('tryDesign'):$('bv-try');if(b&&b.offsetWidth){e.preventDefault();b.click()}return
   }
   if(!$('inspect').hidden)return;
   if(e.ctrlKey||e.metaKey){
     const job={s:saveProject,o:()=>$('inputOpen').click(),z:()=>recover(e.shiftKey),y:()=>recover(true)}[key];
     if(job){e.preventDefault();job()}return
   }
   if(e.altKey)return;
   if(key==='escape'){$('desk').classList.remove('drawer','focus');pressed($('focusView'),false);return}
   const button={' ':'play',arrowleft:'prev',arrowright:'next',g:'guides',w:'caseToggle',f:'focusView'}[key];
   if(button){e.preventDefault();$(button).click()}
 });
 window.ClassicEditor={openBin,loadFile,bands,
   show(){m.playing=false;$('studio').hidden=true;$('desk').hidden=false;refresh()},
   hide(){m.playing=false;$('desk').hidden=true;$('studio').hidden=false},
   picture:asCanvas,getDesign:()=>({settings:{...s},photo:img}),sanitize};
 gallery();refresh(true);
})();

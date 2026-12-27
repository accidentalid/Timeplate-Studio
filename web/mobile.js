'use strict';
(()=>{
 const $=id=>document.getElementById(id),all=sel=>Array.from(document.querySelectorAll(sel));
 const show=(id,v)=>{$(id).hidden=!v},put=(id,msg)=>{$(id).textContent=String(msg||'')};
 const native=window.Timeplate,limit=32*1024*1024;
 const goodMeta=m=>m&&typeof m.sha256==='string'&&/^[a-f0-9]{64}$/.test(m.sha256)&&typeof m.name==='string'&&Number.isInteger(m.size)&&m.size>0&&m.size<=limit;
 const art=TransferArt.mount($('product')),stats={...FaceSources.simulated},thumbs=new Map();
 // The watch returns no installation receipt on this channel: the framework only
 // confirms that the whole file arrived. The last state is therefore presented
 // as a completed transfer, never as a verified installation.
 const titles={starting:'正在检查文件',connecting:'正在连接手表',handshake:'正在等待手表响应',transferring:'正在传输表盘',installing:'传输完成，正在收尾',unconfirmed:'传输成功',cancelled:'已停止等待',error:'未能完成传输'};
 const terminal=new Set(['error','cancelled','unconfirmed']);
 let mode='',state='review',current=null,renderer=null,buffer=null,reading=false,generation=0,items=[],step=0;
 const active=()=>state!=='review'&&!terminal.has(state);
 const desktopPreview=()=>!!current?.canInstall&&current.meta.source==='usb'&&current.meta.desktopActive===true;
 const livePreview=()=>desktopPreview()&&Date.now()<current.expires;
 const info=(title,msg)=>{put('infoTitle',title);put('infoBody',msg);if(!$('info').open)$('info').showModal()};
 const labelOf=m=>m.source==='usb'?'电脑':'本机';
 const size=n=>n<1048576?Math.ceil(n/1024)+' KB':(n/1048576).toFixed(2)+' MB';
 const clean=s=>String(s).replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,180);
 const simpleName=m=>clean(m.name).replace(/\.bin$/i,'').replace(/^com\.heytap\.wearable\.enginewf\.(?:CUSTOM_)?/i,'').replace(/^([0-9a-f]{8})[0-9a-f]{56}$/i,'$1')||'未命名表盘';
 const msg=e=>e?.message||String(e||'文件读取失败，请重新选择。');
 all('[data-ic]').forEach(i=>i.innerHTML=ico(i.dataset.ic,i.dataset.ic==='help'?13:16));
 $('about').onclick=()=>info('时盘 · OPPO Watch S2',native?
 '从电脑端发送表盘，核对手机预览后，回到电脑确认安装。手机会显示传输进度，传完显示“传输成功”。在手机上选择的 BIN 仅供预览。\n\n请保持 USB 连接，时盘在前台，手表亮屏且蓝牙在线。停止等待无法撤回已发出的文件。手表不回传安装结果，请在手表的表盘列表中查看。\n\n收件箱显示最近 60 份表盘，可点“管理”清理手机里的副本。原包封面是静态图片。运动等预览数据为示例值。'+
 (current?'\n\n当前表盘 SHA-256 前 12 位  '+current.meta.sha256.slice(0,12):''):
 '浏览器可在本地预览 BIN 文件。要安装表盘，请在电脑端用时盘 Studio 打开文件并连接手机。原包封面是静态图片，运动等预览数据为示例值。');
 $('ok').onclick=()=>$('info').close();
 function placeholder(){
   const g=art.canvas.getContext('2d');g.clearRect(0,0,468,468);
   const grad=g.createRadialGradient(234,217,0,234,234,235);
   grad.addColorStop(0,'#25221e');grad.addColorStop(1,'#0e1012');g.fillStyle=grad;g.fillRect(0,0,468,468);
   g.save();g.translate(234,234);
   for(let i=0;i<60;i++){g.fillStyle=i%5?'#45464a':'#969494';g.fillRect(-1.5,-218,3,i%5?8:16);g.rotate(Math.PI/30)}
   g.strokeStyle='#ff8758';g.lineWidth=9;g.lineCap='round';g.lineJoin='round';
   g.beginPath();g.moveTo(0,-85);g.lineTo(0,3);g.moveTo(-33,-30);g.lineTo(0,3);g.lineTo(33,-30);
   g.moveTo(-61,-5);g.lineTo(-61,29);g.quadraticCurveTo(-61,41,-49,41);g.lineTo(49,41);g.quadraticCurveTo(61,41,61,29);g.lineTo(61,-5);g.stroke();
   g.fillStyle='#d0c7bd';g.font='600 26px sans-serif';g.textAlign='center';g.fillText(reading?'正在读取':'等待导入',0,105);g.restore()
 }
 function list(){
   show('library',!!native&&state==='review');
   const row=$('recent');row.replaceChildren();show('empty',!items.length);
   show('manage',!!items.length&&typeof native?.remove==='function');
   $('manage').disabled=reading||checking;
   for(const m of items){
     const entry=thumbs.get(m.sha256),b=document.createElement('button'),col=document.createElement('div'),name=document.createElement('span'),sub=document.createElement('small');
     const icon=entry?.canvas||document.createElement('i');
     if(!entry)icon.innerHTML=ico('file',20);
     name.textContent=entry?.title||simpleName(m);
     const stamp=new Date(m.ts),when=Number.isFinite(stamp.getTime())?stamp.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}):size(m.size);
     sub.textContent=labelOf(m)+' · '+when;
     b.title=clean(m.name)+' · '+size(m.size);
     b.disabled=reading;b.setAttribute('aria-pressed',String(m.sha256===current?.meta?.sha256));
     col.append(name,sub);b.append(icon,col);
     b.onclick=()=>{if(!active()&&!reading)native.open(m.sha256)};
     row.append(b)
   }
   row.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'})
 }
 // The selection belongs to this exact inbox snapshot. A new preview or transfer
 // dismisses it, even if a re-sent file has the same digest as the old one.
 let pendingRemoval=null,checking=false,noticeTimer;
 function closeManager(){
   if($('confirmRemove').open)$('confirmRemove').close();
   if($('manager').open)$('manager').close();
   $('copies').replaceChildren();pendingRemoval=null;
   show('cleanNotice',false)
 }
 const selected=()=>all('#copies input:checked').map(el=>el.value);
 function selection(){
   const ids=new Set(selected()),bytes=items.reduce((n,m)=>n+(ids.has(m.sha256)?m.size:0),0);
   put('selection','已选 '+ids.size+' / '+items.length+' 份'+(ids.size?' · '+size(bytes):''));
   put('selectAll',ids.size===items.length?'取消全选':'全选本页');
   $('removeSelected').disabled=!ids.size
 }
 $('manage').onclick=()=>{
   if(!items.length||state!=='review'||reading||checking||pendingRemoval||typeof native?.remove!=='function')return;
   const rows=document.createDocumentFragment();
   for(const m of items){
     const label=document.createElement('label'),name=document.createElement('b'),desc=document.createElement('small');
     const col=document.createElement('span'),input=document.createElement('input'),entry=thumbs.get(m.sha256);
     const icon=document.createElement(entry?'canvas':'i');
     if(entry){
       icon.width=icon.height=96;icon.getContext('2d').drawImage(entry.canvas,0,0)
     }else icon.innerHTML=ico('file',20);
     const stamp=new Date(m.ts),when=Number.isFinite(stamp.getTime())?stamp.toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'';
     name.textContent=entry?.title||simpleName(m);
     desc.textContent=[m.sha256===current?.meta.sha256?'正在预览':labelOf(m),size(m.size),when].filter(Boolean).join(' · ');
     input.type='checkbox';input.value=m.sha256;
     col.append(name,desc);label.append(icon,col,input);rows.append(label)
   }
   $('copies').replaceChildren(rows);selection();$('manager').showModal();$('copies').scrollTop=0
 };
 $('closeManager').onclick=closeManager;
 $('manager').oncancel=e=>{e.preventDefault();closeManager()};
 $('copies').onchange=selection;
 $('selectAll').onclick=()=>{
   const check=selected().length!==items.length;
   all('#copies input').forEach(el=>el.checked=check);selection()
 };
 $('removeSelected').onclick=()=>{
   const ids=selected();
   if(!ids.length||pendingRemoval)return;
   const first=items.find(m=>m.sha256===ids[0]);
   const name=thumbs.get(first.sha256)?.title||simpleName(first);
   const activeCopy=ids.includes(current?.meta.sha256);
   put('removeTitle','删除 '+ids.length+' 份表盘副本？');
   put('removeBody',(ids.length===1?'「'+name+'」\n':'')+
     '仅删除时盘收件箱里的副本，原始 BIN 和手表上的表盘不受影响。'+
     (activeCopy?(livePreview()?'\n当前预览将关闭，若要推送请从电脑重新传入。':'\n当前预览将关闭。'):''));
   $('keep').disabled=$('remove').disabled=false;put('remove','确认删除');
   $('confirmRemove').showModal()
 };
 $('keep').onclick=()=>$('confirmRemove').close();
 $('confirmRemove').oncancel=e=>{if(pendingRemoval)e.preventDefault()};
 $('remove').onclick=()=>{
   if(!$('confirmRemove').open||pendingRemoval||reading||checking||state!=='review')return;
   pendingRemoval=selected();$('keep').disabled=$('remove').disabled=true;put('remove','正在删除…');
   try{native.remove(JSON.stringify(pendingRemoval))}
   catch{removed({message:'无法清理收件箱，请刷新后重试。'})}
 };
 function removed(result){
   if(!pendingRemoval)return;
   const gone=new Set(pendingRemoval.filter(id=>Array.isArray(result?.removed)&&result.removed.includes(id)));
   const message=result?.message||(gone.size!==pendingRemoval.length?'部分表盘未能删除，请刷新收件箱后重试。':'');
   closeManager();gone.forEach(id=>thumbs.delete(id));
   const clear=result?.clearPreview||gone.has(current?.meta.sha256);
   if(clear)reset();
   inbox(Array.isArray(result?.items)?result.items:items.filter(m=>!gone.has(m.sha256)));
   if(clear)review();
   if(message){info(gone.size?'部分表盘未删除':'未能清理收件箱',message);return}
   put('cleanNotice','已删除 '+gone.size+' 份手机副本');show('cleanNotice',true);
   clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>show('cleanNotice',false),2200)
 }
 function draw(){if(current?.source[mode])renderer.paint(current.source[mode],new Date(),stats)}
 function chooseMode(id){
   if(!current?.source[id]||active()||reading)return;
   mode=id;all('[data-mode]').forEach(b=>{
     b.hidden=!current.source[b.dataset.mode];b.setAttribute('aria-pressed',String(mode===b.dataset.mode))
   });
   const fields=current.source[id].fields;
   put('hint',id==='cover'?'原包静态封面，不反映后续编辑':fields.some(f=>!['time','date'].includes(f))?'时间随手机更新，运动与电量为示例值':'');
   draw()
 }
 all('[data-mode]').forEach(b=>b.onclick=()=>chooseMode(b.dataset.mode));
 function review(){
   if(active())return;
   state='review';step=0;$('phone').dataset.state=state;art.update(0,'review');
   for(const id of ['meter','track','active','end'])show(id,false);
   show('ready',true);show('display',!!current);
   $('load').disabled=$('refresh').disabled=reading;
   show('bridge',livePreview());
   put('bridgeLabel','请在电脑端确认安装');
   $('load').classList.toggle('main',!current);
   put('title',current?.source.title||(reading?'正在读取':'导入表盘'));
   $('title').title=current?clean(current.meta.name):'';
   put('subtitle',current?(native?labelOf(current.meta)+'  ·  ':'')+current.source.size+'  ·  BIN':native?'从电脑接收，或选择手机里的 BIN 文件':'选择本地 BIN 文件，预览表盘');
   put('note',!native?'浏览器仅供预览，安装请使用电脑端时盘 Studio':reading?'正在核对表盘文件':!current?'本机文件仅供预览，安装由电脑端发起':!current.canInstall?'文件缺少可核对的包标识，仅可预览':livePreview()?'保持 USB 连接，切换表盘后需从电脑重新发送':'仅供预览，如需推送请从电脑端发送');
   if(current)chooseMode(mode);else {put('hint','');placeholder()}
   list();
   // Acknowledge only the selected, decoded USB preview. This page has
   // no callable entry point for starting a watch transfer.
   if(livePreview())native.previewReady(current.meta.sha256)
 }
 function reset(){
   closeManager();checking=false;
   generation++;renderer?.dispose();current?.source.dispose();renderer=current=buffer=null;mode='';reading=false
 }
 function error(message){
   if(active()){info('传输提示',message);return}
   if(native)native.previewInvalid();
   reset();review();info('无法载入表盘',String(message||'请重新选择表盘文件。').slice(0,350))
 }
 function start(){reset();reading=true;review();return generation}
 async function load(bytes,meta,id,expires=0){
   let source;
   try{
     if(id!==generation)return;
     if(native&&globalThis.crypto?.subtle){
       const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
       if(id!==generation)return;
       if(Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('')!==meta.sha256)throw Error('数据校验不一致，请重新发送文件。')
     }
     const doc=BinView.prepare(bytes,meta.name);
     if(doc.info.issues.length)throw Error(doc.info.issues[0]);
     source=FaceSources.fromBin(doc);
     const first=source.lit?'lit':source.dim?'dim':source.cover?'cover':null;
     if(!first)throw Error('此包没有可识别的表盘布局或封面。请在电脑端检查。');
     const cv=Faces.canvas();await source[first].draw(cv,new Date(),stats);
     if(id!==generation){source.dispose();return}
     if(native){
       const small=Faces.canvas(96,96);small.getContext('2d').drawImage(cv,0,0,96,96);
       thumbs.set(meta.sha256,{canvas:small,title:source.title});
       if(thumbs.size>40)thumbs.delete(thumbs.keys().next().value)
     }
     reading=false;mode=first;current={meta,source,expires,canInstall:!!native&&doc.info.oronReady===true&&goodMeta(meta)};
     renderer=FaceSources.renderer(art.canvas,()=>{if(id===generation&&!active())error('表盘素材无法解码，请检查原包。')});
     art.canvas.getContext('2d').drawImage(cv,0,0);review()
   }catch(e){source?.dispose();if(id===generation)error(msg(e))}
 }
 function inbox(data){
   if(!native||!Array.isArray(data))return;
   closeManager();
   const seen=new Set();items=data.filter(m=>{
     if(!goodMeta(m)||seen.has(m.sha256))return false;
     seen.add(m.sha256);return true
   }).slice(0,60);
   if(!active())list()
 }
 function begin(meta){
   if(!native||active())return;
   if(!goodMeta(meta)){error('文件信息不完整，或超过 32 MB。');return}
   const id=start(),expires=Date.now()+(meta.desktopExpiresIn??600000);
   try{buffer={id,meta:{...meta},expires,bytes:new Uint8Array(meta.size),pos:0}}catch{error('可用内存不足，请重试。')}
 }
 function chunk(s){
   if(!buffer)return;
   try{
     if(typeof s!=='string'||s.length>4*Math.ceil((buffer.bytes.length-buffer.pos)/3))throw Error();
     const value=atob(s);if(!value.length||buffer.pos+value.length>buffer.bytes.length)throw Error();
     for(let i=0;i<value.length;i++)buffer.bytes[buffer.pos++]=value.charCodeAt(i)
   }catch{error('表盘数据损坏，请重新导入。')}
 }
 function end(){
   if(!buffer)return;
   const {bytes,pos,meta,id,expires}=buffer;buffer=null;
   if(bytes.length!==pos){error('表盘未传完整，请重新导入。');return}
   void load(bytes,meta,id,expires)
 }
 function preflight(data){
   if(!desktopPreview()||data?.sha256!==current.meta.sha256||state!=='review')return;
   closeManager();$('manage').disabled=checking=data.state==='checking';
   if(data.state==='error'){
     status({...data,state:'starting'});
     status(data,true)
   }else if(data.state==='checking'||data.state==='checked'){
     put('bridgeLabel',data.state==='checking'?'正在检查应用授权':'授权通过，请在电脑端确认安装')
   }
 }
 function status(data,precheck=false){
   if(!desktopPreview()||data?.sha256!==current.meta.sha256||!Object.hasOwn(titles,data.state))return;
   if(terminal.has(state)||(state==='review'&&data.state!=='starting'))return;
   const id=state=data.state,final=terminal.has(id),sent=id==='unconfirmed',fail=final&&!sent;
   const message=String(data.message||'').slice(0,320);
   const denied=id==='error'&&/\b1004\b|AUTHCODE_EXPECTED/.test(message);
   // Preflight failures are retryable. Only a real transfer consumes the ticket.
   if(final&&!precheck)current.meta.desktopActive=false;
   if(id==='starting'){
     closeManager();checking=false;
     if($('info').open)$('info').close();
     step=0;$('cancel').disabled=false;put('cancel','停止等待')
   }
   const p=Number.isFinite(data.progress)?Math.max(0,Math.min(100,Math.round(data.progress))):0;
   // A finished transfer completes the track and shows the green completed state.
   if(!fail)step=sent?3:id==='installing'?2:id==='transferring'?1:0;
   $('phone').dataset.state=sent?'done':id;
   art.update(sent?1:p/100,fail?'paused':sent?'done':step===2?'install':'transfer');
   for(const k of ['display','library','ready','bridge'])show(k,false);
   show('meter',true);show('track',true);show('active',!final&&step!==2);show('end',final);show('progress',!fail);
   const shown=sent?100:p;
   put('hint','');put('progress',shown+'%');$('progress').setAttribute('aria-valuenow',String(shown));
   put('status',denied?'时盘缺少应用授权':titles[id]);
   put('detail',denied?'配件框架需要时盘的应用授权码（1004）\n表盘已保留在手机，尚未发送到手表。':
     sent?'表盘已完整发送到手表。\n请长按手表表盘，在列表中查看并选用。':message);
   put('note',sent?'手表不回传安装结果，以手表上的表盘列表为准':denied?'重新发送文件无法解决授权问题':fail?'请先查看手表列表，再回到电脑端操作':id==='transferring'?'停止等待无法撤回已发出的文件':'请保持 USB 连接，手表靠近手机');
   put('finish',sent?'完成':'返回预览');
   all('#track li').forEach((li,i)=>{
     li.className=i<step?'pass':i===step?'current':'';
     li.firstElementChild.innerHTML=i<step?ico('check',16):'0'+(i+1)
   })
 }
 $('refresh').onclick=()=>{if(native&&!active()&&!reading)native.refresh()};
 $('finish').onclick=()=>{if(terminal.has(state))review()};
 $('cancel').onclick=()=>{if(active()&&native){$('cancel').disabled=true;put('cancel','正在停止等待…');native.cancel()}};
 $('load').onclick=()=>{if(!reading&&!active()){if(native)native.choose();else $('file').click()}};
 async function local(file){
   if(native||reading||active()||!file)return;
   const id=start();
   try{
     if(!file.size||file.size>limit||!/\.bin$/i.test(file.name))throw Error('请选择 32 MB 以内的 .bin 表盘。');
     await load(new Uint8Array(await file.arrayBuffer()),{name:file.name,size:file.size},id)
   }catch(e){if(id===generation)error(msg(e))}
 }
 $('file').onchange=e=>{const f=e.target.files[0];e.target.value='';local(f)};
 document.ondragover=e=>e.preventDefault();
 document.ondrop=e=>{e.preventDefault();if(!$('info').open)local(e.dataTransfer.files[0])};
 setInterval(()=>{
   if(!document.hidden&&mode&&mode!=='cover'&&(state==='review'||active()))draw();
   // Expiry affects the preview hint only. An accepted transfer can outlive it.
   if(state==='review'&&!checking&&!$('bridge').hidden&&!livePreview()){
     show('bridge',false);put('note','预览任务已过期，如需推送请从电脑重新发送')
   }
 },1000);
 window.TimeplateUI=Object.freeze({inbox,begin,chunk,end,error,status,preflight,removed});
 review();if(native)native.ready()
})();

'use strict';
const StudioDialogs=(()=>{
 const W=StudioWorkspace,{$,s,M,D,F,P,root}=W,{btn,esc,icon,hint}=P,{toast}=FaceIO;
 const dialog=$('modal'),body=$('modal-body'),nativeClose=window.TimeplateCloseState;
 const safe=v=>v.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').replace(/\s+$/g,'')||'未命名';
 const busy=v=>{s.busy=v;$('modal-close').disabled=v;dialog.oncancel=e=>{if(v)e.preventDefault()}};
 function close(){if(!s.busy)dialog.close()}
 let dialogRevision=0;
 function show(title,html,large=false){
   dialogRevision++;
   dialog.classList.remove('st-proof','st-library','st-versions');
   $('modal-title').textContent=title;
   dialog.classList.toggle('st-large',large);body.innerHTML=html;
   if(!dialog.open)dialog.showModal();body.scrollTop=0
 }
 function error(e){
   const msg=typeof e==='string'?e:e?.message||'操作未完成';
   if(dialog.open){
     let el=body.querySelector('.st-fail');
     if(!el){el=document.createElement('div');el.className='st-fail';el.role='alert';body.append(el)}
     el.textContent=msg;el.scrollIntoView({block:'nearest'})
   }else toast(msg)
 }
 const actions=(text,cmd)=>'<div class="st-modal-actions">'+btn('close','取消',null,'st-secondary')+btn(cmd,text,null,'st-primary')+'</div>';
 const input=name=>'<label class="st-form"><span>表盘名称</span><input id="st-name" value="'+esc(name)+'" maxlength="18" placeholder="给表盘起个名字" autocomplete="off"></label>';
 function newDoc(){
   show('新建表盘',input('未命名表盘')+
     '<div class="st-new-grid">'+[['blank','空白画布','不放置任何图层'],['analog','机械表盘','刻度和三针'],['digital','电子表盘','数字时间'],['hybrid','混合表盘','数字与指针']].map(([k,n,sub])=>
      '<button class="st-new-card" data-cmd="kind" data-id="'+k+'" aria-pressed="'+(k==='blank')+'"><canvas width="168" height="168"></canvas><strong>'+n+'</strong><small>'+sub+'</small></button>').join('')+'</div>'+
     hint('选择起点后仍可自由添加任意类型的组件。新作品会分配独立的表盘 ID。')+actions('创建项目','create'),true);
   for(const el of body.querySelectorAll('.st-new-card')){
     D.render(M.make(el.dataset.id),new Map(),el.querySelector('canvas'),M.date(),M.sim())
   }
   $('name').select();
 }
 function rename(){
   show('名称与表盘 ID',input(s.doc.name)+'<code>CUSTOM_'+s.doc.suffix+'</code>'+hint('改名保留表盘 ID。若想在手表上同时保留两版，请创建独立副本。')+btn('fork','创建独立副本','copy','st-secondary')+actions('保存名称','rename-ok'));$('name').select()
 }
 function askCopy(){
   show('创建独立副本',input(s.doc.name.slice(0,15)+' 副本')+hint('新副本保留全部图层和素材，并分配新的工程及表盘 ID。原作品不受影响。')+actions('创建副本','copy-ok'));
   $('name').select();
 }
 function getName(){
   const value=$('name').value.trim();
   if(!value||value.length>18){$('name').focus();throw Error('请输入 1 至 18 个字符的名称')}
   return value
 }
 async function cloneDoc(design,assets,name){
   const d=W.clone(design);d.uid=M.uuid();d.suffix=Packager.suffix();d.name=name;
   await W.activate(d,new Map(assets));close();toast('已创建副本 · CUSTOM_'+d.suffix)
 }
 const library=StudioProjects({show,dialog,busy,close,safe});
 function preview(c=D.render(s.doc,s.assets,Faces.canvas(),s.when,W.sim(),s.dim)){
   const out=Faces.canvas(),ctx=out.getContext('2d');
   ctx.beginPath();ctx.arc(234,234,234,0,2*Math.PI);ctx.clip();ctx.drawImage(c,0,0,468,468);return out
 }
 function tryOn(compare=false){
   TryOn.open(StudioPack.source(s.doc,s.assets),{bands:ClassicEditor.bands,band:2,when:s.when,speed:s.speed,stats:s.mock,dim:s.dim,compare})
 }
 async function saveProject(){
   if(s.busy)return;
   const d=W.clone(s.doc),media=new Map(s.assets);
   const bytes=F.encode(d,media);
   busy(true);
   try{
     const ok=await FaceIO.save(safe(d.name)+'.s2face','application/octet-stream',bytes);
     if(ok){
       try{await W.persist();toast('已保存工程文件和本机副本')}
       catch(_){toast('工程文件已保存，项目库写入失败')}
     }
   }finally{busy(false)}
 }
 function format(cmd,icoName,name,explain,off=false){
   return '<button data-cmd="'+cmd+'" class="st-block"'+(off?' disabled':'')+'>'+ico(icoName,21)+'<span><b>'+name+'</b><small>'+explain+'</small></span>'+ico('right',16)+'</button>'
 }
 function exportMenu(){
   const errors=StudioPack.preflight(s.doc);
   const budgets=[false,true].map(dim=>{const b=StudioPack.estimate(s.doc,dim);return (dim?'息屏 ':'亮屏 ')+b.frames+' 帧'}).join('　');
   const n=s.doc.variants.length,current=s.doc.variants[s.doc.current],count=s.doc.bundle?n:1;
   const options=n<2?'':'<div class="st-export-colors"><label class="st-check"><input id="st-export-bundle" type="checkbox" '+(s.doc.bundle?'checked':'')+'>合并 '+n+' 套配色到同一个 BIN</label>'+
     '<div class="st-export-previews">'+s.doc.variants.map((v,i)=>'<button data-cmd="export-choose" data-id="'+i+'" aria-pressed="'+(i===s.doc.current)+'" title="设为默认配色"><canvas width="140" height="140"></canvas><span>'+esc(v.name)+'</span></button>').join('')+'</div>'+
     hint((count>1?'点选默认配色。手表可尝试长按表盘进入个性化设置。':'仅导出「'+current.name+'」，工程保留其他配色。'))+'</div>';
   const sweep=s.doc.layers.some(o=>o.lit&&D.smooth(o));
   show('导出表盘','<div class="st-file-line"><img alt="" src="'+preview().toDataURL()+'"><div><h3>'+esc(s.doc.name)+'</h3><code>CUSTOM_'+s.doc.suffix+'</code><span class="st-note">'+(count>1?'合并前估算　':'预计图集　')+budgets+'</span></div></div>'+options+
    (errors.length?'<div class="st-warn">'+errors.map(esc).join('<br>')+'</div>':'')+
    format('export-bin','box','S2 表盘包 · BIN',(sweep?'亮屏扫秒 · ':'')+(count>1?count+' 套配色 · ':'')+'包含亮屏、息屏和手表运行脚本',!!errors.length)+
    format('export-png','image','预览图 · PNG',(s.dim?'息屏':'亮屏')+'，468 × 468 像素，圆形透明底')+
    format('save','save','可编辑工程 · S2FACE','保留图层、配色、数据绑定、图片和导入字体')+
    hint('BIN 保留当前 ID。要在手表上同时保留新旧版，请先创建独立副本。'+
      (count>1||sweep?'手机预览使用默认配色和整秒画面。':'')+
      (s.doc.layers.some(o=>o.type==='cycle'&&!StudioCycles.selector(o))?'旧版手机可预览星期和逐月换图，其他图片组只显示第一张。可在电脑上模拟换图。':'')+
      (s.doc.layers.some(o=>o.source)?'手机预览仅模拟电量和步数数字，其他读数请在手表核对。':''))+
    hint('时盘限非商业使用。分享工程或表盘前，请确认字体、图片等素材允许嵌入和分发。')
   );
   for(const b of body.querySelectorAll('[data-cmd=export-choose]'))D.render(B.resolve(s.doc,+b.dataset.id),s.assets,b.querySelector('canvas'),s.when,W.sim(),false);
   if($('export-bundle'))$('export-bundle').onchange=e=>{W.mutate(()=>{s.doc.bundle=e.target.checked});exportMenu()};
 }
 const openBin=async(bytes,name)=>{
   root.inert=true;ClassicEditor.openBin();
   if(bytes)await BinView.load(bytes,name);
 };
 function send(bytes){
   const errors=StudioPack.preflight(s.doc);
   if(errors.length){exportMenu();return}
   close();const d=W.clone(s.doc),media=new Map(s.assets);
   UsbClient.open({title:d.name,thumbnail:$('face'),secondary:exportMenu,build:async onprogress=>bytes||(await StudioPack.build(d,media,onprogress)).bytes})
 }
 let packed=null;
 async function exportBin(){
   show('生成 S2 表盘包','<p id="st-packing">正在生成亮屏与息屏图集…</p><progress id="st-progress" max="100" value="0"></progress>');
   busy(true);
   try{
     const out=await StudioPack.build(W.clone(s.doc),new Map(s.assets),percent=>{
       $('progress').value=percent;
       $('packing').textContent=percent>=90?'正在校验表盘名称和 ID…':'正在生成'+(percent>=45?'息屏':'亮屏')+'图集 · '+percent+'%'
     });
     if(!await FaceIO.save(out.file,'application/octet-stream',out.bytes)){exportMenu();return}
     packed=out;
     show('BIN 校验通过','<h3>'+esc(out.report.title)+' · '+(out.bytes.length/1048576).toFixed(2)+' MB</h3><code>'+esc(out.file)+'</code>'+
       hint((s.doc.bundle&&s.doc.variants.length>1?'已写入 '+s.doc.variants.length+' 套配色。':'')+
         (s.doc.layers.some(a=>a.lit&&D.smooth(a))?'亮屏扫秒已写入。':'')+'手机预览显示默认配色，手表效果需实机核对。')+
       format('review','box','用解析器检查','回读实际导出的图层与表盘 ID')+
       format('send-packed','watch','传输与安装','先传到手机预览，仍需在电脑确认推送')+btn('close','完成',null,'st-primary'))
   }catch(e){exportMenu();error(e)}
   finally{busy(false)}
 }

 async function fromOld(design,img){
   if(design.mode==='data'){
     ClassicEditor.show();return;
   }
   const x=M.template(design.original,design),assets=new Map();
   if(design.photoOn&&img){
     const canvas=Art.ground(design,img),a={id:M.uuid(),name:'原工程底图'};
     assets.set(a.id,{canvas,png:Packager.png(canvas)});
     x.assets.push(a);x.layers.unshift(M.layer('image',{name:'原工程底图',asset:a.id,w:468,h:468}));
   }
   const normalized=M.clean(x);
   await W.activate(normalized,assets);ClassicEditor.hide();StudioCanvas.layout();
   toast('已按原名称和表盘 ID 创建图层工程。请检查字形与位置。')
 }
 let original=null;
 async function read(file){
   if(!file)return;
   M.check(file.size<=32*1024*1024,'请选择 32 MB 以内的工程或表盘');
   if(StudioFonts.match(file))return StudioFonts.importFiles([file],W.selected().find(a=>'family' in a&&!a.locked)?.id);
   if(/\.bin$/i.test(file.name))return openBin(new Uint8Array(await file.arrayBuffer()),file.name);
   if(!/\.(s2face|wface)$/i.test(file.name))return W.images([file]);
   const result=await F.decode(new Uint8Array(await file.arrayBuffer()));
   if(result.legacy){
     original={file,...result};
     const settings=ClassicEditor.sanitize(result.data);
     show('打开旧版工程','<h3>'+esc(settings.name)+'</h3>'+
       format('old-convert','layers','创建图层工程','保留表盘 ID，转换后需核对字体、底纹和位置。多数据模板采用可编辑的新布局。')+
       format('old-classic','clock','按原样打开','在经典模式中继续修改旧版工程。'));
     return;
   }
   // Existing disk projects get a separate library draft; their on-watch ID stays stable.
   result.design.uid=M.uuid();
   await W.activate(result.design,result.assets);toast('已打开工程，保留原表盘 ID')
 }
 function help(){
   const lines=[['项目库 / 版本历史','Ctrl+L / Ctrl+Shift+S'],['新建 / 打开 / 保存','Ctrl+N / O / S'],['导出表盘','Ctrl+E'],['多选、连续选取','Shift 或 Ctrl + 单击'],['微调 1 / 10 像素','方向键 / Shift + 方向键'],['组合 / 解组','Ctrl+G'],['复制 / 删除','Ctrl+D / Delete'],['图层排序','拖动名称或按 ] / ['],['取消拖动','Esc'],['撤销 / 重做','Ctrl+Z / Ctrl+Y'],['参考线 / 吸附','G / S'],['平移画布','按住右键或中键拖动'],['缩放 / 适应窗口','滚轮 / 0'],['播放 / 专注 / 上手预览','空格 / F / P']];
   show('编辑器快捷键',lines.map(([l,k])=>'<div class="st-help-row"><span>'+l+'</span><kbd>'+k+'</kbd></div>').join('')+hint('画布使用 468 × 468 设计坐标，X、Y 为图层中心或旋转轴。缩放手柄以中心为基准，按住 Shift 等比缩放。分组内双击单独选择。')+
     hint('个人兴趣项目，限非商业使用。仅在一加 15 与 OPPO Watch S2 组合上实测。未经授权使用第三方素材引发的责任由使用者依法承担。')+
     '<details class="st-note"><summary>软件许可与第三方声明</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(window.NOTICES)+'</pre></details>'+
     btn('close','完成',null,'st-primary'));
 }
 const B=StudioPalette;
 function newVariant(){
   M.check(s.doc.variants.length<B.max,'每个表盘最多 5 套配色');
   const items=[['复制当前'],...B.presets];
   show('添加配色',hint('复制当前配色逐层修改，或选择一块预设色板。图层位置、文字内容和数据绑定同步更新。')+
     '<div class="st-looks">'+items.map(([label],i)=>'<button data-cmd="add-variant" data-id="'+(i-1)+'"><canvas width="200" height="200"></canvas><strong>'+esc(label)+'</strong></button>').join('')+'</div>',true);
   for(const el of body.querySelectorAll('[data-cmd="add-variant"]')){
     const d=W.clone(s.doc);B.add(d,+el.dataset.id);
     D.render(d,s.assets,el.querySelector('canvas'),M.date(),M.sim())
   }
 }
 function editVariant(){
   const d=s.doc,v=d.variants[d.current];
   show('编辑配色','<label class="st-form"><span>配色名称</span><input id="st-variant-name" value="'+esc(v.name)+'" maxlength="16"></label>'+
    '<label class="st-check"><input type="checkbox" id="st-auto-marker" '+(v.marker?'':'checked')+'>标记色跟随底色</label>'+
    '<label class="st-form"><span>手表标记色</span><input type="color" id="st-marker" value="'+(v.marker||d.surface)+'"></label>'+
    hint('标记色用于手表个性化菜单。配色名称只在工程中显示。')+actions('保存配色','save-variant'));
   const toggle=()=>$('marker').disabled=$('auto-marker').checked;
   $('auto-marker').onchange=toggle;toggle();$('variant-name').select()
 }
 async function fonts(refresh=false){
   show('系统字体',hint('正在读取本机可用的字体…'),true);
   const revision=dialogRevision,layer=W.selected().find(o=>'family' in o&&!o.locked);
   try{
     const list=await StudioFonts.system(refresh);
     if(!dialog.open||revision!==dialogRevision)return;
     show('系统字体','<div class="st-inline st-lookup"><input type="search" placeholder="搜索字体名称" aria-label="搜索系统字体" id="st-font-query">'+btn('refresh-fonts','刷新','reset','st-secondary')+'</div>'+
       '<div class="st-note" id="st-font-result"></div><div id="st-font-list"></div>'+
       hint((layer?'应用到所选文字图层。':'选择一款字体新建文字图层。')+'工程只记录名称。分享前请确认字体许可涵盖表盘用途。'),true);
     const preview=(layer?.content||'时盘').slice(0,9)+'  10:09  Aa';
     const box=$('font-list'),q=$('font-query');let matches=[],end=0;
     function append(){
       const stop=Math.min(matches.length,end+40);
       for(;end<stop;end++){
         const name=matches[end],b=document.createElement('button');
         b.setAttribute('aria-pressed',layer?.systemFont===name);b.title=name;
         b.innerHTML='<span>'+esc(name)+'</span><strong>'+esc(preview)+'</strong>';
         b.lastElementChild.style.fontFamily=JSON.stringify(name)+',sans-serif';
         b.onclick=()=>{close();W.applyFont('',name)};box.append(b)
       }
     }
     function search(){
       const term=q.value.trim().toLowerCase();
       matches=list.filter(name=>name.toLowerCase().includes(term));
       box.replaceChildren();box.scrollTop=0;end=0;append();
       $('font-result').textContent=matches.length?'找到 '+matches.length+' 款字体':'没有匹配的字体'
     }
     box.onscroll=()=>{if(box.scrollTop+box.clientHeight>=box.scrollHeight-96)append()};
     q.oninput=search;search();q.focus();
   }catch(_){
     if(dialog.open&&revision===dialogRevision)show('系统字体',hint('无法读取系统字体列表。请在时盘桌面版中使用，或选择 TTF、OTF、WOFF、WOFF2 文件导入。')+
       btn('refresh-fonts','重新读取','reset','st-secondary')+btn('close','关闭',null,'st-primary'))
   }
 }
 async function command(cmd,id){
   if(s.busy)return;
   if(library.handles(cmd))return library.command(cmd,id);
   switch(cmd){
    case 'close':return close();
    case 'export-choose':if(+id!==s.doc.current){W.mutate(()=>B.choose(s.doc,+id));exportMenu()}return;
    case 'font-system':case 'refresh-fonts':return fonts(cmd==='refresh-fonts');
    case 'new-variant':return newVariant();
    case 'compare-colors':{
      const sheet=B.proof(s.doc,s.assets,s.when,W.sim());sheet.id='st-proof-sheet';
      show('配色对照','<div class="st-modal-actions">'+btn('close','关闭',null,'st-secondary')+btn('save-proof','导出对比图','export','st-primary')+'</div>',true);
      dialog.classList.add('st-proof');body.prepend(sheet);return
    }
    case 'save-proof':{
      busy(true);
      try{
        if(await FaceIO.save(safe(s.doc.name)+'-配色对照.png','image/png',Packager.png($('proof-sheet'))))toast('已保存配色对照图')
      }finally{busy(false)}return
    }
    case 'add-variant':W.mutate(()=>B.add(s.doc,+id));close();return;
    case 'edit-variant':return editVariant();
    case 'save-variant':{
      const value=$('variant-name').value.trim(),marker=$('auto-marker').checked?'':$('marker').value;
      M.check(value&&value.length<=16,'请输入 1 至 16 个字符的配色名称');
      M.check(!s.doc.variants.some((v,i)=>i!==s.doc.current&&v.name===value),'配色名称重复，请换一个');
      W.mutate(()=>Object.assign(s.doc.variants[s.doc.current],{name:value,marker}));close();return
    }
    case 'remove-variant':{
      const v=s.doc.variants[s.doc.current];
      show('删除配色',hint('仅删除「'+v.name+'」。其他配色和全部图层保留，可用 Ctrl+Z 撤销。')+actions('删除配色','delete-variant'));return
    }
    case 'delete-variant':W.mutate(()=>B.remove(s.doc));close();return;
    case 'new':return newDoc();
    case 'open':close();$('file').click();return;
    case 'save':close();return saveProject();
    case 'rename':return rename();
    case 'fork':return askCopy();
    case 'copy-ok':{
      const name=getName();if(s.dirty)await W.persist();
      else if($('status').textContent==='示例工程')await W.persist();
      return cloneDoc(s.doc,s.assets,name)
    }
    case 'rename-ok':{const name=getName();if(s.doc.name!==name)W.mutate(()=>s.doc.name=name);close();return}
    case 'kind':body.querySelectorAll('[data-cmd="kind"]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.id===id));return;
    case 'create':{const kind=body.querySelector('[data-cmd=kind][aria-pressed=true]').dataset.id;await W.activate(M.make(kind,getName()));close();return}
    case 'export':return exportMenu();
    case 'export-bin':return exportBin();
    case 'export-png':{
      const bytes=Packager.png(preview());
      close();return FaceIO.save(safe(s.doc.name)+(s.dim?'-息屏':'-亮屏')+'.png','image/png',bytes)
    }
    case 'send':return send();
    case 'send-packed':return send(packed.bytes);
    case 'review':{const out=packed;close();return openBin(out.bytes,out.file)}
    case 'bin':return openBin();
    case 'old-classic':close();ClassicEditor.show();await ClassicEditor.loadFile(original.file);original=null;return;
    case 'old-convert':{
      const input=original,design=ClassicEditor.sanitize(input.data);
      const img=input.image?await ClassicEditor.picture(new Blob([input.image],{type:'image/png'})):null;
      if(design.photoOn&&!img)throw Error('原工程的图片不存在');
      if(input.data.studio!==1&&img)design.photoOn=true;
      if(design.mode==='data')await W.activate(M.template(design.original,design));
      else await fromOld(design,img);
      original=null;close();return
    }
    case 'try':return tryOn();
    case 'compare':return tryOn(true);
    case 'help':return help();
    case 'classic':s.playing=false;W.status();ClassicEditor.show();return
   }
 }
 function init(){
   $('modal-close').onclick=close;
   dialog.addEventListener('close',()=>{if(!dialog.open){body.replaceChildren();packed=null;original=null}});
   dialog.onkeydown=e=>{
     if(e.isComposing||e.key!=='Enter')return;
     if(['st-name','st-version-name','st-lib-name','st-lib-folder','st-lib-note'].includes(e.target.id)){
       e.preventDefault();body.querySelector('.st-primary')?.click()
     }else if(e.target.id==='st-query'&&body.querySelectorAll('[data-cmd="recent"]').length===1){
       e.preventDefault();body.querySelector('[data-cmd="recent"]').click()
     }
   };
   body.onclick=e=>{const b=e.target.closest('[data-cmd]');if(b)command(b.dataset.cmd,b.dataset.id).catch(error)};
   $('file').onchange=e=>{const f=e.target.files[0];e.target.value='';read(f).catch(error)};
   const originalClose=window.closeBinView;
   window.closeBinView=()=>{originalClose();root.inert=false;if(!root.hidden)W.paint()};
   $('return').onclick=()=>{ClassicEditor.hide();StudioCanvas.layout();W.refresh()};
   $('convert').onclick=async()=>{
     const current=ClassicEditor.getDesign();
     try{
       if(current.settings.mode==='data'){
         await W.activate(M.template(current.settings.original,current.settings));
         ClassicEditor.hide();StudioCanvas.layout();toast('已创建可编辑的多数据布局')
       }else await fromOld(current.settings,current.photo)
     }catch(e){error(e)}
   };
   window.TimeplateCloseState=()=>{
     const status=nativeClose?.()||'clean';
     if(s.busy||W.pending()||status==='busy'||UsbClient.isOpen()&&['building','watch','sending','preflight'].includes(document.getElementById('phoneTransfer').dataset.stage))return 'busy';
     return s.dirty||s.drag?.moved||status==='dirty'?'dirty':'clean';
   }
 }
 return {init,command,error,read,tryOn,exportMenu,send};
})();

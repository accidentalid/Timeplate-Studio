'use strict';
// Project organisation is local. Only the actual design and its assets go in
// .s2face. All lookup keys are library uids, never the possibly shared face ID.
function StudioProjects({show,dialog,busy,close,safe}){
 const W=StudioWorkspace,{s,M,F,P,$}=W,H=StudioHistory,{esc,btn,icon,hint,opts}=P;
 const tag=id=>'data-id="'+esc(id)+'"';
 const button=(cmd,label,key,id,cls='')=>btn(cmd,label,key,cls,tag(id));
 const tool=(cmd,label,key,id)=>icon(cmd,label,key,tag(id));
 const fresh=()=>({view:'all',query:'',folder:'',multi:false,chosen:new Set(),offset:0});
 let ui=fresh(),all=[],archived=[],duplicates=new Map(),order='time',layout='grid',historyId='',checkpoint='',total=[],message='';
 const locale=new Intl.Collator('zh-CN',{numeric:true,sensitivity:'base'});
 const now=()=>Date.now();
 const fmt=n=>String(n).padStart(2,'0');
 function date(t,full=false){
   if(!Number.isFinite(t)||t<0)return '时间未知';
   const d=new Date(t),today=new Date(),midnight=+new Date(today.getFullYear(),today.getMonth(),today.getDate());
   const day=full||d.getFullYear()!==today.getFullYear()?d.getFullYear()+'/'+fmt(d.getMonth()+1)+'/'+fmt(d.getDate()):
     t>=midnight?'今天':t>=midnight-86400000?'昨天':fmt(d.getMonth()+1)+'/'+fmt(d.getDate());
   return day+' '+fmt(d.getHours())+':'+fmt(d.getMinutes())+(full?':'+fmt(d.getSeconds()):'')
 }
 const size=n=>n>1048576?(n/1048576).toFixed(1)+' MB':n?Math.max(1,Math.round(n/1024))+' KB':'';
 const active=id=>id===s.doc.uid;
 const find=id=>{const item=all.find(o=>o.uid===id);M.check(item,'找不到这个项目，请重新打开项目库');return item};
 const folderList=()=>[...new Set(all.map(o=>o.folder).filter(Boolean))].sort(locale.compare);
 const short=s=>s.replace(/[\u0000-\u001f]/g,'').slice(0,20).trim();
 const sanitize=item=>({...item,...H.labels(item)});
 async function refresh(){
   const collections=await Promise.all([F.list(),F.list(true)]);
   all=collections[0].map(sanitize);archived=collections[1].map(sanitize);
   duplicates=new Map();
   for(const {suffix} of all)duplicates.set(suffix,(duplicates.get(suffix)||0)+1);
   if(ui.view==='folder'&&!all.some(o=>o.folder===ui.folder))ui.view='all'
 }
 const matchView=(o,v)=>v==='favorites'?o.favorite:v==='week'?o.updated>=now()-7*86400000:v==='conflicts'?duplicates.get(o.suffix)>1:
   v==='folder'?o.folder===ui.folder:v==='unfiled'?!o.folder:true;
 function matches(){
   const words=ui.query.toLocaleLowerCase().trim().split(/\s+/);
   const a=(ui.view==='archive'?archived:all).filter(o=>matchView(o,ui.view)&&
     words.every(q=>(o.name+' CUSTOM_'+o.suffix+' '+o.folder+' '+o.note).toLocaleLowerCase().includes(q)));
   return a.sort((a,b)=>(order==='alpha'?locale.compare(a.name,b.name):order==='layers'?+b.count-a.count:
     order==='first'?a.updated-b.updated:order==='id'?locale.compare(a.suffix,b.suffix):0)||b.updated-a.updated||locale.compare(a.uid,b.uid))
 }
 const places=[['all','全部项目','four'],['favorites','我的收藏','star'],['week','最近 7 天','clock'],['conflicts','相同 ID','copy'],['archive','已移出','archive']];
 function navigation(){
   const nav=(key,label,glyph,count,value=key)=>'<button data-cmd="'+(key==='archive'?'archived':key==='folder'?'lib-folder':'lib-filter')+'" '+
     tag(value)+' aria-pressed="'+(key===ui.view&&(key!=='folder'||ui.folder===value))+'" title="'+esc(label)+'">'+ico(glyph,16)+'<span>'+esc(label)+'</span><small>'+count+'</small></button>';
   const counts=new Map();
   for(const o of all)counts.set(o.folder,(counts.get(o.folder)||0)+1);
   return '<nav class="lib-nav" aria-label="项目范围">'+places.map(([k,n,g])=>nav(k,n,g,k==='archive'?archived.length:all.filter(o=>matchView(o,k)).length)).join('')+
     '<div class="lib-caption">项目分组</div>'+nav('unfiled','未分组','folder',counts.get('')||0)+
     folderList().map(name=>nav('folder',name,'folder',counts.get(name),name)).join('')+
     (folderList().length?'':'<p>选择项目后，点「分组」即可创建分组。</p>')+'</nav>'
 }
 function card(o){
   const id=o.uid,isActive=active(id),multi=ui.multi,gone=ui.view==='archive',picked=ui.chosen.has(id),conflict=duplicates.get(o.suffix)>1&&!gone;
   const title=esc(o.name),favorite=o.favorite? '取消收藏':'收藏项目';
   const sub=Number(o.count)+' 层'+(o.colors>1?' · '+Number(o.colors)+' 色':'');
   const badge=isActive?'<span class="lib-active">编辑中</span>':conflict?'<span class="lib-conflict" title="这几份工程会替换手表上的同一个表盘">同 ID</span>':'';
   const trigger=multi?'lib-pick':gone?'lib-restore':'recent';
   const meta='CUSTOM_'+o.suffix+' · '+date(o.updated,true)+(o.note?' · '+o.note:'');
   const label=multi?(picked?'取消选择':'选择'):gone?'还原':'打开';
   return '<article class="st-project-card lib-card'+(picked?' picked':'')+(isActive?' current':'')+'" data-uid="'+id+'">'+
    '<button class="lib-open" data-cmd="'+trigger+'" '+tag(id)+' title="'+esc(meta)+'" aria-label="'+label+'「'+title+'」"'+(multi?' aria-pressed="'+picked+'"':'')+'>'+
     '<span class="lib-thumb"><img alt="" src="'+o.preview+'" loading="lazy">'+badge+'</span>'+
     '<span class="lib-data"><strong>'+title+'</strong><span class="lib-stamp">'+date(o.updated)+'<i>·</i>'+sub+'</span>'+
     '<span class="lib-suffix">'+o.suffix+'</span><span class="lib-group">'+esc(o.folder||'未分组')+'</span></span>'+
    '</button>'+
    (multi?'<span class="lib-check">'+(picked?ico('check',15):'')+'</span>':gone?'':'<button class="lib-star" data-cmd="lib-star" '+tag(id)+' aria-label="'+favorite+'「'+title+'」" aria-pressed="'+o.favorite+'" title="'+favorite+'">'+ico('star',16)+'</button>')+
    (!multi?'<div class="lib-actions">'+(gone?button('restore','还原','reset',id):
     button('lib-history','版本','history',id)+tool('lib-details','编辑名称、分组与备注','pen',id)+tool('recent-copy','创建独立副本','copy',id)+tool('recent-hide','移出项目库','archive',id))+'</div>':'')+
    '</article>'
 }
 function render(restart=false){
   const hits=matches(),grid=$('recents'),gone=ui.view==='archive';
   if(restart){ui.chosen.clear();ui.offset=0}
   ui.offset=Math.max(0,Math.min(ui.offset,Math.floor((hits.length-1)/48)*48));
   const page=hits.slice(ui.offset,ui.offset+48);
   const heading=ui.view==='folder'?ui.folder:ui.view==='unfiled'?'未分组':places.find(v=>v[0]===ui.view)?.[1];
   $('lib-title').textContent=heading;$('lib-count').textContent=hits.length+' 项';
   const tools=$('lib-batch'),num=ui.chosen.size;
   const action=(cmd,label,glyph,disabled=false)=>btn(cmd,label,glyph,'',disabled?'disabled':'');
   tools.innerHTML=ui.multi?
    action('lib-all',num===hits.length&&num?'取消全选':'全选结果','selectMany',!hits.length)+'<b>已选 '+num+' 项</b><span></span>'+
     (gone?action('lib-restore','还原','reset',!num):
      action('lib-group','分组','folder',!num)+action('lib-favorites',num&&[...ui.chosen].every(k=>find(k).favorite)?'取消收藏':'收藏','star',!num)+
      action('lib-hide','移出','archive',!num||ui.chosen.has(s.doc.uid)))+
      action('lib-multi','完成',null):action('lib-multi','选择','selectMany',!hits.length);
   grid.className='lib-items '+(layout==='list'?'lib-list':'lib-grid');
   grid.innerHTML=page.map(card).join('');
   if(restart)grid.scrollTop=0;
   const empty=$('no-projects');
   empty.hidden=!!hits.length;
   if(!hits.length)empty.innerHTML=ico(ui.query?'search':gone?'archive':'folder',35)+'<h3>'+
      (ui.query?'没有找到匹配的项目':gone?'没有移出的项目':ui.view==='favorites'?'还没有收藏':ui.view==='conflicts'?'所有表盘 ID 都相互独立':all.length?'这个范围还没有项目':'从第一只表盘开始')+'</h3>'+
      (ui.query?btn('lib-clear','清空搜索',null,'st-secondary'):!all.length&&!gone?btn('new','新建项目','plus','st-primary'):
        !gone&&ui.view!=='all'?button('lib-filter','查看全部项目','left','all','st-secondary'):'');
   const footer=$('lib-foot'),info=message||(gone?'移出的项目与版本仍保存在本机，可随时还原。':ui.multi&&ui.chosen.has(s.doc.uid)?'正在编辑的项目不能移出。':
     ui.view==='conflicts'?'相同 ID 会替换手表上的同一块表盘。需要并存时，请复制为独立项目。':
     '项目与版本保存在本机。换电脑前，请把工程另存为 .s2face 文件。');
   footer.innerHTML='<span role="status">'+esc(info)+'</span>'+(hits.length>48?'<div>'+action('lib-prev','上一页','left',!ui.offset)+
     '<small>'+(ui.offset/48+1)+' / '+Math.ceil(hits.length/48)+'</small>'+action('lib-next','下一页','right',ui.offset+48>=hits.length)+'</div>':'');
   message=''
 }
 function shell(scroll=0){
   show('我的项目','<div class="lib-shell">'+navigation()+'<section class="lib-main" aria-label="本机项目">'+
      '<div class="lib-bar"><label>'+ico('search',17)+'<input type="search" id="st-query" value="'+esc(ui.query)+'" placeholder="搜索名称、表盘 ID、分组或备注" aria-label="搜索项目"></label>'+
      btn('open','打开文件','folder','st-secondary')+btn('new','新建项目','plus','st-primary')+'</div>'+
      '<div class="lib-row"><h3 id="st-lib-title"></h3><small id="st-lib-count"></small><div id="st-lib-batch"></div>'+
      '<select id="st-lib-order" aria-label="项目排序">'+opts({time:'最近修改',first:'最早修改',alpha:'按名称',layers:'图层最多',id:'表盘 ID'},order)+'</select>'+
      '<div class="lib-views">'+['grid','list'].map((v,i)=>icon('lib-view',i?'列表视图':'网格视图',i?'listView':'four',tag(v)+' aria-pressed="'+(v===layout)+'"')).join('')+'</div></div>'+
      '<div class="lib-content"><div id="st-recents"></div><div id="st-no-projects" hidden></div></div><div id="st-lib-foot"></div></section></div>',true);
   dialog.classList.add('st-library');
   $('query').oninput=e=>{ui.query=e.target.value;render(true)};
   $('lib-order').onchange=e=>{order=e.target.value;ui.offset=0;render();$('recents').scrollTop=0};
   render();$('recents').scrollTop=scroll
 }
 const footer=(cmd,label,id='',back='lib-back',danger=false)=>'<div class="st-modal-actions">'+btn(back,'取消',null,'st-secondary')+
    button(cmd,label,null,id,'st-primary'+(danger?' lib-danger':''))+'</div>';
 const groupField=value=>'<label class="st-form"><span>项目分组</span><input id="st-lib-folder" list="st-lib-existing" maxlength="20" autocomplete="off" value="'+esc(value)+'" placeholder="输入新分组或选择已有分组"></label>'+
   '<datalist id="st-lib-existing">'+folderList().map(n=>'<option value="'+esc(n)+'"></option>').join('')+'</datalist>';
 function details(id){
   const o=find(id);
   show('项目信息','<div class="lib-file"><img src="'+o.preview+'" alt=""><div><strong>'+esc(o.name)+'</strong><code>CUSTOM_'+o.suffix+'</code><small>'+
    Number(o.count)+' 个图层　'+(Number(o.colors)||1)+' 套配色　'+size(o.size)+'</small></div></div>'+
    '<label class="st-form"><span>作品名称</span><input id="st-lib-name" maxlength="18" value="'+esc(o.name)+'"></label>'+
    groupField(o.folder)+'<label class="st-form"><span>项目备注</span><input id="st-lib-note" maxlength="120" value="'+esc(o.note)+'" placeholder="记录用途、反馈或下一步修改"></label>'+
    hint('改名会同步修改工程中的名称，保留表盘 ID。分组与备注只保存在本机。')+
    button('lib-export','另存当前存档为工程文件','save',id,'st-secondary')+footer('lib-apply','保存修改',id));
   $('lib-name').select()
 }
 async function applyDetails(id){
   const name=$('lib-name').value.trim(),o=find(id);
   M.check(name&&name.length<=18,'请输入 1 至 18 个字符的作品名称');
   const details={folder:short($('lib-folder').value),note:$('lib-note').value.trim()};
   if(o.name!==name){
     const current=active(id);
     const {design,assets}=current?{design:W.clone(s.doc),assets:s.assets}:await F.load(id);
     design.name=name;
     await F.storeDoc(design,assets,undefined,{details,protect:'改名前的工程'});
     if(current){W.remember();s.doc.name=name;W.refresh()}
   }else await F.annotate(id,details);
   message='已保存「'+name+'」的项目信息。';await refresh();shell(lastScroll)
 }
 let lastScroll=0;
 const selectedIds=id=>id?[id]:[...ui.chosen];
 function confirmHide(id){
   const ids=selectedIds(id);
   M.check(ids.length&&!ids.some(active),'请先切换到其他项目，再移出正在编辑的作品。');
   const names=ids.length>1?ids.length+' 个项目':'「'+find(ids[0]).name+'」';
   show('移出项目库','<p>移出'+esc(names)+'后，工程与历史版本仍可在「已移出」中还原。</p>'+
     hint('不会改动已导出的文件和手表上的表盘。')+footer('hide-ok','确认移出',id||''))
 }
 async function batch(ids,fn,success,goAll=false){
   M.check(ids.length,'请先选择项目');
   let failed=0;
   for(const id of ids)try{await fn(id)}catch(_){failed++}
   message=failed?'已完成 '+(ids.length-failed)+' 项，另有 '+failed+' 项未更改，请检查磁盘空间或重试。':success;
   if(goAll)ui=fresh();else{ui.chosen.clear();ui.multi=false}
   await refresh();shell(goAll?0:lastScroll)
 }
 const exportFile=async(name,bytes)=>{
   F.parse(bytes);
   await FaceIO.save(safe(name)+'.s2face','application/octet-stream',bytes)
 };
 const rowInfo=v=>'<div class="lib-file"><img alt="" src="'+v.preview+'"><div><strong>'+esc(v.label||v.name)+'</strong>'+
      '<small>'+date(v.stamp||v.updated,true)+'</small><small>'+Number(v.count)+' 层 · '+(Number(v.colors)||1)+' 色'+(v.size?' · '+size(v.size):'')+'</small></div></div>';
 function selected(){const item=total.find(o=>o.key===checkpoint);M.check(item,'请先选择一个版本');return item}
 async function timeline(id,keep=''){
   historyId=id;
   const o=find(id);
   total=await H.list(id);checkpoint=total.find(v=>v.key===keep)?.key||total[0]?.key||'';
   const named=total.filter(v=>v.kind==='named').length;
   const top='<div class="lib-timeline-top">'+btn('lib-back','项目库','left','st-secondary')+'<span>'+esc(o.name)+'</span><code>CUSTOM_'+o.suffix+'</code></div>';
   const input='<div class="lib-save-point"><input id="st-version-name" aria-label="版本名称" maxlength="32" placeholder="给当前版本命名，例如「送审第一稿」">'+
     btn('lib-snapshot','保存当前版本','plus','st-primary',named>=H.manualLimit?'disabled':'')+'</div>';
   const type={safety:'保护',named:'手动',auto:'自动'};
   const rows=total.map(v=>'<button class="lib-version" data-cmd="lib-select-version" '+tag(v.key)+' aria-pressed="'+(v.key===checkpoint)+'">'+
     '<img alt="" src="'+v.preview+'"><span><strong>'+esc(v.label)+'</strong><small>'+date(v.stamp,true)+'</small></span><i>'+type[v.kind]+'</i></button>').join('');
   const body=total.length?'<div class="lib-versions"><div class="lib-ticks">'+rows+'</div><div id="st-version-detail"></div></div>':
     '<div class="lib-versions-empty">'+rowInfo(o)+'<h3>还没有历史版本</h3>'+hint('先保存一个有名字的版本。后续可以比较画面、恢复原稿或另开副本。')+'</div>';
   show('版本历史',top+input+body+
     hint('已保留 '+named+' / '+H.manualLimit+' 个命名版本。工程有改动时约每 15 分钟保留一次旧稿。自动版与恢复、改名前的保护版共保留最近 6 份，合计不超过 96 MB。'),true);
   dialog.classList.add('st-versions');
   if(total.length)compare();
   else $('version-name').focus()
 }
 function compare(){
   const o=find(historyId),v=selected();
   const shot=(label,item)=>'<div><span>'+esc(label)+'</span><img alt="" src="'+item.preview+'"><small>'+Number(item.count)+' 层 · '+(Number(item.colors)||1)+' 色</small></div>';
   $('version-detail').innerHTML='<div class="lib-comparison">'+shot('当前工程',o)+shot(v.label,v)+'</div>'+
     '<small>'+esc(v.name)+'　'+date(v.stamp,true)+'　'+size(v.size)+'</small>'+
     '<div class="lib-commands">'+btn('lib-recover','恢复此版本','reset','st-primary')+
       btn('lib-fork-version','另开副本','copy','st-secondary')+btn('lib-export-version','导出','save','st-secondary')+tool('lib-forget','删除此历史版本','remove',v.key)+'</div>';
   for(const el of dialog.querySelectorAll('.lib-version'))el.setAttribute('aria-pressed',el.dataset.id===checkpoint)
 }
 async function copyOf(d,assets){
   const copy=W.clone(d);copy.uid=M.uuid();copy.suffix=Packager.suffix();
   const prefix=Array.from(d.name).slice(0,12).join('').slice(0,12);
   let tail=' 副本',n=2;
   while(all.some(o=>o.name===prefix+tail))tail=' 副本'+n++;
   copy.name=(prefix+tail).slice(0,18);
   await F.storeDoc(copy,assets);
   await W.activate(copy,new Map(assets),false);dialog.close();FaceIO.toast('已创建独立副本 · CUSTOM_'+copy.suffix)
 }
 async function command(cmd,id){
   if(s.busy)return;
   if($('recents'))lastScroll=$('recents').scrollTop;
   busy(true);
   try{
     switch(cmd){
       case 'projects':case 'history-now':{
         ui=fresh();lastScroll=0;message='';
         show(cmd==='projects'?'我的项目':'版本历史',hint('读取本机工程…'),true);
         await W.leave();
         if(cmd==='history-now'&&!(await F.info(s.doc.uid)))await W.persist();
         await refresh();
         if(cmd==='history-now')await timeline(s.doc.uid);else shell();
         return
       }
       case 'lib-back':shell(lastScroll);return;
       case 'lib-clear':ui.query='';$('query').value='';render(true);$('query').focus();return;
       case 'lib-filter':case 'lib-folder':case 'archived':
         ui=fresh();ui.view=cmd==='archived'?'archive':cmd==='lib-folder'?'folder':id;ui.folder=cmd==='lib-folder'?id:'';shell();return;
       case 'lib-view':layout=id;shell();return;
       case 'lib-next':case 'lib-prev':ui.offset+=cmd==='lib-next'?48:-48;render();$('recents').scrollTop=0;return;
       case 'lib-star':{
         const item=find(id);
         await F.annotate(id,{favorite:!item.favorite});item.favorite=!item.favorite;shell(lastScroll);return
       }
       case 'lib-multi':ui.multi=!ui.multi;ui.chosen.clear();render();$('recents').scrollTop=lastScroll;return;
       case 'lib-pick':ui.chosen.has(id)?ui.chosen.delete(id):ui.chosen.add(id);render();$('recents').scrollTop=lastScroll;return;
       case 'lib-all':{
         const hits=matches();ui.chosen=ui.chosen.size===hits.length?new Set():new Set(hits.map(o=>o.uid));render();return
       }
       case 'lib-favorites':{
         const ids=selectedIds(),favorite=!ids.every(k=>find(k).favorite);
         await batch(ids,id=>F.annotate(id,{favorite}),favorite?'已收藏 '+ids.length+' 项。':'已取消收藏。');return
       }
       case 'lib-group':
         show('整理 '+ui.chosen.size+' 个项目',groupField('')+hint('输入新组名即可创建分组。留空保存会将项目转为未分组。')+footer('lib-move','保存分组'));
         $('lib-folder').focus();return;
       case 'lib-move':{
         const folder=short($('lib-folder').value);
         await batch(selectedIds(),k=>F.annotate(k,{folder}),folder?'已移至「'+folder+'」。':'已移至未分组。');return
       }
       case 'lib-details':details(id);return;
       case 'lib-apply':await applyDetails(id);return;
       case 'lib-export':await exportFile(find(id).name,await F.raw(id));return;
       case 'recent':case 'recent-copy':{
         if(active(id)&&cmd==='recent'){dialog.close();return}
         const {design,assets}=await F.load(id);
         if(cmd==='recent-copy')await copyOf(design,assets);
         else{await W.activate(design,assets,false);dialog.close()}
         return
       }
       case 'recent-hide':case 'lib-hide':confirmHide(id);return;
       case 'hide-ok':{
         const ids=selectedIds(id);M.check(!ids.some(active),'请切换项目后再移出');
         await batch(ids,k=>F.hide(k),'已移出 '+ids.length+' 项，可在「已移出」中还原。');return
       }
       case 'restore':case 'lib-restore':await batch(selectedIds(id),k=>F.hide(k,true),'已还原到项目库。',true);return;
       case 'lib-history':await timeline(id);return;
       case 'lib-snapshot':{
         const v=await H.save(historyId,$('version-name').value);
         await timeline(historyId,v.key);return
       }
       case 'lib-select-version':checkpoint=id;compare();return;
       case 'lib-recover':case 'lib-forget':{
         const restore=cmd==='lib-recover';
         show(restore?'恢复历史版本':'删除历史版本',rowInfo(selected())+
           hint(restore?'会先保留当前工程，再打开所选版本。表盘 ID、分组与备注保持不变。':'删除后无法找回这个历史版本。当前工程、其他版本和已导出的文件都将保留。')+
           footer(restore?'lib-recover-ok':'lib-forget-ok',restore?'保留现状并恢复':'确认删除版本',checkpoint,'lib-timeline',!restore));
         return
       }
       case 'lib-timeline':await timeline(historyId,checkpoint);return;
       case 'lib-recover-ok':{
         const {design,assets}=await H.recover(historyId,id);
         await W.activate(design,assets,false);dialog.close();FaceIO.toast('已恢复，原稿保留在版本历史中');return
       }
       case 'lib-forget-ok':await H.forget(historyId,id);await timeline(historyId);return;
       case 'lib-fork-version':{
         const {design,assets}=await F.decode(await H.read(historyId,checkpoint));
         await copyOf(design,assets);return
       }
       case 'lib-export-version':await exportFile(selected().name+'-'+selected().label,await H.read(historyId,checkpoint));return
     }
   }finally{busy(false);StudioFonts.sync(s.assets)}
 }
 const handles=cmd=>cmd.startsWith('lib-')||['projects','archived','restore','recent','recent-copy','recent-hide','hide-ok','history-now'].includes(cmd);
 return {command,handles}
}

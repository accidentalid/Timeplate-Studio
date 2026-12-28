'use strict';
(()=>{
 const W=StudioWorkspace,{$,s,M,root}=W,A=StudioDialogs,C=StudioCanvas;
 const dialog=$('modal'),props=$('props'),shelf=$('shelf'),trim=t=>t.closest('input,select,textarea,[contenteditable=true]');
 const blocked=()=>!W.active()||s.busy||dialog.open||document.getElementById('tryOn').open||UsbClient.isOpen();
 function setTab(tab){s.tab=tab;W.shelf(true);W.status()}
 const fontTarget=()=>W.selected().find(a=>'family' in a&&!a.locked)?.id;
 let useFor='';
 $('font-file').onchange=e=>{
   const files=Array.from(e.target.files);e.target.value='';
   StudioFonts.importFiles(files,useFor||fontTarget()).catch(A.error);useFor=''
 };
 function setSim(on){s.simulating=on;if(!on)s.missing=false;W.status();W.inspector(true);W.paint()}
 function play(){s.playing=!s.playing;W.status()}
 function time(str){
   const m=/^(\d\d?):(\d\d)(?::(\d\d))?$/.exec(str);
   if(m&&+m[1]<24&&+m[2]<60&&(!m[3]||+m[3]<60))s.when.setHours(+m[1],+m[2],+(m[3]||0),0);
   else FaceIO.toast('请输入有效时间，例如 10:09:36');
   W.paint()
 }
 async function action(cmd,id,e){
   if(s.busy||s.drag||s.sorting)return;
   switch(cmd){
    case 'add':return setTab('add');
    case 'insert':return W.insert(id);
    case 'hand-style':{
      const el=props.querySelector('select[data-k=style]');
      if(el&&el.value!==id){el.value=id;W.editEvent(el,true)}
      return
    }
    case 'template':return W.activate(W.sample(+id));
    case 'texture':return W.mutate(()=>{s.doc.texture=id;s.selected=[];s.simulating=s.missing=s.dim=false;$('props').scrollTop=0});
    case 'variant':if(+id!==s.doc.current)W.mutate(()=>StudioPalette.choose(s.doc,+id));return;
    case 'font-import':useFor=fontTarget();$('font-file').click();return;
    case 'use-font':return W.applyFont(id);
    case 'remove-font':return StudioFonts.remove(id);
    case 'pick':{
      const mod=e?.shiftKey||e?.ctrlKey||e?.metaKey;
      W.select(W.idsFor(id),mod);return
    }
    case 'fold':if(s.fold.has(id))s.fold.delete(id);else s.fold.add(id);return W.shelf();
    case 'background':return W.select([]);
    case 'lock':return W.toggle(id,'locked');
    case 'toggle-lock':return W.toggle('','locked');
    case 'eye':return W.toggle(id,s.dim?'aod':'lit');
    case 'up':return W.move(1);
    case 'down':return W.move(-1);
    case 'group':return W.group();
    case 'duplicate':return W.duplicate();
    case 'delete':return W.remove();
    case 'undo':return W.undo();
    case 'redo':return W.undo(true);
    case 'align':return W.align(+id);
    case 'omit':return W.mutate(()=>{W.selected()[0].skip^=1<<Number(id)});
    case 'swatch':return W.mutate(()=>s.doc.surface=id);
    case 'import':return W.importPrompt(false);
    case 'sticker':case 'cycle-bg':case 'cycle-replace':case 'cycle-append':return W.importPrompt(cmd);
    case 'cycle-preview':case 'cycle-up':case 'cycle-down':case 'cycle-remove':case 'cycle-equal':return W.cycleAction(cmd,+id);
    case 'replace':return W.importPrompt(true);
    case 'photo-bg':return W.asBackground();
    case 'digits-import':return W.importPrompt('digits');
    case 'digits-example':return FaceIO.save('时盘-数字底稿-0123456789.png','image/png',Packager.png(StudioDigits.sheet()));
    case 'place':case 'remove-asset':return W.asset(cmd,id);
    case 'simulate':case 'design':return setSim(cmd==='simulate');
    case 'at':return time(id);
    case 'reset-sim':s.when=M.date();s.mock=M.sim();s.speed=1;s.missing=s.playing=false;return W.refresh();
    case 'lit':case 'dim':s.dim=cmd==='dim';return W.refresh();
    case 'snap':case 'grid':case 'guides':s[cmd]=!s[cmd];W.paint();W.status();return;
    case 'rate':s.speed=({1:10,10:60,60:600,600:1})[s.speed];W.status();return;
    case 'play':return play();
    case 'focus':return C.focus();
    case 'fit':return C.fit();
    default:return A.command(cmd,id);
   }
 }
 const go=(...args)=>action(...args).catch(A.error);
 $('send').innerHTML=UsbClient.phone+'<span>传输与安装</span>';
 for(const cmd of ['new','projects','rename','open','save','export','send','bin','classic','help','undo','redo','guides','grid','snap','lit','dim','design','simulate','try','play','rate']){
   $(cmd).onclick=()=>go(cmd)
 }
 $('start').onclick=()=>go('add');$('library').onclick=()=>go('projects');
 root.addEventListener('click',e=>{
   const b=e.target.closest('button');if(!b)return;
   if(b.dataset.stTab)setTab(b.dataset.stTab);
   if(b.dataset.cmd)go(b.dataset.cmd,b.dataset.id,e)
 });
 $('clock').onchange=e=>time(e.target.value);
 $('clock').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
 $('clock').onblur=W.readout;
 props.addEventListener('input',e=>{
   const el=e.target;
   if(el.id==='st-cycle-scrub')return W.cycleAction('cycle-preview',+el.value);
   if((el.dataset.k||el.dataset.slider)&&!['select-one','checkbox'].includes(el.type))W.editEvent(el,false);
   if(el.dataset.sim){
     const key=el.dataset.sim;s.mock[key]=Number(el.value);
     props.querySelector('[data-readout="'+key+'"]').value=el.value;W.paint()
   }else if(el.dataset.readout&&el.value!==''&&el.validity.valid){
     const key=el.dataset.readout;s.mock[key]=Number(el.value);
     props.querySelector('[data-sim="'+key+'"]').value=el.value;W.paint()
   }
 });
 props.addEventListener('change',e=>{
   const el=e.target;
   if(el.dataset.k||el.dataset.slider)W.editEvent(el,true);
   else if(el.dataset.start!==undefined)W.cycleAction('cycle-time',+el.dataset.start,el.valueAsNumber/60000);
   else if(el.dataset.readout){
     const key=el.dataset.readout,[min,max]=M.readings[key];
     if(el.value!=='')s.mock[key]=M.clamp(Math.round(Number(el.value)),min,max);
     el.value=s.mock[key];props.querySelector('[data-sim="'+key+'"]').value=el.value;W.paint()
   }
   else if(el.id==='st-none'){s.missing=el.checked;W.paint()}
   else if(el.id==='st-time')time(el.value);
   else if(el.id==='st-date'){
     const a=el.value.split('-').map(Number);
     if(a.length===3)s.when.setFullYear(a[0],a[1]-1,a[2]);
     W.paint()
   }
 });
 props.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT')e.target.blur()});
 props.addEventListener('focusout',e=>{
   if(s.editing===e.target){s.editing=null;W.status()}
 });
 StudioLayerSort.init(shelf,blocked);
 function recolor(el){
   if(!el.dataset.paint||s.busy||s.drag)return;
   if(s.editing!==el){W.remember();s.editing=el}
   StudioPalette.recolor(s.doc,el.dataset.paint,el.value,s.past.at(-1).doc);
   el.nextElementSibling.textContent=el.value.slice(1).toUpperCase();
   W.changed();W.paint()
 }
 shelf.addEventListener('input',e=>recolor(e.target));
 shelf.addEventListener('change',e=>{
   const el=e.target;
   if(el.id==='st-bundle')W.mutate(()=>{s.doc.bundle=el.checked});
   else if(el.dataset.paint){recolor(el);s.editing=null;W.refresh()}
 });
 shelf.addEventListener('focusout',e=>{if(s.editing===e.target&&e.target.dataset.paint)s.editing=null});
 let piece=null;
 shelf.addEventListener('dragstart',e=>{
   const tool=e.target.closest('button[draggable=true][data-cmd]');
   if(tool&&['insert','place'].includes(tool.dataset.cmd)){
     piece={cmd:tool.dataset.cmd,id:tool.dataset.id};
     e.dataTransfer.setData('application/x-timeplate-component',tool.dataset.id);
     e.dataTransfer.effectAllowed='copy';return
   }
 });
 function dropDone(){if(piece)C.dropTarget(null);piece=null}
 document.addEventListener('dragend',dropDone);
 $('stage').addEventListener('dragover',e=>{
   if(blocked()||!piece)return;
   const pt=C.dropPoint(e);C.dropTarget(pt);
   e.preventDefault();e.dataTransfer.dropEffect=pt?'copy':'none'
 });
 $('stage').addEventListener('dragleave',e=>{if(piece&&!$('stage').contains(e.relatedTarget))C.dropTarget(null)});
 $('stage').addEventListener('drop',e=>{
   if(blocked()||!piece)return;
   e.preventDefault();e.stopPropagation();
   const pt=C.dropPoint(e),{cmd,id}=piece;dropDone();
   if(pt)try{cmd==='insert'?W.insert(id,pt):W.asset(cmd,id,pt)}catch(err){A.error(err)}
 });
 const dropMask=document.getElementById('dropMask');
 document.addEventListener('dragover',e=>{
   if(blocked()||!e.dataTransfer.types.includes('Files'))return;e.preventDefault();dropMask.hidden=false;
 },true);
 document.addEventListener('drop',e=>{
   if(blocked()||!e.dataTransfer.files.length)return;
   e.preventDefault();e.stopImmediatePropagation();dropMask.hidden=true;
   const files=Array.from(e.dataTransfer.files);
   if(files.every(StudioFonts.match))StudioFonts.importFiles(files,fontTarget()).catch(A.error);
   else if(files.every(f=>f.type.startsWith('image/')))W.images(files,null,C.dropPoint(e)).catch(A.error);
   else A.read(files[0]).catch(A.error)
 },true);
 document.addEventListener('paste',e=>{
   if(blocked()||trim(e.target))return;
   const pics=Array.from(e.clipboardData?.files||[]).filter(f=>f.type.startsWith('image/'));
   if(pics.length){e.preventDefault();W.images(pics).catch(A.error)}
 });
 document.addEventListener('keydown',e=>{
   if(blocked()||e.isComposing||s.sorting)return;
   const k=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey;
   if(s.drag){if(k==='escape')C.cancel();return}
   if(trim(e.target)&&!(mod&&['o','s','e','n'].includes(k)))return;
   if(mod&&k==='a'){e.preventDefault();W.select(s.doc.layers.filter(o=>!o.locked).map(o=>o.id));return}
   if(mod&&k==='z'&&e.shiftKey){e.preventDefault();go('redo');return}
   const cmd=mod?({z:'undo',y:'redo',g:'group',o:'open',s:e.shiftKey?'history-now':'save',d:'duplicate',n:'new',e:'export',l:'projects'})[k]:
     ({' ':'play','0':'fit',f:'focus',g:'guides',p:'try',s:'snap',delete:'delete',backspace:'delete','[':'down',']':'up'})[k];
   if(cmd){
     if(k===' '&&e.target.closest('button:focus-visible'))return;
     e.preventDefault();if(trim(e.target))e.target.blur();if(!e.repeat||['up','down'].includes(cmd))go(cmd);return;
   }
   if(k==='escape'){
     if(root.classList.contains('st-focus'))C.focus();
     else if(s.simulating)setSim(false);else W.select([]);
     return
   }
   const direction=({arrowup:[0,-1],arrowdown:[0,1],arrowleft:[-1,0],arrowright:[1,0]})[k];
   if(direction&&!s.simulating&&s.selected.length){
     e.preventDefault();const d=e.shiftKey?10:1;W.mutate(()=>W.slide(W.selected(),direction[0]*d,direction[1]*d))
   }
 });
 let prev=performance.now();
 setInterval(()=>{
   const now=performance.now(),diff=now-prev;prev=now;
   if(!s.playing||blocked()||s.drag||s.sorting||s.editing||['st-time','st-clock','st-date'].includes(document.activeElement?.id))return;
   const fps=!s.dim&&s.doc.layers.some(a=>a.lit&&StudioDraw.smooth(a))?15:1;
   const before=Math.floor(+s.when*fps/1000);s.when=new Date(+s.when+Math.round(diff*s.speed));
   if(Math.floor(+s.when*fps/1000)!==before)W.paint()
 },32);
 C.init();A.init();W.init();
 window.TimeplateFontsReady.then(()=>W.paint()).catch(()=>FaceIO.toast('内置字体未能加载，请重新打开编辑器。'));
})();

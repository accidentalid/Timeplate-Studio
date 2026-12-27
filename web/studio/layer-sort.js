'use strict';
// Keep list reordering inside the WebView. No OS drag session and no dependency
// on a toolbar button forwarding dragstart. Capture only after a real movement.
const StudioLayerSort=(()=>{
 const W=StudioWorkspace,{s}=W;
 function init(shelf,blocked){
   let pick=null,frame=0;
   function start(e){
     if(blocked()||s.drag||pick||e.button!==0||!e.isPrimary||e.shiftKey||e.ctrlKey||e.metaKey)return;
     const row=e.target.closest('[data-row][data-movable=true]');
     if(!row||e.target.closest('button:not(.st-pick)'))return;
     let ids=W.idsFor(row.dataset.row);
     if(ids.every(i=>s.selected.includes(i))&&s.selected.length>1)ids=s.selected.slice();
     if(s.doc.layers.some(a=>ids.includes(a.id)&&a.locked))return;
     pick={id:e.pointerId,row,ids,list:row.parentElement,x:e.clientX,y:e.clientY,uid:s.doc.uid}
   }
   function begin(p){
     s.sorting=true;
     p.rows=Array.from(p.list.querySelectorAll('[data-row]')).map(el=>({el,ids:W.idsFor(el.dataset.row)}));
     p.name=p.row.querySelector('.st-pick').textContent;
     p.ghost=document.createElement('div');p.ghost.className='st-sort-ghost';
     p.ghost.setAttribute('aria-hidden','true');W.root.append(p.ghost);
     shelf.classList.add('st-sorting');shelf.setPointerCapture(p.id)
   }
   function locate(p){
     const bounds=p.list.getBoundingClientRect();
     p.over=p.x>=bounds.left&&p.x<=bounds.right&&p.y>=bounds.top&&p.y<=bounds.bottom;
     p.target=null;
     let plan;
     if(p.over){
       let best=Infinity,edge;
       for(const r of p.rows){
         const b=r.el.getBoundingClientRect(),dist=Math.abs(p.y-b.top-b.height/2);
         if(dist<best){
           edge=r;best=dist;
           // Dropping on the centre of an adjacent row must work in both
           // directions, including the very first and very last row.
           const fraction=(p.y-b.top)/b.height;
           p.before=fraction<.32||fraction<=.68&&p.row.getBoundingClientRect().top>b.top
         }
       }
       plan=W.arrangement(p.ids,edge.ids,p.before);
       if(plan)p.target=edge.ids;
     }
     const chosen=plan?plan.parts.map(a=>a.id):p.ids;
     const targets=plan?plan.dest.map(a=>a.id):[];
     const valid=r=>r.ids.every(id=>targets.includes(id));
     const line=p.before?p.rows.find(valid):p.rows.findLast(valid);
     for(const r of p.rows){
       r.el.classList.toggle('st-moving',r.ids.every(id=>chosen.includes(id)));
       r.el.classList.toggle('st-drop-before',r===line&&p.before);
       r.el.classList.toggle('st-drop-after',r===line&&!p.before);
     }
     p.ghost.textContent=!p.over?'松开取消':chosen.length>1?'移动 '+chosen.length+' 个图层':p.name;
     p.ghost.style.left=Math.min(innerWidth-186,p.x+18)+'px';
     p.ghost.style.top=Math.min(innerHeight-38,p.y+10)+'px';
     p.ghost.classList.toggle('st-idle',!p.target);
     const low=bounds.bottom-p.y,high=p.y-bounds.top;
     p.scroll=p.over?high<32?-Math.ceil((32-high)/3):low<32?Math.ceil((32-low)/3):0:0;
     if(p.scroll&&!frame)frame=requestAnimationFrame(scroll)
   }
   function scroll(){
     frame=0;
     if(!pick||!s.sorting||!pick.scroll)return;
     const prev=pick.list.scrollTop;
     pick.list.scrollTop+=pick.scroll;
     if(prev!==pick.list.scrollTop)locate(pick)
   }
   function move(e){
     const p=pick;if(!p||e.pointerId!==p.id)return;
     if(blocked()||!p.row.isConnected||s.doc.uid!==p.uid||!(e.buttons&1))return finish();
     if(!s.sorting){
       if(Math.hypot(e.clientX-p.x,e.clientY-p.y)<5)return;
       begin(p)
     }
     e.preventDefault();
     p.x=e.clientX;p.y=e.clientY;locate(p)
   }
   function finish(e,drop=false){
     const p=pick;
     if(!p||e&&e.pointerId!==p.id)return;
     pick=null;
     if(!s.sorting)return;
     s.sorting=false;
     if(drop){p.x=e.clientX;p.y=e.clientY;locate(p)}
     cancelAnimationFrame(frame);frame=0;
     p.ghost.remove();shelf.classList.remove('st-sorting');
     for(const r of p.rows)r.el.classList.remove('st-moving','st-drop-before','st-drop-after');
     if(shelf.hasPointerCapture(p.id))shelf.releasePointerCapture(p.id);
     if(drop&&p.target&&p.row.isConnected&&!blocked()&&s.doc.uid===p.uid)W.reorder(p.ids,p.target,p.before)
   }
   shelf.addEventListener('pointerdown',start);
   document.addEventListener('pointermove',move);
   document.addEventListener('pointerup',e=>finish(e,true));
   document.addEventListener('pointercancel',e=>finish(e));
   shelf.addEventListener('lostpointercapture',e=>{if(e.target===shelf)finish(e)});
   window.addEventListener('blur',()=>finish());
   document.addEventListener('keydown',e=>{
     if(!s.sorting)return;
     e.preventDefault();e.stopImmediatePropagation();
     if(e.key==='Escape')finish()
   },true);
 }
 return {init}
})();

'use strict';
const StudioCanvas=(()=>{
 const W=StudioWorkspace,{$,s,M,D}=W,area=$('stage'),board=$('board'),el=$('overlay');
 const R=Math.PI/180,ctx=el.getContext('2d');
 let scale=1,guideX=null,guideY=null,handles=[],rotation=null,drawFrame=0;
 const point=e=>{const b=board.getBoundingClientRect();return {x:(e.clientX-b.left)/scale,y:(e.clientY-b.top)/scale}};
 function dropPoint(e){
   const p=point(e);
   if(Math.hypot(p.x-234,p.y-234)>234)return null;
   for(const k of ['x','y']){
     const v=p[k];p[k]=Math.round(v);
     if(s.snap&&!e.altKey){
       const guides=[234,...s.doc.layers.filter(o=>D.visible(o,s.dim)).map(a=>a[k])];
       const [guide]=closest([v],guides);if(guide!==null)p[k]=guide;
     }
   }
   return p
 }
 function dropTarget(p){
   guideX=p?.x??null;guideY=p?.y??null;area.classList.toggle('st-insert-target',!!p);
   $('coords').hidden=!p;
   if(p)$('coords').textContent='X '+p.x+'   Y '+p.y;
   overlay()
 }
 const box=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
 function visible(){return W.selected().filter(a=>D.visible(a,s.dim))}
 function plot(pts,stroke,width=1,close=false){
   ctx.beginPath();for(const p of pts)ctx.lineTo(...p);
   if(close)ctx.closePath();ctx.strokeStyle=stroke;ctx.lineWidth=width/scale;ctx.stroke();
 }
 function mark(x,y,r,color){
   ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r/scale,0,Math.PI*2);ctx.fill()
 }
 function overlay(){
   ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,468,468);
   handles=[];rotation=null;
   if(s.simulating)return;
   ctx.save();
   if(s.grid){
     for(let i=0;i<468;i+=18){
       plot([[i,0],[i,468]],'#b9e4ff31');plot([[0,i],[468,i]],'#b9e4ff31')
     }
   }
   if(s.guides){
     ctx.setLineDash([5/scale,4/scale]);
     for(const r of [188,218,233]){ctx.beginPath();ctx.arc(234,234,r,0,Math.PI*2);ctx.strokeStyle='#a1d7ffe0';ctx.lineWidth=1/scale;ctx.stroke()}
     plot([[234,0],[234,468]],'#a1d7ffb5');plot([[0,234],[468,234]],'#a1d7ffb5');
     ctx.setLineDash([])
   }
   const onScreen=visible(),picked=onScreen.length?W.selected():[];
   if(picked.length){
     const a=picked[0],many=picked.length>1;
     const b=D.union(picked,s.when),ps=many?box(b.left,b.top,b.w,b.h):D.corners(a,D.angle(a,s.when)),locked=picked.some(l=>l.locked);
     if(many)for(const node of picked)plot(D.corners(node,D.angle(node,s.when)),'#ffbd9677',1,true);
     const color=locked?'#9aa1b3':'#ff985d';
     plot(ps,'#10111377',2.7,true);plot(ps,color,1.1,true);
     if(!locked){
       handles=ps;
       const radius=3.2/scale;
       for(const [x,y] of ps){
         ctx.fillStyle='#24262b';ctx.strokeStyle='#ffab7d';ctx.lineWidth=1.45/scale;
         ctx.fillRect(x-radius,y-radius,2*radius,2*radius);ctx.strokeRect(x-radius,y-radius,2*radius,2*radius)
       }
       if(!many&&a.type!=='hand'&&!(a.type==='value'&&a.source==='steps')){
         const top=[(ps[0][0]+ps[1][0])/2,(ps[0][1]+ps[1][1])/2];
         rotation=[top[0]+Math.sin(a.rotation*R)*19/scale,top[1]-Math.cos(a.rotation*R)*19/scale];
         if(rotation.some(p=>p<4||p>464))rotation=null;
         if(rotation){plot([top,rotation],color);mark(...rotation,4.6,color);mark(...rotation,3,'#24262b')}
       }
       if(!many&&a.type==='hand'){mark(a.x,a.y,5,'#ff905b');mark(a.x,a.y,2.5,'#191d1e')}
     }
   }
   if(guideX!=null)plot([[guideX,0],[guideX,468]],'#52e3ec');
   if(guideY!=null)plot([[0,guideY],[468,guideY]],'#52e3ec');
   if(s.drag?.type==='marquee'){
     const {pt,end}=s.drag;
     ctx.fillStyle='#ff905b1a';ctx.fillRect(pt.x,pt.y,end.x-pt.x,end.y-pt.y);
     plot(box(pt.x,pt.y,end.x-pt.x,end.y-pt.y),'#ff9065cc',1,true)
   }
   ctx.restore()
 }
 function layout(){
   const edge=Math.min(area.clientWidth,area.clientHeight);
   if(!edge)return;
   scale=Math.max(.15,(edge-Math.min(92,edge*.14))/468)*s.zoom;
   const z=Math.round(scale*468);
   scale=z/468;
   s.panX=M.clamp(s.panX,-z/2,z/2);s.panY=M.clamp(s.panY,-z/2,z/2);
   board.style.width=board.style.height=z+'px';board.style.marginLeft=s.panX+'px';board.style.marginTop=s.panY+'px';
   $('fit').textContent=Math.round(s.zoom*100)+'%';overlay();
 }
 function fit(){s.zoom=1;s.panX=s.panY=0;layout()}
 function zoom(factor,x=0,y=0){
   const old=s.zoom;s.zoom=M.clamp(Number((old*factor).toFixed(3)),.36,4);
   s.panX=x-(x-s.panX)*s.zoom/old;s.panY=y-(y-s.panY)*s.zoom/old;layout()
 }
 function focus(){
   const value=W.root.classList.toggle('st-focus');
   $('focus').innerHTML=ico(value?'collapse':'expand',16);layout()
 }
 const dist=(p,a)=>Math.hypot(p[0]-a.x,p[1]-a.y)*scale;
 function near(pt){
   if(rotation&&dist(rotation,pt)<8)return 'rotate';
   const idx=handles.findIndex(p=>dist(p,pt)<7);
   if(idx>=0)return 'resize'+idx;return ''
 }
 function hit(pt){
   if(Math.hypot(pt.x-234,pt.y-234)>235)return null;
   const stack=s.doc.layers;
   for(let i=stack.length-1;i>=0;i--){
     const a=stack[i];
     if(D.visible(a,s.dim)&&!a.locked&&D.hit(a,s.when,pt.x,pt.y,s.assets))return a
   }
   return null;
 }
 function start(e){
   if(s.drag||s.sorting||s.busy||!W.active()||e.button>2||e.button===0&&e.target.closest('button'))return;
   const pt=point(e),over=near(pt),mod=e.shiftKey||e.ctrlKey||e.metaKey;
   let type=over;
   if(e.button===2||e.button===1||e.altKey&&!hit(pt))type='pan';
   else if(s.simulating)return;
   else if(!over){
     const obj=hit(pt);
     if(obj){
       if(mod){W.select([obj.id],true);return}
       if(!s.selected.includes(obj.id))W.select(obj.group&&e.detail<2?W.idsFor(obj.group):[obj.id]);
       else if(e.detail>=2&&obj.group)W.select([obj.id]);
       type='translate'
     }else{
       if(!mod)W.select([]);type='marquee'
     }
   }
   const parts=W.selected();
   if(!['pan','marquee'].includes(type)&&(!parts.length||parts.some(a=>a.locked)))return;
   e.preventDefault();document.activeElement?.blur?.();
   const original=parts.map(a=>({...a})),bounds=parts.length?D.union(parts,s.when):null;
   const around=s.doc.layers.filter(a=>D.visible(a,s.dim)&&!parts.includes(a)&&['value','date','shape','text','meter','image','time'].includes(a.type));
   const guides={x:[234,...around.map(a=>a.x)],y:[234,...around.map(a=>a.y)]};
   s.drag={type,pt,end:pt,eid:e.pointerId,sx:e.clientX,sy:e.clientY,panX:s.panX,panY:s.panY,parts,original,bounds,guides,moved:false};
   if(type==='pan')area.style.cursor='grabbing';
   area.setPointerCapture(e.pointerId);
 }
 function closest(points,guides){
   let gap=4/scale,target=null,diff=0;
   for(const v of points)for(const g of guides)if(Math.abs(v-g)<gap){
     gap=Math.abs(v-g);target=g;diff=g-v;
   }
   return [target,Math.round(diff)]
 }
 function drag(e){
   const p=point(e),d=s.drag;
   if(!d){
     const tool=near(p);
     area.style.cursor=s.simulating?'default':tool==='rotate'?'crosshair':tool?(+tool.slice(-1)%2?'nesw-resize':'nwse-resize'):hit(p)?'move':s.zoom>1?'grab':'default';
     return
   }
   if(d.eid!==e.pointerId)return;
   if(d.type==='pan'){
     s.panX=d.panX+e.clientX-d.sx;s.panY=d.panY+e.clientY-d.sy;layout();return
   }
   if(!d.moved&&Math.hypot(e.clientX-d.sx,e.clientY-d.sy)<2)return;
   d.end=p;
   if(!d.moved){if(d.type!=='marquee')W.remember();d.moved=true}
   if(d.type==='marquee'){overlay();return}
   const a=d.parts[0],o=d.original[0];
   let dx=Math.round(p.x-d.pt.x),dy=Math.round(p.y-d.pt.y);
   guideX=guideY=null;
   if(d.type==='translate'){
     if(s.snap&&!e.altKey){
       const b=d.bounds,px=d.parts.length===1?o.x:b.x,py=d.parts.length===1?o.y:b.y;
       const [vx,ax]=closest([px+dx],d.guides.x),[vy,ay]=closest([py+dy],d.guides.y);
       dx+=ax;dy+=ay;guideX=vx;guideY=vy;
     }
     if(e.shiftKey){if(Math.abs(dx)>Math.abs(dy))dy=0;else dx=0}
     d.parts.forEach((a,i)=>{a.x=M.clamp(d.original[i].x+dx,-468,936);a.y=M.clamp(d.original[i].y+dy,-468,936)});
   }else if(d.type==='rotate'){
     const v=Math.atan2(p.x-a.x,a.y-p.y)/R;
     a.rotation=e.shiftKey?Math.round(v/15)*15:Math.round(v)
   }else if(d.parts.length>1){
     const b=d.bounds,side=+d.type.slice(-1),u=(side===0||side===3?-1:1)*b.w/2,v=(side<2?-1:1)*b.h/2;
     const ratio=M.clamp(1+(u*dx+v*dy)/(u*u+v*v),.03,Math.max(1,1404/Math.max(b.w,b.h)));
     W.resizeSet(d.parts,d.original,ratio,b)
   }else{
     const angle=D.angle(o,s.when)*R,co=Math.cos(angle),si=Math.sin(angle);
     const side=+d.type.slice(-1),sx=side===0||side===3?-1:1,sy=side<2?-1:1;
     a.w=M.clamp(Math.round(o.w+2*sx*(dx*co+dy*si)),2,1404);
     a.h=M.clamp(Math.round(o.h+(a.type==='hand'&&!a.asset?1:2)*sy*(-dx*si+dy*co)),2,1404);
     if(a.type==='pin'||e.shiftKey||a.type==='image'&&a.ratio)a.h=M.clamp(Math.round(o.h*a.w/o.w),2,1404);
   }
   if(!drawFrame)drawFrame=requestAnimationFrame(()=>{
     drawFrame=0;W.paint();if(!s.drag)return;
     for(const k of ['x','y','w','h','rotation']){
       const el=$('props').querySelector('[data-k="'+k+'"]');if(el)el.value=a[k]
     }
     let current=a;
     if(d.parts.length>1){
       const b=D.union(d.parts,s.when);current={};
       for(const k of ['x','y','w','h']){
         const el=$('props').querySelector('[data-k="g'+k+'"]');current[k]=Math.round(b[k]);if(el)el.value=current[k]
       }
     }
     $('coords').textContent=d.type==='rotate'?a.rotation+'°':d.type==='translate'?'X '+current.x+'   Y '+current.y:current.w+' × '+current.h+' px';$('coords').hidden=false;
   })
 }

 function end(e,cancel=false){
   const d=s.drag;if(!d||e&&e.pointerId!==d.eid)return;
   s.drag=null;guideX=guideY=null;$('coords').hidden=true;
   if(area.hasPointerCapture(d.eid))area.releasePointerCapture(d.eid);
   if(d.type==='pan'){
     if(cancel){s.panX=d.panX;s.panY=d.panY;layout()}
     area.style.cursor=s.zoom>1?'grab':'default';
   }else if(d.moved&&d.type==='marquee'&&!cancel){
     const rect=D.union([{type:'shape',x:(d.pt.x+d.end.x)/2,y:(d.pt.y+d.end.y)/2,w:Math.abs(d.pt.x-d.end.x),h:Math.abs(d.pt.y-d.end.y),rotation:0}],s.when);
     const ids=s.doc.layers.filter(a=>D.visible(a,s.dim)&&!a.locked&&a.x>=rect.left&&a.x<=rect.right&&a.y>=rect.top&&a.y<=rect.bottom).map(o=>o.id);
     W.select(ids,!!e?.shiftKey)
   }else if(d.moved&&d.type!=='pan'&&d.type!=='marquee'){
     if(cancel){d.parts.forEach((o,i)=>Object.assign(o,d.original[i]));s.past.pop()}
     else W.changed();
     W.refresh()
   }
   overlay()
 }
 function init(){
   s.overlay=overlay;s.fit=fit;
   new ResizeObserver(layout).observe(area);
   area.addEventListener('pointerdown',start);
   area.addEventListener('contextmenu',e=>e.preventDefault());
   area.addEventListener('auxclick',e=>e.preventDefault());
   window.addEventListener('blur',()=>end(null));
   area.addEventListener('dblclick',e=>{
     if(!W.active()||s.busy||s.simulating||s.drag||e.target.closest('button'))return;
     const obj=hit(point(e));if(obj?.group)W.select([obj.id]);
   });
   area.addEventListener('pointermove',drag);
   area.addEventListener('pointerup',e=>end(e));
   area.addEventListener('pointercancel',e=>end(e,true));
   area.addEventListener('lostpointercapture',e=>end(e));
   area.addEventListener('wheel',e=>{
     if(s.drag)return;
     e.preventDefault();const rect=area.getBoundingClientRect();
     zoom(e.deltaY>0?1/1.12:1.12,e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2)
   },{passive:false});
   $('focus').onclick=focus;$('fit').onclick=fit;$('plus').onclick=()=>zoom(1.2);$('minus').onclick=()=>zoom(1/1.2);
   fit()
 }
 return {init,layout,fit,focus,dropPoint,dropTarget,cancel:()=>end(null,true)};
})();

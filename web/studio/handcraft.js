'use strict';
// Hand-local lighting keeps the pre-rotated sprites, sweep and colour variants
// consistent. Composite the bevels first so the layer's opacity is applied once.
const StudioHandcraft=(()=>{
 const metals={
   steel:['#192939','#4c647d','#8ca3bc','#c8d8e4','#ecf4fd','#ffffff'],
   gold:['#512b17','#a06127','#cb8c42','#eec581','#ffedb9','#fffde9'],
   titanium:['#0c1018','#242b38','#455265','#778190','#afb9c8','#fafaff']
 };
 const cache=new Map();
 function mix(a,b,t){
   const n=parseInt(a.slice(1),16),m=parseInt(b.slice(1),16);
   const channel=s=>Math.round(((n>>s)&255)*(1-t)+((m>>s)&255)*t);
   return 'rgb('+[16,8,0].map(channel).join(',')+')'
 }
 function shades(a,ink){
   // Keep the brightest and darkest reflections, tint the midtones, and
   // give an explicit ambient colour more weight.
   const p=metals[a.material],tint=ink===a.color ? .16 : .53;
   if(p)return p.map((color,i)=>i===0||i===5?color:mix(color,ink,tint));
   return [mix(ink,'#000000',.75),mix(ink,'#000000',.53),mix(ink,'#000000',.24),ink,mix(ink,'#ffffff',.4),mix(ink,'#ffffff',.92)]
 }
 function poly(points){
   const p=new Path2D();
   for(const [x,y] of points)p.lineTo(x,y);
   p.closePath();return p
 }
 function blade(c,a,ink,fill){
   const w=a.w/2,h=a.h,b=a.tail,style=a.style,p=shades(a,ink);
   const grad=(x,y,u,v,stops)=>{
     const g=c.createLinearGradient(x,y,u,v);
     for(const [at,i] of stops)g.addColorStop(at,p[i]);
     return g
   };
   const tip=Math.min(style==='baton'?3:21,h*.23);
   let edge,inlay,fold;
   if(style==='leaf'){
     edge=new Path2D();edge.moveTo(0,-h);
     edge.bezierCurveTo(w*1.33,-h*.68,w*1.26,-h*.2,0,b);
     edge.bezierCurveTo(-w*1.26,-h*.2,-w*1.33,-h*.68,0,-h);
   }else if(style==='arrow'){
     const r=Math.min(w*.7,Math.max(1,w*.28));
     edge=poly([[0,-h],[w,tip-h],[r,tip-h],[r,b],[-r,b],[-r,tip-h],[-w,tip-h]]);
   }else if(style==='hair'){
     const r=Math.min(w*.85,Math.max(.85,w*.26)),k=Math.max(r,Math.min(w,h*.08));
     const y=-h*.83,angle=Math.acos(r/k),t=b>8?w:r;
     edge=new Path2D();edge.moveTo(-r,-h);edge.lineTo(r,-h);
     edge.arc(0,y,k,-angle,angle);
     edge.lineTo(r,b*.42);edge.lineTo(t,b*.52);edge.lineTo(t,b);
     edge.lineTo(-t,b);edge.lineTo(-t,b*.52);edge.lineTo(-r,b*.42);
     edge.arc(0,y,k,Math.PI-angle,Math.PI+angle);edge.closePath();
     if(k>2.6){edge.moveTo(k*.44,y);edge.arc(0,y,k*.44,0,2*Math.PI)}
   }else if(style==='facet'){
     edge=poly([[0,-h],[w,-h*.63],[w*.48,-h*.22],[w*.29,0],[w*.57,b*.72],[0,b],
       [-w*.57,b*.72],[-w*.29,0],[-w*.48,-h*.22],[-w,-h*.63]]);
   }else if(style==='twist'){
     // Project both edges and the crease of a ribbon with two half-turns.
     const left=[],right=[],ridge=[];
     for(let j=0;j<=64;j++){
       const t=j/64,theta=(t-.15)*2*Math.PI;
       const r=w*Math.min(1,t/.15)*Math.hypot(Math.cos(theta),.19*Math.sin(theta));
       const at=x=>[x,(t-1)*h+x*Math.min(.64,h*.09/w,2*(1-t)*h/w)];
       left.push(at(-r));right.push(at(r));ridge.push(at(r*Math.sin(theta)*.79))
     }
     edge=poly([...left,[-w*.44,b],[w*.44,b],...right.reverse()]);
     fold=poly([...left,[-w*.44,b],[0,b],...ridge.reverse()])
   }else if(style==='skeleton'){
     edge=poly([[0,-h],[w,-h*.81],[w*.66,-h*.12],[w*.46,b],[-w*.46,b],[-w*.66,-h*.12],[-w,-h*.81]]);
     edge.addPath(poly([[0,-h*.88],[w*.59,-h*.77],[w*.44,-h*.33],[-w*.44,-h*.33],[-w*.59,-h*.77]]));
     edge.addPath(poly([[w*.4,-h*.28],[w*.33,-h*.15],[-w*.33,-h*.15],[-w*.4,-h*.28]]))
   }else{
     edge=poly([[0,-h],[w,tip-h],[w*.7,b],[-w*.7,b],[-w,tip-h]]);
     const base=-Math.min(25,h*.4);
     if(h>34&&w>3)inlay=poly([[0,6-h],[w*.53,tip-h+4],[w*.38,base],[-w*.38,base],[-w*.53,tip-h+4]])
   }
   c.clip(edge,'evenodd');
   // Opposed reflections meet at the ridge. The rolled ribbon swaps its
   // lit side whenever the edge turns through the plane of the dial.
   const slope=(h+b)*.16;
   c.fillStyle=grad(slope,-h,-slope,b,fold?
     [[0,0],[.23,3],[.4,1],[.52,5],[.7,3],[.86,0],[1,3]]:
     [[0,3],[.2,1],[.38,0],[.48,2],[.53,4],[.66,2],[.88,1],[1,3]]);
   c.fillRect(-w,-h,w*2,h+b);
   c.fillStyle=grad(-slope,-h,slope,b,fold?
     [[0,3],[.13,5],[.27,3],[.47,0],[.63,2],[.8,5],[1,2]]:
     [[0,2],[.16,4],[.28,5],[.42,3],[.7,2],[.84,5],[1,2]]);
   if(fold)c.fill(fold);else c.fillRect(-w,-h,w,h+b);
   if(style==='facet'){
     const face=(col,...pts)=>{c.fillStyle=p[col];c.fill(poly(pts))};
     face(3,[0,-h],[w,-h*.63],[0,-h*.48]);
     face(5,[0,-h*.48],[-w,-h*.63],[-w*.48,-h*.22]);
     face(1,[0,-h*.48],[w,-h*.63],[w*.48,-h*.22]);
     face(4,[w*.48,-h*.22],[0,-h*.48],[0,0]);
     face(2,[-w*.48,-h*.22],[0,-h*.48],[0,0])
   }
   if(w>2){
     c.lineJoin='round';
     c.strokeStyle=grad(-w,0,w,0,[[0,5],[.26,4],[.55,2],[.85,0],[1,4]]);
     c.lineWidth=Math.min(3,w*.3);c.stroke(edge);
     c.lineWidth=Math.min(1.25,w*.13);c.strokeStyle=p[5];c.stroke(edge)
   }
   if(inlay){
     c.strokeStyle=p[0];c.lineWidth=Math.min(w*.21,2);c.stroke(inlay);
     c.fillStyle=fill;c.fill(inlay)
   }
 }
 function draw(c,a,ink,fill){
   if(!metals[a.material]&&!['facet','twist','skeleton'].includes(a.style))return false;
   const {w,h,tail}=a,key=[a.style,a.material,w,h,tail,ink,a.color,fill].join('/');
   let image=cache.get(key);
   if(!image){
     // Reuse the upright texture during rotation. Supersample small hands,
     // bounding both the count and pixel size of cached bitmaps.
     const scale=w*(h+tail)<60000?3:1;
     image=Faces.canvas(w*scale,(h+tail)*scale);
     const g=image.getContext('2d');g.scale(scale,scale);g.translate(w/2,h);
     blade(g,a,ink,fill);
     if(image.width*image.height<=540000){
       if(cache.size>=8)cache.delete(cache.keys().next().value);
       cache.set(key,image)
     }
   }
   c.imageSmoothingQuality='high';c.drawImage(image,-w/2,-h,w,h+tail);
   return true
 }
 return {draw}
})();

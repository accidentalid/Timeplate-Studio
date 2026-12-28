'use strict';
// The editor, the wrist preview and the sprite compiler share these primitives.
// X/Y always denote the centre, except for hands where they denote the pivot.
const StudioDraw=(()=>{
 const M=StudioModel,{clamp}=M,N=M.paper,R=Math.PI/180,cv=Faces.canvas;
 const cycleFrame=(a,i,assets)=>a.preset==='custom'?assets.get(a.frames[i])?.canvas:StudioCelestial.frame(a.preset,i);
 const circle=(c,x,y,r,col)=>{if(r<=0)return;c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()};
 function poly(c,points,color){c.beginPath();for(const [x,y] of points)c.lineTo(x,y);c.closePath();c.fillStyle=color;c.fill()}
 function line(c,x,y,X,Y,col,width=1){c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()}
 function round(c,x,y,w,h,r,fill,border,bw=0){
   c.beginPath();c.roundRect(x,y,w,h,Math.min(r,w/2,h/2));
   if(fill){c.fillStyle=fill;c.fill()}
   if(border&&bw){c.strokeStyle=border;c.lineWidth=bw;c.stroke()}
 }
 function dash(c,a,width){
   if(a.dash==='dash')c.setLineDash([Math.max(4,width*3),Math.max(3,width*1.8)]);
   if(a.dash==='dots'){c.lineCap='round';c.setLineDash([.05,Math.max(3,width*2.3)])}
 }
 function stroke(c,a,width,col){
   c.save();c.lineWidth=width;c.globalAlpha*=a.strokeAlpha/100;c.strokeStyle=col;
   dash(c,a,width);c.stroke();c.restore()
 }
 function text(c,a,str,x,y,w,color,px=a.size,align='center',assets){
   c.save();
   const alpha=c.globalAlpha;c.globalAlpha*=a.fillAlpha/100;
   if(StudioDigits.draw(c,a,str,x,y,w,color,px,align,assets)){c.restore();return}
   const weight=a.family==='heavy'&&!a.fontRef&&!a.systemFont?Math.max(800,a.weight):a.weight;
   c.font=weight+' '+px+'px '+StudioFonts.family(a,assets);
   c.letterSpacing=(a.spacing||0)+'px';
   c.fillStyle=color;c.textBaseline='middle';c.textAlign=align;
   const params=[str,x+(a.spacing||0)/2,y+px*.035,Math.max(1,w)];
   if(a.strokeWidth&&!a.digits&&a.family!=='segments'){
     c.save();c.globalAlpha=alpha*a.strokeAlpha/100;c.lineWidth=a.strokeWidth;c.lineJoin='round';
     c.strokeStyle=a.strokeColor;c.strokeText(...params);c.restore()
   }
   c.fillText(...params);c.restore()
 }
 let groundKey,ground;
 function background(d){
   const key=[d.surface,d.texture,d.shade,d.intensity,d.density,d.tilt].join('/');
   if(ground&&groundKey===key)return ground;
   groundKey=key;
   const s={...Art.template(0),surface:d.surface,texture:d.texture,tint:d.shade};
   if(StudioSurfaces.isNew(d.texture)){
     const layer=StudioSurfaces.finish(d);
     if(d.intensity===100)return ground=layer;
     ground=cv();const g=ground.getContext('2d');g.fillStyle=d.surface;g.fillRect(0,0,N,N);
     g.globalAlpha=d.intensity/100;g.drawImage(layer,0,0);return ground
   }
   if(!['carbon','ocean'].includes(d.texture)){ground=Art.ground(s,null);return ground}
   ground=cv();const c=ground.getContext('2d');c.fillStyle=d.surface;c.fillRect(0,0,N,N);
   if(d.texture==='ocean'){
     const sky=c.createRadialGradient(168,83,8,208,88,385);
     ['#adf4ff2a','#7dc8ed09','#06111955','#030e1ebd'].forEach((color,i)=>sky.addColorStop(i/3,color));
     c.fillStyle=sky;c.fillRect(0,0,N,N);
     for(let i=0;i<125;i++){c.beginPath();c.arc(234,234,11+i*1.8,0,Math.PI*2);c.strokeStyle='#e9f5ee09';c.lineWidth=.7;c.stroke()}
     c.save();c.translate(234,234);
     for(let k=0;k<360;k++){c.rotate(Math.PI/180);line(c,0,-189,0,-232,k%2?'#e5f4ff0f':'#03121d28',1)}
     c.restore();
   }else{
     c.fillStyle='#ffffff0a';for(let y=0;y<468;y+=6)for(let x=y%12?0:3;x<468;x+=6)c.fillRect(x,y,2,2);
   }
   return ground;
 }
 function local(a){
   if(a.type==='hand'){
     if(a.asset)return [-a.w*a.axisX/100,-a.h*a.axisY/100,a.w,a.h];
     return [-a.w/2,-a.h,a.w,a.h+a.tail];
   }
   return [-a.w/2,-a.h/2,a.w,a.h];
 }
 const smooth=a=>a.type==='hand'&&a.hand==='sec'&&a.motion==='sweep';
 const angle=(a,t,dim=false)=>a.rotation+(a.type!=='hand'?0:a.hand==='hour'?Math.round((t.getHours()%12*60+t.getMinutes())*a.hourFrames/720)*360/a.hourFrames:a.hand==='min'?t.getMinutes()*6:t.getSeconds()*6+(!dim&&smooth(a)?Math.floor(t.getMilliseconds()*15/1000)*.4:0));
 function corners(a,deg){
   const [x,y,w,h]=local(a),s=Math.sin(deg*R),c=Math.cos(deg*R);
   return [[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(([u,v])=>[a.x+u*c-v*s,a.y+u*s+v*c]);
 }
 function extent(pts){
   const xx=pts.map(p=>p[0]),yy=pts.map(p=>p[1]);
   const left=Math.min(...xx),top=Math.min(...yy),right=Math.max(...xx),bottom=Math.max(...yy);
   return {left,top,right,bottom,w:right-left,h:bottom-top,x:(right+left)/2,y:(top+bottom)/2}
 }
 const bounds=(a,t)=>extent(corners(a,angle(a,t)));
 const union=(items,t)=>extent(items.flatMap(a=>corners(a,angle(a,t))));
 const alphaCache=new WeakMap();
 function imageBox(a,src){
   if(a.fit==='stretch')return [-a.w/2,-a.h/2,a.w,a.h];
   const cover=a.fit==='cover',scale=(cover?Math.max:Math.min)(a.w/src.width,a.h/src.height)*(cover?a.cropZoom/100:1);
   const w=scale*src.width,h=scale*src.height;
   return [-a.w/2+(a.w-w)*a.cropX/100,-a.h/2+(a.h-h)*a.cropY/100,w,h]
 }
 function hit(a,t,x,y,assets){
   if(!a.opacity)return false;
   const r=angle(a,t)*R,co=Math.cos(r),si=Math.sin(r);
   const u=(x-a.x)*co+(y-a.y)*si,v=(a.x-x)*si+(y-a.y)*co;
   if(a.type==='meter'&&a.dial!=='bar'){
     const dx=2*u/a.w,dy=2*v/a.h,rho=Math.hypot(dx,dy);
     if(a.dial==='pointer')return rho<=1.07;
     const angle=(Math.atan2(dx,-dy)/R-a.start+720)%360;
     return rho<=1.04&&rho>=1-2*(a.thickness+5)/Math.min(a.w,a.h)&&(angle<=a.sweep+2||angle>358)
   }
   if(a.type==='shape'&&a.face==='rect'&&(!a.solid||!a.fillAlpha)&&Math.abs(u)<a.w/2-a.thickness-4&&Math.abs(v)<a.h/2-a.thickness-4)return false;
   if(a.type==='cycle'||a.type==='image'&&assets?.has(a.asset)){
     if(Math.abs(u)>a.w/2||Math.abs(v)>a.h/2)return false;
     if(a.clip==='ellipse'&&Math.hypot(2*u/a.w,2*v/a.h)>1)return false;
     if(a.clip==='round'){
       const r=Math.min(a.w/2,a.h/2,a.radius);
       if(Math.hypot(Math.max(0,Math.abs(u)-a.w/2+r),Math.max(0,Math.abs(v)-a.h/2+r))>r)return false
     }
     if(a.type==='cycle'&&a.preset!=='custom')return true;
     const src=a.type==='cycle'?cycleFrame(a,StudioCycles.index(a,t),assets):assets.get(a.asset).canvas;
     if(!src)return false;
     const [left,upper,bw,bh]=imageBox(a,src);
     const i=Math.floor((u-left)*src.width/bw),j=Math.floor((v-upper)*src.height/bh);
     if(i<0||i>=src.width||j<0||j>=src.height)return false;
     if(!alphaCache.has(src)){
       const {data}=src.getContext('2d').getImageData(0,0,src.width,src.height),alpha=new Uint8Array(data.length/4);
       for(let k=0;k<alpha.length;k++)alpha[k]=data[4*k+3];
       alphaCache.set(src,alpha)
     }
     return alphaCache.get(src)[j*src.width+i]>=12
   }
   if(a.type==='ticks'||a.type==='numbers'||(a.type==='shape'&&a.face==='circle')){
     const rho=Math.hypot(u*2/a.w,v*2/a.h);
     const rim=a.type==='ticks'?Math.max(a.length,a.mini)+5:a.type==='numbers'?a.size+2:a.thickness+5;
     return rho<=(a.type==='numbers'?1+(a.size+4)/a.w:1.04)&&(a.solid&&a.fillAlpha||rho>=1-rim*2/a.w);
   }
   const [l,top,w,h]=local(a),pad=a.type==='hand'?6:2;
   return u>=l-pad&&v>=top-pad&&u<=l+w+pad&&v<=top+h+pad;
 }
 function hand(c,a,ink,fill){
   if(StudioHandcraft.draw(c,a,ink,fill))return;
   const w=a.w/2,h=a.h,b=a.tail,tip=Math.min(21,h*.23);
   if(a.style==='hair'){
     c.fillStyle=ink;c.fillRect(-w,-h,2*w,h+b);
     if(b>10){round(c,-w*1.65,b*.46,w*3.3,b*.54,w*.5,ink);circle(c,0,-h*.83,Math.min(6,w*2.4),ink)}
   }else if(a.style==='leaf'){
     c.beginPath();c.moveTo(0,-h);c.bezierCurveTo(1.34*w,-h*.68,1.24*w,-h*.2,0,b);
     c.bezierCurveTo(-1.24*w,-h*.2,-1.34*w,-h*.68,0,-h);c.fillStyle=ink;c.fill();
   }else if(a.style==='arrow'){
     poly(c,[[0,-h],[w,-h+tip],[w*.28,-h+tip],[w*.28,b],[-w*.28,b],[-w*.28,-h+tip],[-w,-h+tip]],ink)
   }else{
     const tipY=a.style==='baton'?3:tip;
     poly(c,[[0,-h],[w,-h+tipY],[w*.7,b],[-w*.7,b],[-w,-h+tipY]],ink);
     if(h>34&&w>3)poly(c,[[0,-h+6],[w*.58,-h+tipY+4],[w*.42,-Math.min(25,h*.4)],[-w*.42,-Math.min(25,h*.4)],[-w*.58,-h+tipY+4]],fill);
   }
 }
 function ticks(c,a,ink){
   c.save();c.scale(a.w/440,a.h/440);
   for(let i=0;i<a.count;i++){
     const major=i%a.major===0,w=major?a.thickness:a.gap,len=major?a.length:a.mini;
     if(i<a.highlight&&major)poly(c,[[-w*1.6,-220],[w*1.6,-220],[0,-220+len]],a.accent);
     else if(len>0&&w>0)c.fillStyle=i<a.highlight?a.accent:ink,c.fillRect(-w/2,-220,w,len);
     c.rotate(2*Math.PI/a.count);
   }c.restore()
 }
 function numbers(c,a,ink,assets){
   const romans=['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'];
   for(let i=0;i<12;i++){
     if((a.skip&(1<<((i+11)%12)))||(a.marks==='four'&&i%3!==0))continue;
     const r=i*30*R,x=Math.sin(r)*a.w*.5,y=-Math.cos(r)*a.h*.5;
     if(a.marks==='index'){
       c.save();c.translate(x,y);c.rotate(r);
       round(c,-a.size*.18,-a.size*.5,a.size*.36,a.size,2,ink);
       c.globalAlpha*=a.fillAlpha/100;round(c,-a.size*.1,-a.size*.42,a.size*.2,a.size*.84,1,a.fill);
       c.restore();
     }else{
       const s=a.marks==='roman'?romans[i]:a.marks==='minutes'?String(i*5).padStart(2,'0'):String(i||12);
       text(c,a,s,x,y,Math.min(87,a.w*.22),ink,a.size,'center',assets);
     }
   }
 }
 function meter(c,a,pct,ink){
   const w=a.w,h=a.h,frac=pct==null?0:clamp(pct/100,0,1);
   const accent=!a.mask&&a.source==='battery'&&pct!=null&&pct<=a.highlight?'#f95b3f':ink;
   const track=a.mask?'#00000000':a.fill;
   if(a.dial==='bar'){
     if(!a.mask)round(c,-w/2,-h/2,w,h,h/2,track);
     if(frac)round(c,-w/2,-h/2,w*frac,h,h/2,accent);return
   }
   c.save();c.scale(w/Math.min(w,h),h/Math.min(w,h));
   const weight=Math.min(a.thickness||1,Math.min(w,h)/3),r=Math.max(1,(Math.min(w,h)-weight)/2);
   const t0=(a.start-90)*R,span=a.sweep*R;
   function arc(start,len,col){
     if(len<=0)return;
     c.beginPath();c.arc(0,0,r,start,start+len);c.strokeStyle=col;c.lineWidth=weight;c.stroke()
   }
   if(a.dial==='segments'){
     for(let k=0;k<a.count;k++)arc(t0+k*span/a.count,span*.69/a.count,(k+.5)/a.count<=frac?accent:track)
   }else{
     c.lineCap='round';if(!a.mask)arc(t0,span,track);arc(t0,span*frac,accent);
     if(a.dial==='pointer'){
       for(let j=0;j<=10;j++){
         const p=t0+span*j/10,k=r-weight;
         line(c,k*Math.cos(p),k*Math.sin(p),(k-4)*Math.cos(p),(k-4)*Math.sin(p),a.accent,1.2);
       }
       if(pct!=null){
         c.rotate(t0+span*frac+Math.PI/2);
         poly(c,[[0,-r+weight],[3,4],[-3,4]],a.accent);
         circle(c,0,0,4.6,accent);circle(c,0,0,1.8,a.fill);
       }
     }
   }c.restore()
 }

 const xform=(x,y,r)=>[Math.round(x*Math.cos(r)-y*Math.sin(r)),Math.round(x*Math.sin(r)+y*Math.cos(r))];
 // Split variable-width runs into glyph slots so the runtime only changes frame IDs.
 function split(a){
   if(!['time','date'].includes(a.type))return [a];
   const rows=a.type==='time'?({row:['HH:MM'],stack:['HH','MM'],hh:['HH'],mm:['MM'],ss:['SS'],hms:['HH:MM:SS']})[a.layout]:
      ({md:['mm/DD'],dm:['DD/mm'],day:['DD'],month:['mm']})[a.calendar];
   const parts=[],keys={H:'hour',M:'min',S:'sec',m:'month',D:'day'};
   for(const [i,line] of rows.entries()){
     const n=line.length,scale=Math.min(1,a.w/(Array.from(line,v=>(keys[v] ? .63 : .32)*a.size).reduce((p,q)=>p+q,0)+Math.max(0,a.spacing)*(n-1)));
     const gap=clamp(a.spacing,-a.size*.15,32)*scale;
     const cs=Array.from(line,v=>Math.max(3,Math.round((keys[v] ? .63 : .32)*a.size*scale)));
     let x=-(cs.reduce((s,v)=>s+v,0)+(n-1)*gap)/2;
     for(let j=0;j<n;j++){
       const char=line[j],w=cs[j],key=keys[char],hh=a.h/rows.length;
       const [dx,dy]=xform(x+w/2,(i-(rows.length-1)/2)*hh,a.rotation*R);
       const glyph={...a,type:'glyph',key:key?key+(line[j-1]===char?'_lo':'_hi'):'',content:char,w,h:Math.ceil(hh),size:Math.min(a.size,Math.ceil(hh*.94)),x:a.x+dx,y:a.y+dy,spacing:0};
       parts.push(glyph);x+=w+gap;
     }
   }
   return parts;
 }
 const stepsWidth=a=>Math.max(1,Math.min(Math.floor(a.w/a.slots),Math.ceil(a.size*.62+a.spacing)));
 const number=(n,lo,hi)=>typeof n==='number'&&Number.isFinite(n)&&n>=lo&&n<=hi?Math.round(n):null;
 function reading(a,t,stats){
   if(a.type==='cycle')return StudioCycles.index(a,t);
   if(a.type==='glyph'&&a.key){
     const [key,half]=a.key.split('_'),value=({hour:t.getHours(),min:t.getMinutes(),sec:t.getSeconds(),day:t.getDate(),month:t.getMonth()+1})[key];
     return half==='hi'?Math.floor(value/10):value%10
   }
   if(a.type==='weekday')return t.getDay();
   if(a.type!=='meter'&&a.type!=='value')return null;
   if(a.source==='battery')return number(stats.battery,0,100);
   if(a.source==='steps'){
     const steps=number(stats.steps,0,999999);
     if(steps===null)return null;
     return a.type==='meter'?Math.min(100,Math.round(steps*100/a.goal)):steps
   }
   const [lo,hi]=M.readings[a.source];return number(stats[a.source],lo,hi)
 }
 function paint(c,a,deg,v,dim,assets){
   const w=a.w,h=a.h,ink=dim?(a.nightColor||a.color):a.color;
   c.save();c.translate(a.x,a.y);c.rotate(deg*R);
   c.globalAlpha*=a.opacity/100*(dim?a.night/100:1);
   if(a.asset||a.type==='cycle'){
     const img=a.type==='cycle'?cycleFrame(a,v,assets):assets.get(a.asset)?.canvas;
     if(img){
       c.imageSmoothingQuality='high';
       if(a.type!=='hand'){
         const border=Math.min(a.strokeWidth,w-1,h-1);
         const mask=bw=>{
           c.beginPath();
           if(a.clip==='ellipse')c.ellipse(0,0,(w-bw)/2,(h-bw)/2,0,0,2*Math.PI);
           else if(a.clip==='round')c.roundRect(-(w-bw)/2,-(h-bw)/2,w-bw,h-bw,Math.max(0,a.radius-bw/2));
           else c.rect(-(w-bw)/2,-(h-bw)/2,w-bw,h-bw)
         };
         mask(0);c.clip();c.drawImage(img,...imageBox(a,img));
         if(border){mask(border);stroke(c,a,border,a.strokeColor)}
       }else c.drawImage(img,...local(a))
     }
     c.restore();return;
   }
   switch(a.type){
     case 'ticks':ticks(c,a,ink);break;
     case 'numbers':numbers(c,a,ink,assets);break;
     case 'shape':
       if(a.face==='line'){
         c.beginPath();c.moveTo(-w/2,0);c.lineTo(w/2,0);stroke(c,a,Math.max(1,a.thickness),ink)
       }
       else{
         const bw=Math.min(a.thickness,w-1,h-1);
         c.beginPath();
         if(a.face==='circle')c.ellipse(0,0,(w-bw)/2,(h-bw)/2,0,0,Math.PI*2);
         else c.roundRect(-(w-bw)/2,-(h-bw)/2,w-bw,h-bw,Math.min(a.radius,(w-bw)/2,(h-bw)/2));
         if(a.solid){
           let fill=a.fill;
           if(a.gradient==='linear'||a.gradient==='radial'){
             const cos=Math.cos(a.gradientAngle*R),sin=Math.sin(a.gradientAngle*R);
             const extent=(Math.abs(w*cos)+Math.abs(h*sin))/2,dx=cos*extent,dy=sin*extent;
             fill=a.gradient==='linear'?c.createLinearGradient(-dx,-dy,dx,dy):c.createRadialGradient(0,0,0,0,0,Math.max(w,h)/2);
             fill.addColorStop(0,a.fill);fill.addColorStop(1,a.accent)
           }
           c.save();c.globalAlpha*=a.fillAlpha/100;c.fillStyle=fill;c.fill();c.restore()
         }
         if(bw)stroke(c,a,bw,ink)
       }break;
     case 'hand':hand(c,a,ink,a.fill);break;
     case 'pin':
       circle(c,0,0,w/2,ink);circle(c,0,0,w/2-a.thickness,a.fill);circle(c,0,0,w*.115,ink);break;
     case 'meter':meter(c,a,v,ink);break;
     case 'weekday':text(c,a,v===null?'--':(a.weekLang==='zh'?['周日','周一','周二','周三','周四','周五','周六']:['SUN','MON','TUE','WED','THU','FRI','SAT'])[v],0,0,w,ink,Math.min(h,a.size),'center',assets);break;
     case 'glyph':text(c,a,a.key?String(v):a.content,0,0,w,ink,a.size,'center',assets);break;
     case 'text':text(c,a,a.content,(a.align==='left'?-1:a.align==='right'?1:0)*w/2,0,w,ink,Math.min(h,a.size),a.align,assets);break;
     case 'value':{
       if(a.source==='steps'){
         const ad=stepsWidth(a),s=v===null||String(v).length>a.slots?'-'.repeat(Math.min(2,a.slots)):String(v);
         const start=Math.max(0,(a.slots-s.length)*ad);
         let x=Math.round(-a.slots*ad/2)+(a.align==='left'?0:a.align==='right'?start:Math.round(start/2));
         for(const ch of s){
           text(c,{...a,spacing:0},ch,x+ad/2,0,ad,ink,Math.min(a.size,h),'center',assets);x+=ad;
         }
       }else{
         const suffix=!a.unit?'':M.readings[a.source][2];
         text(c,a,(v===null?'--':v)+suffix,(a.align==='left'?-1:a.align==='right'?1:0)*w/2,0,w,ink,Math.min(h,a.size),a.align,assets)
       }break;
     }
   }
   c.restore()
 }
 const visible=(a,dim)=>dim?a.aod:a.lit;
 function render(d,assets,canvas,t,stats,dim=false){
   const c=canvas.getContext('2d');c.save();c.scale(canvas.width/N,canvas.height/N);
   c.fillStyle='#000';c.fillRect(0,0,N,N);
   if(!dim)c.drawImage(background(d),0,0);
   for(const layer of d.layers)if(visible(layer,dim))for(const a of split(layer))paint(c,a,angle(a,t,dim),reading(a,t,stats),dim,assets);
   c.restore();return canvas
 }
 function picture(a,deg,v,dim,assets){
   const extra=a.type==='hand'?Math.max(3,Math.min(a.w,14)):a.type==='glyph'||a.type==='value'||a.type==='weekday'?Math.ceil(.24*a.size+(a.strokeWidth||0)/2)+2:3;
   // All frames of an arc share a window. A narrow gauge should not cost
   // hundreds of full-dial transparent PNGs. Include the ends and extrema.
   let b=extent(corners(a,deg));
   if(a.type==='meter'&&['ring','segments'].includes(a.dial)&&a.sweep<360){
     const n=Math.min(a.w,a.h),weight=Math.min(a.thickness||1,n/3),r=Math.max(1,(n-weight)/2);
     const pad=Math.ceil((weight/2+1)*Math.max(a.w,a.h)/n),points=[];
     const rad=deg*R,co=Math.cos(rad),si=Math.sin(rad);
     for(let i=0;i<=a.sweep;i+=1){
       const t=(a.start+i-90)*R,u=r*a.w/n*Math.cos(t),w=r*a.h/n*Math.sin(t);
       points.push([a.x+u*co-w*si,a.y+u*si+w*co])
     }
     const span=extent(points);
     b={left:Math.max(b.left,span.left-pad),top:Math.max(b.top,span.top-pad),right:Math.min(b.right,span.right+pad),bottom:Math.min(b.bottom,span.bottom+pad)}
   }
   // Keep an identical window for every frame. Large, rotated backgrounds
   // never need pixels outside the watch display.
   const edge=v=>a.type==='cycle'?clamp(v,0,N):v;
   const x=edge(Math.floor(b.left)-extra),y=edge(Math.floor(b.top)-extra);
   const w=edge(Math.ceil(b.right)+extra)-x,h=edge(Math.ceil(b.bottom)+extra)-y;
   if(w<=0||h<=0)throw Error('请将「'+a.name+'」移回表盘内');
   const c=cv(w,h),g=c.getContext('2d');
   g.translate(-x,-y);paint(g,a,deg,v,dim,assets);return {canvas:c,x,y}
 }
 return {angle,smooth,local,bounds,union,corners,visible,hit,render,paint,background,picture,split,stepsWidth,reading,number};
})();

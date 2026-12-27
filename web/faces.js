/* Original artwork and sprite renderer. All positions in enginewf design pixels. */
'use strict';
const Faces = (()=>{
 const N=468,C=234,rad=Math.PI/180;
 function canvas(w=N,h=N) {
   const c=document.createElement('canvas');c.width=w;c.height=h;return c;
 }
 function disk(ctx,x,y,r,color){ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=color;ctx.fill()}
 function plate(ctx,stops,x1=0,y1=0,x2=0,y2=N){
   let gr=ctx.createLinearGradient(x1,y1,x2,y2);
   for(const [offset,col] of stops)gr.addColorStop(offset,col);
   ctx.fillStyle=gr;ctx.fillRect(0,0,N,N);
 }
 function rng(seed){return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}}
 function lake(){
   const c=canvas(),g=c.getContext('2d'),rand=rng(1011);
   plate(g,[[0,'#17374a'],[.28,'#627e88'],[.49,'#e1b08d'],[.625,'#ffca88'],[.63,'#e2ad74'],[.85,'#406470'],[1,'#102931']]);
   const glow=g.createRadialGradient(295,231,0,295,231,141);
   glow.addColorStop(0,'#ffd37fda');glow.addColorStop(1,'#ffc78c00');g.fillStyle=glow;g.fillRect(0,0,N,302);
   disk(g,295,230,28,'#fff1ba');
   function ridge(points,color,haze){
     g.beginPath();g.moveTo(0,294);
     for(let j=1;j<points.length;j++){
       const [a,b]=points[j-1],[x,y]=points[j];
       for(let t=0;t<x-a;t++)g.lineTo(a+t,b+(y-b)*t/(x-a)+Math.sin((a+t)/7)*1.9+rand()*haze);
     }
     g.lineTo(N,294);g.closePath();g.fillStyle=color;g.fill();
   }
   ridge([[0,180],[51,200],[104,174],[142,196],[163,177],[190,213],[228,244],[240,230],[282,257],[359,222],[397,186],[467,191],[469,195]],'#887a74',4);
   ridge([[0,152],[39,182],[74,155],[105,194],[148,207],[175,233],[222,257],[269,270],[345,239],[384,226],[438,173],[469,187]],'#49606a',3);
   ridge([[0,168],[56,214],[99,218],[133,248],[191,269],[245,281],[320,270],[351,254],[410,232],[469,178]],'#214450',4);
   ridge([[0,216],[47,234],[115,258],[192,282],[243,292],[335,284],[395,260],[469,240]],'#16343c',2);
   g.save();g.beginPath();g.rect(0,294,N,N-294);g.clip();g.translate(0,588);g.scale(1,-1);g.globalAlpha=.6;g.drawImage(c,0,0);g.restore();
   for(let i=0;i<1400;i++){
     let x=rand()*N,y=294+rand()*174;
     g.fillStyle=Math.abs(x-295)<rand()*44?'#ffdf9ab3':(rand()<.5?'#dcf5f52e':'#152e3950');
     g.fillRect(x,y,2+rand()*15,.35+rand()*1.2);
   }
   for(let i=0;i<140;i++){
     let x=rand()*N, y=366+75*Math.sin(x*.008)+rand()*42, h=(1.05-Math.sin(x*.007))*rand()*96+9;
     g.fillStyle='#0b252b';g.fillRect(x-h*.13,y,h*.26,180);
     for(let j=0;j<7;j++) {
       let u=y-h+j*h*.13,w=h*(.034+j*.015);
       g.beginPath();g.moveTo(x,u);g.lineTo(x-w,u+h*.28);g.lineTo(x+w,u+h*.28);g.fill();
     }
   }
   return c;
 }
 function dial(light){
   const c=canvas(),g=c.getContext('2d');
   const gr=g.createRadialGradient(160,130,8,C,C,340);
   gr.addColorStop(0,light?'#fffae8':'#244f48');gr.addColorStop(1,light?'#dfd2b1':'#071d1b');
   g.fillStyle=gr;g.fillRect(0,0,N,N);
   g.translate(C,C);
   const ink=light?'#163335':'#ecd7ac';
   for(let i=0;i<60;i++){
     const major=i%5===0;
     g.fillStyle=ink;g.globalAlpha=major?1:.65;
     g.fillRect(major?-3:-1,-211,major?6:2,major?22:9);
     g.rotate(Math.PI/30);
   }
   g.globalAlpha=1;g.strokeStyle=ink;
   for(let r of [219,180]){g.beginPath();g.arc(0,0,r,0,2*Math.PI);g.lineWidth=.85;g.stroke()}
   g.textAlign='center';g.textBaseline='middle';g.fillStyle=ink;
   if(light){
     g.font='bold 36px Georgia,serif';
     for(let n=1;n<=12;n++)g.fillText(n,Math.sin(n*Math.PI/6)*155,-Math.cos(n*Math.PI/6)*155+1);
   }else{
     g.font='bold 39px Georgia,serif';
     for(const [s,x,y] of [['12',0,-149],['3',153,2],['6',0,155],['9',-153,2]])g.fillText(s,x,y);
     g.save();g.translate(0,-85);g.rotate(Math.PI*.25);g.fillRect(-6,-6,12,12);g.restore();
   }
   g.font='13px Georgia,serif';g.fillText('T I M E P L A T E',0,88);
   return c;
 }
 const built={};
 function demo(key){return built[key]||(built[key]=key==='lake'?lake():dial(key==='ivory'))}
 function background(s,source){
   const c=canvas(),g=c.getContext('2d'),img=source||demo(s.demo);
   const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height,z=N/Math.min(w,h)*s.zoom;
   g.fillStyle='#060c0c';g.fillRect(0,0,N,N);g.translate(C+s.dx,C+s.dy);g.rotate(s.rotate*rad);
   g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
   g.drawImage(img,-w*z/2,-h*z/2,w*z,h*z);return c;
 }
 function hand(angle,L,wide,style,col,dim){
   const dx=Math.sin(angle)*L,dy=-Math.cos(angle)*L;
   const pad=wide+8, ox=Math.floor(Math.min(dx,0))-pad,oy=Math.floor(Math.min(dy,0))-pad;
   const c=canvas(Math.ceil(Math.abs(dx))+pad*2+2,Math.ceil(Math.abs(dy))+pad*2+2),g=c.getContext('2d');
   g.translate(-ox,-oy);g.rotate(angle);g.fillStyle=col;g.strokeStyle=dim?col:'#00000059';g.lineWidth=dim?2:1.5;
   const w=wide/2;
   g.beginPath();
   if(style==='leaf'){
     g.moveTo(0,-L);g.quadraticCurveTo(w*1.9,-L*.47,w*.48,6);g.lineTo(-w*.48,6);
     g.quadraticCurveTo(-w*1.9,-L*.47,0,-L);
   }else{
     g.moveTo(-w,6);g.lineTo(-w,-L+w);g.lineTo(0,-L);g.lineTo(w,-L+w);g.lineTo(w,6);
   }
   g.closePath();if(!dim)g.fill();g.stroke();
   if(!dim&&style==='baton'){g.fillStyle=col==='#152727'?'#d8c38b':'#29403c';g.fillRect(-w*.43,-L+wide,w*.86,L*.53)}
   return {image:c,off:[ox,oy]};
 }
 function glyph(ch,px,w,s,dim){
   const c=canvas(w,Math.ceil(px*1.32)),g=c.getContext('2d');
   g.font=(s.font==='serif'?'bold '+px+'px Georgia,serif':'bold '+px+'px Arial,sans-serif');
   g.textAlign='center';g.textBaseline='middle';g.fillStyle=dim?'#9aacab':s.color;
   if(!dim){g.shadowColor=s.color==='#152727'?'#ffffffad':'#000a';g.shadowBlur=4;g.shadowOffsetY=1}
   g.fillText(ch,w*.5,c.height*.53,w-2);return c;
 }
 function layers(s,time,dim=false,all=false){
   const sprites=[],items=[],hour=time.getHours(),min=time.getMinutes();
   const add=c=>sprites.push(c)-1, item=(type,key,ids,x,y)=>{const t={type,key,ids,x:Math.round(x),y:Math.round(y)};items.push(t);return t};
   const addStatic=(key,c,x,y)=>item('static',key,[add(c)],x,y);
   if(s.mode==='analog'){
     for(const [key,count,length,width,current] of [['hour',144,110,14,Math.round((hour%12*60+min)/5)%144],['min',60,163,9,min]]){
       const slot=item('hand',key,[],C,C);slot.offs=[];
       for(let i=0;i<(all?count:1);i++){
         const h=hand((all?i:current)*Math.PI*2/count,length*s.length,width,s.style,dim?'#b6bfb4':s.color,dim);
         slot.ids.push(add(h.image));slot.offs.push(h.off);
       }
     }
     const p=canvas(24,24),g=p.getContext('2d');
     disk(g,12,12,10,dim?'#9bafaa':s.color);disk(g,12,12,5,dim?'#070908':'#d2814d');addStatic('pin',p,C-12,C-12);
   }else{
     const px=s.size,y=s.ty,x=s.tx;
     for(const isTime of [true,false]){
       const fs=isTime?px:Math.round(px*.45),w=Math.round(fs*.61)+2,sw=Math.round(fs*.34)+2;
       const chars=Array.from({length:10},(_,j)=>add(glyph(String(j),fs,w,s,dim)));
       let X=x-(4*w+sw)/2,Y=y+(isTime?-px*.92:px*.22);
       const keys=isTime?['hour_hi','hour_lo','min_hi','min_lo']:['month_hi','month_lo','day_hi','day_lo'];
       for(let j=0;j<4;j++){
         if(j===2){addStatic(isTime?'colon':'slash',glyph(isTime?':':'/',fs,sw,s,dim),X,Y);X+=sw}
         item('digits',keys[j],chars,X,Y);X+=w;
       }
     }
   }
   return {items,sprites};
 }
 function compose(s,bg,time,dim=false){
   const c=canvas(),g=c.getContext('2d');
   if(dim){g.fillStyle='#000';g.fillRect(0,0,N,N)}else g.drawImage(bg,0,0);
   const {items,sprites}=layers(s,time,dim);
   const fields={hour:time.getHours(),min:time.getMinutes(),month:time.getMonth()+1,day:time.getDate()};
   for(const t of items){
     let x=t.x,y=t.y,id=t.ids[0];
     if(t.type==='digits'){let [name,pos]=t.key.split('_');id=t.ids[pos==='hi'?Math.floor(fields[name]/10):fields[name]%10]}
     if(t.type==='hand'){x+=t.offs[0][0];y+=t.offs[0][1]}
     g.drawImage(sprites[id],x,y);
   }
   return c;
 }
 return {canvas,background,demo,layers,compose,N};
})();

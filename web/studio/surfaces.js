'use strict';
// All finishes are drawn locally at watch resolution. No photographs, fonts
// or remote resources are needed. Every random sample has a fixed seed.
const StudioSurfaces=(()=>{
 const extra={rose:'玑镂花盘',hobnail:'巴黎钉纹',cotes:'日内瓦条纹',perlage:'鱼鳞打磨',satin:'缎面拉丝',
   clous:'蜂巢压纹',twill:'斜纹碳纤',ripple:'潮汐波纹',tapis:'方格浮雕',shell:'珍珠母贝',nebula:'星屑矿砂',silk:'流光绸缎'};
 const names={plain:'纯色',ocean:'海蓝拉丝',...extra,sun:'放射纹',paper:'细砂纸',carbon:'碳纤点阵',mist:'雾光',lake:'湖光风景'};
 const cache=new Map(),N=468,TAU=2*Math.PI;
 const isNew=k=>Object.hasOwn(extra,k);
 function finish(d){
   const key=[d.surface,d.texture,d.tilt,d.density].join('/');
   if(cache.has(key))return cache.get(key);
   const result=Faces.canvas(),c=result.getContext('2d'),z=d.density/100;
   let seed=7331;
   const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296};
   const poly=(col,...points)=>{
     c.beginPath();for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);c.closePath();c.fillStyle=col;c.fill()
   };
   const grad=(x,y,u,v,palette)=>{
     const g=c.createLinearGradient(x,y,u,v);
     palette.forEach((color,i)=>g.addColorStop(i/(palette.length-1),color));return g
   };
   function path(points,color,width,dy=0){
     c.beginPath();for(const [x,y] of points)c.lineTo(x,y+dy);
     c.lineWidth=width;c.strokeStyle=color;c.stroke()
   }
   function grid(step,height,fn,offset=0){
     for(let y=-Math.ceil(350/height);y<=Math.ceil(350/height);y++)
       for(let x=-Math.ceil(350/step);x<=Math.ceil(350/step);x++)fn(x*step+(y%2?offset:0),y*height,x,y)
   }
   c.fillStyle=d.surface;c.fillRect(0,0,N,N);
   c.translate(234,234);c.rotate(d.tilt*Math.PI/180);
   c.fillStyle=grad(-236,-218,222,218,['#ffffff21','#f7f2e90d','#00051014','#0207114d']);c.fillRect(-340,-340,680,680);
   const type=d.texture;
   if(type==='rose'){
     const step=4.8/z,petals=14;
     for(let r=17;r<396;r+=step){
       const ring=[];
       for(let a=0;a<=1152;a++){
         const t=a*TAU/1152,f=r+Math.min(21,r*.115)*Math.sin(t*petals+r*.027);
         ring.push([f*Math.cos(t),f*Math.sin(t)])
       }
       path(ring,'#02081169',1.32);path(ring,'#fffce339',.77,.93);
     }
     for(let j=0;j<petals;j++){
       c.rotate(TAU/petals);c.beginPath();c.moveTo(0,0);c.bezierCurveTo(7,118,102,193,166,290);
       c.strokeStyle='#ffffff20';c.lineWidth=.7;c.stroke()
     }
   }else if(type==='hobnail'||type==='tapis'){
     const tile=(type==='hobnail'?13:23)/z,h=tile/2;
     grid(tile,tile,(x,y)=>{
       const m=type==='hobnail'?0:h*.71;
       poly('#ffffff38',x-h,y-h,x+h,y-h,x+m,y-m,x-m,y-m);
       poly('#eef9ff1b',x-h,y-h,x-m,y-m,x-m,y+m,x-h,y+h);
       poly('#080e1c52',x+h,y-h,x+m,y-m,x+m,y+m,x+h,y+h);
       poly('#05091189',x-h,y+h,x+h,y+h,x+m,y+m,x-m,y+m);
       if(m){
         c.fillStyle=grad(x-m,y-m,x+m,y+m,['#fff7e924','#0000000d','#11162339']);c.fillRect(x-m,y-m,m*2,m*2);
         c.fillStyle='#ffffff18';for(let k=-m;k<m;k+=2.8)c.fillRect(x-m,y+k,2*m,.6)
       }
     })
   }else if(type==='cotes'||type==='satin'){
     const step=(type==='cotes'?42:320)/z;
     for(let x=-Math.ceil(340/step)*step;x<340;x+=step){
       c.fillStyle=grad(x,0,x+step,0,['#02081438','#ebf4ff0a','#fbf1e623','#fef3e414','#1219231c','#05071259']);c.fillRect(x,-340,step+.3,680);
       const w=type==='cotes'?1.7/z:1.1/z;
       for(let y=-340;y<=340;y+=w){
         const bend=type==='cotes'?12/z:1.4;
         c.strokeStyle=rand()>.5?'#fffbf532':'#00071a40';c.globalAlpha=.2+.79*rand();
         c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+step/2,y-bend,x+step,y);c.lineWidth=.7;c.stroke();
       }
       c.globalAlpha=1
     }
   }else if(type==='perlage'){
     const r=23/z;
     const metal=Faces.canvas(Math.ceil(2*r+2),Math.ceil(2*r+2)),g=metal.getContext('2d');
     g.translate(r+1,r+1);g.beginPath();g.arc(0,0,r,0,TAU);g.clip();g.fillStyle=d.surface;g.fillRect(-r,-r,r*2,r*2);
     for(let j=0;j<160;j++){
       const a=j*TAU/160;g.strokeStyle=Math.cos(2*a+.4)>0?'#fff8e5':'#000612';
       g.globalAlpha=.33*Math.abs(Math.cos(2*a+.4));g.lineWidth=2;g.beginPath();g.moveTo(0,0);g.lineTo(r*Math.cos(a),r*Math.sin(a));g.stroke();
     }
     g.globalAlpha=1;for(let i=1;i<r;i+=2){g.beginPath();g.arc(0,0,i,0,TAU);g.strokeStyle='#fcfcf620';g.stroke()}
     grid(r*1.18,r*.91,(x,y)=>c.drawImage(metal,x-r-1,y-r-1),r*.59)
   }else if(type==='twill'){
     const w=8/z;
     grid(w,w,(x,y,i,j)=>{
       c.save();c.translate(x,y);if(((i+j+400)%4)<2)c.rotate(Math.PI/2);
       c.fillStyle=grad(-w/2,0,w/2,0,['#02030898','#16171a40','#fbf9ec24','#00000060']);
       c.fillRect(-w*.51,-w*.51,w*1.02,w*1.02);
       c.fillStyle='#00091645';for(let a=-2;a<3;a++)c.fillRect(a*w/5,-w*.5,.67,w);c.restore()
     })
   }else if(type==='clous'){
     const r=11/z,w=r*Math.sqrt(3);
     grid(w,r*1.5,(x,y)=>{
       const pts=Array.from({length:7},(_,i)=>[x+Math.sin(i*TAU/6)*r,y+Math.cos(i*TAU/6)*r]);
       path(pts,'#00071057',2);path(pts,'#eff6ff24',.9,.92)
     },w/2)
   }else if(type==='ripple'||type==='silk'){
     const silk=type==='silk';
     for(let i=-395;i<395;i+=(silk?1.55:6.8)/z){
       const pts=[];
       for(let x=-342;x<=345;x+=3){
         const y=silk?i+32*Math.sin(x/78+i/52)+16*Math.cos(x/43-i/112):i+Math.sin(x*z/13+i*.03)*3.9+Math.cos(x*z/25-i*.04)*5.4;
         pts.push([x,y])
       }
       if(silk){
         c.globalAlpha=.24+.76*Math.abs(Math.sin(i*z/17));
         path(pts,Math.sin(i*z/17)>0?'#fff1dd45':'#0305177c',1.1)
       }else{path(pts,'#03061671',2.2);path(pts,'#f3fffa32',.86,1.2)}
     }
     c.globalAlpha=1
   }else if(type==='shell'){
     for(let k=0;k<170*z;k++){
       const v=rand()*TAU,distance=Math.sqrt(rand())*360,rad=(22+rand()*85)/z;
       c.save();c.translate(Math.cos(v)*distance,Math.sin(v)*distance);c.rotate(v+rand()*2);
       c.scale(1,.15+rand()*.4);
       const g=c.createRadialGradient(0,0,0,0,0,rad);
       g.addColorStop(0,['#f39fea50','#6dfbd950','#f8e2b354','#627dd94d','#e7fdff67'][k%5]);g.addColorStop(1,'#d1dbeb00');
       c.fillStyle=g;c.fillRect(-rad,-rad,rad*2,rad*2);c.restore()
     }
   }else if(type==='nebula'){
     for(let k=0;k<21000*z;k++){
       const x=rand()*680-340,y=rand()*680-340,q=rand(),w=q>.994?1.7:q>.9?1.06:.75;
       c.fillStyle=q>.994?'#f9e0a1':q>.87?'#ffd5a282':q>.53?'#fff8e231':'#02041761';c.fillRect(x,y,w,w)
     }
   }
   const shade=c.createRadialGradient(-44,-84,38,0,0,255);
   shade.addColorStop(0,'#fffadc08');shade.addColorStop(.72,'#06081807');shade.addColorStop(1,'#0306115c');
   c.fillStyle=shade;c.fillRect(-340,-340,680,680);
   if(cache.size>=7)cache.delete(cache.keys().next().value);
   cache.set(key,result);return result
 }
 return {names,isNew,finish}
})();

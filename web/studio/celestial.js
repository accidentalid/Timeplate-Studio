'use strict';
// Original artwork for the two built-in picture sequences. Only the finished
// sprites travel to the watch. Keep the most recently used canvases in the editor.
const StudioCelestial=(()=>{
 const cache=new Map(),N=468,C=N/2,tau=2*Math.PI;
 function random(seed){
   return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
 }
 function gradient(g,...colors){
   colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g
 }
 function disk(c,x,y,r,fill){
   c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=fill;c.fill()
 }
 function glow(c,x,y,r,...colors){
   c.fillStyle=gradient(c.createRadialGradient(x,y,0,x,y,r),...colors);
   c.fillRect(x-r,y-r,r*2,r*2)
 }
 function stars(c){
   const rand=random(879);
   for(let i=0;i<260;i++){
     const x=rand()*N,y=rand()*N,r=.45+rand()**4*1.6;
     disk(c,x,y,r,i%3?'#e6effcb3':'#ffdfa7cb')
   }
   for(const [x,y,r] of [[109,110,10],[306,59,8],[371,119,5],[76,249,7],[401,281,10],[140,385,7],[288,415,5],[51,49,6],[400,416,10],[209,163,9]]){
     glow(c,x,y,2*r,'#fff1c07c','#ffdb8222','#ffdb8200');
     c.beginPath();
     for(let i=0;i<8;i++){
       const d=i%2?r*.21:r;
       c.lineTo(x+d*Math.cos(i*tau/8)*.77,y+d*Math.sin(i*tau/8))
     }
     c.fillStyle='#ffe3ac';c.fill()
   }
 }

 // Reuse a fixed relief map so the seas and craters stay in place while
 // the direction of the incident light changes over a lunation.
 const radius=142,side=radius*2;
 let terrain;
 function lunarSurface(){
   const img=Faces.canvas(side,side),c=img.getContext('2d'),rand=random(832);
   c.fillStyle='#fafafa';c.fillRect(0,0,side,side);c.translate(radius,radius);
   for(const [x,y,w,h] of [[-82,-19,45,57],[-42,-62,44,39],[-102,36,22,34],[-46,18,21,22],[46,-72,27,27],[68,-33,40,25],[109,-57,15,19],[100,6,24,24],[58,14,15,14]]){
     for(let j=0;j<5;j++){
       c.beginPath();
       for(let i=0;i<55;i++){
         const a=i*tau/55,k=.77+rand()*.26+.095*Math.sin(5*a+j);
         c.lineTo(x+w*k*Math.cos(a),y+h*k*Math.sin(a))
       }
       c.fillStyle='#19191910';c.fill()
     }
   }
   for(let i=0;i<44;i++){
     const a=rand()*tau,d=rand()*103;
     c.beginPath();c.moveTo(-19,91);c.lineTo(-19+d*Math.cos(a),91+d*Math.sin(a));c.lineTo(-16,91);
     c.fillStyle='#ffffff88';c.fill()
   }
   for(let i=0;i<730;i++){
     const x=i?rand()*side-radius:-18,y=i?rand()*side-radius:91,r=i ? .7+rand()**6*5 : 8;
     disk(c,x,y,r,'#ffffffaa');disk(c,x,y-r*.18,r*.83,'#1a1a1a3d');disk(c,x+r*.14,y,r*.64,'#ffffff82')
   }
   return c.getImageData(0,0,side,side).data
 }
 function moon(c,index){
   c.fillStyle=gradient(c.createRadialGradient(C,C,radius-1,C,C,257),'#466aae','#183563','#060d23');c.fillRect(0,0,N,N);
   stars(c);
   const angle=index*tau/30,sunX=Math.sin(angle),sunZ=-Math.cos(angle);
   if(!terrain)terrain=lunarSurface();
   const tile=Faces.canvas(side,side),g=tile.getContext('2d'),pixels=g.createImageData(side,side),p=pixels.data;
   for(let y=0;y<side;y++)for(let x=0;x<side;x++){
     const u=(x+.5)/radius-1,v=(y+.5)/radius-1,r2=u*u+v*v;
     if(r2>1)continue;
     const k=(y*side+x)*4,z=Math.sqrt(1-r2),light=Math.max(0,u*sunX+z*sunZ);
     const strength=Math.sqrt(light),albedo=terrain[k]/255;
     p[k]=(26+229*Math.min(1,strength*1.47))*albedo;
     p[k+1]=(43+201*strength)*albedo;
     p[k+2]=(69+140*light)*albedo;
     p[k+3]=255
   }
   g.putImageData(pixels,0,0);c.drawImage(tile,C-radius,C-radius);
   c.beginPath();c.arc(C,C,radius,0,tau);c.lineWidth=1.3;c.strokeStyle='#ffe7b8a8';c.stroke()
 }

 // Interpolate the sky, horizon, distant slopes and water independently.
 const palettes=[
   [0, 0x050b22,0x172f59,0x6577a4,0x283961,0x111e41,0x091328],
   [4, 0x0a1230,0x263f6d,0xa8809e,0x414879,0x19274e,0x0b1633],
   [5, 0x212449,0x725e91,0xffaa72,0x935c73,0x392f58,0x171e39],
   [6, 0x374273,0xde8282,0xffda83,0xc16650,0x653450,0x28223e],
   [8, 0x245889,0x76b1cf,0xffe2ab,0x859bac,0x416083,0x102e50],
   [12,0x0d457e,0x50a5ce,0xc4edf2,0x72abbe,0x276382,0x0c3453],
   [16,0x1f4d80,0x74a6c9,0xffdfa2,0x8b91a4,0x315477,0x122c4b],
   [18,0x452753,0xe86659,0xffbe55,0xa44a49,0x4c2144,0x1b1735],
   [19,0x201939,0x674579,0xf27558,0x753857,0x311e46,0x10122d],
   [20,0x110d2a,0x292e5b,0x9a597a,0x422954,0x221b39,0x0e0f25],
   [24,0x050b22,0x172f59,0x6577a4,0x283961,0x111e41,0x091328]
 ];
 function colorsAt(hour){
   const i=palettes.findIndex(p=>p[0]>hour),a=palettes[i-1],b=palettes[i],t=(hour-a[0])/(b[0]-a[0]);
   return a.slice(1).map((v,k)=>{
     const rgb=[16,8,0].map(n=>Math.round((v>>n&255)*(1-t)+(b[k+1]>>n&255)*t));
     return 'rgb('+rgb.join(',')+')'
   })
 }
 function sun(c,hour){
   const [top,sky,haze,far,mid,near]=colorsAt(hour),rand=random(233),horizon=284;
   const angle=(hour-6)*tau/24,x=C-125*Math.cos(angle),y=249-140*Math.sin(angle);
   c.fillStyle=gradient(c.createLinearGradient(0,0,0,horizon),top,sky,haze);
   c.fillRect(0,0,N,horizon);
   if(hour<7||hour>17){
     c.save();c.globalAlpha=Math.min(1,(Math.abs(hour-12)-5)/3);stars(c);c.restore()
   }
   if(hour>=5&&hour<=19){
     glow(c,x,y,176,'#ffe99ef5','#ffcf7b61','#ffe0ae00');
     if(hour>=6&&hour<=18)disk(c,x,y,41,gradient(c.createLinearGradient(0,y-41,0,y+41),'#fffde8','#fff09d'));
   }
   function ridge(points,bottom,color){
     c.beginPath();c.moveTo(0,bottom);
     for(let i=1;i<points.length;i++){
       const [l,a]=points[i-1],[r,b]=points[i];
       const steps=Math.ceil(Math.abs(r-l)/2);
       for(let j=0;j<steps;j++){
         const u=l+(r-l)*j/steps;
         c.lineTo(u,a+(b-a)*j/steps+2*Math.sin(u*.3)+rand()*4)
       }
       c.lineTo(r,b)
     }
     c.lineTo(N,bottom);c.closePath();c.fillStyle=color;c.fill()
   }
   ridge([[0,209],[59,243],[83,223],[133,262],[181,210],[201,229],[221,218],[260,258],[301,231],[352,269],[423,212],[470,227]],horizon,far);
   ridge([[0,187],[84,242],[120,252],[165,275],[218,246],[257,278],[318,256],[363,270],[412,226],[470,186]],horizon,mid);
   c.fillStyle=gradient(c.createLinearGradient(0,horizon,0,N),haze,mid,near);c.fillRect(0,horizon,N,N-horizon);
   for(let i=0;i<540;i++){
     const u=rand()*N,v=rand()*(N-horizon),len=rand()*24+4;
     const shines=Math.abs(u+len/2-x)<12+rand()*(48-v*.09)&&hour>=6&&hour<=18;
     c.fillStyle=shines?'#fff8c9ed':i%2?'#111d3b29':'#f7f2fa27';
     c.fillRect(u,horizon+v,len,rand()*1.5+.5)
   }
   ridge([[0,233],[66,269],[118,281],[159,304],[0,316],[0,470],[468,470],[468,332],[299,311],[375,279],[428,257],[470,219]],N,near)
 }
 function frame(kind,index){
   const key=kind+'/'+index;
   if(cache.has(key))return cache.get(key);
   const canvas=Faces.canvas();
   (kind==='moon'?moon:sun)(canvas.getContext('2d'),index);
   if(cache.size>=6)cache.delete(cache.keys().next().value);
   cache.set(key,canvas);return canvas
 }
 return {frame}
})();

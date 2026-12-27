'use strict';
// One transparent row, ten equal cells, left to right 0…9. The watch receives
// the resulting glyph sprites, never a system font or a font interpreter.
const StudioDigits=(()=>{
 const sheets=new Map(),tinted=new WeakMap();
 const valid=canvas=>!!canvas&&canvas.width>=20&&canvas.width%10===0&&canvas.height>=2;
 function sheet(weight=700){
   if(sheets.has(weight))return sheets.get(weight);
   const cv=Faces.canvas(600,106),c=cv.getContext('2d');
   const shapes=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
   const points={a:[30,7,0],b:[53,30,1],c:[53,76,1],d:[30,99,0],e:[7,76,1],f:[7,30,1],g:[30,53,0]};
   const wide=StudioModel.clamp(3.2+(weight-300)*.0048,3,6.1);
   c.fillStyle='#ffffff';
   for(let n=0;n<10;n++)for(const key of shapes[n]){
     const [x,y,d]=points[key],len=21;
     c.save();c.translate(n*60+x,y);c.rotate(d*Math.PI/2);c.beginPath();
     for(const p of [[-len,0],[-len+wide,-wide],[len-wide,-wide],[len,0],[len-wide,wide],[-len+wide,wide]])c.lineTo(...p);
     c.closePath();c.fill();c.restore()
   }
   if(sheets.size>8)sheets.clear();
   sheets.set(weight,cv);return cv
 }
 function tint(canvas,color){
   const last=tinted.get(canvas);
   if(last?.color===color)return last.result;
   const result=Faces.canvas(canvas.width,canvas.height),g=result.getContext('2d');
   g.drawImage(canvas,0,0);g.globalCompositeOperation='source-in';g.fillStyle=color;g.fillRect(0,0,result.width,result.height);
   tinted.set(canvas,{color,result});return result
 }
 function draw(c,a,str,x,y,w,color,px,align,assets){
   const builtin=!a.digits&&a.family==='segments';
   if(!builtin&&!a.digits)return false;
   if(str===':'&&a.type==='glyph'){
     c.fillStyle=color;
     for(const z of [-1,1]){
       c.beginPath();c.arc(x,y+z*px*.19,Math.max(.6,Math.min(w*.29,px*.047)),0,2*Math.PI);c.fill()
     }
     return true
   }
   if(!/\d/.test(str))return false;
   const bitmap=builtin?sheet(a.weight):assets?.get(a.digits)?.canvas;
   if(!valid(bitmap))return false;
   const src=builtin||a.recolor?tint(bitmap,color):bitmap;
   const cw=src.width/10,ch=src.height,pxH=px*.87,pxW=pxH*cw/ch;
   const gap=Math.max(-pxW*.15,a.spacing||0);
   c.save();c.textAlign='left';c.textBaseline='middle';c.font=a.weight+' '+px*.77+'px '+StudioFonts.family(a,assets);c.letterSpacing='0px';
   const chars=Array.from(str),widths=chars.map(k=>/\d/.test(k)?pxW:c.measureText(k).width);
   const total=widths.reduce((m,n)=>m+n,0)+(chars.length-1)*gap;
   const factor=Math.min(1,w/Math.max(total,1));
   let at=x-(align==='left'?0:align==='right'?1:.5)*total*factor;
   c.fillStyle=color;c.imageSmoothingQuality='high';
   chars.forEach((k,i)=>{
     const width=widths[i]*factor;
     if(/\d/.test(k))c.drawImage(src,+k*cw,0,cw,ch,at,y-pxH/2,width,pxH);
     else if(width>0)c.fillText(k,at,y+px*.035,width);
     at+=width+gap*factor;
   });
   c.restore();return true
 }
 function verify(doc,assets){
   for(const a of doc.layers)if(a.digits)StudioModel.check(valid(assets.get(a.digits)?.canvas),'数字图条请按 0 至 9 横向排成等宽的 10 格，宽度为 10 的倍数。');
 }
 return {draw,valid,sheet,verify};
})();

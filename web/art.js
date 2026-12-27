'use strict';
const Art=(()=>{
 const cv=Faces.canvas,N=468,C=234,TAU=2*Math.PI, rad=Math.PI/180;
 const base={mode:'analog',style:'sword',ink:'#202528',surface:'#eee9db',texture:'paper',markers:'arabic',track:'fine',hands:'#222629',inlay:'#fcf6e4',accent:'#f15c22',hourLen:116,minLen:169,handWidth:100,showSec:true,showDate:true,showLogo:true,inscription:'TIMEPLATE',dialText:'AUTOMATIC',tint:12,zoom:1,rotate:0,dx:0,dy:0,photoOn:false,datePos:'right',size:90,font:'bold',tx:234,ty:125,stack:false,aod:60,markSize:100,showHands:true,showTicks:true,showNums:true,brandY:148};
 const presets=[
  {name:'极地远征',desc:'象牙白底搭配炭黑数字，橙色秒针在悬浮刻度上移动。三点位保留日历窗。'},
  {name:'脉冲竞速',mode:'data',sport:'track',accent:'#c5f542',desc:'荧光色运动仪表。拖动步数、心率与电量，观察进度环和对应读数。'},
  {name:'深海潜航',surface:'#0a3655',texture:'sun',ink:'#e6f4f6',hands:'#a3bccc',inlay:'#ffffff',accent:'#6ad9ff',track:'dive',markers:'index',style:'baton',dialText:'OCEAN  •  200 M',desc:'深海蓝放射纹、潜水刻度圈和立体夜光棒形针。息屏时保留低亮指针与日期。'},
  {name:'暮色湖光',mode:'digital',ink:'#fffaf2',showLogo:false,showTicks:false,showNums:false,texture:'lake',size:86,ty:129,desc:'数字悬在山脊之上。可直接拖动时间和日期，替换成自己的风景或宠物照片。'},
  {name:'松影鎏金',texture:'sun',surface:'#19453b',markers:'four',track:'classic',ink:'#edd3a1',hands:'#e3bb7c',inlay:'#fff1c6',accent:'#d79b56',style:'leaf',showSec:false,showDate:false,dialText:'',desc:'松绿色太阳纹搭配金色柳叶针和四方时标，保留大面积留白。'},
  {name:'琥珀矩阵',mode:'data',sport:'matrix',accent:'#ffa143',desc:'复古液晶仪表。时间与模拟运动、天气数据分区显示，切到息屏查看简化版。'},
  {name:'紫雾霓虹',mode:'digital',texture:'mist',surface:'#342352',ink:'#f3e8ff',accent:'#ccb6ff',stack:true,size:136,tx:234,ty:222,showTicks:false,showLogo:false,showNums:false,font:'wide',desc:'大号双行数字和柔和光带，支持换色、调字号与自由排版。'},
  {name:'午夜航线',surface:'#181c1d',ink:'#e0f9de',hands:'#ccedd6',inlay:'#222727',accent:'#e98147',track:'classic',markers:'roman',texture:'plain',style:'thin',datePos:'bottom',dialText:'',desc:'黑色素面、罗马数字与纤细指针。日历窗在六点位，换成十二点检查重合。'}
 ];
 function template(i){let {desc,...p}=presets[i];return {...base,original:i,...p}}
 function design(i){return {...template(i),suffix:Packager.suffix()}}
 const disk=(g,x,y,r,c)=>{g.beginPath();g.arc(x,y,r,0,TAU);g.fillStyle=c;g.fill()};
 const line=(g,r,col,w=1)=>{g.strokeStyle=col;g.lineWidth=w;g.beginPath();g.arc(0,0,r,0,TAU);g.stroke()};
 function path(g,points,fill){g.fillStyle=fill;g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill()}
 function text(g,msg,x,y,f,c,spacing=0,max=360){g.save();g.fillStyle=c;g.font=f;g.textAlign='center';g.textBaseline='middle';if('letterSpacing' in g)g.letterSpacing=spacing+'px';g.fillText(msg,x,y,max);g.restore()}
 let dust;
 function grain(g){
   if(!dust){
    dust=cv();const x=dust.getContext('2d'),p=x.createImageData(N,N);let seed=215;
    for(let i=0;i<p.data.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const v=seed>>>24;p.data[i]=p.data[i+1]=p.data[i+2]=v;p.data[i+3]=21}
    x.putImageData(p,0,0)
   }g.drawImage(dust,0,0);
 }
 function ground(s,img){
   const c=cv(),g=c.getContext('2d');
   g.fillStyle=s.surface;g.fillRect(0,0,N,N);
   if(s.texture==='lake'||(img&&s.photoOn)){
     const pic=img&&s.photoOn?img:Faces.demo('lake');
     const z=N/Math.min(pic.width,pic.height)*s.zoom;
     g.save();g.translate(C+s.dx,C+s.dy);g.rotate(s.rotate*rad);
     g.imageSmoothingQuality='high';g.drawImage(pic,-pic.width*z/2,-pic.height*z/2,pic.width*z,pic.height*z);g.restore();
     g.fillStyle='rgba(0,0,0,'+s.tint/100+')';g.fillRect(0,0,N,N);
   } else if(s.texture==='sun'){
     const k=g.createConicGradient(.5,C,C);
     ['#ffffff04','#00000049','#ffffff33','#00000066','#ffffff07','#00000028','#ffffff21','#00000050','#ffffff04'].forEach((c,i)=>k.addColorStop(i/8,c));
     g.fillStyle=k;g.fillRect(0,0,N,N);g.save();g.translate(C,C);g.lineWidth=.5;
     for(let i=0;i<1210;i++){g.strokeStyle=i%2?'#ffffff0f':'#00000012';g.beginPath();g.moveTo(0,0);g.lineTo(0,238);g.stroke();g.rotate(TAU/1210)}
     g.restore()
   }else if(s.texture==='paper'){
      grain(g);let k=g.createRadialGradient(148,114,20,234,234,247);k.addColorStop(0,'#ffffff29');k.addColorStop(.87,'#ffffff00');k.addColorStop(1,'#0000002c');g.fillStyle=k;g.fillRect(0,0,N,N)
   }else if(s.texture==='mist'){
      g.save();g.translate(C,C);g.rotate(-.65);
      for(let j=0;j<6;j++){
        const z=g.createLinearGradient(-230,0,230,0);z.addColorStop(0,'#cf93f708');z.addColorStop(.5,j%2===0?'#ca9dff80':'#9ab4ff99');z.addColorStop(1,'#ee9eef16');
        g.strokeStyle=z;g.lineWidth=15+j*7;g.beginPath();g.moveTo(-340,-240+j*60);g.bezierCurveTo(-50,-380+70*j,0,190+j*38,360,-60+j*44);g.stroke()
      }g.restore();grain(g)
   }return c
 }
 function indexes(g,s){
   const {ink,accent}=s, dive=s.track==='dive',fine=s.track==='fine', index=s.markers==='index',classic=s.track==='classic';
   g.save();g.translate(C,C);
   if(s.showTicks){
     if(dive){line(g,215,'#030f20',42);line(g,193,'#aad0e081',2);line(g,229,accent,1)}
     else if(fine){line(g,222,ink,1.2);line(g,197,ink+'90',.95)}
     else if(classic){line(g,216,ink+'9f',1);line(g,189,ink+'6d',.8)}
     for(let i=0;i<60;i++){
       const big=i%5===0;
       g.save();g.rotate(i*TAU/60);
       if(dive){
        if(big && i){text(g,String(i).padStart(2,'0'),0,-212,'bold 19px Arial',i<20?accent:ink)}
        else if(!i)path(g,[[-11,-222],[11,-222],[0,-199]],accent);
        else{g.fillStyle=i<15?accent:ink;g.fillRect(-1,-226,2,i<15?15:7)}
       }else{
        const w=big?(classic?4:6):(classic?1.3:2.1),r=classic?211:220;
        g.fillStyle=ink;
        if(!i&&fine)path(g,[[-9,-219],[9,-219],[0,-199]],accent);
        else g.fillRect(-w/2,-r,w,big?(classic?19:20):(classic?9:10));
        if(fine){g.fillStyle=ink+'b0';g.rotate(TAU/120);g.fillRect(-.6,-220,1.2,4.7)}
       }
       g.restore();
     }
   }
   if(s.showNums){
    for(let j=1;j<=12;j++){
      if(s.showDate && (s.datePos==='right'?j===3:j===6))continue;
      const r=(dive?161:classic?156:163),x=Math.sin(j*TAU/12)*r,y=-Math.cos(j*TAU/12)*r;
      if(index){
        g.save();g.rotate(j*TAU/12);g.fillStyle='#00000080';g.fillRect(-9,-181,19,32);
        g.fillStyle=ink;g.fillRect(-8,-183,16,31);g.fillStyle='#9eb6bd';g.fillRect(-6,-181,12,27);
        g.fillStyle=s.inlay;g.fillRect(-5,-180,10,25);
        if(j===12){g.fillStyle=s.surface;g.fillRect(-1,-184,2,34)}g.restore()
      }else{
        const roman=s.markers==='roman',four=s.markers==='four';
        if(four&&j%3!==0)continue;
        const num=roman?['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'][j-1]:j+'';
        const font=(roman?'500 ':four?'bold ':'800 ')+Math.round((roman?31:four?50:49)*s.markSize/100)+'px '+(four||roman?'Georgia,serif':'"Arial",sans-serif');
        text(g,num,x,y+2,font,ink,roman?-1:-1.9,roman?63:59);
      }
    }
   }
   if(s.showLogo){
     let y=s.brandY-C;
     g.save();g.translate(0,y-22);g.scale(.85,.85);
     path(g,[[-15,-6],[16,-6],[11,0],[-20,0]],ink);path(g,[[-3,2],[5,2],[-2,11],[-10,11]],accent);
     g.restore();
     text(g,s.inscription,1,y,'bold 14px Arial',ink,2.1,148);
     if(s.dialText){
       text(g,s.dialText,0,82,'italic bold 12px Arial',accent,1.2,136);
       let y=101;
       g.fillStyle=ink;g.fillRect(-17,y,34,1.3)
     }
   }
   if(s.showDate){
     const x=s.datePos==='right'?162:0,y=s.datePos==='right'?0:156;
     g.fillStyle=ink;g.fillRect(x-24,y-18,48,36);g.fillStyle=s.surface;g.fillRect(x-21,y-15,42,30);
   }
   g.restore();
 }
 function background(s,img){const c=ground(s,img);if(s.mode==='analog')indexes(c.getContext('2d'),s);return c}
 function hand(key,angle,L,w,s,dim){
   const sec=key==='second',tail=sec?50:18;
   let dx=Math.sin(angle),dy=-Math.cos(angle),x=Math.floor(Math.min(dx*L,-dx*tail)-w-6),y=Math.floor(Math.min(dy*L,-dy*tail)-w-6);
   let c=cv(Math.ceil(Math.abs(dx)*(L+tail)+w*2+13),Math.ceil(Math.abs(dy)*(L+tail)+w*2+13)),g=c.getContext('2d');
   g.translate(-x,-y);g.rotate(angle);
   const ink=dim?'#9ca6a8':s.hands,F=dim?'#050505':s.inlay;
   if(!dim){g.shadowColor='#0c0b0a70';g.shadowBlur=3;g.shadowOffsetY=2}
   if(sec){
     g.fillStyle=s.accent;g.fillRect(-1.6,-L,3.2,L+43);g.fillRect(-3.6,19,7.2,28);
     g.shadowColor='transparent';disk(g,0,-L+23,6,s.accent);disk(g,0,-L+23,2.6,s.inlay)
   }else if(s.style==='leaf'){
     g.fillStyle=ink;g.beginPath();g.moveTo(0,-L);g.quadraticCurveTo(w*1.8,-L*.58,0,14);g.quadraticCurveTo(-w*1.8,-L*.58,0,-L);g.fill()
   }else if(s.style==='thin'){
     g.fillStyle=ink;g.fillRect(-w*.22,-L,w*.44,L+13);disk(g,0,-L+19,w*.64,ink);disk(g,0,-L+19,w*.39,F)
   }else{
     const tip=s.style==='baton'?4:20;
     path(g,[[0,-L],[w,-L+tip],[w*.8,5],[0,12],[-w*.8,5],[-w,-L+tip]],ink);
     g.shadowColor='transparent';
     path(g,[[0,-L+9],[w*.50,-L+tip+7],[w*.45,-28],[-w*.45,-28],[-w*.50,-L+tip+7]],F);
     path(g,[[0,-L],[w,-L+tip],[w*.8,-5],[0,-12]],'#ffffff10')
   }
   return {image:c,off:[x,y]}
 }
 function glyph(ch,px,w,s,dim,small=false){
   const c=cv(w,Math.ceil(px*1.3)),g=c.getContext('2d'),font=s.font==='serif'?'Georgia,serif':s.font==='mono'?'Consolas,monospace':s.font==='wide'?'"Arial Black",Arial,sans-serif':'Arial,sans-serif';
   if(!dim&&s.mode==='digital'){g.shadowColor='#00000075';g.shadowOffsetY=2;g.shadowBlur=4}
   const k=Math.round(255*s.aod/100),col=dim?'rgb('+k+','+k+','+k+')':s.ink;
   text(g,ch,w/2,c.height*.53,(small?'bold ':s.font==='thin'?'400 ':'800 ')+px+'px '+font,col,0,w-1);
   return c
 }
 function layers(s,t,dim=false,all=false){
   const sprites=[],items=[];
   const add=c=>sprites.push(c)-1;
   const item=(type,key,ids,x,y)=>{const a={type,key,ids,x:Math.round(x),y:Math.round(y)};items.push(a);return a};
   const digits=(keys,x,y,px,sep)=>{
      const date=keys[0].startsWith('month')||keys[0].startsWith('day'),w=Math.ceil(px*.595)+1,sw=Math.ceil(px*.33)+2;
      const arr=Array.from({length:10},(_,i)=>add(glyph(i+'',px,w,s,dim,date)));
      let left=x-(keys.length*w+(sep?sw:0))/2,Y=y-Math.ceil(px*1.3)/2;
      for(let i=0;i<keys.length;i++){
        if(i===2&&sep){item('static',date?'slash':'colon',[add(glyph(sep,px,sw,s,dim,date))],left,Y);left+=sw}
        item('digits',keys[i],arr,left,Y);left+=w
      }
   };
   if(s.mode==='analog'){
     if(s.showDate)digits(['day_hi','day_lo'],s.datePos==='right'?396:C,s.datePos==='right'?C:390,24);
     const specs=[['hour',144,s.hourLen,11,Math.round((t.getHours()%12*60+t.getMinutes())/5)%144],['min',60,s.minLen,7,t.getMinutes()]];
     if(s.showSec&&!dim)specs.push(['second',60,207,7,t.getSeconds()]);
     for(const [key,count,len,w,index] of specs){
       const m=item('hand',key,[],C,C);m.offs=[];
       for(let i=0;i<(all?count:1);i++){
         const h=hand(key,(all?i:index)*TAU/count,len,Math.ceil(w*s.handWidth/100),s,dim);
         m.offs.push(h.off);m.ids.push(add(h.image));
       }
     }
     const pin=cv(32,32),p=pin.getContext('2d');
     disk(p,16,16,12,dim?'#96a5a4':s.hands);disk(p,16,16,7.5,dim?'#333':s.accent);disk(p,16,16,3,dim?'#000':s.inlay);
     item('static','pin',[add(pin)],C-16,C-16)
   }else{
     const {size:px,tx:x,ty:y}=s;
     if(s.stack){
       digits(['hour_hi','hour_lo'],x,y-px*.49,px);digits(['min_hi','min_lo'],x,y+px*.39,px)
     }else digits(['hour_hi','hour_lo','min_hi','min_lo'],x,y-px*.14,px,':');
     if(s.showDate)digits(['month_hi','month_lo','day_hi','day_lo'],x,y+(s.stack?px*1.01:px*.67),Math.round(px*(s.stack?.22:.37)),'/')
   }
   return {items,sprites};
 }
 function compose(s,bg,t,dim=false,data=null,canvas){
   const c=canvas||cv(),g=c.getContext('2d');
   if(s.mode==='data') { window.sportDial(c,s.sport,t,data,dim,s.accent);return c }
   if(dim){g.fillStyle='#000';g.fillRect(0,0,N,N)}else g.drawImage(bg,0,0);
   const {items,sprites}=layers(s,t,dim);
   const date={hour:t.getHours(),min:t.getMinutes(),month:t.getMonth()+1,day:t.getDate()};
   for(let a of items){
     let {x,y}=a,i=a.ids[0];
     if(a.type==='hand'){x+=a.offs[0][0];y+=a.offs[0][1]}
     if(a.type==='digits'){const [f,j]=a.key.split('_');i=a.ids[j==='hi'?Math.floor(date[f]/10):date[f]%10]}
     g.drawImage(sprites[i],x,y)
   }
   return c;
 }
 return {presets,template,design,background,compose,layers,ground};
})();

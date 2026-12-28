'use strict';
// Projects keep their own identity. The watch suffix is a separate, deliberately stable identifier.
const StudioModel=(()=>{
 const paper=468, mid=234,maxAssets=96,maxPixels=20e6;
 const uuid=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>v.toString(16).padStart(2,'0')).join('');
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 const units={ticks:'刻度环',numbers:'时标',shape:'形状',text:'文字',image:'图片',cycle:'动态图片',hand:'指针',time:'数字时间',date:'日期',value:'数据读数',meter:'进度仪表',pin:'轴帽',weekday:'星期'};
 const fields={battery:'电量',steps:'步数',temp:'气温',high:'最高温',low:'最低温',humidity:'湿度',heart:'心率'};
 const readings={battery:[0,100,'%'],steps:[0,999999,''],temp:[-99,99,'°C'],high:[-99,99,'°C'],low:[-99,99,'°C'],humidity:[0,100,'%'],heart:[20,250,' bpm']};
 const captions={battery:'POWER',steps:'STEPS',heart:'BPM',humidity:'HUM',temp:'TEMP',high:'HIGH',low:'LOW'};
 const colors=['#fbf5e9','#f8b87f','#fb7842','#e74a4e','#d6bb84','#a8edc1','#70cbee','#a4a3ff','#25343c','#111516'];
 const fonts={sans:'"TP Inter", sans-serif',heavy:'"TP Inter", sans-serif',mono:'"TP Mono", monospace',serif:'"TP Serif", serif',human:'"TP Condensed", sans-serif',chinese:'"Microsoft YaHei UI", sans-serif',segments:'"TP Condensed", sans-serif'};
 const enumerations={hand:['hour','min','sec'],style:['sword','baton','leaf','hair','arrow'],face:['circle','rect','line'],layout:['row','stack','hh','mm','ss','hms'],calendar:['day','md','dm','month'],family:Object.keys(fonts),source:Object.keys(fields),dial:['ring','pointer','bar','segments'],marks:['arabic','roman','four','index','minutes'],align:['left','center','right'],texture:['plain','paper','sun','mist','lake','ocean','carbon'],mode:['blank','analog','digital','hybrid'],weekLang:['en','zh']};
 const ranges={x:[-468,936],y:[-468,936],w:[2,1404],h:[2,1404],rotation:[-360,360],opacity:[1,100],night:[1,100],size:[6,226],spacing:[-5,40],weight:[300,900],thickness:[0,80],radius:[0,400],count:[2,180],major:[1,60],length:[1,110],mini:[0,99],gap:[0,40],tail:[0,135],axisX:[0,100],axisY:[0,100],start:[-360,360],sweep:[1,360],goal:[1,999999],slots:[1,6],highlight:[0,100],skip:[0,4095],hourFrames:[12,360],shade:[0,100]};
 const base={x:mid,y:mid,w:96,h:48,rotation:0,opacity:100,night:52,lit:true,aod:false,locked:false,color:'#f8f6ef',accent:'#ff7c44',fill:'#172530',group:'',groupName:''};
 Object.assign(enumerations,{texture:Object.keys(StudioSurfaces.names),fit:['stretch','cover','contain'],clip:['none','ellipse','round'],gradient:['solid','linear','radial'],dash:['solid','dash','dots'],motion:['tick','sweep']});
 Object.assign(ranges,{cropX:[0,100],cropY:[0,100],cropZoom:[100,500],gradientAngle:[-360,360],hourFrames:[12,720],
   opacity:[0,100],groupOpacity:[0,100],strokeAlpha:[0,100],fillAlpha:[0,100],strokeWidth:[0,32],intensity:[0,100],density:[40,220],tilt:[-180,180]});
 enumerations.style.push('facet','twist','skeleton');
 Object.assign(enumerations,{material:['plain','steel','gold','titanium'],period:Object.keys(StudioCycles.periods),preset:['moon','sun','custom']});
 const border={strokeWidth:0,strokeAlpha:100,strokeColor:'#10161c',dash:'solid'};
 const bitmap={ratio:true,fit:'stretch',clip:'none',radius:16,cropX:50,cropY:50,cropZoom:100,...border,strokeColor:'#ffede0'};
 const glyph={size:28,weight:700,family:'human',fontRef:'',systemFont:'',spacing:0,fillAlpha:100,...border};
 const customDigits={digits:'',recolor:false};
 const defaults={
   ticks:{w:440,h:440,count:60,major:5,length:18,mini:7,thickness:5,gap:2,highlight:0},
   numbers:{w:340,h:340,...glyph,...customDigits,size:37,marks:'arabic',skip:0},
   shape:{w:112,h:54,face:'rect',radius:12,thickness:1,solid:true,color:'#8297a0',fill:'#13252d',gradient:'solid',gradientAngle:90,accent:'#566971',fillAlpha:100,strokeAlpha:100,dash:'solid'},
   text:{...glyph,w:194,h:42,content:'TIMEPLATE',size:20,spacing:2,align:'center'},
   image:{w:180,h:180,asset:'',byVariant:false,...bitmap},
   cycle:{...bitmap,w:118,h:118,clip:'ellipse',fit:'cover',strokeWidth:2,strokeColor:'#d6b47c',preset:'moon',period:'moon'},
   hand:{hand:'hour',style:'sword',material:'plain',w:19,h:118,tail:20,axisX:50,axisY:86,asset:'',byVariant:false,compactHand:false,aod:true,fill:'#18262b',hourFrames:144,motion:'tick'},
   time:{...glyph,...customDigits,w:286,h:100,size:78,aod:true,layout:'row',family:'human'},
   date:{...glyph,...customDigits,w:100,h:34,size:24,aod:true,calendar:'md'},
   weekday:{...glyph,w:92,h:32,size:20,weekLang:'en'},
   pin:{w:22,h:22,thickness:4,aod:true,color:'#d7d4c8',fill:'#18252d'},
   value:{...glyph,...customDigits,w:110,h:38,size:26,source:'steps',unit:false,slots:6,align:'center'},
   meter:{w:116,h:116,source:'battery',dial:'ring',goal:10000,start:-128,sweep:256,thickness:6,count:30,fill:'#45535a',color:'#ff884d',accent:'#f6f2e9',highlight:15}
 };
 function layer(type,p={}){
   if(!Object.hasOwn(defaults,type))throw Error('不支持的图层类型');
   const o={...base,...defaults[type],type,name:units[type],...p,id:uuid()};
   if(type==='cycle'){o.frames=p.frames||[];o.times=p.times||[]}
   return o;
 }
 function doc(name,mode='blank',surface='#101a22',texture='plain'){
   return {uid:uuid(),suffix:Packager.suffix(),name,mode,surface,texture,shade:12,intensity:100,density:100,tilt:0,
     layers:[],assets:[],fonts:[],variants:[{name:'原色',marker:''}],current:0,bundle:true};
 }
 const hands=(ink='#f8f4e9',fill='#24333d',accent='#ff7043',style='sword',sec=true)=>[
   layer('hand',{name:'时针',color:ink,fill,style}),
   layer('hand',{name:'分针',hand:'min',w:13,h:172,color:ink,fill,style}),
   ...(sec?[layer('hand',{name:'秒针',hand:'sec',w:3,h:197,tail:43,color:accent,style:'hair',aod:false})]:[]),
   layer('pin',{name:'表轴',color:ink,fill:accent,w:19,h:19})
 ];
 function setGroup(parts,name){
   const group=uuid();for(const o of parts){o.group=group;o.groupName=name}
   return parts;
 }
 function makeWindow(source,x=234,y=326){
   const battery=source==='battery',steps=source==='steps',label=fields[source];
   if (battery)return setGroup([
     layer('shape',{name:'仪表底座',x,y,face:'circle',w:110,h:110,fill:'#0b1921',color:'#59707b',thickness:1}),
     layer('meter',{name:'电量指针',source,x,y,dial:'pointer',w:93,h:93,thickness:5,color:'#f78b54',accent:'#f2e3c2',fill:'#455963',start:-112,sweep:224}),
     layer('value',{name:'电量读数',source,x,y:y+23,w:70,h:23,size:17,unit:true,weight:600,spacing:0})
   ],'电量仪表');
   return setGroup([
     layer('shape',{name:'窗口边框',x,y,w:steps?92:82,h:52,radius:8,color:'#537180',fill:'#0a1923'}),
     layer('text',{name:'窗口标签',x,y:y-12,w:66,h:15,content:captions[source],family:'sans',weight:600,size:10,color:'#8babb9',spacing:2}),
     layer('value',{name:label+'读数',source,x,y:y+8,w:steps?83:73,h:27,size:20,unit:!steps&&source!=='heart',weight:600,color:'#faf1d9'})
   ],label+'窗口')
 }
 function make(kind,name='未命名表盘'){
   const d=doc(name,kind);
   if(kind==='analog')d.layers=[layer('ticks'),...hands()];
   if(kind==='digital')d.layers=[layer('time')];
   if(kind==='hybrid')d.layers=[layer('ticks'),layer('time',{size:35,w:135,h:50,y:329}),...hands()];
   return d;
 }
 function flagship(){
   const d=doc('远航计时','analog','#123546','ocean'),gold='#e9d2a1',white='#f7f1db',mark='#c1cfd0',dark='#102534';
   d.layers=[
    layer('shape',{name:'外圈轮廓',w:455,h:455,face:'circle',solid:false,thickness:1,color:'#6a8389'}),
    layer('ticks',{name:'分钟刻度',w:446,h:446,length:19,mini:8,thickness:5,gap:2,color:mark,accent:'#ff7a42',highlight:1}),
    layer('shape',{name:'内圈轮廓',w:396,h:396,face:'circle',solid:false,thickness:1,color:'#617b83'}),
    layer('numbers',{name:'阿拉伯时标',w:338,h:338,marks:'arabic',color:white,size:32,weight:600,family:'human',skip:4+256}),
    layer('text',{name:'品牌字标',content:'T I M E P L A T E',y:124,size:14,w:164,h:27,family:'sans',color:white,spacing:0}),
    layer('text',{name:'系列铭文',content:'MARINE   /   01',y:146,size:10,w:132,h:18,spacing:1,weight:500,color:gold}),
    ...makeWindow('temp',102,234),...makeWindow('steps',364,234),
    ...makeWindow('battery',234,320),
    ...hands(white,dark,'#ff7949','sword')];
   return d;
 }
 function template(i,input){
   const s=input||Art.template(i);
   const d=doc(s.name,s.mode==='analog'?'analog':'digital',s.surface,s.texture);
   if(input?.suffix)d.suffix=input.suffix;
   d.shade=s.tint;
   if(s.mode==='data')return StudioDesigns.instruments(d,s);
   const color=s.ink;
   if(s.showTicks)d.layers.push(layer('ticks',{color,accent:s.accent,highlight:1}));
   if(s.mode==='analog'){
     if(s.showNums)d.layers.push(layer('numbers',{marks:s.markers,color,w:330,h:330,skip:s.showDate?(s.datePos==='right'?4:32):0,size:Math.round((s.markers==='roman'?28:44)*s.markSize/100),family:['four','roman'].includes(s.markers)?'serif':'sans'}));
     if(s.showLogo){
       d.layers.push(layer('text',{name:'品牌',content:s.inscription,y:s.brandY,size:14,color}));
       if(s.dialText)d.layers.push(layer('text',{name:'副标',content:s.dialText,y:316,size:13,color:s.accent,spacing:1}));
     }
     if(s.showDate){
       const x=s.datePos==='right'?396:234,y=s.datePos==='right'?234:390;
       d.layers.push(...setGroup([layer('shape',{name:'日历窗',w:48,h:36,radius:1,thickness:3,x,y,color,fill:s.surface}),layer('date',{calendar:'day',w:38,h:32,size:24,x,y,color})],'日期窗口'));
     }
     // The legacy "thin" preset is a straight, very narrow baton.
     const thin=s.style==='thin';
     d.layers.push(...hands(s.hands,s.inlay,s.accent,thin?'baton':s.style,s.showSec));
     for(const o of d.layers)if(o.type==='hand'){o.h=o.hand==='hour'?s.hourLen:o.hand==='min'?s.minLen:o.h;o.w=Math.max(2,Math.round(o.w*s.handWidth/100))}
     if(thin)for(const o of d.layers)if(o.type==='hand'&&o.hand!=='sec')o.w=Math.max(2,Math.round(o.w*.31));
     if(!s.showHands)for(const o of d.layers)if(o.type==='hand'||o.type==='pin')o.lit=false;
   }else{
     const px=s.size;
     d.layers.push(layer('time',{x:s.tx,y:Math.round(s.ty-px*(s.stack?.05:.14)),w:Math.round(px*(s.stack?1.56:2.88)),h:Math.round(px*(s.stack?1.86:1.2)),layout:s.stack?'stack':'row',size:px,family:s.font==='wide'?'heavy':s.font==='bold'||s.font==='thin'?'sans':s.font,weight:s.font==='thin'?400:800,color}));
     if(s.showDate)d.layers.push(layer('date',{x:s.tx,y:Math.round(s.ty+px*(s.stack?1.01:.67)),color,size:Math.round(px*(s.stack?.22:.37)),h:42,w:148}))
   }
   for(const a of d.layers)if(a.aod){a.night=s.aod;if(d.surface==='#eee9db')a.nightColor='#c8c8c8'}
   return d;
 }

 const validID=x=>typeof x==='string'&&/^[a-f0-9]{24}$/.test(x);
 const hex=v=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v);
 function check(ok,why='工程结构无效或损坏'){if(!ok)throw Error(why)}
 function clean(v){
   check(v&&typeof v==='object'&&validID(v.uid)&&typeof v.suffix==='string'&&/^[A-F0-9]{10}$/.test(v.suffix));
   check(typeof v.name==='string'&&v.name.trim()&&v.name.length<=18&&hex(v.surface));
   check(enumerations.texture.includes(v.texture)&&enumerations.mode.includes(v.mode));
   check(Array.isArray(v.layers)&&v.layers.length<=72&&Array.isArray(v.assets)&&v.assets.length<=maxAssets);
   const d=doc(v.name,v.mode,v.surface,v.texture),seen=new Set(),media=new Set(),fontIds=new Set();
   d.uid=v.uid;d.suffix=v.suffix;d.shade=clamp(+v.shade||0,0,100);
   for(const a of v.assets){
     check(a&&validID(a.id)&&!media.has(a.id)&&typeof a.name==='string'&&a.name.length<=128);
     media.add(a.id);d.assets.push({id:a.id,name:a.name});
   }
   if(v.fonts!==undefined){
     check(Array.isArray(v.fonts)&&v.fonts.length<=8,'单个工程最多嵌入 8 款字体');
     for(const a of v.fonts){
       check(a&&validID(a.id)&&!media.has(a.id)&&!fontIds.has(a.id)&&typeof a.name==='string'&&a.name.length>0&&a.name.length<=128&&['ttf','otf','woff','woff2'].includes(a.ext),'工程字体信息不完整');
       fontIds.add(a.id);d.fonts.push({id:a.id,name:a.name,ext:a.ext});
     }
   }
   for(const a of v.layers){
     check(a&&typeof a.type==='string'&&Object.hasOwn(defaults,a.type)&&validID(a.id)&&!seen.has(a.id));
     const l=layer(a.type);l.id=a.id;seen.add(l.id);
     for(const k of Object.keys(l)){
       if(k==='id'||k==='type'||a[k]===undefined)continue;
       let z=a[k];check(typeof z===typeof l[k]);
       if(k==='frames'||k==='times'){check(Array.isArray(z)&&z.length<=32,'动态图片数量无效');z=z.slice()}
       else if(Object.hasOwn(ranges,k)){const [lo,hi]=ranges[k];check(Number.isFinite(z));z=clamp(Math.round(z),lo,hi)}
       else if(Object.hasOwn(enumerations,k))check(enumerations[k].includes(z));
       else if(['color','fill','accent','strokeColor'].includes(k))check(hex(z));
       else if(k==='fontRef')check(!z||fontIds.has(z),'找不到引用的工程字体');
       else if(k==='systemFont')check(!z||StudioFonts.validName(z),'系统字体名称无效');
       else if(k==='asset')check((!z&&a.type==='hand')||media.has(z),'工程中的图片素材缺失');
       else if(k==='digits')check(!z||media.has(z),'找不到自绘数字素材');
       else if(k==='group')check(!z||validID(z));
       else if(typeof z==='string')check(z.length<=120);
       l[k]=z;
     }
     if(l.type==='meter')check(['battery','steps'].includes(l.source));
     check(!l.fontRef||!l.systemFont,'请为图层选择一种字体来源');
     if(l.type==='image')check(media.has(l.asset),'图层引用了缺失的图片');
     if(a.byVariant)check('asset' in l,'只有图片或指针图层支持按配色选图');
     if(l.type==='cycle'){
       check(l.preset==='custom'?l.frames.every(id=>media.has(id)):
         !l.frames.length&&!l.times.length&&l.period===(l.preset==='sun'?'day':'moon'),'动态图片素材缺失或周期无效');
       check(StudioCycles.valid(l.period,StudioCycles.count(l),l.times),'请检查动态图片数量和切换时刻');
     }
     if(l.nightColor===undefined&&hex(a.nightColor))l.nightColor=a.nightColor;
     d.layers.push(l);
   }
   StudioPalette.read(v,d,media);
   return d;
 }
 const date=()=>new Date(2026,11,26,10,9,36),sim=()=>({battery:76,steps:6852,temp:23,high:29,low:17,heart:72,humidity:64});
 const stamp=when=>[when.getHours(),when.getMinutes(),when.getSeconds()].map(n=>String(n).padStart(2,'0')).join(':');
 return {paper,mid,maxAssets,maxPixels,units,fields,readings,captions,fonts,colors,defaults,ranges,layer,doc,make,hands,setGroup,makeWindow,flagship,template,uuid,clamp,clean,check,hex,validID,date,sim,stamp};
})();

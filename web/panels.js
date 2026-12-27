'use strict';
const Panels=(()=>{
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const row=(l,input,cls='')=>'<div class="propRow '+cls+'"><span>'+l+'</span>'+input+'</div>';
 const section=(key,label,html,open=true)=>'<details id="sec-'+key+'" class="block" '+(open?'open':'')+'><summary>'+label+ico('down',15)+'</summary>'+html+'</details>';
 const box=(key,label,html)=>'<div id="sec-'+key+'" class="block"><h3>'+label+'</h3>'+html+'</div>';
 const fmt=(v,unit)=>v+unit;
 const range=(k,l,v,min,max,unit='',step=1)=>row(l,'<div class="ctrl"><input type="range" aria-label="'+l+'" data-key="'+k+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+v+'" data-unit="'+unit+'" style="--percent:'+((v-min)/(max-min)*100)+'%"><output>'+fmt(v,unit)+'</output></div>','rangeline');
 const toggle=(k,l,v)=>row(l,'<input class="tgl" aria-label="'+l+'" data-key="'+k+'" type="checkbox" '+(v?'checked':'')+'>');
 const select=(k,l,v,opts)=>row(l,'<select aria-label="'+l+'" data-key="'+k+'">'+Object.entries(opts).map(([key,value])=>'<option value="'+key+'" '+(String(v)===key?'selected':'')+'>'+value+'</option>').join('')+'</select>');
 const picker=(k,v,l)=>'<label title="'+l+'" class="colorbox" style="background:'+v+'"><input aria-label="'+l+'" data-key="'+k+'" type="color" value="'+v+'"></label>';
 const color=(k,l,v)=>row(l,'<label class="lineColor">'+picker(k,v,l)+'<span>'+v.toUpperCase()+'</span></label>');
 const input=(k,l,v,len=15)=>row(l,'<input type="text" maxlength="'+len+'" aria-label="'+l+'" data-key="'+k+'" value="'+esc(v)+'">');
 const palette=(k,v,list)=>'<div class="pickset">'+list.map(c=>'<button aria-label="'+c+'" data-set="'+k+'" data-value="'+c+'" aria-pressed="'+(v===c)+'" style="--paint:'+c+'"></button>').join('')+'<label class="colorbox multi" title="自选颜色"><input type="color" aria-label="自选颜色" data-key="'+k+'" value="'+v+'"></label></div>';
 const choice=(k,v,opts,ex='')=>'<div class="choice '+ex+'">'+Object.entries(opts).map(([val,l])=>'<button aria-pressed="'+(String(v)===val)+'" data-set="'+k+'" data-value="'+val+'">'+l+'</button>').join('')+'</div>';
 const photoBtn=(s,img)=>'<button data-do="image" class="dashed">'+ico('image',16)+(img&&s.photoOn?'更换图片素材':'导入图片素材')+'</button>';
 const ctl=(action,label)=>'<button class="minor" data-do="'+action+'">'+label+'</button>';
 const handSvg=(path,mid='')=>'<svg viewBox="0 0 53 18"><path fill="currentColor" d="'+path+'"/><path d="'+mid+'" fill="#252629"/><circle cx="8" cy="9" r="4.3" fill="currentColor"/><circle cx="8" cy="9" r="1.9" fill="#292a2d"/></svg>';
 const paints=['#eee9db','#ffffff','#1c2127','#0a3655','#19453b','#874833'];
 const accents=['#f15c22','#ffb33c','#c5f542','#47d9ce','#58aaff','#d8afff'];
 function commonData(d){
   return box('data','模拟数据 <span class="badge">仅预览</span>',
     range('d.steps','步数',d.steps,0,30000,'',20)+range('d.heart','心率',d.heart,45,185)+range('d.kcal','热量',d.kcal,0,1500,'',5)+
     range('d.battery','电量',d.battery,0,100,'%')+range('d.temp','气温',d.temp,-25,45,'°C')+
     select('d.weather','天气',d.weather,{0:'晴天',1:'多云',2:'下雨',3:'下雪'})+'<p class="explain">读数为模拟值，不连接健康服务。多数据模板可保存工程和预览图。</p>');
 }
 function inspect(s,img,m,d){
  const {preview,when,playing,speed}=m;
  const an=s.mode==='analog',data=s.mode==='data',a=Art.presets[s.original];
  let html='';
  const picture=!!img&&s.photoOn;
  const about='<section class="intro"><div class="spaced"><h3>'+esc(s.name||'未命名表盘')+'</h3><span class="badge">'+(data?'数据模拟':an?'机械指针':'电子数字')+'</span></div><p>'+(m.dirty?'当前预览会同步显示你对模板的修改。可用左右方向键对比相邻模板。':a.desc)+'</p></section>';
  if(preview||data){
   const tm=n=>String(n).padStart(2,'0');
   const dt=when.getFullYear()+'-'+tm(when.getMonth()+1)+'-'+tm(when.getDate());
   html+=about;
   html+=box('time','走时模拟'+ctl('live','同步现在'),
    row('日期','<input type="date" min="2000-01-01" max="2099-12-31" aria-label="模拟日期" id="simDate" value="'+dt+'">')+
    row('时间','<input type="time" aria-label="模拟时间" id="simTime" step="1" value="'+when.toTimeString().slice(0,8)+'">')+
    choice('at',when.toTimeString().slice(0,5),{'10:09':'10:09','12:00':'12:00','03:30':'03:30','23:59':'23:59'})+
    row('播放速度',ctl('play',ico(playing?'pause':'play',12)+(playing?'暂停':'播放')))+
    choice('speed',speed,{1:'1×',10:'10×',60:'60×',600:'600×'}));
   if(data)html+=commonData(d)+box('accent','主题色',palette('accent',s.accent,accents));
   if(!data)html+=box('summary','当前表盘',row('显示内容','<b>'+(an?(s.showSec?'时 · 分 · 秒':'时 · 分'):s.stack?'双行数字':'横排数字')+'</b>')+row('日历','<b>'+(s.showDate?an?'日':'月 / 日':'关闭')+'</b>')+
    row('预览画布','<b>OPPO Watch S2</b>')+'<button data-do="design" class="dashed">'+ico('pen',14)+'调整设计</button>');
   html+=box('view','表壳与显示',toggle('case','显示表壳',m.showCase)+toggle('dim','息屏显示',m.dim)+toggle('guides','辅助线',m.guides));
   return html
  }
  html+=box('mode','表盘类型',choice('mode',s.mode,{analog:ico('clock',17)+'机械指针',digital:ico('digital',17)+'电子数字'}));
  let photo=photoBtn(s,img);
  if(picture||s.texture==='lake'){
    photo+='<p class="explain">在表盘上拖动底图，滚轮缩放。</p>'+range('scale','图片缩放',Math.round(s.zoom*100),55,320,'%')+range('rotate','旋转',s.rotate,-180,180,'°',.5)+range('tint','暗化',s.tint,0,95,'%')+'<div class="spaced">'+ctl('resetPhoto','居中还原')+ctl('removePhoto','移除底图')+'</div>'
  }else{
    photo=row('底色','<label class="lineColor">'+picker('surface',s.surface,'底色')+'<span>'+s.surface.toUpperCase()+'</span></label>')+
    palette('surface',s.surface,paints)+select('texture','材质',s.texture,{paper:'细砂纹理',sun:'太阳放射纹',plain:'纯色',mist:'渐变光带'})+photo;
  }
  html+=section('background','表盘背景',photo);
  if(an){
    const hands=choice('style',s.style,{
      sword:handSvg('M6 6h31l12 3-12 3H6z','M14 7.8h22l5 1.2-5 1.2H14z')+'剑形',
      baton:handSvg('M5 6h41v6H5z','M16 8h27v2H16z')+'棒形',
      leaf:handSvg('M7 9Q19 0 49 9Q19 18 7 9')+'柳叶',
      thin:handSvg('M6 8h42v2H6zM31 9a4 4 0 1 1 8 0a4 4 0 1 1-8 0','M33 9a2 2 0 1 1 4 0a2 2 0 1 1-4 0')+'纤细'},'handpick');
    html+=section('hands','指针样式',hands+color('hands','时针与分针',s.hands)+
       row('显示秒针','<div class="ctrl">'+picker('accent',s.accent,'秒针颜色')+'<input class="tgl" type="checkbox" aria-label="显示秒针" data-key="showSec" '+(s.showSec?'checked':'')+'></div>')+
       range('hourLen','时针长度',s.hourLen,65,155,' px')+range('minLen','分针长度',s.minLen,115,202,' px')+range('handWidth','粗细',s.handWidth,45,160,'%')+color('inlay','内芯颜色',s.inlay));
    html+=section('markers','刻度与数字',toggle('showTicks','显示刻度',s.showTicks)+select('track','轨道样式',s.track,{fine:'精密分刻',dive:'潜水计时圈',classic:'细环'})+
      toggle('showNums','显示时标',s.showNums)+select('markers','时标样式',s.markers,{arabic:'阿拉伯数字',roman:'罗马数字',four:'四向数字',index:'夜光条'})+
      color('ink','刻度颜色',s.ink)+(s.markers!=='index'?range('markSize','数字大小',s.markSize,65,115,'%'):''));
    html+=section('date','日期显示',toggle('showDate','日历窗',s.showDate)+choice('datePos',s.datePos,{right:'3 点方向',bottom:'6 点方向'}));
    html+=section('name','表盘签名',toggle('showLogo','显示签名',s.showLogo)+input('inscription','主标',s.inscription,14)+input('dialText','副标',s.dialText,15)+range('brandY','主标位置',s.brandY,132,178,' px'));
  }else{
    html+=section('digital','时间与日期',choice('stack',s.stack,{false:'横向排列',true:'上下堆叠'})+
      select('font','数字字体',s.font,{bold:'几何黑体',wide:'宽体',thin:'轻盈',mono:'等宽',serif:'经典衬线'})+color('ink','文字颜色',s.ink)+
      range('size','数字大小',s.size,s.stack?68:46,s.stack?155:126,' px')+
      toggle('showDate','显示日期',s.showDate)+range('aod','息屏亮度',s.aod,25,80,'%'));
    html+=section('position','文字位置',choice('anchor',m.anchor,{top:'上方',mid:'居中',bottom:'下方'})+range('tx','水平位置',s.tx,65,403,' px')+range('ty','垂直位置',s.ty,55,413,' px')+choice('drag',m.drag,{text:'拖动文字',photo:'拖动底图'}));
  }
  return html
 }
 return {inspect,esc};
})();

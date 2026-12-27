'use strict';
const TryOn=(()=>{
 const $=id=>document.getElementById('try-'+id),dialog=document.getElementById('tryOn');
 const pick=(q)=>[...dialog.querySelectorAll(q)],btn=(b,v)=>b.setAttribute('aria-pressed',String(v));
 const pad=n=>String(n).padStart(2,'0');
 const alone=(id,txt)=>'<button data-view="'+id+'">'+txt+'</button>';
 const watch=(id,label)=>'<figure id="try-'+id+'"><div class="wear-box"><div class="wear-shell"></div><div class="glass"><canvas width="468" height="468" aria-label="'+label+'"></canvas></div></div><figcaption>'+label+'</figcaption></figure>';
 const controls={steps:['步数',0,40000,1,''],heart:['心率',20,250,1,''],battery:['电量',0,100,1,'%'],kcal:['热量',0,1500,5,''],temp:['气温',-40,55,1,'°C'],high:['最高温',-40,55,1,'°C'],low:['最低温',-40,55,1,'°C'],humidity:['湿度',0,100,1,'%']};
 function open(src,opt){
   const {bands}=opt,stats={...StudioModel.sim(),...FaceSources.simulated,...opt.stats};
   let view=opt.compare&&src.lit&&src.dim?'pair':opt.dim&&src.dim?'dim':src.lit?'lit':src.dim?'dim':src.cover?'cover':'none';
   let when=new Date(opt.when),rate=opt.speed||1,band=opt.band,playing=true,framed=true,dead=false,now=performance.now();
   const imported=!!src.filename,hasTime=!!(src.lit||src.dim);
   const block=Object.entries(controls).map(([id,[label,min,max,step,unit]])=>'<label data-stat="'+id+'"><span>'+label+'</span><input aria-label="模拟'+label+'" type="range" step="'+step+'" value="'+stats[id]+'" min="'+min+'" max="'+max+'" data-value="'+id+'"><output>'+stats[id]+unit+'</output></label>').join('');
   dialog.innerHTML='<header><div class="row">'+ico('watch',20)+'<h2 id="try-heading">上手预览</h2><span class="bar"></span><span>OPPO Watch S2</span></div><button id="try-close" autofocus>返回'+(imported?'上一页':'编辑')+ico('cross',17)+'</button></header>'+
   '<div class="wear-body"><section id="try-stage"><div class="wear-top"><div class="switch" id="try-modes">'+
    (src.lit?alone('lit',ico('sun',16)+'亮屏'):'')+(src.dim?alone('dim',ico('moon',15)+'息屏'):'')+
    (src.lit&&src.dim?alone('pair',ico('compare',16)+'对比'):'')+(src.cover?alone('cover','原封面'):'')+
   '</div><button id="try-expand" title="收起或展开控制面板" aria-label="纯净预览">'+ico('expand',17)+'</button></div>'+
   '<div id="try-scene">'+watch('bright','亮屏')+watch('sleep','息屏')+'<p id="try-missing" hidden>未找到可预览的布局或封面</p></div>'+
   '<div class="wear-bottom"><div id="try-bands">'+bands.map(([c,l],i)=>'<button title="'+l+'" aria-label="'+l+'" data-strap="'+i+'" style="--swatch:'+c+'"></button>').join('')+'</div><span id="try-bandName"></span></div></section>'+
   '<aside class="wear-controls"><section class="wear-title"><div class="spaced"><div id="try-origin"></div><span class="badge" id="try-kind"></span></div><h2 id="try-name"></h2><p id="try-desc"></p></section>'+
   '<section id="try-clock"><div class="spaced"><h3>模拟走时</h3><button id="try-now" class="minor">'+ico('reset',14)+'同步现在</button></div>'+
   '<div class="wear-clockrow"><button id="try-play" aria-label="播放或暂停"></button><input aria-label="设置预览时间" id="try-time" type="time" step="1"><input type="date" id="try-date" min="2000-01-01" max="2099-12-31" aria-label="设置预览日期"></div>'+
   '<div class="choice">'+[1,10,60,600].map(n=>'<button data-speed="'+n+'">'+n+'×</button>').join('')+'</div></section>'+
   '<section id="try-stats"><h3>模拟数据</h3>'+block+'<label data-stat="weather"><span>天气</span><select id="try-weather" aria-label="模拟天气"><option>晴天</option><option>多云</option><option>下雨</option><option>下雪</option></select></label></section>'+
   '<section id="try-display"><h3>显示效果</h3><label>显示表壳和表带<input id="try-frame" class="tgl" type="checkbox" checked></label><div id="try-light"><span>屏幕亮度</span><input type="range" id="try-brightness" aria-label="预览亮度" value="100" min="15" max="100"><output>100%</output></div></section>'+
   '<p class="wear-note">'+ico('preview',17)+'预览调整不会写入表盘</p></aside></div>';
   $('name').textContent=src.title;$('kind').textContent=src.kind;$('origin').textContent=src.origin+(src.size?'  ·  '+src.size:'');
   $('name').title=src.filename||src.title;
   function error(){
     if(dead)return;
     if(view!=='cover'&&src.cover){change('cover');$('desc').textContent='部分素材无法渲染，已显示原包封面。'}
     else{change('none');$('missing').textContent='素材解码失败，无法生成预览'}
   }
   const bright=FaceSources.renderer($('bright').querySelector('canvas'),error);
   const dim=FaceSources.renderer($('sleep').querySelector('canvas'),error);
   function paint(){
     if(view==='lit'||view==='pair')bright.paint(src.lit,when,stats);
     if(view==='dim'||view==='pair')dim.paint(src.dim,when,stats);
     if(view==='cover')bright.paint(src.cover,when,stats);
     if(document.activeElement!==$('time'))$('time').value=when.toTimeString().slice(0,8);
     if(document.activeElement!==$('date'))$('date').value=when.getFullYear()+'-'+pad(when.getMonth()+1)+'-'+pad(when.getDate())
   }
   function change(id){
     view=id;const both=id==='pair',still=id==='cover',empty=id==='none';
     const fields=new Set((both?[src.lit,src.dim]:[src[id]]).flatMap(a=>a?.fields||[]));
     pick('[data-view]').forEach(b=>btn(b,b.dataset.view===id));
     $('modes').hidden=empty||(!hasTime&&still);
     $('scene').classList.toggle('pair',both);$('missing').hidden=!empty;
     $('bright').hidden=empty||id==='dim';$('sleep').hidden=!both&&id!=='dim';
     $('clock').hidden=!fields.has('time');$('date').hidden=!fields.has('date');
     const items=pick('[data-stat]');items.forEach(row=>row.hidden=!fields.has(row.dataset.stat));
     $('stats').hidden=items.every(row=>row.hidden);$('display').hidden=empty;
     $('desc').textContent=empty?'此文件没有可用的预览图。请返回检查图集。':still?'静态封面 · 原始图片不反映后续编辑。':both?'亮屏和息屏使用同一时间，方便对照。':imported?'按图集布局模拟，实际效果以手表为准。':id==='dim'?'息屏预览 · 低亮显示，隐藏多余元素。':src.kind==='机械指针'?'可加速走时，检查指针和刻度的重叠。':src.kind==='电子数字'?'调整时间和日期，检查文字与底图的搭配。':'试调下方读数，查看仪表和数字的变化。';
     paint()
   }
   const setBand=i=>{
     band=i;
     pick('.wear-shell').forEach(el=>el.innerHTML=s2Case(bands[i][0]));
     pick('[data-strap]').forEach(b=>btn(b,+b.dataset.strap===i));
     $('stage').style.setProperty('--tone',bands[i][0]);$('bandName').textContent=bands[i][1]
   };
   function toggle(v){
     now=performance.now();playing=v;$('play').innerHTML=ico(playing?'pause':'play',15);
     pick('[data-speed]').forEach(b=>btn(b,+b.dataset.speed===rate))
   }
   function slider(el){
     el.style.setProperty('--percent',100*(el.value-el.min)/(el.max-el.min)+'%');
     const id=el.dataset.value;
     if(!id){$('scene').style.setProperty('--brightness',el.value+'%');el.nextElementSibling.textContent=el.value+'%';return}
     stats[id]=+el.value;el.nextElementSibling.textContent=el.value+controls[id][4];stats.distance=stats.steps*.00078;paint()
   }
   pick('[data-view]').forEach(b=>b.onclick=()=>change(b.dataset.view));
   pick('[data-strap]').forEach(b=>b.onclick=()=>setBand(+b.dataset.strap));
   pick('[data-speed]').forEach(b=>b.onclick=()=>{rate=+b.dataset.speed;toggle(true)});
   $('frame').onchange=e=>{
     framed=e.target.checked;$('scene').classList.toggle('bare',!framed);
     $('bands').parentElement.style.visibility=framed?'visible':'hidden'
   };
   $('expand').onclick=()=>{
     const focus=dialog.classList.toggle('quiet');btn($('expand'),focus);$('expand').innerHTML=ico(focus?'collapse':'expand',17);
   };
   $('weather').selectedIndex=stats.weather;$('weather').onchange=e=>{stats.weather=e.target.selectedIndex;paint()};
   $('play').onclick=()=>toggle(!playing);
   $('time').onchange=e=>{if(!e.target.value)return;toggle(false);const [h,m,s=0]=e.target.value.split(':').map(Number);when.setHours(h,m,s,0);paint()};
   $('date').onchange=e=>{if(e.target.value&&e.target.validity.valid){const [y,m,d]=e.target.value.split('-').map(Number);when.setFullYear(y,m-1,d);paint()}};
   $('now').onclick=()=>{when=new Date();rate=1;toggle(true);paint()};
   $('close').onclick=()=>dialog.close();
   dialog.onkeydown=e=>{
     if(e.target.closest('input,select'))return;
     if(e.key===' '&&!$('clock').hidden){e.preventDefault();toggle(!playing)}
     if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
       e.preventDefault();const tabs=pick('[data-view]'),pos=tabs.findIndex(b=>b.dataset.view===view);
       if(pos>=0)tabs[(pos+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length].click()
     }
   };
   const timer=setInterval(()=>{
     const t=performance.now(),dt=t-now;now=t;
     if(!playing||$('clock').hidden||document.activeElement===$('time'))return;
     const last=+when;when=new Date(last+Math.round(dt*rate));
     const fps=src.sweep&&view!=='dim'?15:1;
     if(Math.floor(last*fps/1000)!==Math.floor(+when*fps/1000))paint()
   },src.sweep?32:100);
   dialog.onclose=()=>{dead=true;clearInterval(timer);bright.dispose();dim.dispose();src.dispose();dialog.classList.remove('quiet');dialog.innerHTML='';dialog.onclose=null;dialog.onkeydown=null};
   setBand(band);toggle(playing);change(view);
   pick('input[type=range]').forEach(el=>{el.style.setProperty('--percent',100*(el.value-el.min)/(el.max-el.min)+'%');el.oninput=()=>slider(el)});
   dialog.showModal()
 }
 return {open};
})();

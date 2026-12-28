'use strict';
const StudioPanels=(()=>{
 const M=StudioModel,D=StudioDraw;
 const esc=s=>String(s??'').replace(/[&"'<>]/g,x=>({'&':'&amp;','"':'&quot;',"'":'&#39;','<':'&lt;','>':'&gt;'}[x]));
 const btn=(cmd,name,icon,cls='',more='')=>'<button type="button" class="'+cls+'" data-cmd="'+cmd+'" '+more+'>'+(icon?ico(icon,16):'')+esc(name)+'</button>';
 const icon=(cmd,name,key,other='')=>btn(cmd,'',key,'st-icon','title="'+esc(name)+'" aria-label="'+esc(name)+'" '+other);
 const heading=(name,extra='')=>'<div class="st-row st-head"><h3>'+esc(name)+'</h3>'+extra+'</div>';
 const block=(title,what,extra='')=>'<section class="st-group">'+heading(title,extra)+what+'</section>';
 const hint=message=>'<p class="st-note">'+esc(message)+'</p>';
 const opts=(map,v)=>Object.entries(map).map(([k,t])=>'<option value="'+esc(k)+'"'+(String(v)===k?' selected':'')+'>'+esc(t)+'</option>').join('');
 const iconFor=o=>({ticks:'tickRing',numbers:'clock',shape:'shape',text:'text',image:'image',cycle:o.preset==='custom'?'layers':o.preset,hand:'needle',time:'digital',date:'calendar',weekday:'calendar',pin:'guides',meter:'speed',value:({battery:'battery',steps:'steps',heart:'heart',humidity:'droplet'})[o.source]||'temperature'})[o.type]||'layers';
 const nick={hour:'时针',min:'分针',sec:'秒针'};
 const families={human:'Roboto Condensed',sans:'Inter',heavy:'Inter ExtraBold',serif:'Source Serif 4',mono:'JetBrains Mono',chinese:'微软雅黑 · 系统'};
 const textures=StudioSurfaces.names;
 const grip=(o,over)=>'<span class="st-grip" aria-hidden="true">'+ico(over?'group':iconFor(o),16)+'</span>';
 const select=(obj,key,title,map)=>'<label class="st-form"><span>'+esc(title)+'</span><select data-k="'+key+'">'+opts(map,obj[key])+'</select></label>';
 const edit=(obj,key,title,max=28)=>'<label class="st-form"><span>'+esc(title)+'</span><input data-k="'+key+'" maxlength="'+max+'" value="'+esc(obj[key])+'"></label>';
 const number=(obj,key,label,unit='',range=M.ranges[key],disabled=false)=>{
   const [lo,hi]=range;
   return '<label class="st-num" title="'+esc(label)+'"><span>'+esc(label)+'</span><input aria-label="'+esc(label)+'" data-k="'+key+'" type="number" min="'+lo+'" max="'+hi+'" step="1" value="'+obj[key]+'"'+(disabled?' disabled':'')+'>'+(unit?'<em>'+unit+'</em>':'')+'</label>'
 };
 const flip=(obj,key,title)=>'<label class="st-check"><input type="checkbox" data-k="'+key+'"'+(obj[key]?' checked':'')+'><span>'+esc(title)+'</span></label>';
 function slide(obj,key,label,unit='%'){
   const [lo,hi]=M.ranges[key],v=obj[key];
   return '<div class="st-slider st-opacity"><span>'+label+'<b><input type="number" data-k="'+key+'" aria-label="'+label+'" min="'+lo+'" max="'+hi+'" value="'+v+'" placeholder="混合">'+unit+'</b></span>'+
     '<input type="range" aria-label="'+label+'滑块" data-slider="'+key+'" min="'+lo+'" max="'+hi+'" value="'+(v===''?hi:v)+'"></div>'
 }
 function border(a){
   const shape=a.type==='shape',text=!shape&&!['image','cycle'].includes(a.type);
   const controls=number(a,shape?'thickness':'strokeWidth','线宽','px')+
     color(a,shape?'color':'strokeColor',shape?'线条色':'边框色')+
     (text?'':select(a,'dash','线型',{solid:'实线',dash:'虚线',dots:'点线'}))+
     slide(a,'strokeAlpha','描边不透明度');
   return shape?block('描边',controls):'<details class="st-border"'+(a.strokeWidth?' open':'')+'><summary>描边 <small>'+(a.strokeWidth?a.strokeWidth+' px':'关闭')+'</small></summary><div>'+controls+'</div></details>'
 }
 const row=(...children)=>'<div class="st-pair">'+children.join('')+'</div>';
 const color=(obj,key,title,fallback)=>'<div class="st-form st-color"><span>'+esc(title)+'</span><div class="st-colorbox"><input data-k="'+key+'" aria-label="'+esc(title)+'" type="color" value="'+(obj[key]||fallback)+'"><input data-k="'+key+'" aria-label="'+esc(title)+'色值" class="st-hex" value="'+(obj[key]||fallback).toUpperCase()+'" maxlength="7" spellcheck="false"></div></div>';
 const buttonBar=(items)=>'<div class="st-buttonrow">'+items.join('')+'</div>';
 const sub=(cmd,label,iconName,val)=>btn(cmd,label,iconName,'st-mini','data-id="'+esc(val)+'"');
 function bank(s){
   const seen=new Set(),v=s.dim?'aod':'lit';
   const line=(a,header=false)=>{
     const id=header?a.group:a.id,name=header?a.groupName:a.name;
     const members=header?s.doc.layers.filter(x=>x.group===a.group):[a];
     const active=members.every(x=>s.selected.includes(x.id)),lock=members.every(x=>x.locked),show=members.some(x=>x[v]);
     const movable=!members.some(x=>x.locked);
     return '<div class="st-layer'+(header?' st-folder':a.group?' st-child':'')+(active?' st-active':'')+(show?'':' st-off')+'" data-row="'+id+'" data-movable="'+movable+'">'+
       (header?icon('fold',s.fold.has(id)?'展开':'折叠',s.fold.has(id)?'right':'down','data-id="'+id+'"'):'')+
       '<button class="st-pick" data-cmd="pick" data-id="'+id+'" aria-pressed="'+active+'" title="'+esc(name)+(movable?' · 拖动排序':' · 解锁后可移动')+'">'+grip(a,header)+'<span>'+esc(name)+'</span></button>'+
       icon('lock',lock?'解锁':'锁定',lock?'lock':'unlock','data-id="'+id+'" data-locked="'+lock+'"')+
       icon('eye',show?'在当前屏隐藏':'在当前屏显示',show?'preview':'hide','data-id="'+id+'"')+'</div>';
   };
   const lines=[...s.doc.layers].reverse().map(a=>{
     if(!a.group)return line(a);
     let x='';
     if(!seen.has(a.group)){seen.add(a.group);x=line(a,true)}
     return x+(s.fold.has(a.group)?'':line(a));
   }).join('');
   const actions=buttonBar([icon('up','上移一层 (])','top'),icon('down','下移一层 ([)','bottom'),icon('group','编组或解组 (Ctrl+G)','group'),icon('duplicate','复制 (Ctrl+D)','copy'),icon('delete','删除选中图层 (Del)','remove')]);
   return '<div class="st-shelf-title"><h3>图层 <small>'+s.doc.layers.length+'</small></h3>'+btn('add','添加','plus','st-mini')+'</div>'+
     '<div class="st-layerlist">'+(lines||hint('空白画布。打开「组件」，插入指针、时间或数据窗。'))+
     '<button class="st-bg-pick'+(!s.selected.length?' st-active':'')+'" data-cmd="background"><i style="background:'+s.doc.surface+'"></i><span>表盘背景</span></button></div><div class="st-arrange">'+actions+'</div>';
 }
 const catalog=[
  ['时间与日期',[['hands','组合指针','clock'],['hour','时针','needle'],['min','分针','needle'],['sec','秒针','needle'],['pin','轴帽','guides'],['time','数字时间','digital'],['date','日期','calendar'],['weekday','星期','calendar']]],
  ['动态图片与贴纸',[['moon','月相','moon'],['sun','日照','sun'],['cycle','图片组','layers'],['sticker','导入贴纸','star']]],
  ['数据窗',[['bWindow','电量仪表','battery'],['sWindow','步数窗口','steps'],['tWindow','气温窗口','temperature'],['rhWindow','湿度窗口','droplet'],['hWindow','心率窗口','heart'],['value','数据读数','digital'],['meter','进度弧','speed'],['bar','进度条','sliders']]],
  ['设计元素',[['ticks','刻度环','tickRing'],['numbers','时标','clock'],['text','文字','text'],['image','图片','image'],['rect','矩形','shape'],['circle','圆形','guides'],['line','线条','minus'],['surface','背景','droplet']]]
 ];
 function add(){
   return '<div class="st-scroll"><p class="st-palette-hint">单击添加，或拖到表盘上定位</p>'+catalog.map(([title,items])=>block(title,'<div class="st-palette">'+items.map(([cmd,what,pic])=>btn('insert',what,pic,'st-piece','data-id="'+cmd+'" draggable="'+!['image','surface','cycle','sticker'].includes(cmd)+'"')).join('')+'</div>')).join('')+
     hint('指针、数字时间和数据窗可以混合使用。双击组合中的图层即可单独编辑。')+'</div>';
 }
 function materials(s){
   const items=s.doc.assets.map(a=>{
     const thumb=s.assets.get(a.id)?.thumb||'';
     return '<div class="st-media"><button data-cmd="place" draggable="true" data-id="'+a.id+'"><img alt="" draggable="false" src="'+thumb+'"><span>'+esc(a.name)+'</span></button>'+icon('remove-asset','移除未使用素材','remove','data-id="'+a.id+'"')+'</div>'
   });
   const faces=s.doc.fonts.map(f=>'<div class="st-media"><button data-cmd="use-font" data-id="'+f.id+'" title="应用到所选文字或新建文字层"><b class="st-font-icon" style="font-family:'+s.assets.get(f.id).family+'">Aa</b><span>'+esc(f.name)+'</span></button>'+icon('remove-font','移除未使用的字体','remove','data-id="'+f.id+'"')+'</div>');
   return '<div class="st-scroll">'+block('工程素材',row(btn('import','导入图片','upload'),btn('sticker','导入贴纸','star'))+hint('支持 PNG、JPG、WebP。异形贴纸请选用透明 PNG 或 WebP。')+items.join(''))+
    block('工程字体',row(btn('font-import','导入字体'),btn('font-system','系统字体'))+faces.join('')+hint('支持 TTF、OTF、WOFF 和 WOFF2。导入的字体会嵌入工程。分享前请确认字体和图片的分发许可。'))+
    block('内置底纹','<div class="st-tiles st-surfaces">'+Object.entries(textures).map(([k,v])=>'<button data-cmd="texture" aria-pressed="'+(k===s.doc.texture)+'" data-id="'+k+'"><canvas data-texture-thumb="'+k+'" width="160" height="160"></canvas><span>'+v+'</span></button>').join('')+'</div>','<small>'+Object.keys(textures).length+' 款</small>')+'</div>'
 }
 function colorways(s){
   const d=s.doc,B=StudioPalette,v=d.variants[d.current],n=d.variants.length;
   const marks=B.markers(d);
   const rows=d.variants.map((o,i)=>{
     const colors=marks[i].map(c=>'<i style="background:'+B.hexColor(c)+'"></i>').join('');
     return '<button class="st-variant" data-cmd="variant" data-id="'+i+'" aria-pressed="'+(i===d.current)+'"><canvas width="132" height="132" data-variant-thumb="'+i+'"></canvas>'+
       '<span><strong>'+esc(o.name)+'</strong><span class="st-chips">'+colors+'</span></span>'+(i===d.current?ico('check',16):'')+'</button>'
   }).join('');
   return '<div class="st-scroll">'+block('主题配色','<div class="st-variant-list">'+rows+'</div>'+
     (n>1?row(n<B.max?btn('new-variant','添加配色','plus'):'',btn('compare-colors','对比配色','compare')):btn('new-variant','添加配色','plus','st-wide'))+
     row(btn('edit-variant','编辑','pen'),btn('remove-variant','删除','remove','',n===1?'disabled':''))+
     (n>1?'<label class="st-check"><input type="checkbox" id="st-bundle" '+(d.bundle?'checked':'')+'>合并为一个表盘包</label>':'')+
     hint(n===1?'从当前颜色或内置色板开始。所有配色共用图层布局。':d.bundle?'默认显示「'+v.name+'」。传到手表后可长按表盘尝试切换。':'只导出当前配色，工程里保留整套方案。'),'<small>'+n+' / '+B.max+'</small>')+
     block('当前配色','<div class="st-repaint">'+B.swatches(d).map(c=>'<label title="统一替换 '+c+'"><input type="color" data-paint="'+c+'" value="'+c+'" aria-label="替换'+c+'"><span>'+c.slice(1).toUpperCase()+'</span></label>').join('')+'</div>'+
     hint('点色块可统一替换同色区域，保留锁定图层。选中图层后也能在右侧单独调色。'))+'</div>'
 }
 const themes=StudioDesigns.names;
 function templates(){
   const order=[...themes.keys()];order.unshift(order.pop());
   return '<div class="st-scroll">'+block('新建模板工程','<div class="st-tiles">'+order.map(i=>'<button data-cmd="template" data-id="'+i+'"><canvas data-sample="'+i+'" width="156" height="156"></canvas><span>'+esc(themes[i])+(themes[i]==='星环玑纹'?' · 四色':'')+'</span></button>').join('')+'</div>'+hint('每次使用都会创建独立的图层工程和表盘 ID。原始设计保留在经典模式。'))+'</div>'
 }
 const shelfs={layers:bank,add,assets:materials,templates,colors:colorways};
 function alignBar(){
   return buttonBar(['左对齐','水平居中','右对齐','顶对齐','垂直居中','底对齐'].map((t,i)=>icon('align',t,['leftEdge','centerH','rightEdge','topEdge','centerV','bottomEdge'][i],'data-id="'+i+'"')))
 }
 function font(a,s){
   const numeric=s&&'digits' in a&&(a.type!=='numbers'||!['roman','index'].includes(a.marks));
   const fonts=numeric?{...families,segments:'七段数码管'}:{...families};
   if(a.systemFont)fonts.system=a.systemFont+' · 本机';
   for(const f of s.doc.fonts)fonts['file:'+f.id]=f.name+' · 已导入';
   const family=a.fontRef?'file:'+a.fontRef:a.systemFont?'system':a.family;
   const options=numeric?s.doc.assets.filter(o=>StudioDigits.valid(s.assets.get(o.id)?.canvas)):[];
   const extra=!numeric?'':block('自绘数字',
     (options.length?select(a,'digits','图条',{'':'使用字体',...Object.fromEntries(options.map(o=>[o.id,o.name]))}):'')+
     (a.digits?flip(a,'recolor','使用文字颜色重新着色'):'')+
     row(btn('digits-import','导入图条','upload'),btn('digits-example','保存底稿','export'))+
     hint('把 0 到 9 从左至右排成等宽十格，使用透明 PNG。可保存底稿后按自己的风格重绘。'));
   return block('文字样式',select({family},'family',a.digits?'符号字体':'字体',fonts)+
    row(btn('font-system','系统字体','text'),btn('font-import','导入字体','upload'))+
     (a.systemFont?hint(s.fontWarning?.includes('「'+a.systemFont+'」')?s.fontWarning:'本机字体仅保存名称，换电脑编辑时需安装同款字体。'):'')+
    row(number(a,'size','字号'),number(a,'spacing','字距'))+
    select(a,'weight','字重',{300:'细体 300',400:'常规 400',500:'中等 500',600:'半粗 600',700:'粗体 700',800:'加粗 800',900:'特粗 900'})+
    (a.align?select(a,'align','对齐',{left:'左对齐',center:'居中',right:'右对齐'}):'')+color(a,'color','填充色')+
    slide(a,'fillAlpha','填充不透明度')+(!a.digits&&a.family!=='segments'&&a.marks!=='index'?border(a):''))+extra;
 }
 function mediaSource(a,s){
   const choices=Object.fromEntries(s.doc.assets.map(v=>[v.id,v.name]));
   return (s.doc.assets.length?select(a,'asset','图片',a.type==='hand'?{'':'内置指针',...choices}:choices):'')+btn('replace','选择图片','upload','st-wide')+
     flip(a,'byVariant','各配色独立选图')+(a.byVariant?hint('切换配色后可换图，尺寸和位置共用。关闭后全部配色使用当前图片。'):'')
 }
 function cycles(a,s){
   const C=StudioCycles,n=C.count(a),custom=a.preset==='custom',moon=a.preset==='moon';
   const help={
     day:'按表盘时间切换。可单独修改起始时刻，首张固定为 00:00。',
     week:'周日至周六各一张。可调整图片顺序或一次更换全部七张。',
     moon:'首张为新月，依次排至上弦、满月、下弦。按东八区平均朔望月估算。',
     month:'每月从第一张开始，按当月天数均分。短月份可能跳过部分图片。',
     year:'每年从一月开始，按月份均分。四张图会在 1、4、7、10 月切换。'
   };
   const header='<output id="st-cycle-readout"></output>';
   const buttons=row(btn('photo-bg','铺满并置底','image'),btn('simulate','模拟日期','calendar'));
   if(!custom){
     const options=moon?[[0,'新月'],[7,'上弦'],[15,'满月'],[23,'下弦']]:[[6,'清晨'],[12,'正午'],[18,'黄昏'],[0,'深夜']];
     const strip=options.map(([i,name])=>'<button data-cmd="cycle-preview" data-id="'+i+'"><canvas width="104" height="104" data-sky="'+a.preset+'"></canvas>'+name+'</button>').join('');
     const scrub='<div class="st-slider st-opacity"><input type="range" id="st-cycle-scrub" aria-label="逐张预览" min="0" max="'+(n-1)+'" value="'+C.index(a,s.when)+'"></div>';
     return block(moon?'月相':'日照',header+scrub+'<div class="st-sky">'+strip+'</div>'+
       hint(moon?'点选月相预览相应日期。按东八区平均朔望月估算，约 29.53 天一轮。':'点选时段预览。按本地时间每小时换图，日出和日落为固定时刻示意。')+
       buttons+btn('cycle-replace','换成自己的图片组','upload','st-wide'),'<small>内置 '+n+' 张</small>')
   }
   const periods=Object.fromEntries(Object.entries(C.periods).filter(([k])=>C.valid(k,n,[])));
   const list=a.frames.map((id,i)=>{
     const name=(a.period==='week'?'周'+'日一二三四五六'[i]+' · ':'')+s.doc.assets.find(o=>o.id===id).name;
     const thumb=s.assets.get(id)?.thumb||'',data='data-id="'+i+'"';
     return '<div class="st-frame"><button data-cmd="cycle-preview" '+data+' title="预览 '+esc(name)+'" aria-label="预览第 '+(i+1)+' 张"><img src="'+thumb+'" alt="">'+(i+1)+'</button>'+
       (a.period==='day'?'<input type="time" data-start="'+i+'" aria-label="第 '+(i+1)+' 张起始时刻" value="'+C.clock(C.start(a,i))+'" '+(!i?'disabled':'')+'>':'<span title="'+esc(name)+'">'+esc(name)+'</span>')+
       icon('cycle-up','提前一张','top',data+(!i?' disabled':''))+icon('cycle-down','推后一张','bottom',data+(i===n-1?' disabled':''))+
       icon('cycle-remove','移出图片组','remove',data+(C.valid(a.period,n-1,[])?'':' disabled'))+'</div>'
   }).join('');
   return block('图片组',select(a,'period','周期',periods)+header+'<div class="st-frames">'+list+'</div>'+
     (a.period==='day'?btn('cycle-equal','恢复全天均分','reset','st-mini',a.times.length?'':'hidden'):'')+
     hint(help[a.period])+
     row(btn('cycle-replace','更换整组','upload'),btn('cycle-append','追加图片','plus','',n>=C.limits[a.period]?'disabled':''))+
     hint('按文件名排序，点击缩略图预览。移出的图片仍保存在「素材」中。')+buttons,
     '<small>'+n+' / '+C.limits[a.period]+' 张</small>')
 }
 function crop(a){
   return block('裁剪与蒙版',select(a,'fit','适配',{stretch:'跟随尺寸',cover:'裁剪填满',contain:'完整显示'})+
     (a.fit==='cover'?number(a,'cropZoom','画面缩放','%'):'')+
     (a.fit==='stretch'?'':row(number(a,'cropX','水平','%'),number(a,'cropY','垂直','%')))+
     select(a,'clip','蒙版',{none:'无',ellipse:'椭圆',round:'圆角矩形'})+
     (a.clip==='round'?number(a,'radius','圆角','px'):'')+
     border(a)+hint('裁剪仅改变画面，源素材保留在项目中。'))
 }
 function handStyles(a){
   const styles={sword:'剑形',baton:'棒形',leaf:'柳叶',hair:'纤针',arrow:'箭头',facet:'几何切面',twist:'扭转',skeleton:'镂空'};
   const options=Object.entries(styles).map(([k,name])=>'<button data-cmd="hand-style" data-id="'+k+'" aria-pressed="'+(a.style===k)+'" title="'+name+'" aria-label="'+name+'"><canvas width="48" height="138"></canvas></button>');
   return select(a,'style','样式',styles)+'<div class="st-hand-styles">'+options.join('')+'</div>'+
     select(a,'material','材质',{plain:'基础色',steel:'抛光钢',gold:'香槟金',titanium:'钛黑'})
 }
 function details(a,s){
   let html='';
   switch(a.type){
    case 'text':return block('文字内容',edit(a,'content','内容',80))+font(a,s);
    case 'image':return block('图片素材',mediaSource(a,s)+flip(a,'ratio','缩放时锁定比例')+
      btn('photo-bg','铺满表盘并置底','image','st-wide'))+crop(a);
    case 'cycle':return crop(a);
    case 'hand':return block('指针',select(a,'hand','绑定',{hour:'小时',min:'分钟',sec:'秒钟'})+
        (a.hand==='sec'?select(a,'motion','走时',{tick:'跳秒 · 每秒 1 格',sweep:'扫秒 · 约 15 帧/秒'})+hint(a.motion==='sweep'?'按空格预览扫秒。仅在亮屏时连续旋转，可能增加耗电。':'按空格预览整秒跳动。'):'')+
        (!a.asset?handStyles(a)+
        number(a,'tail','尾长','px')+color(a,'color',a.material==='plain'?'针身':'色调')+(['sword','baton'].includes(a.style)?color(a,'fill','内衬'):''):row(number(a,'axisX','轴 X','%'),number(a,'axisY','轴 Y','%')))+
        (a.hand==='hour'?select(a,'hourFrames','精度',{72:'每 10 分钟',144:'每 5 分钟',360:'每 2 分钟',720:'每分钟'}):'')+
        flip(a,'compactHand','手表旋转指针 · 缩小包体')+
        (a.compactHand?hint('支持旋转的手表使用完整指针图。旧版手机预览和不支持旋转的手表使用简化色阶，走时精度保持不变。'):'')+
        mediaSource(a,s)+hint('X、Y 是画布上的旋转轴心。自绘指针请使用针尖朝上的透明图片。'));
    case 'time':return block('数字时间',select(a,'layout','排列',{row:'时 : 分',stack:'上下两行',hms:'时 : 分 : 秒',hh:'小时',mm:'分钟',ss:'秒钟'}))+font(a,s);
    case 'date':return block('日期',select(a,'calendar','格式',{md:'月 / 日',dm:'日 / 月',day:'日期',month:'月份'}))+font(a,s);
    case 'weekday':return block('星期',select(a,'weekLang','语言',{zh:'中文',en:'英文'}))+font(a,s);
    case 'shape':return block('几何形状',select(a,'face','形状',{circle:'椭圆',rect:'矩形',line:'线条'})+
      (a.face==='rect'?number(a,'radius','圆角','px'):''))+
      (a.face==='line'?'':block('内部填充',flip(a,'solid','填充')+(a.solid?select(a,'gradient','方式',{solid:'纯色',linear:'线性渐变',radial:'径向渐变'})+
        color(a,'fill',a.gradient==='solid'?'填充色':'起始色')+
        (a.gradient!=='solid'?color(a,'accent','结束色'):'')+
        (a.gradient==='linear'?number(a,'gradientAngle','渐变角度','°'):'')+slide(a,'fillAlpha','填充不透明度'):'')))+border(a);
    case 'numbers':return block('时标',select(a,'marks','样式',{arabic:'阿拉伯数字',roman:'罗马数字',four:'四方时标',minutes:'分钟数',index:'条形时标'})+
      '<div class="st-omit">'+Array.from({length:12},(_,i)=>btn('omit',String(i+1),null,'','data-id="'+i+'" aria-pressed="'+!(a.skip&(1<<i))+'"')).join('')+'</div>'+hint('点击数字，给日期或数据窗口留出空位。'))+
      (a.marks==='index'?block('条形时标',number(a,'size','长度','px')+color(a,'color','外缘')+color(a,'fill','内嵌色')+slide(a,'fillAlpha','内嵌不透明度')):font(a,s));
    case 'ticks':return block('环形阵列',row(number(a,'count','份数'),number(a,'major','每组'))+
      row(number(a,'length','长刻度'),number(a,'mini','短刻度'))+row(number(a,'thickness','主宽'),number(a,'gap','副宽'))+number(a,'highlight','强调数量')+color(a,'color','刻度')+color(a,'accent','强调'));
    case 'meter':return block('数据绑定',select(a,'source','数据',{battery:'电量',steps:'步数'})+
        select(a,'dial','显示',{ring:'进度圆弧',pointer:'指针仪表',segments:'分段圆环',bar:'横向进度条'})+
        (a.source==='steps'?number(a,'goal','目标','步'):number(a,'highlight','低电提醒','%'))+
        (a.dial!=='bar'?row(number(a,'start','起点','°'),number(a,'sweep','跨度','°'))+number(a,'thickness','环宽','px'):'')+
        (a.dial==='segments'?number(a,'count','分段数'):'')+color(a,'color','进度')+color(a,'fill','底轨')+
        (a.dial==='pointer'?color(a,'accent','指针'):'')+btn('simulate','模拟读数','sliders','st-wide'));
    case 'value':return block('数据绑定',select(a,'source','数据',M.fields)+(a.source==='steps'?number(a,'slots','最多位数'):flip(a,'unit','显示单位'))+
        btn('simulate','模拟读数','sliders','st-wide')+hint(a.source==='steps'?'步数为水平数字，锁屏或位数不足时显示短横线。':a.source==='heart'?'读取手表已有的心率值。锁屏或数据不可用时显示短横线。':'手表读取设备数据，取值失败显示短横线。'))+font(a,s);
    case 'pin':return block('轴帽',number(a,'thickness','环宽')+color(a,'color','外圈')+color(a,'fill','中心'));
   }
   return html;
 }

 function info(s){
   const d=s.doc;
   return block('画布',edit(d,'name','作品名',18)+select(d,'texture','底纹',textures)+color(d,'surface','底色')+
    (d.texture==='lake'?slide(d,'shade','压暗'):'')+
    (StudioSurfaces.isNew(d.texture)?slide(d,'intensity','纹理强度')+slide(d,'density','纹理密度')+slide(d,'tilt','纹理方向','°'):'')+
    '<div class="st-swatches">'+M.colors.map(c=>'<button title="'+c+'" aria-label="'+c+'" style="background:'+c+'" data-cmd="swatch" data-id="'+c+'"></button>').join('')+'</div>')+
    block('动态背景',btn('cycle-bg','导入一组背景图片','layers','st-wide')+hint('选择 2 至 32 张图片，按文件名排序。可按时刻、月相、日期或月份换图。'))+
    block('表盘 ID','<code>CUSTOM_'+esc(d.suffix)+'</code>'+hint('修改名称不改变 ID。需要在手表上保留原版时，请创建副本。')+btn('fork','创建独立副本','copy','st-wide'))+
    block('开始设计',btn('add','添加组件','plus','st-wide')+btn('import','导入素材','upload','st-wide')+hint('单击图层进行选择。按住 Shift 多选，方向键微调 1 像素。'));
 }
 const timeValue=when=>when.getFullYear()+'-'+String(when.getMonth()+1).padStart(2,'0')+'-'+String(when.getDate()).padStart(2,'0');
 function simulation(s){
   const active=new Set(s.doc.layers.filter(o=>o.source&&D.visible(o,s.dim)).map(o=>o.source));
   const slider=(key,title,lo,hi,unit)=>{
     if(!active.has(key))return '';
     const [min,max]=M.readings[key],v=s.mock[key];
     return '<div class="st-slider"><span>'+title+'<b><input type="number" data-readout="'+key+'" aria-label="'+title+'模拟值" min="'+min+'" max="'+max+'" value="'+v+'">'+unit+'</b></span>'+
       '<input type="range" aria-label="模拟'+title+'" data-sim="'+key+'" min="'+lo+'" max="'+hi+'" value="'+v+'"></div>'
   };
   return block('模拟时间','<label class="st-form"><span>日期</span><input type="date" value="'+timeValue(s.when)+'" id="st-date"></label>'+
     '<label class="st-form"><span>时间</span><input type="time" step="1" value="'+M.stamp(s.when)+'" id="st-time"></label>'+
     row(...['00:00','12:00','23:59'].map(t=>sub('at',t,null,t))))+
     (active.size?block('模拟读数',slider('battery','电量',0,100,'%')+slider('steps','步数',0,40000,' 步')+
      slider('temp','气温',-40,55,'°C')+slider('high','最高温',-40,55,'°C')+slider('low','最低温',-40,55,'°C')+
      slider('humidity','湿度',0,100,'%')+slider('heart','心率',20,250,' bpm')+
      '<label class="st-check"><input type="checkbox" id="st-none" '+(s.missing?'checked':'')+'>模拟数据不可用</label>'+
      btn('reset-sim','还原模拟值','reset','st-wide')+hint('可直接输入数值。仅显示当前画面已绑定的数据，模拟值不会写入手表运行脚本。')):
      block('模拟读数',hint('当前画面未放置数据组件。可以切换亮屏和息屏，或在「组件」中添加读数。')+btn('reset-sim','还原时间','reset','st-wide')))+
     block('效果对照',btn('compare','对比亮屏与息屏','compare','st-wide')+btn('design','返回设计','left','st-wide'));
 }
 function inspector(s){
   if(s.simulating)return simulation(s);
   const objects=s.doc.layers.filter(a=>s.selected.includes(a.id)),a=objects[0];
   if(!a)return info(s);
   const group=a.group&&objects.every(o=>o.group===a.group);
   const locked=objects.some(o=>o.locked),many=objects.length>1;
   let html='<div class="st-layer-title">'+(many?ico('group',20):ico(iconFor(a),19))+
     '<input data-k="'+(many?'groupName':'name')+'" aria-label="图层名" maxlength="28" value="'+esc(many?(group?a.groupName:'已选 '+objects.length+' 个图层'):a.name)+'"'+(locked||(many&&!group)?' disabled':'')+'>'+
     icon('toggle-lock',locked?'解锁':'锁定',locked?'lock':'unlock')+'</div>';
   if(locked)return html+block('已锁定',hint('解锁后可调整图层。')+btn('toggle-lock','解锁选择','unlock','st-wide'));
   if(many){
     const b=D.union(objects,s.when);
     const full=group&&s.doc.layers.filter(o=>o.group===a.group).length===objects.length;
     const values=objects.filter(o=>o.type==='value'),meters=objects.filter(o=>o.type==='meter');
     const binding=full&&values.length===1&&meters.length<=1?
       block('窗口数据',select({windowSource:values[0].source},'windowSource','数据',meters.length?{battery:'电量',steps:'步数'}:M.fields)+
       hint('切换数据时同步修改读数和默认标签。自定义文字将保留。')+btn('simulate','模拟读数','sliders','st-wide')):'';
     return html+block('组合位置',alignBar()+row(number({gx:Math.round(b.x)},'gx','X','',[-468,936]),number({gy:Math.round(b.y)},'gy','Y','',[-468,936]))+
       row(number({gw:Math.round(b.w)},'gw','宽度','',[2,1404]),number({gh:Math.round(b.h)},'gh','高度','',[2,1404]))+
       hint('宽高等比缩放，图层间距、文字和描边同步变化。')+btn('group',group?'解除编组':'编为一组','group','st-wide'))+binding+
       block('统一显示',row(flip({groupLit:objects.every(o=>o.lit)},'groupLit','亮屏'),flip({groupAod:objects.every(o=>o.aod)},'groupAod','息屏'))+
        slide({groupOpacity:objects.every(o=>o.opacity===a.opacity)?a.opacity:''},'groupOpacity','统一不透明度')) +
       block('所选图层',objects.slice().reverse().map(o=>sub('pick',o.name,iconFor(o),o.id)).join('')+hint('点击单个图层可单独调整其外观、绑定和位置。'))+
       block('图层操作',row(btn('duplicate','复制','copy'),btn('delete','删除','remove')));
   }
   const w=a.type==='hand'?'针宽':'宽度',h=a.type==='hand'&&!a.asset?'针长':'高度';
   const pos=block(a.type==='hand'?'轴心与尺寸':'位置与尺寸',alignBar()+
    row(number(a,'x','X'),number(a,'y','Y'))+row(number(a,'w',w),number(a,'h',h))+
    number(a,'rotation','旋转','°',M.ranges.rotation,a.type==='value'&&a.source==='steps')+slide(a,'opacity','不透明度'));
   const screens=block('显示方式',row(flip(a,'lit','亮屏'),flip(a,'aod','息屏'))+(a.aod?number(a,'night','息屏亮度','%')+(!['image','cycle'].includes(a.type)?color(a,'nightColor','息屏颜色',a.color):''):''));
   if(a.type==='cycle')html+=cycles(a,s);
   return html+pos+(a.type==='cycle'?block('缩放',flip(a,'ratio','缩放时锁定比例')):'')+details(a,s)+screens+block('图层操作',row(btn('duplicate','复制','copy'),btn('delete','删除','remove')));
 }
 return {esc,btn,icon,opts,row,block,hint,inspector,shelf:s=>(shelfs[s.tab]||bank)(s),themes,timeValue};
})();

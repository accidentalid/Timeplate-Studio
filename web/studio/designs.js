'use strict';
// Designs are built entirely out of the same editable layers as a blank document.
const StudioDesigns=(()=>{
 const M=StudioModel,L=M.layer,group=M.setGroup;
 const word=(name,content,x,y,size,w,color,more={})=>L('text',{name,content,x,y,size,w,h:Math.round(size*1.4),color,family:'human',weight:600,spacing:1,...more});
 const rect=(name,x,y,w,h,fill,radius=0,thickness=0,color=fill)=>L('shape',{name,x,y,w,h,fill,radius,thickness,color});
 const disk=(name,w,fill,color,thickness=0)=>L('shape',{name,face:'circle',w,h:w,fill:fill||'#000000',color:color||'#000000',solid:!!fill,thickness});
 function digital(){
   const d=M.doc('零点信号','digital','#101516','carbon');
   const bright='#e0f3c7',gray='#99ac9b',mark='#c9fa60',dark='#313d38';
   const row=(field,x,w,color)=>{
     const title=M.fields[field],unit=field==='temp';
     return group([
       word('窗口标签',M.captions[field],x,301,12,w,gray,{spacing:2}),
       L('value',{source:field,name:title+'读数',x,y:330,w,h:38,unit,size:31,weight:500,color,family:'human'})
     ],title+'窗口')
   };
   d.layers=[
     disk('外壳细圈',457,null,'#35403a',1),
     L('ticks',{name:'外圈刻线',w:442,h:442,major:5,count:120,thickness:3,length:10,gap:1,mini:5,color:'#63746d'}),
     L('meter',{name:'步数目标',dial:'segments',source:'steps',w:406,h:406,start:132,sweep:96,count:32,goal:10000,thickness:8,color:mark,fill:dark}),
     word('目标标注','10K',234,409,11,60,mark,{family:'mono',weight:700,spacing:1}),
     word('系列','P U L S E   /   0 2',234,68,13,193,mark,{family:'sans',spacing:0}),
     ...group([
       L('weekday',{name:'星期',x:134,y:112,w:60,h:28,size:24,weight:600,color:bright}),
       L('date',{name:'月日',x:207,y:112,w:81,h:29,size:24,weight:600,color:bright,aod:false}),
       rect('日历分隔',170,111,1,16,dark)
     ],'电子日历'),
     ...group([
       rect('电量外框',295,112,48,21,'#101516',4,2,gray),rect('电池端子',322,112,3,8,gray,1),
       L('meter',{name:'电量条',source:'battery',dial:'bar',x:295,y:112,w:38,h:11,color:mark,fill:dark}),
       L('value',{source:'battery',name:'电量读数',unit:true,x:351,y:112,w:50,h:28,size:22,weight:600,color:mark})
     ],'电量仪表'),
     rect('上方分隔',234,144,311,1,'#37413e'),
     L('time',{name:'数码管时分',x:234,y:214,w:390,h:122,size:126,spacing:-1,weight:800,color:bright,family:'segments',night:36}),
     rect('下方分隔',234,280,342,1,'#37413e'),
     rect('分区一',193,317,1,48,dark),rect('分区二',287,317,1,48,dark),
     ...row('steps',133,111,bright),...row('heart',240,72,'#ff9778'),...row('temp',338,90,bright),
     word('进度标注','STEPS  /  GOAL',234,380,11,186,gray,{spacing:2})
   ];
   return d
 }
 function hybrid(){
   const d=M.doc('砂岩双显','hybrid','#232724','sun'),ink='#151c1b',rust='#b54421',ivory='#f1e8cf',brass='#bd9860';
   d.layers=[
     disk('表圈轮廓',456,null,brass,2),
     L('ticks',{name:'外圈秒刻度',w:444,h:444,count:60,major:5,length:20,mini:7,thickness:5,gap:2,color:ivory,accent:'#fc7d43',highlight:1}),
     disk('表盘金边',396,ivory,brass,3),disk('内圈刻线',378,null,'#73654f',1),
     L('numbers',{name:'整点时标',marks:'arabic',w:319,h:319,color:ink,weight:700,size:34,skip:4+256}),
     word('签名','T I M E P L A T E',234,117,14,165,ink,{family:'sans',spacing:0}),
     ...group([
       word('电量标识','PWR',183,144,10,44,ink,{weight:700}),
       L('meter',{name:'电量进度',dial:'bar',source:'battery',color:rust,fill:'#c3b595',w:49,h:6,x:229,y:143}),
       L('value',{name:'电量读数',source:'battery',unit:true,x:284,y:144,w:48,h:21,size:15,color:ink})
     ],'电量仪表'),
     ...group([
       rect('窗口边框',118,234,105,46,'#e4d7b8',4,1,'#a08a65'),
       word('窗口标签','STEPS',118,224,10,90,rust,{weight:600,spacing:2}),
       L('value',{name:'步数读数',source:'steps',x:118,y:242,w:91,h:22,size:20,weight:600,color:ink})
     ],'步数窗口'),
     ...group([
       rect('日历框',350,234,100,37,'#2c3430',3,2,brass),
       L('weekday',{name:'星期',x:333,y:235,w:54,h:24,size:19,color:ivory}),
       rect('日历竖线',361,234,1,21,'#75816b'),
       L('date',{name:'日期',calendar:'day',x:379,y:235,w:31,h:24,size:20,color:'#ffc084',aod:false})
     ],'星期日历'),
     ...group([
       rect('时间窗外框',234,326,128,57,'#373d31',8,2,brass),
       rect('液晶底板',234,326,113,44,'#bec5a2',4),
       L('time',{name:'数字时分',family:'segments',size:41,weight:700,x:234,y:326,w:106,h:40,color:ink,nightColor:'#cec7a8',aod:false})
     ],'液晶时间窗'),
     L('ticks',{name:'息屏时标',lit:false,aod:true,w:406,h:406,count:12,major:1,length:9,thickness:3,color:ivory,night:26}),
     ...M.hands(ink,ivory,rust,'sword')
   ];
   for(const a of d.layers)if(a.type==='hand'){a.nightColor='#e7ddbf';a.night=50;if(a.hand==='sec')a.h=210;if(a.hand==='min')a.h=146}
   return d
 }
 function instruments(d,s){
   const amber=s.sport==='matrix',a=s.accent,ice='#75e2ee',mono='#e8ede9',mid='#849398',bg='#0c1012';
   d.texture='carbon';d.surface=amber?'#171615':'#0e1315';
   const tile=(source,x,y,width,color,size=30)=>group([
     word('窗口标签',M.captions[source],x,y-24,12,width,mid,{spacing:2}),
     L('value',{name:M.fields[source]+'读数',source,unit:!['steps','heart'].includes(source),x,y,size,w:width,h:size+5,color,family:'human',weight:600})
   ],M.fields[source]+'窗口');
   const rim=L('ticks',{name:'外圈刻度',count:120,major:5,thickness:2,gap:1,length:10,mini:4,w:451,h:451,color:'#758588'});
   if(amber){
     d.layers=[rim,disk('金属内沿',419,null,'#454741',1),
       word('品牌铭文','T I M E P L A T E',234,65,12,167,a),
       ...group([
         L('weekday',{x:151,y:100,w:70,h:18,size:16,family:'mono',color:ice}),
         L('date',{x:151,y:121,w:80,h:24,size:22,family:'mono',color:mono,aod:false}),
         rect('左分隔',201,111,1,36,'#48504b'),
         L('time',{name:'跳秒',layout:'ss',x:234,y:106,w:48,h:33,size:33,family:'mono',color:a,aod:false}),
         word('秒标','SEC',234,129,10,40,mid),rect('右分隔',267,111,1,36,'#48504b')
       ],'日期与秒钟'),...tile('temp',318,121,73,mono,23),
       ...group([
         {...rect('显示外壳',234,210,382,130,'#494c49',21,2,'#070909'),gradient:'linear',accent:'#1e211f'},
         rect('显示内屏',234,210,370,120,bg,17,1,'#636058'),
         L('time',{name:'液晶时分',x:234,y:210,w:338,h:110,size:112,family:'segments',color:a,night:40,weight:900})
       ],'液晶显示器'),
       ...tile('battery',152,323,109,mono),...tile('steps',316,323,117,a),
       L('meter',{name:'电量条',source:'battery',dial:'bar',x:152,y:352,w:106,h:8,color:mono}),
       L('meter',{name:'步数条',source:'steps',dial:'bar',x:315,y:352,w:106,h:8,color:a,goal:10000}),
       word('湿度标签','HUM',210,390,13,53,mid),L('value',{name:'湿度读数',source:'humidity',unit:true,x:260,y:389,w:52,h:24,size:20,color:ice})];
   }else{
     d.layers=[rim,
       L('meter',{name:'步数目标',source:'steps',start:211,sweep:138,dial:'segments',count:45,w:414,h:414,thickness:12,color:a,fill:'#2b363a'}),
       L('meter',{name:'电量弧',source:'battery',start:11,sweep:138,w:414,h:414,thickness:11,color:ice,fill:'#2b363a'}),
       word('仪表铭文','T R A C K   /   0 1',234,65,14,202,a,{spacing:0}),
       ...group([
         rect('星期条',143,108,59,27,a,5),L('weekday',{x:143,y:109,w:50,h:25,size:17,weight:700,color:bg}),
         L('date',{x:223,y:109,w:80,h:27,size:22,family:'human',color:mono,aod:false})
       ],'日期窗口'),
       L('value',{name:'气温读数',source:'temp',unit:true,x:314,y:109,w:89,h:30,size:24,color:ice}),
       L('time',{name:'竞速时分',y:193,w:343,h:116,family:'heavy',color:mono,size:109,weight:900,spacing:-2}),
       rect('分区线',234,261,311,1,'#394749'),rect('分隔线',234,307,1,51,'#394749'),
       ...tile('steps',158,321,126,a,37),...tile('battery',309,321,92,ice,37),
       ...group([word('窗口标签','BPM',204,378,14,56,mid),L('value',{name:'心率读数',source:'heart',x:260,y:378,w:66,h:32,size:28,color:'#ff8973'})],'心率窗口')];
   }
   return d
 }
 function orbit(){
   // The same geometry is used in each finish. Keep the second hand as a
   // normal, replaceable hand layer, including its arbitrary rotation pivot.
   const d=M.doc('星环玑纹','analog','#12473e','rose');
   const ivory='#f9efd7',gold='#efc78a',slate='#638379',night='#072921',spark='#ffae6a';
   d.intensity=73;d.tilt=13;d.density=93;
   const inset=(source,x)=>{
     const power=source==='battery',y=234,caption=power?'POWER':'STEPS';
     return group([
       L('shape',{face:'circle',name:'窗口外框',x,y,w:108,h:108,fill:night,accent:'#356157',gradient:'linear',gradientAngle:55,thickness:1,color:gold}),
       L('shape',{face:'circle',name:'仪表凹面',x,y,w:100,h:100,fill:night,color:slate,thickness:1,fillAlpha:86}),
       L('meter',{name:power?'电量进度':'步数目标',source,x,y,dial:'segments',w:91,h:91,start:-133,sweep:266,count:29,thickness:4,color:gold,fill:'#31574e',goal:10000}),
       word('窗口标签',caption,x,224,9,66,'#a0bcae',{family:'sans',spacing:2,weight:600}),
       L('value',{name:M.fields[source]+'读数',source,x,y:244,w:78,h:26,unit:power,slots:6,size:20,weight:600,color:ivory})
     ],power?'电量仪表':'步数仪表')
   };
   const ring=group([
     disk('外缘',463,null,slate,2),disk('外圈压线',455,null,gold,1),
     L('ticks',{name:'外圈分刻度',w:444,h:444,count:60,major:5,length:16,mini:7,thickness:5,gap:2,color:ivory,accent:spark,highlight:1}),
     disk('刻度内沿',403,null,slate,1),disk('盘面金线',395,null,gold,1),
     L('numbers',{name:'小时刻度',marks:'arabic',w:343,h:343,size:31,weight:500,color:ivory,family:'serif',skip:4+32+256}),
     L('ticks',{name:'内轨细刻',w:291,h:291,count:120,major:10,length:6,mini:2,thickness:2,gap:1,color:gold,opacity:62})
   ],'刻度与时标');
   const hands=M.hands(ivory,night,spark,'leaf');
   hands[0].h=107;hands[0].w=17;hands[1].h=159;hands[1].w=11;hands[1].color=gold;
   hands[2].motion='sweep';hands[2].h=214;hands[2].w=2;hands[2].tail=46;
   hands[3].color=gold;hands[3].fill=night;hands[3].w=hands[3].h=17;
   d.layers=[...ring,...inset('battery',114),...inset('steps',354),
     ...group([
       word('品牌字标','TIMEPLATE',234,127,17,160,ivory,{family:'serif',spacing:3}),
       word('系列铭文','ORBIT   /   04',234,149,10,136,gold,{family:'human',spacing:2,weight:500})
     ],'签名'),
     ...group([
       L('weekday',{name:'星期',x:234,y:312,w:86,h:20,family:'human',size:14,spacing:3,color:gold}),
       rect('日期窗口',234,343,48,30,night,6,1,gold),
       L('date',{name:'日历',calendar:'day',y:343,w:39,h:28,size:21,family:'human',color:ivory,aod:true,night:38})
     ],'星期与日期'),
     ...group([
       L('ticks',{name:'息屏刻度',w:399,h:399,count:12,major:3,length:14,mini:7,thickness:5,gap:3,
         color:ivory,accent:gold,highlight:1,lit:false,aod:true,night:47}),
       L('numbers',{name:'息屏时标',marks:'four',w:308,h:308,skip:32,size:32,weight:500,
         color:ivory,family:'serif',lit:false,aod:true,night:46})
     ],'息屏时标'),
     ...hands];
   d.variants[0].name='孔雀绿';
   const B=StudioPalette;
   for(const [i,label,texture] of [[1,'霜银','cotes'],[2,'绯红','rose'],[3,'午夜蓝','tapis']]){
     B.choose(d,0);B.add(d,i);
     d.texture=texture;d.variants[d.current].name=label;
     d.intensity=i===1?60:i===2?72:65;d.tilt=i===1?0:i===2?11:45;
     const [,,panel,track,sub,ink,hot]=B.presets[i];
     for(const o of d.layers){
       if(o.name==='窗口外框'){o.accent=sub;o.color=i===1?track:hot}
       if(o.name==='窗口标签')o.color=sub;
       if(o.type==='meter')o.color=i===1?hot:ink;
       if(o.hand==='min')o.color=i===1?ink:hot;
       if(o.name==='盘面金线'||o.name==='外圈压线')o.color=i===1?sub:hot;
       if(o.name==='外缘')o.color=track;
       if(o.type==='pin'){o.color=ink;o.fill=panel}
     }
   }
   B.choose(d,0);return d
 }
 function horizon(){
   const d=M.doc('日月同辉','analog','#0c2036','rose');
   const gold='#ebc887',ivory='#fff5de',blue='#0c1e32',slate='#758a9e';
   d.intensity=48;d.density=112;d.tilt=25;
   const sky=(preset,x)=>[
     L('shape',{name:'窗沿',x,y:234,w:136,h:136,face:'circle',fill:blue,color:slate,thickness:1}),
     L('cycle',{name:preset==='moon'?'月相':'日照',preset,period:preset==='moon'?'moon':'day',x,y:234,w:128,h:128,strokeColor:gold})
   ];
   const hands=M.hands(ivory,blue,gold);
   Object.assign(hands[0],{style:'facet',material:'gold',w:21,h:109,tail:13});
   Object.assign(hands[1],{style:'skeleton',material:'gold',w:15,h:168,tail:15});
   Object.assign(hands[2],{style:'hair',material:'steel',w:4,h:209,tail:41});
   Object.assign(hands[3],{fill:blue,color:gold,w:18,h:18});
   d.layers=[
     ...group([
       disk('外缘',460,null,gold,2),disk('压线',451,null,slate,1),
       L('ticks',{name:'分钟刻度',count:60,w:438,h:438,thickness:5,gap:2,major:5,length:18,mini:7,color:ivory,accent:gold,highlight:1}),
       disk('内圈',393,null,gold,1),
       L('numbers',{name:'罗马时标',marks:'roman',w:340,h:340,size:26,weight:500,family:'serif',color:ivory,skip:4+256})
     ],'刻度与时标'),
     ...sky('moon',125),...sky('sun',343),
     word('品牌','TIMEPLATE',234,126,18,166,ivory,{family:'serif',spacing:3}),
     word('系列','CELESTIAL',234,148,10,116,gold,{spacing:3}),
     L('weekday',{name:'星期',y:306,w:86,h:24,spacing:3,size:16,weight:500,color:gold}),
     rect('日历窗',234,335,76,32,blue,5,1,gold),
     L('date',{name:'月日',y:335,w:69,h:26,size:21,weight:500,color:ivory,aod:false}),
     L('ticks',{name:'息屏刻度',lit:false,aod:true,night:40,count:12,major:3,w:422,h:422,length:16,mini:8,thickness:5,gap:3,color:gold}),
     ...hands
   ];
   return d
 }
 const favorites=[M.flagship,digital,hybrid,orbit];
 const names=[...favorites.map(make=>make().name),...Art.presets.map(o=>o.name),'日月同辉'];
 function sample(i){return i===names.length-1?horizon():i<favorites.length?favorites[i]():M.template(i-favorites.length)}
 return {sample,names,instruments};
})();

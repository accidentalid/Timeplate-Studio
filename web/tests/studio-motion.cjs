'use strict';
// Feed inert scene data from generated packages to OUR local runtime, never
// to programs supplied by imported watch faces. All watch APIs are test doubles.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
require('../engine.js');
const program=fs.readFileSync(path.join(__dirname,'../studio/runtime.js'),'utf8');
const ev=Object.fromEntries(['winSuspended','winPush','winResume','winAnimationDone','winReenter','winTop','runDataUpdate','timeChange','winRepaint','minTimeout','userData'].map((k,i)=>[k,i+1]));
const defaults={hour:10,min:9,sec:36,week:6,day:26,month:12,year:2026,battery:76,steps:6852,temperature:23,temperatureHigh:29,temperatureLow:17,humidity:64,heart:72,screenLock:false,lcdStatus:true};
function view(bytes,dim=false){
 const blocks=Engine.parse(bytes),prefix=dim?'bin/aod/':'bin/',get=name=>Engine.find(blocks,prefix+name);
 const text=data=>Buffer.from(data).toString('utf8'),js=text(get('script/js_asset.js'));
 assert(js.startsWith('var scene = ')&&js.endsWith(';\n'));
 const scene=JSON.parse(js.slice(12,-2)),code=dim?program.replace(/\bscene\b/g,'sceneAod'):program;
 assert.equal(text(get('script/main.js')),(dim?'var sceneAod = '+js.slice(12):'')+code);
 const pngs=Engine.parseAtlas(get('res/drawable/pic.bin')),editing=Engine.find(blocks,'bin/edit.bin');
 const valid=id=>assert(Number.isInteger(id)&&id>=0&&id<pngs.length,'Missing image '+id);
 const options=[scene.items,...scene.alternates||[]];
 assert(pngs.length<=1600);assert(scene.items.length<=96);
 for(const parts of options){
   assert.equal(parts.length,scene.items.length);
   for(let i=0;i<parts.length;i++){
     const a=parts[i];
     assert.equal(a.type,scene.items[i].type);assert.equal(a.key,scene.items[i].key);
     for(const k of [...a.ids,...(a.live?.frames||[]),...(a.cycle?.frames||[])])valid(k);
     if(a.missing!=null)valid(a.missing);
     if(a.track!=null)valid(a.track);
     if(dim)assert(!a.sweep);
   }
 }
 const choices=scene.palette||[];
 const events=[];
 if(choices.length){
   assert.equal(choices.length,options.length);
   assert.equal(new Set(choices).size,choices.length);
   const edit=Buffer.from(editing);
   assert.equal(edit.length,220+48*choices.length);
   for(const off of [8,36])assert.equal(edit.readUInt32LE(off),edit.length-24);
   for(const off of [4,24])assert.equal(edit.readUInt32LE(off),1);
   assert.equal(edit[60],7);assert.equal(edit[175],choices.length);assert.equal(edit.readUInt32LE(188),choices.length);
   assert(edit.subarray(92,164).every(b=>b===255));
   for(let i=0;i<choices.length;i++){
     const off=220+48*i;
     assert.equal(edit.readUInt32LE(off),0xff000000+choices[i]);
     assert.equal(edit.readUInt32LE(off+32),0xff000000+choices[i]);
     const packet=Buffer.alloc(44);packet.writeUInt32LE(7,12);
     // The seven-colour record starts with a reserved zero, black, white,
     // then the selection key at byte 28 of the SDK event.
     edit.copy(packet,16,off+20,off+48);
     assert.equal(packet.readUInt32LE(28)&0xffffff,choices[i]);
     if(!i)assert.deepEqual(packet.subarray(16,44),edit.subarray(64,92));
     events.push(Uint8Array.from(packet));
   }
 }else assert(!editing);
 return {scene,code,dim,valid,choices,events,count:pngs.length}
}
function open(data,config={}){
 const {scene,dim,valid,code}=data;
 const watch={...defaults},pictures=[],trace={reads:[],angles:0,pictures:0,fields:0,delay:null,clock:9000,active:false};
 let app,timer;
 const env={
   [dim?'sceneAod':'scene']:scene,WindowEvent:ev,Date:config.noDate?undefined:{now:()=>trace.clock},
   require:s=>assert.equal(s,'js_asset.js'),
   subwm:{registerSubWindow:v=>{app=v}},
   View:()=>({setLocalStyle(){}}),
   Watchface:()=>new Proxy(watch,{get(obj,k){if(['temperature','battery','steps','heart'].includes(k))trace.fields++;return obj[k]}}),
   FileManager:()=>({readWfFile(req){
     trace.reads.push(req.filePath);
     assert(/^(?:\.\.\/){0,3}(?:\.\/)?style_color\.bin$/.test(req.filePath));
     if(config.read)config.read(req);else req.fail()
   }}),
   Image:(_,id,x,y)=>{
     valid(id);
     const im={id,x,y,visible:true,angle:0,px:0,py:0,tint:null,
       setPic(n){valid(n);this.id=n;trace.pictures++}};
     if(!config.basic)Object.assign(im,{
       setAngle(angle){assert(Number.isInteger(angle)&&angle>=0&&angle<3600);this.angle=angle;trace.angles++},
       setPivot(x,y){assert(Number.isInteger(x)&&Number.isInteger(y));this.px=x;this.py=y},
       setColor(r,g,b){for(const x of [r,g,b])assert(Number.isInteger(x)&&x>=0&&x<=255);this.tint=r*65536+g*256+b}
     });
     pictures.push(im);return im
   },
   Task:(scope,fn,delay)=>{
     assert(!dim);assert(!timer);trace.delay=delay;timer=()=>fn.call(scope);
     return {suspend(){trace.active=false},resume(){trace.active=true}}
   }
 };
 if(config.shared)env.timeplateChoice=config.shared;
 vm.runInNewContext(code,env,{timeout:900});
 app.onCreate({},468,468);
 const event=(type,packet)=>app.onEvent(ev[type],packet);
 const tick=(ms=67)=>{trace.clock+=ms;timer()};
 const active=()=>JSON.parse(JSON.stringify(pictures.filter(x=>x.visible)));
 const choose=i=>event('userData',{data:data.events[i]});
 return {watch,trace,app,event,tick,active,choose,shared:env.timeplateChoice}
}
function check(bytes){
 const lit=view(bytes),dim=view(bytes,true),n=lit.choices.length;
 assert.deepEqual(lit.choices,dim.choices);
 const bright=open(lit),dark=open(dim,{shared:bright.shared});
 const {app,watch,event,tick,trace,choose,active}=bright;
 const sweep=lit.scene.items.findIndex(a=>a.sweep);
 assert.equal(trace.delay,sweep<0?1000:67);assert.equal(dark.trace.delay,null);
 assert.equal(trace.active,true);
 if(n){
   assert.equal(trace.reads.length,5);assert.equal(app.style,0);
   const before=active();
   for(const invalid of [new Uint8Array(1),{data:new Array(32).fill(255)},null,{},lit.events[1].slice(0,30)])event('userData',invalid);
   assert.equal(app.style,0);assert.deepEqual(active(),before);
   for(let i=1;i<n;i++){
     const user=lit.events[i];
     event('userData',i%2?user.buffer:{data:Array.from(user)});
     assert.equal(app.style,i);assert.equal(dark.app.style,i);
     const stable=trace.pictures;
     choose(i);event('winRepaint');assert.equal(trace.pictures,stable,'Identical palette must not rebuild textures');
     assert(active().length>0&&dark.active().length>0);
     assert.equal(active()[0].id,lit.scene.alternates[i-1][0].ids[0]);
   }
   choose(0);assert.equal(app.style,0);assert.equal(dark.app.style,0);assert.deepEqual(active(),before);
   for(const mode of [lit,dim]){
     const cold=open(mode,{read:r=>{if(r.filePath==='../../style_color.bin')r.success({data:mode.events[n-1].buffer});else r.fail()}});
     assert.equal(cold.app.style,n-1);assert.equal(cold.trace.reads.length,2);
     let pending;
     const delayed=open(mode,{read:r=>{pending=r}});
     delayed.choose(1);pending.success(mode.events[0]);assert.equal(delayed.app.style,1);
     delayed.app.onDestroy();pending.success(mode.events[0]);assert.equal(delayed.app.style,1);
     const basic=open(mode,{basic:true});basic.choose(1);assert(basic.active().length>0);
   }
 }else assert.equal(trace.reads.length,0);
 if(sweep>=0){
   const hand=app.parts[sweep][0],entry=lit.scene.items[sweep];assert.equal(hand.angle,2160);
   assert.equal(hand.x+hand.px,entry.x);assert.equal(hand.y+hand.py,entry.y);
   const stored=trace.pictures,reads=trace.fields;
   for(let j=0;j<14;j++){const a=hand.angle;tick();assert(hand.angle>a&&hand.angle<2220)}
   assert.equal(trace.fields,reads,'Sweep should not poll health fields at 15 Hz');
   assert.equal(trace.pictures,stored,'Sweep should rotate instead of setting a new texture');
   tick(140);assert.equal(hand.angle,2219);
   watch.sec=37;tick();assert.equal(hand.angle,2220);
   watch.sec=59;watch.min=59;watch.hour=23;event('timeChange');assert.equal(hand.angle,3540);
   tick(980);assert(hand.angle>=3598&&hand.angle<=3599);
   watch.hour=0;watch.min=0;watch.sec=0;tick();assert.equal(hand.angle,0);
   watch.sec=undefined;event('timeChange');assert(!hand.visible);watch.second=20;tick();assert(hand.visible);assert.equal(hand.angle,1200);
   const old=open(lit,{basic:true});
   assert.equal(old.trace.delay,1000);old.watch.sec=57;old.tick();assert.equal(old.app.parts[sweep][0].id,entry.ids[57]);
   const simple=open(lit,{noDate:true});simple.tick();assert.equal(simple.app.parts[sweep][0].angle,2164);
 }
 event('winSuspended');assert(!trace.active);const marker=trace.angles;tick();assert.equal(trace.angles,marker);
 event('minTimeout');assert(!trace.active);event('winResume');assert(trace.active);
 watch.lcdStatus=false;tick();assert(!trace.active);watch.lcdStatus=true;event('winTop');assert(trace.active);
 app.onDestory();app.onDestroy();dark.app.onDestroy();assert(!trace.active);
 return {colors:n||1,period:trace.delay,frames:[lit.count,dim.count]}
}
module.exports={open,view,check};
if(require.main===module)for(const f of process.argv.slice(2))console.log('PASS motion and palette',path.basename(f),check(fs.readFileSync(f)));

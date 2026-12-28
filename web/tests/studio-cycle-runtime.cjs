'use strict';
// Only execute this checkout's runtime with the fake watch SDK.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {open}=require('./studio-motion.cjs');
const code=fs.readFileSync(path.join(__dirname,'../studio/runtime.js'),'utf8');
let face;
const context={scene:{},require(){},subwm:{registerSubWindow:f=>{face=f}},Date:class {getFullYear(){return 2028}}};
vm.runInNewContext(code,context,{timeout:800});
const {cycleIndex}=context;
face.watch={};assert.equal(face.year(),2028);
face.watch.year=2027;assert.equal(face.year(),2027);
context.Date=undefined;face.watch.year=0;assert.equal(face.year(),null);

// Compare manual Gregorian day counting against UTC arithmetic independently
// of the host timezone, including years before the epoch and leap centuries.
const anchor=Date.UTC(2000,0,6,18,14);
for(const y of [1900,1999,2000,2026,2028,2099,2100,2101,2400]){
  for(let m=1;m<=12;m++){
    const days=new Date(Date.UTC(y,m,0)).getUTCDate();
    for(let d=1;d<=days;d++){
      const age=(Date.UTC(y,m-1,d,17-8,37)-anchor)/(86400000*29.530589);
      assert.equal(cycleIndex('moon',32,[],y,m,d,17,37),((Math.round(age*32)%32)+32)%32);
      assert.equal(cycleIndex('month',7,[],y,m,d,17,37),Math.floor((d-1)*7/days));
    }
  }
}
for(const [d,k] of [[7,0],[14,2],[21,4],[28,6]])assert.equal(cycleIndex('moon',8,[],2000,1,d,2,14),k);
assert.equal(cycleIndex('moon',8,[],null,1,21,2,14),0);
assert.equal(cycleIndex('moon',8,[],2100,2,29,2,14),0);
assert.equal(cycleIndex('day',8,[],null,null,null,23,null),0);
for(let t=0;t<1440;t++)assert.equal(cycleIndex('day',7,[],null,null,null,Math.floor(t/60),t%60),Math.floor(t*7/1440));

function item(first,period,n,times=[]){
  return {type:'static',ids:[first],x:0,y:0,cycle:{period,times,frames:Array.from({length:n},(_,i)=>i+first)}};
}
const items=[item(0,'day',4),item(10,'day',3,[0,361,1080]),item(20,'month',2),item(30,'year',4),item(40,'moon',8)];
const alt=items.map(({ids,cycle:c})=>item(50+ids[0],c.period,c.frames.length,c.times));
for(const dim of [false,true]){
  const scene={dim,items,palette:[1,2],alternates:[alt]};
  const data={scene,dim,code:dim?code.replace(/\bscene\b/g,'sceneAod'):code,
    valid:id=>assert(Number.isInteger(id)&&id>=0&&id<100)};
  const {watch,app,active,event,tick,trace}=open(data,{noDate:true});
  const read=()=>active().map(a=>a.id);
  const update=values=>{
    Object.assign(watch,values);
    if(dim)event('minTimeout');else tick(1000)
  };
  assert.equal(trace.delay,dim?null:1000);
  update({year:2000,month:1,day:21,hour:6,min:0});
  assert.deepEqual(read(),[1,10,21,30,44]);
  const before=trace.pictures;
  update({min:1});
  assert.deepEqual(read(),[1,11,21,30,44]);
  assert.equal(trace.pictures,before+1);
  update({min:2});event('winRepaint');assert.equal(trace.pictures,before+1);
  app.switchTo(1);assert.deepEqual(read(),[51,61,71,80,94]);
  app.switchTo(0);
  update({month:2,day:15});assert.equal(read()[2],20);
  update({year:2001});assert.equal(read()[2],21);
  update({month:12,day:31,hour:23,min:59});assert.deepEqual(read().slice(0,4),[3,12,21,33]);
  update({year:2002,month:1,day:1,hour:0,min:0});assert.deepEqual(read().slice(0,4),[0,10,20,30]);
  update({year:undefined,day:21,hour:18});assert.deepEqual(read(),[3,12,21,30,40]);
  app.onDestroy();
}
// A duplicate SDK time notification must not refresh the entire scene.
for(const dim of [false,true]){
  const moon=item(0,'moon',30),items=[moon];
  let checks=0;
  Object.defineProperty(moon.cycle,'times',{get(){checks++;return []}});
  if(!dim)items.push({type:'hand',key:'sec',x:234,y:234,turn:60,ids:[30],offs:[[0,-80]]});
  const data={scene:{dim,items,palette:[1,2],alternates:[items]},dim,
    code:dim?code.replace(/\bscene\b/g,'sceneAod'):code,valid:id=>assert(id>=0&&id<=30)};
  const {app,trace,event,tick,watch}=open(data);
  const reads=trace.reads.length,angles=trace.angles,pics=trace.pictures;
  assert.equal(checks,1);
  for(let s=37;s<60;s++){
    watch.sec=s;
    if(!dim)tick(1000);
    event('timeChange');event('winRepaint')
  }
  assert.equal(checks,1);assert.equal(trace.angles-angles,dim?0:23);
  watch.min++;watch.sec=0;event('minTimeout');event('timeChange');
  assert.equal(checks,2);assert.equal(trace.reads.length,reads);assert.equal(trace.pictures,pics);
  event('winSuspended');watch.min++;event('timeChange');assert.equal(checks,2);
  event('winResume');assert.equal(checks,3);app.onDestroy()
}
console.log('PASS cycle calendar, UTC+8 moon phases, custom times, watch events, ambient mode and palettes');

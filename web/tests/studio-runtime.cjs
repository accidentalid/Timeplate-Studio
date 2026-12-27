'use strict';
// Only execute the checked-in ES5 program in a fake SDK. Packages are parsed
// as inert layout data, and their programs must match our local source.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
require('../engine.js');
const program=fs.readFileSync(path.join(__dirname,'../studio/runtime.js'),'utf8');
const eventKeys=['winSuspended','winPush','winResume','winAnimationDone','winReenter','winTop','runDataUpdate','timeChange','winRepaint','minTimeout'];
const ev=Object.fromEntries(eventKeys.map((name,i)=>[name,i+1]));
const text=bytes=>new TextDecoder('utf8',{fatal:true}).decode(bytes);
function clock(bytes,dim){
  const parts=Engine.parse(bytes),src=dim?'bin/aod/':'bin/';
  const get=name=>Engine.find(parts,src+name);
  const json=text(get('script/js_asset.js'));
  assert(json.startsWith('var scene = ')&&json.endsWith(';\n'));
  const scene=JSON.parse(json.slice(12,-2));
  assert.equal(scene.studio,2);assert.equal(scene.dim,dim);
  const js=dim?program.replace(/\bscene\b/g,'sceneAod'):program;
  assert.equal(text(get('script/main.js')),(dim?'var sceneAod = '+json.slice(12):'')+js);
  const w={hour:10,min:9,sec:36,week:6,day:26,month:12,battery:76,steps:6852,temperature:23,temperatureHigh:29,temperatureLow:17,screenLock:false,lcdStatus:true};
  w.heart=72;w.humidity=64;
  let controller,ticker,playing=false,draws=0;
  const watched=new Set(),watch=new Proxy(w,{get(obj,k){watched.add(k);return obj[k]}});
  const bindings={
    [dim?'sceneAod':'scene']:scene,
    require:dep=>{assert.equal(dep,'js_asset.js')},
    View:()=>({setLocalStyle(){}}),Watchface:()=>watch,WindowEvent:ev,
    Image:(parent,id,x,y)=>({id,x,y,visible:true,setPic(v){assert(Number.isInteger(v));this.id=v;draws++}}),
    Task:(scope,callback,delay)=>{
      assert(!dim);assert.equal(delay,1000);ticker=()=>callback.call(scope);
      return {suspend(){playing=false},resume(){playing=true}}
    },
    subwm:{registerSubWindow(object){controller=object}}
  };
  vm.runInNewContext(js,bindings,{timeout:800});
  controller.onCreate({},468,468);
  const notify=name=>controller.onEvent(ev[name]);
  const find=(type,key)=>scene.items.map((item,i)=>({a:item,c:controller.parts[i]})).filter(({a})=>a.type===type&&(!key||a.key===key));
  const images=()=>controller.parts.flatMap(row=>row.filter(im=>im.visible).map(im=>[im.id,im.x,im.y]));
  const checkFrame=()=>{
    for(const {a,c} of find('hand')){
      const n=a.key==='hour'?Math.round(((w.hour%12)*60+w.min)*a.ids.length/720)%a.ids.length:a.key==='min'?w.min:(w.sec??w.second);
      if(n===undefined){assert.equal(c[0].visible,false);continue}
      assert.equal(c[0].visible,true);assert.equal(c[0].id,a.ids[n]);
      assert.equal(c[0].x,a.x+a.offs[n][0]);assert.equal(c[0].y,a.y+a.offs[n][1])
    }
    for(const {a,c} of find('digits')){
      const val=w[a.field]??(a.field==='sec'?w.second:undefined);
      if(val===undefined){assert(!c[0].visible);continue}
      assert.equal(c[0].id,a.ids[a.tens?Math.floor(val/10):val%10])
    }
    for(const {a,c} of find('select','weekday'))assert.equal(c[0].id,a.ids[w.week%7]??a.missing);
    for(const {a,c} of find('select','battery_num'))assert.equal(c[0].id,typeof w.battery==='number'?a.ids[w.battery]??a.missing:a.missing);
    for(const {a,c} of find('group','steps')){
      const raw=String(w.steps),missing=w.screenLock||!Number.isInteger(w.steps)||w.steps<0||w.steps>999999||raw.length>a.slots;
      const line=missing?'-'.repeat(Math.min(2,a.slots)):raw,free=(a.slots-line.length)*a.advance;
      const x=a.x+(a.align==='right'?free:a.align==='left'?0:Math.round(free/2));
      assert.equal(c.filter(im=>im.visible).length,line.length);
      for(let j=0;j<line.length;j++){
        assert(c[j].visible);assert.equal(c[j].x,x+j*a.advance);assert.equal(c[j].y,a.y);
        assert.equal(c[j].id,missing?a.missing:a.ids[+line[j]])
      }
    }
    for(const {a,c} of find('static')){
      if(!a.live)continue;
      const f=a.live.field,v=w[{steps:'steps',temp:'temperature',high:'temperatureHigh',low:'temperatureLow',humidity:'humidity',heart:'heart'}[f]];
      const start={temp:-99,high:-99,low:-99,steps:0,humidity:0,heart:20}[f];
      assert.equal(a.live.start,start);
      const idx=f==='steps'?
        (Number.isInteger(v)&&v>=0&&v<=999999&&!w.screenLock?Math.min(100,Math.round(v*100/a.live.goal)):-1):
        (Number.isInteger(v)&&!(f==='heart'&&w.screenLock)?v-start:-1);
      assert(c[0].visible);assert.equal(c[0].id,a.live.frames[idx]??a.ids[0]);
    }
  };
  assert.equal(playing,!dim);
  checkFrame();const initial=images(),firstDraws=draws;
  const keys=scene.items.map(a=>a.live?.field||a.key).filter(Boolean);
  for(const [key,field] of Object.entries({steps:'steps',battery_num:'battery',heart:'heart',humidity:'humidity',temp:'temperature',high:'temperatureHigh',low:'temperatureLow'})){
    assert.equal(watched.has(field),keys.includes(key),'Only read enabled field '+field);
  }
  if(ticker){
    ticker();assert.equal(draws,firstDraws);
    w.sec++;ticker();checkFrame();
    assert.equal(draws-firstDraws,keys.filter(k=>k==='sec'||k==='sec_lo').length,'Only changed second sprites should be updated');
  }
  for(const patch of [
    {steps:0,battery:0,temperature:-17,temperatureLow:-36,temperatureHigh:0,heart:20,humidity:0},
    {steps:83,battery:100,temperature:-99,temperatureHigh:99,heart:250,humidity:100},
    {steps:10001,battery:1,temperature:99,temperatureLow:0},
    {steps:145689,battery:37,temperature:0,temperatureHigh:20},
    {steps:999999,battery:101,screenLock:true},
    {steps:-1,battery:-1,temperature:255,temperatureHigh:65535,temperatureLow:null,screenLock:false,heart:255,humidity:65535},
    {steps:null,battery:null,temperature:null,temperatureHigh:null,temperatureLow:null},
    {steps:1203,battery:88,temperature:9,temperatureHigh:20,temperatureLow:4}
  ]){Object.assign(w,patch);notify('runDataUpdate');checkFrame()}
  Object.assign(w,{hour:23,min:59,sec:59,day:31,month:12,week:7});notify('timeChange');checkFrame();
  Object.assign(w,{hour:0,min:0,sec:0,day:1,month:1,week:1});notify('minTimeout');checkFrame();
  delete w.sec;notify('winRepaint');checkFrame();
  w.second=16;notify('winRepaint');checkFrame();
  notify('winPush');assert(!playing);notify('winResume');assert.equal(playing,!dim);
  if(!dim){
    w.lcdStatus=false;ticker();assert(!playing);w.lcdStatus=true;notify('winTop');assert(playing);
    w.steps=12345;w.second=58;ticker();checkFrame()
  }else assert.equal(ticker,undefined);
  notify('winSuspended');assert(!playing);
  controller.onDestory();controller.onDestroy();
  return {initial,layers:scene.items.length,keys}
}
function testRuntime(bytes){
  const info=Engine.inspect(bytes);assert(info.oronReady);assert.equal(info.titleLayout,'complete');assert.deepEqual(info.issues,[]);
  const lit=clock(bytes,false),aod=clock(bytes,true);
  return {lit,aod,info}
}
module.exports=testRuntime;
if(require.main===module){
  for(const file of process.argv.slice(2)){
    const {lit,aod,info}=testRuntime(fs.readFileSync(file));
    console.log('PASS engine mock',info.title,lit.layers,'lit',aod.layers,'dim',lit.keys.join(' '));
  }
}

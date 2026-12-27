'use strict';
const fs=require('node:fs'), http=require('node:http'), assert=require('node:assert/strict'), path=require('node:path');
const crypto=require('node:crypto'), {spawn}=require('node:child_process'), readline=require('node:readline');
const dir=path.join(__dirname,'runtime'),asset=fs.readFileSync(path.resolve(__dirname,'../../android/samples/lake.bin'));
const digest=crypto.createHash('sha256').update(asset).digest('hex');
const mode=name=>fs.writeFileSync(path.join(dir,'mode.txt'),name);
const log=()=>fs.readFileSync(path.join(dir,'mock.log'),'utf8');
const logReset=()=>fs.writeFileSync(path.join(dir,'mock.log'),'');
// The mocked framework switch and how often the launcher opened and closed it.
const switchFile=path.join(dir,'switch.txt'),marker=path.join(dir,'.authentication-state');
const switched=()=>fs.existsSync(switchFile)?fs.readFileSync(switchFile,'utf8').trim():'null';
const opened=()=>log().split('shell settings put secure authentication_state 1').length-1;
const closed=()=>log().split('shell settings delete secure authentication_state').length-1+log().split('shell settings put secure authentication_state 0').length-1;
// Steps appear in this order, each after the previous one.
function sequence(steps){let at=-1;for(const step of steps){at=log().indexOf(step,at+1);assert(at>=0,'missing after previous: '+step)}}
async function run(){
  logReset();mode('ok');fs.writeFileSync(switchFile,'null');
  const proc=spawn(path.join(dir,'test-only.exe'),['--no-open'],{cwd:dir,windowsHide:true,stdio:['ignore','pipe','inherit']});
  try {
    const lines=readline.createInterface({input:proc.stdout});
    const [url]=await require('node:events').once(lines,'line');
    const host=new URL(url).host, origin=new URL(url).origin;
    assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/);
    let token='',device='';
    function request(endpoint,body=Buffer.alloc(0),custom={}){
      return new Promise((resolve,reject)=>{
        const index=endpoint==='';
        const headers=index?{}:{Origin:origin,'X-Timeplate-Token':token,'X-Timeplate-Device':device,'Content-Length':body.length,'Content-Type':'application/octet-stream',...custom};
        const req=http.request(url+endpoint,{agent:false,method:index?'GET':'POST',headers,timeout:40000},res=>{
          const chunks=[];res.on('data',b=>chunks.push(b));res.on('end',()=>{
            const result=Buffer.concat(chunks).toString('utf8');
            resolve({code:res.statusCode,payload:index?result:JSON.parse(result)})
          })
        });req.on('timeout',()=>req.destroy(Error('launcher mock timed out')));req.on('error',reject);req.end(body)
      })
    }
    const page=await request('');
    token=page.payload.match(/window\.TimeplateToken="([0-9a-f]{48})";/)[1];
    assert(!page.payload.includes('/*TIMEPLATE_TOKEN*/'));assert(page.payload.includes("connect-src 'self'"));
    for(const custom of [{Origin:'https://external.invalid'}, {Host:'localhost'}, {'X-Timeplate-Token':'wrong'}])
      assert.equal((await request('api/device',undefined,custom)).code,403);
    assert.equal((await request('api/send',Buffer.alloc(250))).code,409);assert.equal(log(),'');
    async function detect(){
      const r=await request('api/device');assert.equal(r.code,200,JSON.stringify(r.payload));
      assert.equal(r.payload.model,'PLK110');assert.equal(r.payload.versionCode,8);device=r.payload.deviceId;assert.match(device,/^[0-9a-f]{48}$/);
    }
    for(const state of ['empty','multi','unauthorized','wifi','emulator','missing','old']){
      mode(state);const r=await request('api/device');assert.equal(r.code,409);assert.equal(r.payload.ok,false);
    }
    console.log('PASS host, origin, token, BIN header, USB eligibility, installed version');
    mode('ok');await detect();mode('replug');
    assert.equal((await request('api/send',asset)).code,409);assert(!log().includes(' push '));
    for(const state of ['checksum','interrupted','launch','ok']){
      mode(state);await detect();logReset();
      const {payload,code}=await request('api/send',asset);
      if(state==='checksum'||state==='interrupted'){
        assert.equal(code,409);assert(!log().includes(' am start '));assert(!log().includes(' mv '));assert(log().includes(' rm -f '));
      }
      else if(state==='launch'){assert.equal(code,409);assert.match(payload.error,/收件箱/)}
      else {
        assert.equal(code,200,JSON.stringify(payload));assert(payload.ok&&payload.opened);
        assert.equal(payload.sha256,digest);assert.deepEqual(fs.readFileSync(path.join(dir,'packet.bin')),asset);
        assert.match(payload.jobId,/^[a-f0-9]{32}$/);
        assert(log().includes('/'+digest+'.bin'));assert(log().includes('--es action review --es sha256 '+digest+' --es jobId '+payload.jobId));
      }
      assert(!fs.readdirSync(dir).some(f=>f.endsWith('.tmp')));assert(!/settings|force-stop|action push|install |uninstall /.test(log()));
    }
    console.log('PASS device switch, interrupted transfer, integrity failure, launch failure, full handoff '+asset.length+' bytes');
    async function preview(){
      mode('ok');
      const r=await request('api/send',asset);
      assert.equal(r.code,200,JSON.stringify(r.payload));
      assert.equal(r.payload.sha256,digest);
      return {'X-Timeplate-Job':r.payload.jobId,'X-Timeplate-Sha256':digest}
    }
    const watch=(verb,ticket)=>request('api/'+verb,undefined,ticket);
    const installCount=()=>log().split('--method install').length-1;
    const old=await preview(), job=await preview();
    assert.notEqual(old['X-Timeplate-Job'],job['X-Timeplate-Job']);
    assert.equal((await request('api/install',Buffer.of(1),job)).code,400);
    assert.equal((await request('api/check',Buffer.of(1),job)).code,400);
    assert.equal((await watch('install',{...job,Origin:'https://external.invalid'})).code,403);
    assert.equal((await watch('check',{...job,Origin:'https://external.invalid'})).code,403);
    assert.equal((await watch('check',old)).code,409);
    assert.equal((await watch('status',{...job,'X-Timeplate-Token':'wrong'})).code,403);
    for(const suspect of [old,{}, {...job,'X-Timeplate-Device':'wrong'}, {...job,'X-Timeplate-Sha256':'0'.repeat(64)}])
      assert.equal((await watch('install',suspect)).code,409);
    assert.equal((await watch('status',job)).code,409);
    assert(!log().includes(' content call '));
    // A switch that is already open belongs to another interrupted or active
    // push: nothing is changed and no request reaches the phone.
    fs.writeFileSync(switchFile,'1');mode('switchstuck');
    const stuck=await watch('check',job);
    assert.equal(stuck.code,409);assert.match(stuck.payload.error,/认证开关/);
    assert(!log().includes('settings put'));assert(!log().includes(' content call '));
    fs.writeFileSync(switchFile,'null');mode('ok');
    assert.equal(log().split('--method check').length-1,0);
    mode('auth');
    const authPreflight=await watch('check',job);
    assert.equal(authPreflight.code,200,JSON.stringify(authPreflight.payload));
    assert.equal(authPreflight.payload.state,'error');assert.match(authPreflight.payload.message,/1004/);
    // The preflight reads the switch, opens it, confirms by reading, checks, then restores and confirms.
    sequence(['settings get secure authentication_state','settings put secure authentication_state 1','--method check','settings delete secure authentication_state','settings get secure authentication_state']);
    assert.equal(switched(),'null');assert(!log().includes('force-stop'));
    mode('ok');
    const checked=await watch('check',job);
    assert.equal(checked.code,200);assert.equal(checked.payload.state,'checked');
    assert.equal(checked.payload.progress,0);assert.equal(checked.payload.jobId,job['X-Timeplate-Job']);
    assert.equal((await watch('status',job)).code,409);
    assert.equal(installCount(),0);
    assert.equal(log().split('--method check').length-1,2);
    // A switch that read 0 is put back as 0.
    fs.writeFileSync(switchFile,'0');
    assert.equal((await watch('check',job)).payload.state,'checked');
    assert.equal(switched(),'0');assert.equal(opened(),closed());
    fs.writeFileSync(switchFile,'null');
    console.log('PASS application preflight, 1004 and re-check without installation or ticket consumption');
    const checks=log().split('--method check').length-1;
    const result=await watch('install',job);
    assert.equal(result.code,200,JSON.stringify(result.payload));
    assert.equal(result.payload.state,'starting');
    assert.equal(result.payload.jobId,job['X-Timeplate-Job']);assert.equal(result.payload.sha256,digest);
    // Install follows the reference order: stop the health app, open the switch, start the job.
    sequence(['shell am force-stop com.heytap.health','settings put secure authentication_state 1','--method install']);
    assert.equal(switched(),'1');
    mode('pending');
    assert.equal((await watch('status',job)).payload.progress,55);
    assert.equal(switched(),'1');
    // Replays and a repeated check are refused; the check first settles the running job.
    assert.equal((await watch('install',job)).code,409);assert.equal(installCount(),1);
    assert.equal((await watch('check',job)).code,409);
    assert.equal(switched(),'1');
    assert.equal(log().split('--method check').length-1,checks);
    const pushCount=log().split(' push ').length;
    assert.equal((await request('api/send',asset)).code,409);
    assert.equal(log().split(' push ').length,pushCount);
    assert.equal(switched(),'1');
    mode('auth');
    const auth=await watch('status',job);
    assert.equal(auth.payload.state,'error');assert.match(auth.payload.message,/1004/);
    assert.equal(switched(),'null');
    mode('ok');assert.deepEqual(await watch('status',job),auth);
    assert.equal((await watch('install',job)).code,409);assert.equal(installCount(),1);
    console.log('PASS exact preview ticket, consent separation, no replay, pending task lock, terminal application authorization failure');
    const blocked=await preview();
    mode('notready');
    const denied=await watch('install',blocked);assert.equal(denied.code,409);assert.match(denied.payload.error,/尚未就绪/);
    assert.equal(switched(),'null');
    assert.equal((await watch('install',blocked)).code,409);assert.equal(installCount(),2);
    const next=await preview();
    assert.equal((await watch('install',next)).code,200);
    for(const state of ['malformed','mismatch','interrupted']){
      mode(state);
      assert.equal((await watch('status',next)).code,409);
    }
    assert.equal(switched(),'1');
    mode('ok');
    // A new send first asks whether the interrupted job is over, then restores.
    const changed=await preview();
    assert.equal(switched(),'null');assert.equal(opened(),closed());
    // The interrupted job is read once, the switch is restored, only then is the file pushed.
    assert.match(log().slice(log().lastIndexOf('--method install'),log().lastIndexOf(' push ')),
      /^--method install[^\n]*\n[\s\S]*--method status[^\n]*\n[^\n]*settings delete secure authentication_state\n[^\n]*settings get secure authentication_state\n/);
    mode('replug');
    assert.equal((await watch('install',changed)).code,409);
    mode('ok');await detect();
    assert.equal((await watch('install',changed)).code,409);assert.equal(installCount(),3);
    console.log('PASS app readiness, bad responses, mismatched job, interrupted status, unconfirmed outcome, reconnect invalidation');
    const slow=await preview();mode('timeout');
    const waiting=watch('install',slow);
    for(let n=0;n<300&&installCount()<4;n++)await new Promise(resolve=>setTimeout(resolve,100));
    assert.equal(installCount(),4);
    assert.equal((await watch('install',slow)).code,409);
    const timed=await waiting;
    assert.equal(timed.code,409);assert.match(timed.payload.error,/超时/);
    // The lost reply was settled with one status read; the switch is closed again.
    assert.equal(switched(),'null');assert.equal(installCount(),4);
    mode('cancelled');assert.equal((await watch('status',slow)).payload.state,'cancelled');
    assert.equal((await watch('install',slow)).code,409);assert.equal(installCount(),4);
    assert(!/action push| install -r |uninstall /.test(log()));
    assert.equal(switched(),'null');assert.equal(opened(),closed());
    console.log('PASS timeout, overlapping requests, cancellation, no automatic resend');
    // A successful write followed by a disconnected USB link must remain recoverable.
    for(const action of ['check','install']){
      mode('ok');await detect();
      const ticket=await preview();logReset();mode('lostread');
      assert.equal((await watch(action,ticket)).code,409);
      assert.equal(switched(),'1');assert(fs.existsSync(marker));
      assert(!log().includes(' content call '));
      mode('otherphone');logReset();assert.equal((await request('api/device')).code,409);
      assert(fs.existsSync(marker));assert(!log().includes('shell settings '));
      mode('ok');await detect();assert.equal(switched(),'null');assert(!fs.existsSync(marker));
    }
    console.log('PASS lost read-back, retained recovery record and original phone only');
  } finally {proc.kill()}
  // A marker left by an interrupted run is restored at the next start, before any new activity.
  fs.writeFileSync(marker,'null\nONEPLUS9\n'+new Date().toISOString()+'\n');
  fs.writeFileSync(switchFile,'1');mode('ok');logReset();
  const again=spawn(path.join(dir,'test-only.exe'),['--no-open'],{cwd:dir,windowsHide:true,stdio:['ignore','pipe','inherit']});
  try {
    const lines=readline.createInterface({input:again.stdout});
    const [url]=await require('node:events').once(lines,'line');
    const origin=new URL(url).origin, host=new URL(url).host;
    const exchange=(route,headers)=>new Promise((resolve,reject)=>{
      const req=route?http.request(url+route,{method:'POST',headers:{...headers,Host:host,'Content-Length':0}},res=>{let t='';res.on('data',c=>t+=c);res.on('end',()=>resolve(t))}):http.get(url,res=>{let t='';res.on('data',c=>t+=c);res.on('end',()=>resolve(t))});
      req.on('error',reject);req.end()
    });
    const token=(await exchange()).match(/window\.TimeplateToken="([0-9a-f]{48})";/)[1];
    assert.equal(JSON.parse(await exchange('api/device',{Origin:origin,'X-Timeplate-Token':token})).model,'PLK110');
    assert.equal(switched(),'null');assert(!fs.existsSync(marker));
    assert.match(log(),/settings delete secure authentication_state\n[^\n]*settings get secure authentication_state\n/);
    console.log('PASS interrupted-run marker restored at the next start');
  } finally { again.kill() }
}
run().catch(e=>{console.error(e);process.exitCode=1});

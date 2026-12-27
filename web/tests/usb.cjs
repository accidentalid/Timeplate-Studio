'use strict';
// From the web/ directory with Playwright and Edge installed:
//   node tests/usb.cjs [path-to-editable-bin] [screenshot-folder]
// Browser and in-process loopback mock only. This test never launches ADB.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const pageFile=path.resolve(__dirname,'../index.html');
// Keep exercising the optional title repair after the bundled samples were upgraded.
const fixture=process.argv[2]||process.env.TIMEPLATE_TEST_BIN||path.resolve(__dirname,'fixtures/lake-build9.bin');
const folder=process.argv[3]||path.resolve(process.cwd(),'test-results/usb');
const sum=b=>crypto.createHash('sha256').update(b).digest('hex');
const token=crypto.randomBytes(24).toString('hex'),html=fs.readFileSync(pageFile,'utf8').replace('/*TIMEPLATE_TOKEN*/','window.TimeplateToken='+JSON.stringify(token)+';');
let peer='',checks=0,mode='ok',host='';
const sent=[],bad=[],requests=[];
let job='',sha='',phase=0;
const server=http.createServer(async(req,res)=>{
 if(req.method==='GET'){if(req.url==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html)}else{res.writeHead(204);res.end()}return}
 if(req.method!=='POST'||req.headers.origin!==host||'http://'+req.headers.host!==host||req.headers['x-timeplate-token']!==token)bad.push([req.method,req.url,req.headers.origin]);
 const chunks=[];for await(const x of req)chunks.push(x);const bytes=Buffer.concat(chunks);
 const json=(data,n=200)=>{res.writeHead(n,{'content-type':'application/json'});res.end(JSON.stringify(data))};
 if(req.url==='/api/device'){
   if(bytes.length)bad.push(['nonempty device request']);
   checks++;peer=crypto.randomBytes(24).toString('hex');
   if(mode==='missing'){json({ok:false,error:'请连接手机'},409);return}
   json({ok:true,model:'PLK110',versionCode:mode==='old'?7:8,deviceId:peer});return;
 }
 if(req.url==='/api/send'){
   if(req.headers['x-timeplate-device']!==peer||req.headers['content-type']!=='application/octet-stream'||!bytes.length)bad.push(['device']);
   sent.push(bytes);job=crypto.randomBytes(16).toString('hex');sha=sum(bytes);phase=0;
   json({ok:true,model:'PLK110',sha256:mode==='mismatch'?'0'.repeat(64):sha,opened:true,jobId:mode==='noJob'?'':job});return;
 }
 if(['/api/check','/api/install','/api/status'].includes(req.url)){
   const install=req.url==='/api/install';
   if(req.headers['x-timeplate-device']!==peer||req.headers['x-timeplate-job']!==job||req.headers['x-timeplate-sha256']!==sha||bytes.length)bad.push('wrong headers or body');
   requests.push(req.url);
   if(req.url==='/api/check'){
     if(phase!==0)bad.push('check after install');
     if(mode==='rejected')return json({ok:false,error:'预览已失效'},409);
     if(mode==='auth')await new Promise(r=>setTimeout(r,650));
     return json({ok:true,state:mode==='auth'?'error':mode==='unexpected'?'starting':'checked',sha256:sha,jobId:mode==='wrongCheck'?'a'.repeat(32):job,progress:0,message:mode==='auth'?'1004 · AUTHCODE_EXPECTED':'已核对授权'})
   }
   if(install&&requests.at(-2)!=='/api/check')bad.push('missing authorization check');
   if((phase===0)!==install)bad.push('duplicate installation or premature status');
   phase++;
   if(mode==='lost')return json({ok:false,error:'手机已断开'},409);
   const state=install?'starting':mode==='lateauth'?'error':mode==='cancel'?'cancelled':phase===2?'transferring':'unconfirmed';
   json({ok:true,state,sha256:sha,jobId:mode==='stale'?'a'.repeat(32):job,progress:install?0:phase===2?61:95,message:state==='error'?'1004 · AUTHCODE_EXPECTED':'等待手机响应'});return;
 }
 bad.push(['unknown route',req.url]);res.writeHead(404);res.end();
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));host='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
 fs.mkdirSync(folder,{recursive:true});
 browser=await chromium.launch({channel:'msedge',headless:true});
 const p=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
 p.setDefaultTimeout(6200);
 p.on('pageerror',e=>bad.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(host+'/'))bad.push(r.url())});
 const click=s=>p.click(s),stage=id=>p.waitForSelector('#phoneTransfer[open][data-stage='+id+']');
 const shot=s=>p.screenshot({path:path.join(folder,s+'.png')});
 const sizes=async selectors=>{
   for(const w of [1440,1391,1310,1271,1211,1180,1053,1011,970,901,870,741,695,681,610,485,411,380,360,320]){
     await p.setViewportSize({width:w,height:820});
     const errors=await p.evaluate(selectors=>{
       const rects=selectors.flatMap(s=>Array.from(document.querySelectorAll(s))).filter(e=>e.offsetWidth).map(e=>{const {x,y,width,height}=e.getBoundingClientRect();return {id:e.id||e.className,x,y,w:width,h:height}});
       return rects.filter((r,i)=>r.x<0||r.x+r.w>innerWidth+1||rects.slice(i+1).some(a=>r.x<a.x+a.w-1&&r.x+r.w>a.x+1&&r.y<a.y+a.h-1&&r.y+r.h>a.y+1))
     },selectors);if(errors.length)bad.push([w,errors]);
   }
   await p.setViewportSize({width:1440,height:900})
 };
 await p.goto(pathToFileURL(pageFile).href);await click('#st-classic');await click('#sendUsb');await stage('offline');await click('#usbGo');await p.waitForSelector('#pop[open]');assert.equal(checks,0);
 await p.goto(host);await click('#st-classic');await sizes(['.identity','.topModes','.topActions']);await shot('desktop');
 await click('[data-preset="1"]');assert(await p.isDisabled('#sendUsb'));await click('[data-preset="3"]');
 mode='missing';await click('#sendUsb');await stage('failed');assert.match(await p.innerText('#usbHint'),/连接手机/);mode='ok';await click('#usbGo');await stage('ready');
 assert.equal(sent.length,0);assert.match(await p.innerText('#usbModel'),/PLK110/);await shot('ready');mode='mismatch';await click('#usbGo');await stage('failed');assert.match(await p.innerText('#usbHint'),/SHA-256/);
 mode='ok';await click('#usbGo');await stage('ready');await click('#usbGo');await stage('done');await shot('done');await click('#usbBack');assert(sent[0].equals(sent[1]));
 await click('#export');const promise=p.waitForEvent('download');await click('#outBin');const dl=await promise;
 await click('#sendPacked');await stage('ready');await click('#usbGo');await stage('done');await click('#usbBack');assert(fs.readFileSync(await dl.path()).equals(sent[2]));await click('#finishBin');
 await p.setInputFiles('#inputBin',fixture);await p.waitForSelector('#bv-send');await sizes(['#bv-back','.bv-head h2','#bv-toolbar']);await shot('bin');
 await click('#bv-send');await stage('ready');await click('#usbGo');await stage('done');await click('#usbBack');assert(fs.readFileSync(fixture).equals(sent[3]));
 await click('#bv-colorize');await p.waitForSelector('#bv-undo:enabled');await click('#bv-send');await stage('ready');await click('#usbGo');await stage('done');await click('#usbBack');assert(!sent[3].equals(sent[4]));
 if(await p.isVisible('#bv-fill-title')){
   await click('#bv-undo');await click('#bv-fill-title');
   const out=p.waitForEvent('download');await click('#bv-save');const copy=await out;
   await click('#bv-send');await stage('ready');assert.equal(await p.innerText('#usbName'),await p.innerText('#bv-title'));
   await click('#usbGo');await stage('done');await click('#usbBack');
   assert(fs.readFileSync(await copy.path()).equals(sent.at(-1)));assert(!sent.at(-1).equals(sent[3]));
   await click('#bv-undo');
 }
 assert.deepEqual(requests,[]);
 mode='old';await click('#bv-send');await stage('failed');assert.match(await p.innerText('#usbHint'),/构建号 8/);
 mode='noJob';await click('#usbGo');await stage('ready');await click('#usbGo');await stage('failed');assert.match(await p.innerText('#usbHint'),/预览任务/);await click('#usbBack');
 async function prepare(){
   await click('#bv-send');await stage('ready');await click('#usbGo');await stage('done');await click('#usbGo');await stage('confirm');
   assert.match(await p.innerText('#usbPackage'),/\.bin$/);assert.match(await p.innerText('#usbWatch'),/OPPO Watch S2/);
   assert(await p.isDisabled('#usbGo'));
 }
 for (const test of ['auth','wrongCheck','unexpected','rejected']){
   mode=test;requests.length=0;
   await click('#bv-send');await stage('ready');await click('#usbGo');await stage('done');
   assert.deepEqual(requests,[]);await click('#usbGo');
   if(mode==='auth'){await stage('preflight');await shot('preflight')}
   await stage('error');assert.deepEqual(requests,['/api/check']);assert.equal(await p.isVisible('#usbConsent'),false);
   if(mode==='auth'){assert.match(await p.innerText('#usbStatus'),/1004/);await shot('auth')}
   if(mode==='rejected'){
     assert.match(await p.innerText('#usbStatus'),/预览已失效/);
     const count=sent.length;await click('#usbBack');await stage('ready');
     assert.equal(sent.length,count);assert.deepEqual(requests,['/api/check']);await click('#usbBack');continue
   }
   await click('#usbGo');
 }
 mode='lateauth';requests.length=0;await prepare();await click('#usbBack');await stage('done');assert.deepEqual(requests,['/api/check']);
 await click('#usbGo');await stage('confirm');
 await shot('confirm');
 for(const width of [320,360,390,440]){
   await p.setViewportSize({width,height:600});
   assert(await p.$eval('#phoneTransfer',e=>e.scrollWidth<=e.clientWidth+1));
 }
 await p.setViewportSize({width:1440,height:900});
 await click('#usbConsent');await click('#usbGo');await stage('watch');await p.keyboard.press('Escape');await stage('error');await shot('lateauth');
 assert.match(await p.innerText('#usbStatus'),/1004/);assert.deepEqual(requests,['/api/check','/api/check','/api/install','/api/status']);await click('#usbGo');
 for(const [test,outcome,count] of [['stale','unknown',1],['lost','unknown',1],['cancel','cancelled',2],['ok','unconfirmed',3]]){
   mode=test;requests.length=0;await prepare();await click('#usbConsent');await click('#usbGo');
   if(mode==='ok'){await p.waitForFunction(()=>document.querySelector('#usbPercent')?.textContent==='61%');await p.waitForTimeout(330);await shot('watch')}
   await stage(outcome);assert.equal(requests.length,count+1);assert.equal(requests.filter(r=>r==='/api/install').length,1);await click('#usbGo');
 }
 console.log({checks,sent:sent.map(x=>x.length),bad});assert.deepEqual(bad,[]);
 } finally {if(browser)await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

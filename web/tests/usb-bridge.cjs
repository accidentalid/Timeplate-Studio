'use strict';
// Run windows/tests/check.ps1 first, then, in web/, run node tests/usb-bridge.cjs.
// This uses only the mock-enabled test-only.exe and mock-adb.exe. Never use
// the real helper or platform tools here.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process'),{once}=require('node:events'),{createInterface}=require('node:readline');
const {chromium}=require('playwright');
const mock=path.resolve(__dirname,'../../windows/tests/runtime');
const orbit=process.argv.includes('--orbit'),studio=orbit||process.argv.includes('--studio');
const dst=path.resolve(process.argv.slice(2).find(v=>!['--studio','--orbit'].includes(v))||'test-results/usb-bridge'+(orbit?'-orbit':studio?'-studio':''));
const send=studio?'st-send':'sendUsb',title=orbit?'星环玑纹':studio?'远航计时':'极地远征';
fs.mkdirSync(dst,{recursive:true});
const name='test-only.exe',serverFile=fs.readFileSync(path.resolve(mock,name));
assert(serverFile.includes(Buffer.from('mock-adb.exe','utf16le'))&&!serverFile.includes(Buffer.from('platform-tools\\adb.exe','utf16le')),'A mock-only build is required.');
for(const n of [name,'mock-adb.exe'])fs.copyFileSync(path.resolve(mock,n),path.resolve(dst,n));
fs.copyFileSync(path.resolve(__dirname,'../index.html'),path.resolve(dst,'index.html'));
const mode=m=>fs.writeFileSync(path.resolve(dst,'mode.txt'),m);
(async()=>{
 mode('ok');let browser,rl;
 const helper=spawn(path.resolve(dst,name),['--no-open'],{cwd:dst,windowsHide:true,stdio:['ignore','pipe','pipe']});
 try{
   rl=createInterface({input:helper.stdout});const [url]=await once(rl,'line');assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/);
   browser=await chromium.launch({channel:'msedge',headless:true});
   const p=await browser.newPage({viewport:{width:1440,height:900}});
   const bad=[];p.on('pageerror',e=>bad.push(e.message));
   p.setDefaultTimeout(30000);await p.goto(url);if(!studio)await p.click('#st-classic');
   if(orbit){
     await p.setInputFiles('#st-file',path.resolve(__dirname,'../../自由设计示例/星环玑纹/星环玑纹.s2face'));
     await p.waitForFunction(()=>StudioWorkspace.s.doc.suffix==='6B109DF84C'&&StudioWorkspace.s.doc.variants.length===4);
   }
   const click=key=>p.click('#'+key),stage=id=>p.waitForSelector('#phoneTransfer[open][data-stage='+id+']');
   await click(send);await stage('ready');
   console.log('Ready',await p.innerText('#usbModel'));
   mode('replug');await click('usbGo');await stage('failed');
   console.log('Replug refused',await p.innerText('#usbHint'));assert.match(await p.innerText('#usbHint'),/变化/);
   mode('ok');await click('usbGo');await stage('ready');const expected=await p.getAttribute('#usbMeta','title');
   await click('usbGo');await stage('done');
   const hash=crypto.createHash('sha256').update(fs.readFileSync(path.resolve(dst,'packet.bin'))).digest('hex');
   assert.equal(expected,hash);assert.deepEqual(bad,[]);
   console.log('PASS front end + native launcher + mock transport + matching SHA-256',hash);
   const bytes=fs.readFileSync(path.resolve(dst,'packet.bin'));
   if(orbit){
     const bin=fs.readFileSync(path.resolve(__dirname,'../../自由设计示例/星环玑纹/com.heytap.wearable.enginewf.CUSTOM_6B109DF84C.bin'));
     assert(bytes.equals(bin),'USB built a different package from disk export');
     const v=require('./studio-motion.cjs').check(bytes);
     assert.equal(v.period,67);assert.equal(v.colors,4);
     console.log('PASS four-palette sweep sample transferred byte-for-byte');
   }
   const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
   mobile.on('pageerror',e=>bad.push(e.message));
   mobile.on('request',r=>{if(/^https?:/.test(r.url()))bad.push(r.url())});
   await mobile.addInitScript(()=>{window.previews=[];window.Timeplate={ready(){}, previewInvalid(){}, previewReady(id){window.previews.push(id)}}});
   await mobile.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../mobile.html')).href);
   await mobile.evaluate(m=>{TimeplateUI.inbox([m]);TimeplateUI.begin({...m,desktopActive:true,desktopExpiresIn:600000})},{sha256:hash,source:'usb',size:bytes.length,ts:Date.now(),name:title+'.bin'});
   const n=144*1024;
   for(let i=0;i<bytes.length;i+=n)await mobile.evaluate(s=>TimeplateUI.chunk(s),bytes.subarray(i,i+n).toString('base64'));
   await mobile.evaluate(()=>TimeplateUI.end());
   await mobile.waitForSelector('#bridge',{timeout:8500});
   assert.deepEqual(await mobile.evaluate(()=>window.previews),[hash]);
   assert((await mobile.innerText('#title')).includes(title));
   assert.equal(await mobile.locator('#run,#again').count(),0);
   await mobile.tap('[data-mode=dim]');await mobile.tap('[data-mode=lit]');
   const operations=[],checks=[];
   p.on('response',r=>{
     if(/\/api\/(install|status)$/.test(r.url()))operations.push(r.json());
     if(/\/api\/check$/.test(r.url()))checks.push(r.json())
   });
   mode('auth');await click('usbGo');await stage('error');
   assert.match(await p.innerText('#usbStatus'),/1004/);
   assert.equal(await p.isVisible('#usbConsent'),false);assert.equal(operations.length,0);
   assert.equal((await checks[0]).state,'error');
   console.log('PASS 1004 at preflight, no install command or overwrite prompt');
   await click('usbGo');mode('lateauth');await click(send);await stage('ready');
   await click('usbGo');await stage('done');await click('usbGo');await stage('confirm');
   assert(await p.isDisabled('#usbGo'));assert.equal((await checks[1]).state,'checked');
   assert.equal(operations.length,0);
   await click('usbConsent');await click('usbGo');await stage('error');
   assert.match(await p.innerText('#usbStatus'),/1004/);
   const events=await Promise.all(operations);
   assert.deepEqual(events.map(x=>x.state),['starting','error']);
   for(const event of events){
      assert.equal(event.sha256,(await checks[1]).sha256);
      await mobile.evaluate(data=>TimeplateUI.status(data),event)
   }
   assert.match(await mobile.innerText('#detail'),/1004/);
   assert.deepEqual(bad,[]);
   console.log('PASS preview-only phone, desktop confirmation, matching 1004 events on both displays');
   await click('usbGo');mode('ok');await click(send);await stage('ready');
   await click('usbGo');await stage('done');await click('usbGo');await stage('confirm');
   await click('usbConsent');await click('usbGo');await stage('unconfirmed');
   assert.match(await p.innerText('#usbStatus'),/传输成功/);assert.equal(await p.innerText('#usbGo'),'完成');assert.deepEqual(bad,[]);
   console.log('PASS completed transfer shown as success on the desktop without claiming installation');
 }finally{if(browser)await browser.close();rl?.close();helper.kill()}
})().catch(e=>{console.error(e);process.exitCode=1})

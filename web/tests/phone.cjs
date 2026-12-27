'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url'),crypto=require('node:crypto');
const {chromium}=require('playwright');
(async()=>{
 const root=path.resolve(__dirname,'../..'),out=path.join(root,'test-results/phone');
 fs.mkdirSync(out,{recursive:true});
 const file=pathToFileURL(path.resolve(__dirname,'../mobile.html')).href;
 const src=['pine','lake'].map(n=>path.join(root,'android/samples',n+'.bin'));
 const samples=src.map(p=>fs.readFileSync(p)),items=samples.map((b,i)=>({name:path.basename(src[i]),size:b.length,ts:Date.now()-i*70000,source:i?'file':'usb',sha256:crypto.createHash('sha256').update(b).digest('hex')}));
 const b=await chromium.launch({channel:'msedge',headless:true});
 try{
 const p=await b.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
 const errs=[];p.on('pageerror',e=>{errs.push(e.message);console.warn(e.message)});p.on('request',r=>{if(/^https?:/.test(r.url()))errs.push(r.url())});
 const shot=async name=>{await p.waitForTimeout(390);await p.screenshot({path:path.join(out,name+'.png')})};
 p.setDefaultTimeout(5000);
 const log=()=>p.evaluate(()=>window.calls),tap=async s=>{await p.tap(s);await p.waitForTimeout(90)},visible=s=>p.isVisible(s);
 await p.goto(file);await p.setInputFiles('#file',src[1]);await p.waitForSelector('#display');
 assert.equal(await p.locator('#run,#again').count(),0);assert.match(await p.textContent('#title'),/暮色湖光/);
 assert(!await visible('#bridge'));assert.match(await p.textContent('#note'),/电脑端/);
 assert(!await visible('#manage'));
 await p.addInitScript(()=>{window.calls=[];window.Timeplate=Object.fromEntries(['ready','refresh','choose','open','previewReady','previewInvalid','cancel','remove'].map(n=>[n,(...args)=>window.calls.push([n,...args])]))});
 await p.reload();assert.deepEqual(await log(),[['ready']]);assert(!await visible('#manage'));await shot('empty');
 await tap('#load');await tap('#refresh');assert.deepEqual((await log()).slice(-2),[['choose'],['refresh']]);
 const notify=(k,arg)=>p.evaluate(([k,arg])=>window.TimeplateUI[k](arg),[k,arg]);
 await notify('inbox',[...items,{...items[0],name:'<img src=a onerror="fail()">.bin',sha256:'a'.repeat(64)}]);
 assert.equal(await p.locator('#recent img').count(),0);
 await tap('#recent button:first-child');assert.deepEqual((await log()).at(-1),['open',items[0].sha256]);
 const upload=async(i,meta=items[i])=>{
   await notify('begin',meta);
   const chunks=[];for(let j=0;j<samples[i].length;j+=49153)chunks.push(samples[i].subarray(j,j+49153).toString('base64'));
   await p.evaluate(parts=>{parts.forEach(s=>TimeplateUI.chunk(s));TimeplateUI.end()},chunks)
 };
 const ready=['previewReady',items[0].sha256],lastCall=async expected=>assert.deepEqual((await log()).at(-1),expected);
 const fresh=async()=>{await upload(0,{...items[0],desktopActive:true,desktopExpiresIn:600000});await p.waitForSelector('#bridge');await lastCall(ready)};
 const finish=async()=>{
   const count=(await log()).length;
   await tap('#finish');assert(!await visible('#bridge'));assert.equal((await log()).length,count);
   assert.match(await p.innerText('#note'),/仅供预览/)
 };
 const before=(await log()).length;
 for(const meta of [{...items[0],desktopActive:false},{...items[0],desktopActive:true,desktopExpiresIn:0}]){
   await upload(0,meta);await p.waitForSelector('#display');assert(!await visible('#bridge'));assert.equal((await log()).length,before)
 }
 await fresh();await shot('preview');
 await lastCall(ready);assert.match(await p.textContent('#bridge'),/电脑端/);
 const removals=async()=>(await log()).filter(([verb])=>verb==='remove');
 await tap('#manage');assert.equal(await p.locator('#copies img').count(),0);
 assert(await p.isDisabled('#removeSelected'));await tap('#selectAll');assert.equal(await p.locator('#copies :checked').count(),3);
 await tap('#selectAll');assert(await p.isDisabled('#removeSelected'));
 await tap('#copies label:first-child');await tap('#removeSelected');assert.match(await p.innerText('#removeBody'),/当前预览将关闭/);
 await tap('#keep');assert.equal(await p.locator('#copies :checked').count(),1);await tap('#closeManager');assert.deepEqual(await removals(),[]);
 // A refreshed list invalidates an open confirmation, including when the same digest is re-sent.
 await tap('#manage');await tap('#copies label:first-child');await tap('#removeSelected');await notify('inbox',items);
 assert(!await visible('#manager'));assert(!await visible('#confirmRemove'));assert.deepEqual(await removals(),[]);
 await tap('#manage');await tap('#copies label:last-child');await shot('manage');
 await tap('#removeSelected');assert.match(await p.innerText('#removeBody'),/原始 BIN 和手表/);await shot('confirm-remove');
 await tap('#remove');assert(await p.isDisabled('#remove'));await lastCall(['remove',JSON.stringify([items[1].sha256])]);
 await notify('removed',{items:[items[0]],removed:[items[1].sha256],clearPreview:false,message:''});
 assert(await visible('#bridge'));assert(await visible('#cleanNotice'));assert.equal(await p.locator('#recent button').count(),1);
 assert.match(await p.textContent('#title'),/松影/);await notify('inbox',items);
 const auth=(state,message='')=>notify('preflight',{state,message,progress:0,sha256:items[0].sha256});
 await auth('checking');assert.match(await p.textContent('#bridge'),/检查应用授权/);assert(await p.isDisabled('#manage'));
 await auth('checked');assert.match(await p.textContent('#bridge'),/授权通过/);
 await auth('error','1004');assert.match(await p.textContent('#detail'),/1004/);
 await tap('#finish');await lastCall(ready);assert(await visible('#bridge'));
 assert.equal(await p.locator('button').filter({hasText:/安装|重试/}).count(),0);
 await tap('[data-mode="dim"]');await tap('[data-mode="cover"]');assert.match(await p.textContent('#hint'),/静态/);await tap('[data-mode="lit"]');
 await lastCall(ready);assert(!await visible('#active'));
 await tap('#about');assert.match(await p.textContent('#infoBody'),/电脑确认/);await tap('#ok');
 const status=(state,progress,message='',sha256=items[0].sha256)=>notify('status',{state,progress,message,sha256});
 await status('starting',2,'',items[1].sha256);assert(!await visible('#active'));
 await status('transferring',90);assert(!await visible('#active'));
 await tap('#manage');await tap('#selectAll');await tap('#removeSelected');
 await status('starting',2);assert(!await visible('#manager'));assert(!await visible('#confirmRemove'));assert.equal((await removals()).length,1);
 await status('connecting',15);await status('handshake',28);
 await status('transferring',48,'正在通过蓝牙推送表盘');await notify('begin',items[1]);await shot('sending');
 assert(!await visible('#library'));assert(!await visible('#bridge'));
 assert.equal(await p.textContent('#progress'),'48%');assert.equal(await p.getAttribute('.s2ta','data-phase'),'transfer');
 assert.equal(await p.getAttribute('.ta-trace','stroke-dashoffset'),'0.52');
 await tap('#cancel');await lastCall(['cancel']);assert.match(await p.textContent('#cancel'),/停止等待/);
 await status('cancelled',48);await status('transferring',78);assert.match(await p.textContent('#status'),/已停止/);
 await finish();await fresh();
 await status('starting',2);await status('error',0,'1004 · AUTHCODE_EXPECTED · 系统需要时盘的应用授权码');await shot('error');
 assert.match(await p.textContent('#status'),/缺少应用授权/);assert.match(await p.textContent('#detail'),/1004/);
 assert.equal(await p.getAttribute('.s2ta','data-phase'),'paused');
 assert(!await visible('#progress'));assert(!await visible('#again'));await finish();await fresh();
 await status('starting',2);await status('installing',95);assert(!await visible('#cancel'));await shot('checking');
  await status('unconfirmed',95);await shot('sent');
  assert(!await visible('#again'));assert.match(await p.textContent('#status'),/传输成功/);
  assert.equal(await p.getAttribute('#phone','data-state'),'done');assert.equal(await p.getAttribute('.s2ta','data-phase'),'done');
  assert.equal(await p.textContent('#progress'),'100%');assert.equal(await p.locator('#track .pass').count(),3);
  assert.match(await p.textContent('#detail'),/发送到手表/);assert.equal(await p.textContent('#finish'),'完成');
  assert(!/安装/.test(await p.textContent('#status')));await finish();await fresh();
 await p.setViewportSize({width:320,height:640});await tap('[data-mode=cover]');await shot('small-usb');
 await notify('error','模拟预览解码失败');await lastCall(['previewInvalid']);await tap('#ok');
 assert(!await visible('#bridge'));await status('starting',2);assert(!await visible('#active'));
 await notify('begin',items[1]);await notify('chunk','bad');await notify('end');await p.waitForSelector('#info');await lastCall(['previewInvalid']);await tap('#ok');
 await upload(1,{...items[1],sha256:'e'.repeat(64)});await p.waitForSelector('#info');await lastCall(['previewInvalid']);await tap('#ok');
 await notify('begin',items[1]);await notify('error','读取失败');assert(await p.isEnabled('#load'));await tap('#ok');
 const n=(await log()).length;
 await upload(1);await p.waitForSelector('#display');await shot('small');
 await status('starting',2,'',items[1].sha256);assert(!await visible('#active'));assert(!await visible('#bridge'));
 assert.match(await p.textContent('#note'),/仅供预览/);assert.equal((await log()).length,n);
 // Selection is limited to listed copies. A failed cleanup must not clear the preview.
 const many=Array.from({length:62},(_,i)=>({...items[0],sha256:i.toString(16).padStart(64,'0'),name:'很长的标题'.repeat(15)+'.bin'}));
 await notify('inbox',[...items,...many]);await tap('#manage');await tap('#selectAll');await shot('small-manage');
 assert.equal(await p.locator('#copies :checked').count(),60);
 assert(await p.$eval('#manager',e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().bottom<=innerHeight+1));
 await tap('#removeSelected');await tap('#remove');
 await lastCall(['remove',JSON.stringify([...items,...many].slice(0,60).map(m=>m.sha256))]);
 await notify('removed',{removed:[],message:'模拟清理失败'});assert.match(await p.textContent('#infoBody'),/清理失败/);
 await tap('#ok');assert(await visible('#display'));assert.equal(await p.locator('#recent button').count(),60);
 await notify('inbox',items);
 await p.setViewportSize({width:390,height:844});await shot('second');
 await tap('#manage');await tap('#selectAll');await tap('#removeSelected');await tap('#remove');
 await lastCall(['remove',JSON.stringify(items.map(m=>m.sha256))]);
 await notify('removed',{items:[items[0]],removed:[items[1].sha256],clearPreview:true,message:'仍有 1 份未删除'});
 assert.match(await p.textContent('#infoBody'),/未删除/);await tap('#ok');assert(!await visible('#display'));
 assert.equal(await p.locator('#recent button').count(),1);assert.match(await p.textContent('#title'),/导入表盘/);
 await fresh();await tap('#manage');await tap('#selectAll');await tap('#removeSelected');await tap('#remove');
 await lastCall(['remove',JSON.stringify([items[0].sha256])]);
 await notify('removed',{items:[],removed:[items[0].sha256],clearPreview:true,message:''});
 assert(await visible('#empty'));assert(!await visible('#manage'));assert(!await visible('#display'));assert(!await visible('#bridge'));
 await status('starting',2);assert(!await visible('#active'));
 assert.deepEqual(errs,[]);console.log('PASS offline preview, desktop-only send, inbox cleanup (single/batch/cancel/partial/failed), preview expiry, AOD, 1004, live progress, cancellation, unconfirmed, local-only, no network.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

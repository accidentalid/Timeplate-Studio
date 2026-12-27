'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'test-results','library');
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 const p=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
 const errors=[];
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
 p.on('pageerror',err=>errors.push(err.message));
 p.setDefaultTimeout(10000);
 const click=async selector=>{await p.locator(selector).first().click();await idle()};
 const idle=()=>p.waitForFunction(()=>!StudioWorkspace.s.busy);
 const cmd=(name,id)=>click('[data-cmd="'+name+'"]'+(id?'[data-id="'+id+'"]':''));
 const active=()=>p.evaluate(()=>StudioWorkspace.s.doc);
 const shot=name=>p.screenshot({path:path.join(out,name+'.png')});
 const count=()=>p.locator('#st-recents .lib-card').count();
 const lib=async()=>{await click('#st-library');await p.waitForSelector('#st-query')};
 const close=()=>click('#st-modal-close');
 const search=q=>p.fill('#st-query',q);
 const checkLayout=async()=>{
   const errors=await p.evaluate(()=>{
     const rect=e=>e.getBoundingClientRect(),errors=[];
     const dialog=rect(document.querySelector('#st-modal'));
     if(dialog.width>innerWidth||dialog.height>innerHeight)errors.push('outside viewport');
     const main=document.querySelector('.lib-main');
     if(main.scrollWidth>main.clientWidth+1)errors.push('toolbar');
     const grid=document.querySelector('.lib-items');
     if(grid.scrollWidth>grid.clientWidth+1)errors.push('horizontal overflow');
     for(const card of grid.children){
       const a=card.querySelector('.lib-actions'),d=card.querySelector('.lib-data');
       if(rect(d).bottom>rect(card).bottom||grid.classList.contains('lib-grid')&&a&&rect(d).bottom>rect(a).top+1)errors.push('card overlap');
     }
     return errors
   });
   assert.deepEqual(errors,[])
 };
 try{
   await p.goto(pathToFileURL(path.join(root,'web','index.html')).href);
   await lib();assert.equal(await count(),0);await close();
   const cases=await p.evaluate(async()=>{
     const W=StudioWorkspace,F=StudioFiles,rows=[];
     for(const [i,n] of [5,8,10,4,2,1,0,3].entries()){
       const d=W.sample(n);
       d.suffix=['8B16D0A755','7A315B491C','3D15910C8D','E1A940C518','80FF49FEE4','E8B77A52B5','392ACDF5D1','6B109DF84C'][i];
       const folder=['机械腕表','夜光系列','数字表盘','风景系列','机械腕表','数字表盘','机械腕表','机械腕表'][i];
       await F.storeDoc(d,new Map(),null,{details:{folder,favorite:[0,4,7].includes(i)}});
       if(n===3)await W.activate(d,new Map(),false);
       rows.push({id:d.uid,suffix:d.suffix,name:d.name})
     }
     return rows
   });
   const current=cases.at(-1),first=cases[0],third=cases[2];
   await p.keyboard.press('Control+l');await p.waitForSelector('#st-query');
   assert.equal(await count(),8);await checkLayout();await shot('grid');
   for(const [width,height] of [[1280,720],[1040,610],[960,600],[800,610],[1440,900]]){
     await p.setViewportSize({width,height});await checkLayout();
     await cmd('lib-view','list');await checkLayout();if(width===1440)await shot('list');
     await cmd('lib-view','grid')
   }
   await cmd('lib-filter','favorites');assert.equal(await count(),3);
   await cmd('lib-star',first.id);assert.equal(await count(),2);
   await cmd('lib-filter','all');await cmd('lib-details',first.id);
   await p.fill('#st-lib-folder','送审原稿');await p.fill('#st-lib-name','深海第一版');await p.fill('#st-lib-note','客户A <灯塔> "测试"');
   await cmd('lib-apply');await cmd('lib-folder','送审原稿');assert.equal(await count(),1);
   await search('深海 灯塔');assert.equal(await count(),1);await search('无匹配');assert.equal(await count(),0);
   await cmd('lib-clear');await cmd('lib-filter','all');await p.selectOption('#st-lib-order','alpha');
   await search('custom_'+first.suffix.toLowerCase());assert.equal(await count(),1);
   await p.locator('#st-query').press('Enter');await p.waitForFunction(uid=>StudioWorkspace.s.doc.uid===uid,first.id);
   assert.equal((await active()).name,'深海第一版');
   await lib();await cmd('lib-multi');await cmd('lib-pick',first.id);assert(await p.isDisabled('[data-cmd=lib-hide]'));
   await cmd('lib-pick',first.id);await cmd('lib-pick',current.id);await cmd('lib-pick',third.id);await cmd('lib-group');
   await p.fill('#st-lib-folder','双显联调');await cmd('lib-move');
   await cmd('lib-folder','双显联调');assert.equal(await count(),2);
   await cmd('lib-multi');await cmd('lib-all');await cmd('lib-favorites');
   await cmd('lib-multi');await cmd('lib-all');await cmd('lib-hide');await cmd('lib-back');
   await cmd('lib-hide');await cmd('hide-ok');await cmd('archived');assert.equal(await count(),2);
   await cmd('lib-multi');await cmd('lib-all');await cmd('lib-restore');assert.equal(await count(),8);
   await cmd('recent',current.id);await p.waitForFunction(uid=>StudioWorkspace.s.doc.uid===uid,current.id);
   await p.keyboard.press('Control+Shift+s');await p.waitForSelector('#st-version-name');
   await p.fill('#st-version-name','孔雀绿 · 初稿');await cmd('lib-snapshot');await p.waitForSelector('#st-version-detail');
   await p.fill('#st-version-name','孔雀绿 · 初稿');await cmd('lib-snapshot');assert.match(await p.innerText('.st-fail'),/同名/);
   await close();
   await cmd('variant','2');await click('#st-history');await p.fill('#st-version-name','绯红 · 确认稿');
   await p.locator('#st-version-name').press('Enter');await p.waitForFunction(()=>document.querySelectorAll('.lib-version').length===2);
   await p.locator('.lib-version').last().click();await shot('history');
   const [dl]=await Promise.all([p.waitForEvent('download'),cmd('lib-export-version')]);
   const backup=fs.readFileSync(await dl.path());assert(dl.suggestedFilename().includes('孔雀绿'));
   assert.equal(await p.evaluate(data=>StudioFiles.parse(new Uint8Array(data)).design.current,Array.from(backup)),0);
   await cmd('lib-recover');await cmd('lib-timeline');assert.equal((await active()).current,2);
   await cmd('lib-recover');await cmd('lib-recover-ok');
   const original=await active();assert.deepEqual([original.current,original.uid,original.suffix],[0,current.id,current.suffix]);
   await click('#st-history');assert.equal(await p.locator('.lib-version').count(),3);
   await cmd('lib-fork-version');
   const copy=await active();assert.equal(copy.current,2);assert.notEqual(copy.uid,current.id);assert.notEqual(copy.suffix,current.suffix);
   await lib();await cmd('lib-history',current.id);await cmd('lib-forget');await cmd('lib-forget-ok');
   assert.equal(await p.locator('.lib-version').count(),2);
   await close();await p.setInputFiles('#st-file',{name:'duplicate.s2face',mimeType:'application/octet-stream',buffer:backup});
   await p.waitForFunction(key=>StudioWorkspace.s.doc.suffix===key,current.suffix);await lib();await cmd('lib-filter','conflicts');
   assert.equal(await count(),2);await checkLayout();
   await close();await p.reload();await lib();await cmd('lib-folder','双显联调');assert.equal(await count(),2);
   await cmd('lib-filter','all');await cmd('lib-history',current.id);assert.equal(await p.locator('.lib-version').count(),2);await close();
   console.log('PASS layout, search, active protection, batch actions, archive, rename, ID conflicts, named checkpoints, export, recovery, copy and reload');

   const stats=await p.evaluate(async()=>{
     const F=StudioFiles,M=StudioModel,H=StudioHistory,d=M.make('digital','长时间编辑'),assets=new Map();
     const ts=Date.now,base=ts();let time=base;
     Date.now=()=>time;
     try{
       await F.storeDoc(d,assets);const initial=await H.save(d.uid,'必须保留');
       for(let k=1;k<=9;k++){
         time+=16*60*1000;d.name='长时间编辑 '+k;await F.storeDoc(d,assets);
       }
       const versions=await H.list(d.uid);
       const names=versions.filter(o=>o.kind==='auto').map(o=>o.name);
       const origin=F.parse(await H.read(d.uid,initial.key)).design;
       const bad=async task=>{try{await task();return false}catch(_){return true}};
       const current=await F.raw(d.uid);
       const missing=await bad(()=>H.recover(d.uid,M.uuid()));
       const mismatch=await bad(()=>F.storeDoc({...d,suffix:'1122334455'},assets));
       const changed=Packager.crc(current)!==Packager.crc(await F.raw(d.uid));
       await F.hide(d.uid);const hidden=await bad(()=>F.storeDoc(d,assets));await F.hide(d.uid,true);
       const recovered=await H.list(d.uid);
       const db=await new Promise((res,rej)=>{
         const req=indexedDB.open('TimeplateStudioHistory',1);
         req.onsuccess=()=>res(req.result);req.onerror=()=>rej(req.error)
       });
       const key=versions[0].key;
       await new Promise((res,rej)=>{
         const t=db.transaction(['payloads'],'readwrite');
         t.objectStore('payloads').put(new Uint8Array([1,2,3]),d.uid+'.'+key);
         t.oncomplete=res;t.onerror=rej
       });
       db.close();
       const corrupt=await bad(()=>H.recover(d.uid,key));
       const unchanged=Packager.crc(current)===Packager.crc(await F.raw(d.uid));
       return [names,origin.name,missing,mismatch,changed,hidden,recovered.length,corrupt,unchanged]
     }finally{Date.now=ts}
   });
   assert.deepEqual(stats,[['长时间编辑 8','长时间编辑 7','长时间编辑 6','长时间编辑 5','长时间编辑 4','长时间编辑 3'],'长时间编辑',true,true,false,true,7,true,true]);
   console.log('PASS time-based rolling retention, manual preservation, archive guard and failed recovery is non-destructive');
   await p.evaluate(async()=>{
     const F=StudioFiles,M=StudioModel;
     for(let i=0;i<52;i++)await F.storeDoc(M.make('blank','跨页 '+i),new Map());
   });
   await lib();await search('跨页');assert.equal(await count(),48);
   await cmd('lib-multi');await cmd('lib-all');await cmd('lib-next');assert.equal(await count(),4);
   assert.equal(await p.locator('.lib-card.picked').count(),4);
   await cmd('lib-group');await p.fill('#st-lib-folder','批量专用');await cmd('lib-move');await cmd('lib-folder','批量专用');
   assert.equal(await p.innerText('#st-lib-count'),'52 项');await checkLayout();
   await cmd('lib-multi');await cmd('lib-all');await search('跨页 50');
   assert.equal(await p.locator('.lib-card.picked').count(),0);
   assert(await p.isDisabled('[data-cmd=lib-hide]'));
   console.log('PASS 52 projects across pages and selection reset on filtering');
   assert.deepEqual(errors,[])
 }catch(e){
   await shot('failure');console.error(errors,await p.locator('#st-modal-body .st-fail').allTextContents());throw e
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

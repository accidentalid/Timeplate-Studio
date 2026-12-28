'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright'),mock=require('./studio-motion.cjs');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'test-results/studio/cycles');
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
   const p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
   p.on('pageerror',e=>{console.error(e);errors.push(e.message)});
   p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
   p.setDefaultTimeout(10000);
   const cmd=(name,id)=>p.locator('[data-cmd="'+name+'"]'+(id===undefined?'':'[data-id="'+id+'"]')).first().click();
   const shot=name=>p.screenshot({path:path.join(out,name+'.png')});
   const tab=name=>p.click('[data-st-tab="'+name+'"]');
   const insert=async name=>{await tab('add');await cmd('insert',name)};
   const current=()=>p.evaluate(()=>StudioWorkspace.selected()[0]);
   const doc=()=>p.evaluate(()=>StudioWorkspace.s.doc);
   const choose=(key,v)=>p.selectOption('#st-props [data-k="'+key+'"]',v);
   const crc=()=>p.evaluate(()=>Packager.crc(Packager.png(StudioWorkspace.$('face'))));
   await p.goto(pathToFileURL(path.join(root,'web/index.html')).href);
   await p.evaluate(()=>window.TimeplateFontsReady);
   await tab('templates');
   await p.getByRole('button',{name:'日月同辉'}).click();
   await p.waitForFunction(()=>StudioWorkspace.s.doc.name==='日月同辉');
   await p.locator('#st-shelf .st-pick').filter({hasText:'月相'}).click();
   const initial=await crc();
   await p.fill('#st-cycle-scrub','24');
   assert.match(await p.innerText('#st-cycle-readout'),/第 25 \/ 30/);
   await cmd('cycle-preview',0);assert.notEqual(await crc(),initial);
   await cmd('cycle-preview',15);await shot('moon');
   assert.match(await p.innerText('#st-cycle-readout'),/第 16 \/ 30/);
   await p.locator('#st-shelf .st-pick').filter({hasText:'日照'}).click();
   await cmd('cycle-preview',6);await shot('sun');
   assert.match(await p.inputValue('#st-clock'),/^06:00/);
   await cmd('photo-bg');
   const bg=(await doc()).layers[0];assert.equal(bg.preset,'sun');assert.equal(bg.w,468);assert.equal(bg.clip,'none');
   await p.click('#st-undo');
   await p.locator('#st-shelf .st-pick').filter({hasText:'时针'}).click();
   await cmd('hand-style','twist');
   assert.equal((await current()).style,'twist');
   await shot('hands');await p.click('#st-undo');
   const builtin=await p.evaluate(async()=>{
     const W=StudioWorkspace,M=StudioModel,F=StudioFiles,doc=W.s.doc;
     const img=F.encode(doc,W.s.assets),back=await F.decode(img);
     if(back.design.layers.filter(a=>a.type==='cycle').length!==2)throw Error('Missing windows');
     const a=back.design.layers.find(a=>a.preset==='moon');
     const full={...a,w:468,h:468,x:234,y:234,rotation:25};
     const pic=StudioDraw.picture(full,25,0,false,W.s.assets);
     if(pic.canvas.width!==468||pic.canvas.height!==468)throw Error('Unbounded frame');
     return Packager.to64(img)
   });
   fs.writeFileSync(path.join(out,'日月同辉.s2face'),Buffer.from(builtin,'base64'));
   await p.evaluate(()=>StudioWorkspace.activate(StudioModel.make('digital','换图测试')));
   const files=await p.evaluate(()=>Array.from({length:12},(_,i)=>{
     const color=['#90261f','#237f44','#3674ac','#f4bd45'][i]||'hsl('+i*30+' 80% 55%)';
     const c=Faces.canvas(160,120),g=c.getContext('2d');g.fillStyle=color;
     if(i===3){g.beginPath();g.arc(80,60,40,0,2*Math.PI);g.fill()}else g.fillRect(0,0,160,120);
     return Packager.to64(Packager.png(c))
   }));
   const file=i=>({name:'天空'+(i<2?i+1:i+8)+'.png',mimeType:'image/png',buffer:Buffer.from(files[i],'base64')});
   const upload=async(action,indices)=>{
     const before=(await doc()).assets.length;
     const [picker]=await Promise.all([p.waitForEvent('filechooser'),action()]);
     await picker.setFiles(indices.map(file));
     await p.waitForFunction(num=>StudioWorkspace.s.doc.assets.length===num,before+indices.length)
   };
   await upload(()=>cmd('cycle-bg'),[2,0,1]);
   const original=await current();
   assert.equal(await p.locator('[data-k=period] option[value=week]').count(),0);
   assert.equal(original.type,'cycle');assert.equal(original.w,468);
   assert.deepEqual((await doc()).assets.map(o=>o.name),['天空1.png','天空2.png','天空10.png']);
   assert.deepEqual(original.frames,(await doc()).assets.map(o=>o.id));
   const setTime=async value=>{
     await p.fill('[data-start="1"]',value);
     await p.locator('[data-start="1"]').dispatchEvent('change')
   };
   await setTime('06:15');assert.deepEqual((await current()).times,[0,375,960]);
   await setTime('20:00');assert.deepEqual((await current()).times,[0,375,960]);
   await cmd('cycle-preview',1);assert.equal(await p.inputValue('#st-clock'),'06:15:00');
   await shot('custom');
   await p.setViewportSize({width:820,height:560});await shot('compact');
   assert(await p.locator('#st-props').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   await p.setViewportSize({width:1440,height:900});
   await cmd('cycle-up',1);assert.equal((await current()).frames[0],original.frames[1]);
   await cmd('cycle-down',0);assert.deepEqual((await current()).frames,original.frames);
   await cmd('duplicate');await cmd('cycle-remove',1);
   assert.equal((await current()).frames.length,2);assert.deepEqual((await doc()).layers[0].frames,original.frames);
   await upload(()=>cmd('cycle-append'),[2]);
   await cmd('cycle-equal');assert.deepEqual((await current()).times,[]);
   for(const period of ['moon','month','year','day']){
     await choose('period',period);await cmd('cycle-preview',2);
     assert.match(await p.innerText('#st-cycle-readout'),/第 3 \/ 3/)
   }
   await cmd('delete');
   await upload(()=>insert('sticker'),[3]);
   const sticker=await current();assert.equal(sticker.w,96);assert.equal(sticker.h,72);
   assert.equal(sticker.strokeWidth,0);assert.equal(sticker.clip,'none');
   assert.deepEqual(await p.evaluate(()=>{
     const W=StudioWorkspace,a=W.selected()[0];
     return [0,45].map(x=>StudioDraw.hit(a,W.s.when,a.x+x,a.y,W.s.assets))
   }),[true,false]);
   await insert('moon');await p.check('#st-props [data-k=aod]');
   await insert('sun');await cmd('cycle-preview',18);
   await upload(()=>cmd('cycle-replace'),[0,1]);
   assert.equal((await current()).preset,'custom');assert.equal((await current()).period,'day');
   await p.click('#st-undo');assert.equal((await current()).preset,'sun');
   await tab('assets');await cmd('remove-asset',original.frames[0]);assert.equal((await doc()).assets.length,5);
   const report=await p.evaluate(async()=>{
     const W=StudioWorkspace,{s,M,F,D}=W,P=StudioPack,assets=s.assets;
     const d=M.clean(s.doc);d.layers[0].aod=true;
     const copy=await F.decode(F.encode(d,assets));
     if(JSON.stringify(d)!==JSON.stringify(copy.design))throw Error('Cycle round trip');
     for(const patch of [{frames:[]},{frames:[M.uuid(),M.uuid()]},{times:[0,1,1]},{times:[1,2,3]},{times:[0,1,1440]},{period:'year'},{preset:'sun'}]){
       const x=W.clone(d);Object.assign(x.layers[0],patch);
       let rejected=false;try{M.clean(x)}catch(_){rejected=true}
       if(!rejected)throw Error('Bad schedule accepted')
     }
     const pkg=await P.build(copy.design,copy.assets),view=BinView.prepare(pkg.bytes,pkg.file);
     if(view.info.issues.length||!view.exact)throw Error('Bad atlas');
     let worst=0;
     for(const atlas of view.atlases){
       const scene=PreviewScene.read(view.blocks,atlas);
       if(P.estimate(d,atlas.dim).frames!==atlas.pngs.length)throw Error('Bad frame count');
       for(const t of [new Date(2028,1,29,6,14),new Date(2028,1,29,6,15),new Date(2027,11,31,23,59),new Date(2028,0,1)]){
         const cv=Faces.canvas(),expected=D.render(d,assets,Faces.canvas(),t,M.sim(),atlas.dim);
         await scene.draw(cv,t,M.sim(),i=>atlas.pngs[i]);
         const data=c=>c.getContext('2d').getImageData(0,0,468,468).data;
         const a=data(cv),b=data(expected);let sum=0;
         for(let k=0;k<a.length;k++)sum+=Math.abs(a[k]-b[k]);
         worst=Math.max(worst,sum/a.length);
       }
       scene.dispose()
     }
     return {bytes:Packager.to64(pkg.bytes),worst}
   });
   assert(report.worst<.15,'Compiled images must match preview '+report.worst);
   const bytes=Buffer.from(report.bytes,'base64');
   for(const dim of [false,true]){
     const view=mock.view(bytes,dim),clock=mock.open(view);
     const part=view.scene.items.find(a=>a.cycle?.times.length),frames=part.cycle.frames;
     assert.equal(frames.length,3);
     for(const [h,m,i] of [[6,14,0],[6,15,1],[16,0,2],[0,0,0]]){
       Object.assign(clock.watch,{hour:h,min:m});clock.event('minTimeout');
       assert(clock.active().some(o=>o.id===frames[i]))
     }
   }
   console.log('PASS sky previews, custom schedule, ordering, stickers, project, BIN and watch playback',report.worst);
   await p.evaluate(()=>StudioWorkspace.activate(StudioModel.make('analog','独立选图')));
   await upload(()=>insert('image'),[0]);await cmd('photo-bg');
   const toggle='#st-props [data-k=byVariant]';
   await p.check(toggle);await p.check('#st-props [data-k=aod]');
   await tab('colors');
   for(const [i,preset] of [[1,2],[2,-1]]){
     const prev=(await current()).asset;
     await cmd('new-variant');await cmd('add-variant',preset);
     assert.equal((await current()).asset,prev);
     await upload(()=>cmd('replace'),[i])
   }
   const ids=(await doc()).assets.map(q=>q.id);
   await cmd('duplicate');await p.uncheck(toggle);await cmd('variant',0);
   assert.equal((await current()).asset,ids[2]);assert.equal((await doc()).layers[0].asset,ids[0]);
   await p.click('#st-undo');await p.click('#st-undo');await cmd('variant',0);
   assert.equal((await current()).asset,ids[0]);await cmd('delete');
   await tab('assets');await cmd('remove-asset',ids[1]);assert.equal((await doc()).assets.length,3);
   await tab('layers');await p.locator('#st-shelf .st-pick').filter({hasText:'时针'}).click();
   const hand=await current();await p.check(toggle);
   for(const i of [1,2,0]){
     await cmd('variant',i);assert.equal((await current()).asset,'');
     await choose('asset',ids[i]);assert.equal((await current()).w,hand.w)
   }
   const font=fs.readFileSync(path.join(root,'node_modules/@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2'));
   const colors=await p.evaluate(async font64=>{
     const {s,M,F,clone}=StudioWorkspace,B=StudioPalette;
     const version=bytes=>{
       const size=new DataView(bytes.buffer,bytes.byteOffset).getUint32(18,true);
       return JSON.parse(new TextDecoder().decode(bytes.subarray(41,41+size))).v
     };
     const fixture=(v,design,files)=>Packager.zip([['design.json',new TextEncoder().encode(JSON.stringify({v,design}))],...files]);
     if(version(await StudioWorkspace.persist())!==4)throw Error('Alternate artwork needs a version guard');
     const {design:d,assets}=await F.load(s.doc.uid);
     const early=await F.decode(fixture(3,d,d.assets.map(o=>['asset_'+o.id+'.png',assets.get(o.id).png])));
     if(JSON.stringify(early.design)!==JSON.stringify(d))throw Error('Lost existing v3 artwork');
     for(const patch of [null,{compactHand:true},{material:'gold'},{style:'facet'},{type:'cycle'}]){
       const doc=M.make('analog');
       if(patch?.type==='cycle')doc.layers.push(M.layer('cycle'));
       else if(patch)Object.assign(doc.layers.find(o=>o.type==='hand'),patch);
       if(version(F.encode(doc,new Map()))!==(patch?4:3))throw Error('Wrong project version')
     }
     const f=M.uuid(),fontDoc=M.make('digital'),fontBytes=Uint8Array.from(atob(font64),c=>c.charCodeAt(0));
     fontDoc.fonts.push({id:f,name:'Fixture',ext:'woff2'});
     const withFont=v=>fixture(v,fontDoc,[['font_'+f+'.woff2',fontBytes]]);
     for(const v of [2,3,4,5]){
       let accepted=false;try{accepted=F.parse(withFont(v)).fonts.has(f)}catch(_){}
       if(accepted!==(v===3||v===4))throw Error('Invalid font version boundary')
     }
     for(const [i,a] of d.assets.entries()){
       const layers=B.resolve(d,i).layers;
       if(layers[0].asset!==a.id||layers.find(o=>o.hand==='hour').asset!==a.id)throw Error('Lost image choice')
     }
     const id=d.layers[0].id;
     for(const field of ['asset','byVariant','inactive','count']){
       const q=clone(d);
       if(field==='inactive')q.variants[1].paint.layers[id].asset=M.uuid();
       else if(field==='count')while(q.assets.length<97)q.assets.push({id:M.uuid(),name:'x.png'});
       else q.layers[0][field]=field==='asset'?M.uuid():1;
       let rejected=false;try{M.clean(q)}catch(_){rejected=true}
       if(!rejected)throw Error('Invalid image option accepted: '+field)
     }
     const old=clone(d);
     for(const o of old.layers)delete o.byVariant;
     for(const v of old.variants)if(v.paint)for(const q of Object.values(v.paint.layers))delete q.asset;
     if(B.resolve(M.clean(old),1).layers[0].asset!==old.layers[0].asset)throw Error('Shared image lost');
     const full=clone(d),media=new Map(assets);
     while(full.assets.length<96){
       const key=M.uuid();full.assets.push({id:key,name:'x.png'});media.set(key,assets.get(d.assets[0].id))
     }
     if((await F.decode(F.encode(full,media))).assets.size!==96)throw Error('Asset limit');
     const large={png:Packager.png(Faces.canvas())};
     for(const key of media.keys())media.set(key,large);
     let blocked=false;try{F.encode(full,media)}catch(e){blocked=e.message.includes('2000 万像素')}
     if(!blocked)throw Error('Pixel limit');
     return Packager.to64((await StudioPack.build(d,assets)).bytes)
   },font.toString('base64'));
   for(const dim of [false,true]){
     const view=mock.view(Buffer.from(colors,'base64'),dim),clock=mock.open(view);
     const looks=[view.scene.items,...view.scene.alternates];
     assert.equal(looks.length,3);
     for(const key of ['background','hour']){
       const sprites=looks.map(items=>items.find(o=>o.key===key).ids);
       assert.equal(new Set(sprites.map(a=>a[0])).size,3);
       for(const i of [1,2,0]){
         clock.choose(i);clock.event('winRepaint');
         assert(clock.active().some(o=>sprites[i].includes(o.id)))
       }
     }
   }
   console.log('PASS variant image and hand selection, project limits, ownership, copies and bundled watch choices');
   await p.evaluate(()=>StudioWorkspace.activate(StudioModel.make('digital','星期与月份')));
   await upload(()=>insert('cycle'),[0,1,2,3,4,5,6]);
   await choose('period','week');
   assert(await p.isDisabled('[data-cmd=cycle-append]'));
   assert.equal(await p.locator('[data-cmd=cycle-remove]:disabled').count(),7);
   await p.evaluate(()=>{StudioWorkspace.s.when=new Date(2024,0,1,11,15)});
   for(const day of [0,6,1]){
     await cmd('cycle-preview',day);
     assert.equal(await p.evaluate(()=>StudioWorkspace.s.when.getDay()),day);
     assert.match(await p.innerText('#st-cycle-readout'),day===0?/2023-12-31/:/2024-01-/);
   }
   await cmd('duplicate');await cmd('cycle-down',0);
   const twins=(await doc()).layers.filter(a=>a.period==='week');
   assert.equal(twins[0].frames[0],twins[1].frames[1]);await cmd('delete');
   await upload(()=>insert('cycle'),Array.from({length:12},(_,i)=>i));
   await choose('period','year');
   const dates=await p.evaluate(async()=>{
     const {s,M,F,D}=StudioWorkspace,design=M.clean(s.doc);
     const [week,year]=design.layers.filter(a=>a.type==='cycle');
     Object.assign(week,{x:128,y:149,w:88,h:66,aod:true});
     Object.assign(year,{x:340,y:149,w:88,h:66,aod:true});
     for(const n of [6,8]){
       if(StudioCycles.valid('week',n,[]))throw Error('Incorrect week length accepted')
     }
     if(StudioCycles.valid('week',7,[0]))throw Error('Unexpected week schedule');
     const {design:d,assets}=await F.decode(F.encode(design,s.assets));
     const pkg=await StudioPack.build(d,assets);
     const samples=Array.from({length:12},(_,i)=>[2027,i,1+i]);
     const expected=[];
     for(const dim of [false,true])for(const t of samples){
       const cv=D.render(d,assets,Faces.canvas(),new Date(...t),M.sim(),dim);
       expected.push([week,year].map(a=>Array.from(cv.getContext('2d').getImageData(a.x,a.y,1,1).data)))
     }
     return {bytes:Packager.to64(pkg.bytes),samples,expected}
   });
   for(const dim of [false,true]){
     const view=mock.view(Buffer.from(dates.bytes,'base64'),dim),clock=mock.open(view);
     const get=k=>view.scene.items.find(a=>a.type==='select'&&a.key===k).ids;
     const week=get('weekday'),year=get('month');
     assert.equal(week.length,7);assert.equal(year.length,12);
     for(let i=0;i<12;i++){
       Object.assign(clock.watch,{week:i%8,month:i+1});clock.event('minTimeout');
       const active=clock.active().map(o=>o.id);
       assert(active.includes(week[(i%8)%7])&&active.includes(year[i]))
     }
   }
   // Phone previews read inert scene data, never the watch program.
   await p.goto(pathToFileURL(path.join(root,'web/mobile.html')).href);
   const timeline=[[2028,2,29,6,14],[2028,2,29,6,15],[2027,12,31,23,59],[2028,1,1,0,0]];
   const played=await p.evaluate(async({data,timeline})=>{
     const doc=BinView.prepare(Uint8Array.from(atob(data),k=>k.charCodeAt(0))),pictures=[];
     for(const a of doc.atlases){
       const reader=PreviewScene.read(doc.blocks,a);
       for(const [y,m,d,h,i] of timeline){
         const ids=[];
         await reader.draw(Faces.canvas(),new Date(y,m-1,d,h,i),{},k=>{ids.push(k);return a.pngs[k]});
         pictures.push(ids)
       }
       reader.dispose()
     }
     return pictures
   },{data:report.bytes,timeline});
   for(const dim of [false,true]){
     const view=mock.view(bytes,dim),clock=mock.open(view);
     for(const [year,month,day,hour,min] of timeline){
       Object.assign(clock.watch,{year,month,day,hour,min});clock.event('minTimeout');
       const ids=played.shift();
       view.scene.items.forEach((item,i)=>{
         if(item.cycle)assert(ids.includes(clock.app.parts[i][0].id),'Wrong mobile frame for '+item.cycle.period)
       })
     }
   }
   console.log('PASS phone sky and scheduled frames agree with watch on both screens');
   const actual=await p.evaluate(async({bytes,samples})=>{
     const doc=BinView.prepare(Uint8Array.from(atob(bytes),k=>k.charCodeAt(0))),pixels=[];
     for(const a of doc.atlases){
       const reader=PreviewScene.read(doc.blocks,a),canvas=Faces.canvas();
       for(const t of samples){
         await reader.draw(canvas,new Date(...t),{},k=>a.pngs[k]);
         pixels.push([128,340].map(x=>Array.from(canvas.getContext('2d').getImageData(x,149,1,1).data)))
       }
       reader.dispose()
     }
     return pixels
   },dates);
   assert.deepEqual(actual,dates.expected);
   assert.deepEqual(errors,[]);
   console.log('PASS weekly and monthly calendars on mobile, watch and AOD');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

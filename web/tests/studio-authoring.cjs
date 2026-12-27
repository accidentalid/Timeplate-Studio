'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright'),motion=require('./studio-motion.cjs');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'test-results/studio');
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 const p=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true}),failures=[];
 p.on('pageerror',e=>failures.push(e.message));
 p.on('request',r=>{if(/^https?:/.test(r.url()))failures.push(r.url())});
 p.setDefaultTimeout(11000);
 const click=q=>p.locator(q).first().click();
 const tab=t=>click('[data-st-tab="'+t+'"]');
 const cmd=(k,id)=>click('[data-cmd="'+k+'"]'+(id===undefined?'':'[data-id="'+id+'"]'));
 const selected=()=>p.evaluate(()=>StudioWorkspace.selected());
 const doc=()=>p.evaluate(()=>StudioWorkspace.s.doc);
 const crc=()=>p.evaluate(()=>Packager.crc(Packager.png(document.querySelector('#st-face'))));
 const field=k=>'#st-props [data-k="'+k+'"]';
 const choose=(k,value)=>p.selectOption(field(k),String(value));
 const set=async(k,v)=>{
   const input=p.locator(field(k)).last();await input.fill(String(v));await input.press('Enter')
 };
 const shot=name=>p.screenshot({path:path.join(out,'author-'+name+'.png')});
 const source=p.locator('#st-shelf [data-row] .st-pick'),list=()=>source.allTextContents();
 const row=async(name)=>source.nth((await list()).indexOf(name));
 const point=async(name,n=.5)=>{
   const locator=await row(name);await locator.scrollIntoViewIfNeeded();const b=await locator.boundingBox();
   return [b.x+29,b.y+n*b.height]
 };
 const drag=async(from,to,cancel=false)=>{
   const a=await point(from),b=await point(to,.83);await p.mouse.move(...a);await p.mouse.down();
   await p.mouse.move(...b,{steps:9});await p.waitForSelector('.st-sort-ghost');
   assert.equal(await p.locator('.st-drop-before,.st-drop-after').count(),1);
   if(cancel)await p.keyboard.press('Escape');
   await p.mouse.up();assert.equal(await p.locator('.st-sort-ghost').count(),0);
 };
 const insert=async id=>{await tab('add');await cmd('insert',id)};
 const toFile=async fn=>{
   const [download]=await Promise.all([p.waitForEvent('download',{timeout:45000}),fn()]);
   const bytes=fs.readFileSync(await download.path());
   await download.delete();return bytes
 };
 try{
   await p.goto(pathToFileURL(path.join(root,'web/index.html')).href);
   const before=await list();
   await drag('表轴','时针',true);assert.deepEqual(await list(),before);
   await (await row('秒针')).dragTo(await row('表轴'));
   assert.deepEqual((await list()).slice(0,2),['秒针','表轴']);
   await p.keyboard.press('Control+z');
   await drag('表轴','时针');assert.equal((await list())[3],'表轴');
   await p.keyboard.press('Control+z');assert.deepEqual(await list(),before);
   await p.keyboard.press('Control+y');assert.equal((await list())[3],'表轴');await p.keyboard.press('Control+z');
   await drag('电量读数','仪表底座');assert.equal((await list()).indexOf('电量读数'),7);
   await p.keyboard.press('Control+z');await drag('电量仪表','气温窗口');
   assert.deepEqual((await list()).slice(4,10),['步数窗口','气温窗口','电量仪表','电量读数','电量指针','仪表底座']);
   await p.keyboard.press('Control+z');
   await (await row('表轴')).click();await (await row('秒针')).click({modifiers:['Shift']});
   await drag('表轴','时针');assert.deepEqual((await list()).slice(0,4),['分针','时针','表轴','秒针']);
   await set('groupOpacity',65);assert((await selected()).every(a=>a.opacity===65));
   await p.keyboard.press('Control+z');await p.keyboard.press('Control+z');
   await click('.st-layer [data-cmd=lock]');await (await row('表轴')).dragTo(await row('时针'));
   assert.deepEqual(await list(),before);await click('.st-layer [data-cmd=lock]');
   await p.setViewportSize({width:1000,height:600});
   const viewport=await p.locator('.st-layerlist').boundingBox();
   await p.mouse.move(...await point('表轴'));await p.mouse.down();await p.mouse.move(viewport.x+48,viewport.y+viewport.height-7,{steps:15});
   await p.waitForFunction(()=>document.querySelector('.st-layerlist').scrollTop>=40);
   await p.mouse.move(viewport.x+viewport.width+90,viewport.y+108);await p.mouse.up();
   assert.deepEqual(await list(),before);await p.setViewportSize({width:1440,height:900});
   for(const sim of [false,true]){
     if(sim)await click('#st-simulate');
     const pick=await selected(),clean=await doc();
     const b=await p.locator('#st-board').boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
     await p.mouse.move(x,y);await p.mouse.down({button:'right'});
     await p.mouse.move(x+84,y-50,{steps:10});
     assert.equal(await p.locator('#st-stage').evaluate(el=>getComputedStyle(el).cursor),'grabbing');
     await p.mouse.up({button:'right'});
     const after=await p.locator('#st-board').boundingBox();
     assert(Math.abs(after.x-b.x-84)<1&&Math.abs(after.y-b.y+50)<1);
     assert.deepEqual(await doc(),clean);assert.deepEqual(await selected(),pick);
     await p.mouse.down({button:'right'});await p.mouse.move(x,y);await p.keyboard.press('Escape');await p.mouse.up({button:'right'});
     assert.deepEqual(await p.locator('#st-board').boundingBox(),after);await click('#st-fit');
     assert.deepEqual(await p.locator('#st-board').boundingBox(),b)
   }
   await click('#st-design');
   console.log('PASS pointer reorder, nested group, multiselect, lock, edge scrolling, cancel and non-destructive right-pan');

   await tab('assets');assert.equal(await p.locator('[data-texture-thumb]').count(),19);
   await cmd('texture','rose');await set('density',108);await set('tilt',17);await set('intensity',60);
   const seen=await p.evaluate(()=>{
     const d=StudioWorkspace.s.doc,D=StudioDraw;
     return Object.keys(StudioSurfaces.names).map(texture=>{
       const sample={...d,texture};
       const a=Packager.crc(Packager.png(D.background(sample)));
       return a
     })
   });
   assert.equal(new Set(seen).size,19);await shot('surfaces');
   await tab('colors');await cmd('new-variant');await shot('choose');await cmd('add-variant',2);
   assert.equal((await doc()).variants.length,2);
   await cmd('edit-variant');await p.fill('#st-variant-name','红茶');await cmd('save-variant');
   const wine=await crc();await cmd('variant',0);const green=await crc();assert.notEqual(wine,green);
   await cmd('variant',1);assert.equal(await crc(),wine);
   await p.locator('[data-paint]').first().evaluate(el=>{
     el.value='#901e22';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))
   });
   assert.equal((await doc()).surface,'#901e22');
   await cmd('variant',0);assert.notEqual((await doc()).surface,'#901e22');await cmd('variant',1);
   await tab('layers');await (await row('秒针')).click();await choose('motion','sweep');
   await tab('colors');await cmd('new-variant');await cmd('add-variant',-1);
   assert.equal((await doc()).variants.length,3);
   await set('color','25DDBB');await set('tail',38);
   await cmd('variant',0);assert.equal((await selected())[0].tail,38);assert.notEqual((await selected())[0].color.toLowerCase(),'#25ddbb');
   await cmd('variant',2);assert.equal((await selected())[0].color.toLowerCase(),'#25ddbb');
   await cmd('remove-variant');await cmd('delete-variant');assert.equal((await doc()).variants.length,2);
   await p.keyboard.press('Control+z');assert.equal((await doc()).variants.length,3);
   await p.evaluate(()=>{StudioWorkspace.s.when.setMilliseconds(0)});
   const t=await p.evaluate(()=>{const a=StudioWorkspace.selected()[0],t=StudioModel.date(),v=StudioDraw.angle(a,t);t.setMilliseconds(500);return [v,StudioDraw.angle(a,t),StudioDraw.angle(a,t,true)]});
   assert(Math.abs(t[1]-t[0]-2.8)<.001&&t[0]===t[2]);
   await shot('theme');await cmd('compare-colors');await shot('proof');
   const proof=await toFile(()=>cmd('save-proof'));
   assert.equal(proof.toString('ascii',1,4),'PNG');assert.equal(proof.readUInt32BE(16),1680);
   await click('#st-modal-close');await click('#st-export');await shot('export');
   await click('#st-export-bundle');assert(!(await doc()).bundle);
   await cmd('export-choose',0);assert.equal((await doc()).current,0);
   const single=await toFile(()=>cmd('export-bin'));assert.equal(motion.check(single).colors,1);assert(!Engine.find(Engine.parse(single),'bin/edit.bin'));
   await click('#st-modal-close');await click('#st-export');await click('#st-export-bundle');
   const multi=await toFile(()=>cmd('export-bin'));assert.equal(motion.check(multi).colors,3);
   assert.equal(Engine.inspect(single).id,Engine.inspect(multi).id);
   await click('#st-modal-close');
   console.log('PASS 19 surfaces, palette names, editing, individual vs shared properties, removal, sweep and single/bundle downloads');

   await click('#st-new');await cmd('kind','digital');await cmd('create');await p.waitForFunction(()=>StudioWorkspace.s.doc.mode==='digital');
   await insert('rect');await set('w',226);await set('h',95);await set('radius',25);await set('thickness',6);await set('strokeAlpha',83);
   await choose('dash','dash');await choose('gradient','linear');await set('fillAlpha',42);
   const selectedId=(await selected())[0].id;
   const slider=p.locator('[data-slider=opacity]');await slider.focus();await slider.press('Home');
   assert.equal((await selected())[0].opacity,0);await slider.press('End');assert.equal((await selected())[0].opacity,100);
   await set('opacity',77);await set('y',324);
   await insert('text');await set('content','TP  /  STUDIO');await set('size',33);
   const plain=await crc();await click('#st-props .st-border summary');await set('strokeWidth',3);await set('strokeColor','FF915A');
   await set('strokeAlpha',78);await set('fillAlpha',85);
   const decorated=await crc();assert.notEqual(plain,decorated);
   const local=path.join(root,'node_modules/@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2');
   assert(fs.existsSync(local),'Run npm ci before the font roundtrip');
   const extras=process.argv.slice(2);
   const [picker]=await Promise.all([p.waitForEvent('filechooser'),click('#st-props [data-cmd=font-import]')]);
   await picker.setFiles([local,...extras]);
   await p.waitForFunction(n=>StudioWorkspace.s.doc.fonts.length===n,extras.length+1);
   const font=(await doc()).fonts[0].id;assert.equal((await selected())[0].fontRef,font);
   assert.notEqual(await crc(),decorated);
   await p.keyboard.press('Control+z');assert.equal((await doc()).fonts.length,0);
   await p.keyboard.press('Control+y');assert.equal((await selected())[0].fontRef,font);
   await tab('assets');await cmd('remove-font',font);assert.equal((await doc()).fonts[0].id,font);
   await shot('font');
   await tab('layers');await (await row('数字时间')).click();await choose('family','file:'+font);
   await insert('value');await choose('family','file:'+font);
   await tab('colors');await cmd('new-variant');await cmd('add-variant',3);
   const project=await toFile(()=>click('#st-save'));const suffix=(await doc()).suffix;
   const previous=await crc(),uid=(await doc()).uid;
   await p.setInputFiles('#st-file',{name:'type.s2face',mimeType:'application/octet-stream',buffer:project});
   await p.waitForFunction(uid=>StudioWorkspace.s.doc.uid!==uid,uid);
   assert.equal((await doc()).suffix,suffix);assert.equal(await crc(),previous);
   assert.equal((await doc()).layers.filter(o=>o.fontRef===font).length,3);
   const rect=(await doc()).layers.find(o=>o.id===selectedId);
   assert.deepEqual([rect.strokeAlpha,rect.fillAlpha,rect.opacity,rect.dash,rect.gradient],[83,42,77,'dash','linear']);
   await click('#st-export');const bin=await toFile(()=>cmd('export-bin'));
   assert.equal(motion.check(bin).colors,2);
   assert(!bin.includes(fs.readFileSync(local).subarray(0,128)));assert(!bin.includes(Buffer.from(path.basename(local))));
   await click('#st-modal-close');
   const test=await p.evaluate(async()=>{
     const F=StudioFiles,W=StudioWorkspace,M=StudioModel;
     const original=F.encode(W.s.doc,W.s.assets),invalid=[];
     const bad=async fn=>{try{await fn();invalid.push(false)}catch(_){invalid.push(true)}};
     await bad(()=>StudioFonts.importFiles([new File([new Uint8Array(150)],'bad.ttf')]));
     await bad(()=>F.decode(original.slice(0,-1)));
     const altered=original.slice();altered[Math.floor(altered.length/2)]^=1;await bad(()=>F.decode(altered));
     for(const key of ['current','variants','fonts','fontRef','systemFont','dash','motion']){
       const d=W.clone(W.s.doc);
       if(key==='current')d.current=75;
       if(key==='variants')d.variants[0].paint.surface='bad';
       if(key==='fonts')d.fonts[0].ext='../otf';
       if(key==='fontRef')d.layers[0].fontRef=M.uuid();
       if(key==='systemFont')d.layers[0].systemFont='bad"family';
       if(key==='dash')d.layers[0].dash='nope';
       if(key==='motion')d.layers.push(M.layer('hand',{motion:'invalid'}));
       await bad(()=>M.clean(d))
     }
     const hidden=M.make('digital');hidden.layers[0].opacity=0;await bad(()=>StudioPack.build(hidden,new Map()));
     return invalid
   });
   assert(test.every(Boolean));
   console.log('PASS opacity, gradients and borders, font import/undo/reopen/raster export,',extras.length+1,'fonts,',test.length,'invalid inputs rejected');
   const legacy=path.resolve(__dirname,'fixtures/v2');
   for(const name of ['远航计时','零点信号','砂岩双显']){
     await p.setInputFiles('#st-file',path.join(legacy,name+'.s2face'));
     await p.waitForFunction(n=>StudioWorkspace.s.doc.name===n,name);
     const d=await doc();assert.equal(d.variants.length,1);assert.equal(d.fonts.length,0);
     assert(d.layers.every(o=>o.type!=='hand'||o.motion==='tick'));
     console.log('PASS v2 project',d.name,d.suffix)
   }
   assert.deepEqual(failures,[]);
 }catch(e){
   await shot('failed');console.error('page errors',failures);throw e
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

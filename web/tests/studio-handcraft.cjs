'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const mock=require('./studio-motion.cjs');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
   const page=await browser.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.setDefaultTimeout(10000);
   await page.goto(pathToFileURL(path.join(__dirname,'../index.html')).href);
   const result=await page.evaluate(async()=>{
     const M=StudioModel,D=StudioDraw,F=StudioFiles,assets=new Map();
     const styles=['sword','baton','leaf','hair','arrow','facet','twist','skeleton'];
     const materials=['plain','steel','gold','titanium'],drawings=new Set();
     for(const style of styles)for(const material of materials){
       const a=M.layer('hand',{style,material,w:20,h:120,tail:18,opacity:80,night:50});
       const sprite=(dim=false)=>D.picture(a,0,null,dim,assets);
       const lit=sprite(),dim=sprite(true);
       drawings.add(Packager.crc(Packager.png(lit.canvas)));
       if(material==='plain'&&styles.indexOf(style)<5){
         delete a.material;
         if(Packager.crc(Packager.png(sprite().canvas))!==Packager.crc(Packager.png(lit.canvas)))throw Error('Legacy hand changed');
         continue
       }
       for(const q of [lit,dim]){
         const {canvas,x,y}=q,g=canvas.getContext('2d');
         const data=g.getImageData(0,0,canvas.width,canvas.height).data;
         let peak=0;
         for(let i=3;i<data.length;i+=4)peak=Math.max(peak,data[i]);
         if(Math.abs(peak-(q===dim?102:204))>1)throw Error('Incorrect opacity '+style);
         if(style==='skeleton'&&g.getImageData(a.x-x,a.y-y-60,1,1).data[3])throw Error('Filled cutout');
       }
       const thin=D.picture({...a,w:3,tail:0},37,null,false,assets).canvas;
       if(!thin.getContext('2d').getImageData(0,0,thin.width,thin.height).data.some((n,i)=>i%4===3&&n))throw Error('Empty thin hand');
     }
     const doc=M.make('analog','金属指针');
     const parts=doc.layers.filter(o=>o.type==='hand');
     parts.forEach((o,i)=>Object.assign(o,{style:styles[i+5],material:materials[i+1],w:[21,15,9][i],rotation:13,aod:true}));
     const restored=await F.decode(F.encode(doc,assets)),d=restored.design;
     const bin=await StudioPack.build(d,assets),view=BinView.prepare(bin.bytes,bin.file);
     let worst=0;
     for(const atlas of view.atlases){
       const scene=PreviewScene.read(view.blocks,atlas);
       for(const hour of [0,10,23]){
         const t=M.date();t.setHours(hour,hour*2,hour*2,0);
         const preview=Faces.canvas(),original=D.render(d,assets,Faces.canvas(),t,M.sim(),atlas.dim);
         await scene.draw(preview,t,M.sim(),i=>atlas.pngs[i]);
         const pixels=c=>c.getContext('2d').getImageData(0,0,468,468).data;
         const a=pixels(original),b=pixels(preview);
         let delta=0;
         for(let i=0;i<a.length;i++)delta+=Math.abs(a[i]-b[i]);
         worst=Math.max(worst,delta/a.length)
       }
       scene.dispose()
     }
     return {count:drawings.size,screens:view.atlases.length,worst,options:d.layers.filter(a=>a.type==='hand').map(a=>[a.style,a.material])}
   });
   assert.equal(result.count,32);
   assert.equal(result.screens,2);
   assert.deepEqual(result.options,[['facet','steel'],['twist','gold'],['skeleton','titanium']]);
   assert(result.worst<.1,'Atlas differs from canvas '+result.worst);
   await page.locator('#st-shelf .st-pick').filter({hasText:'秒针'}).first().click();
   const choose=(key,value)=>page.selectOption('#st-props select[data-k="'+key+'"]',value);
   await choose('style','twist');await choose('material','gold');
   const hand=await page.evaluate(()=>StudioWorkspace.selected()[0]);
   assert.equal(hand.style,'twist');assert.equal(hand.material,'gold');assert(hand.w>3);
   await page.click('#st-undo');
   assert.equal(await page.evaluate(()=>StudioWorkspace.selected()[0].material),'plain');
   await page.evaluate(()=>StudioWorkspace.activate(StudioModel.make('analog','旋转指针')));
   await page.locator('#st-shelf .st-pick').filter({hasText:'时针'}).click();
   const compact=page.locator('#st-props [data-k=compactHand]');
   assert(!await compact.isChecked());
   await choose('hourFrames','720');await choose('style','twist');await choose('material','steel');
   await compact.check();await page.click('#st-undo');assert(!await compact.isChecked());
   await compact.check();
   const encoded=await page.evaluate(async()=>{
     const {s,M,F}=StudioWorkspace,{design,assets}=await F.decode(F.encode(s.doc,s.assets));
     if(!design.layers.find(o=>o.hand==='hour').compactHand)throw Error('Lost rotation setting');
     const pkg=await StudioPack.build(design,assets),view=BinView.prepare(pkg.bytes,pkg.file);
     for(const atlas of view.atlases){
       const scene=PreviewScene.read(view.blocks,atlas),reads=[],shots=new Set();
       // Only the hour changes. Both times must use the same original sprite
       // and yield different images on opposite sides of the pivot.
       for(const h of [3,9]){
         const t=M.date(),canvas=Faces.canvas();t.setHours(h,0,0,0);
         await scene.draw(canvas,t,M.sim(),id=>{reads.push(id);return atlas.pngs[id]});
         shots.add(Packager.crc(Packager.png(canvas)))
       }
       scene.dispose();
       const data=Engine.find(view.blocks,atlas.prefix+'script/js_asset.js');
       const hour=JSON.parse(new TextDecoder().decode(data).trim().slice(12,-1)).items.find(o=>o.key==='hour');
       const sprites=reads.filter(id=>hour.ids.includes(id));
       if(shots.size!==2||sprites.length!==2||sprites.some(id=>id!==hour.ids[0]))throw Error('Incorrect BIN rotation');
       const tones=async i=>{
         const {canvas:c}=await F.fromPNG(atlas.pngs[hour.ids[i]]);
         return new Set(new Uint32Array(c.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer)).size
       };
       const fallback=await tones(180);
       if(fallback<2||fallback>=await tones(0))throw Error('Missing reduced-colour hand')
     }
     return Packager.to64(pkg.bytes)
   });
   for(const dim of [false,true]){
     const view=mock.view(Buffer.from(encoded,'base64'),dim),parts=view.scene.items;
     const i=parts.findIndex(o=>o.key==='hour'),hour=parts[i];
     assert.equal(hour.turn,720);assert.equal(hour.ids.length,720);
     assert.equal(parts.find(o=>o.key==='min').turn,undefined);
     for(const basic of [false,true]){
       const clock=mock.open(view,{basic}),im=clock.app.parts[i][0];
       for(const [h,m] of [[3,0],[3,1],[23,59],[0,0]]){
         Object.assign(clock.watch,{hour:h,min:m});clock.event('timeChange');
         const k=h%12*60+m,j=basic?k:0;
         assert(im.visible);assert.equal(im.id,hour.ids[j]);assert.equal(im.angle,basic?0:k*5);
         assert.deepEqual([im.x-hour.x,im.y-hour.y],hour.offs[j]);
         if(!basic)assert.deepEqual([im.x+im.px,im.y+im.py],[hour.x,hour.y])
       }
     }
   }
   assert.deepEqual(errors,[]);
   console.log('PASS 32 hand finishes, ambient opacity, thin hands, undo and BIN readback',result.worst);
   console.log('PASS 720-step rotation, low-colour fallback and ambient watch playback');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
require('../engine.js');
function verifyTitles(bytes,title) {
 const blocks=Engine.parse(bytes),info=Engine.inspect(bytes);
 assert.equal(info.title,title);assert.equal(info.titleLayout,'complete');
 for(const dir of ['bin/','bin/aod/']){
   for(const [kind,langs] of [[2,['cn0','cn1','cn2','en']],[1,['cn','hk','tw','en']]]){
     for(const [i,lang] of langs.entries()){
       const name=dir+(kind===2?'font_':'res/string/js_font_')+lang+'.bin';
       const data=Buffer.from(Engine.find(blocks,name));
       assert.equal(data.readUInt32LE(4),i);assert.equal(data.readUInt32LE(8),2);
       const at=data.readUInt32LE(28);
       if(kind===1){
         const n=Buffer.byteLength(title);
         assert.deepEqual(Array.from({length:14},(_,j)=>data.readUInt32LE(j*4)),[0x12345678,i,2,0,0,0,n,56,0,0,10,56+n,1,0]);
         assert.equal(data.subarray(56+n).toString('ascii'),'0123456789');
       }else assert.equal(at,40);
       assert.equal(data.subarray(at,at+data.readUInt32LE(24)).toString('utf8'),title);
     }
   }
 }
 return blocks;
}
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
 const p=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
 const errors=[],network=[];
 p.setDefaultTimeout(6000);p.on('pageerror',e=>{errors.push(e.message);console.error(e)});
 p.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
 const root=path.resolve(__dirname,'../../test-results/editor'),samples=path.resolve(__dirname,'../../android/samples');fs.mkdirSync(root,{recursive:true});
 const click=s=>p.locator(s).click(), txt=s=>p.locator(s).innerText(), val=s=>p.locator(s).inputValue();
 const press=key=>p.keyboard.press(key), wait=ms=>p.waitForTimeout(ms);
 const imgSig=()=>p.evaluate(()=>{const v=document.getElementById('face').getContext('2d').getImageData(0,0,468,468).data;return v.reduce((a,b,i)=>(a+b*i)%2147483629,0)});
 async function download(selector,folder){
   const filePromise=p.waitForEvent('download',{timeout:12000});
   await click(selector);const d=await filePromise;
   const dest=path.join(root,folder,d.suggestedFilename());fs.mkdirSync(path.dirname(dest),{recursive:true});await d.saveAs(dest);return dest
 }
 async function testBin(i){
   await click('[data-preset="'+i+'"]');await click('#export');
   const file=await download('#outBin','out'+i);
   assert.match(path.basename(file),/^com\.heytap\.wearable\.enginewf\.CUSTOM_[A-F0-9]{10}\.bin$/);
   const title=await p.textContent('#projectTitle');
   verifyTitles(fs.readFileSync(file),title);
   console.log('pack',i,fs.statSync(file).size,await txt('#popBody').then(t=>t.slice(0,13)));
   await click('#reviewBin');await p.locator('#bv-doc').waitFor({state:'visible'});await wait(450);
   console.log('review',i,await txt('#bv-structure'),await txt('#bv-caption'),await txt('#bv-lit'),await txt('#bv-dim'));
   assert.match(await txt('#bv-caption'),/布局模拟/);
   assert.equal(await txt('#bv-title'),title);assert(!await p.isVisible('#bv-title-option'));
   const raw=await download('#bv-save','copy');assert(fs.readFileSync(file).equals(fs.readFileSync(raw)));
   await click('#bv-tabs button:nth-child(2)');await wait(300);assert.match(await txt('#bv-caption'),/息屏布局模拟/);
   await click('#bv-tabs button:first-child');await wait(150);
   await click('#bv-thumbs button:nth-child(2)');await click('#bv-colorize');await wait(350);
   assert(!(await p.locator('#bv-undo').isDisabled()));
   const edited=await download('#bv-save','changed');assert(!fs.readFileSync(file).equals(fs.readFileSync(edited)));
   await click('#bv-undo');await wait(100);
   const reverted=await download('#bv-save','undo');assert(fs.readFileSync(file).equals(fs.readFileSync(reverted)));
   await click('#bv-back');
 }
 async function testOldTitles(){
   const lake=path.join(__dirname,'fixtures/lake-build9.bin'),original=fs.readFileSync(lake);
   const before=Engine.parse(original),info=Engine.inspect(original);
   assert.equal(info.titleLayout,'legacy');
   await p.setInputFiles('#inputBin',lake);await p.waitForSelector('#bv-title-option');
   assert.equal(await txt('#bv-title'),'暮色湖光');assert(!await p.isChecked('#bv-fill-title'));
   const save=async folder=>fs.readFileSync(await download('#bv-save',folder));
   assert(original.equals(await save('old-original')));
   await click('#bv-fill-title');assert(await p.isEnabled('#bv-undo'));
   const fixed=await save('old-complete'),after=verifyTitles(fixed,'暮色湖光');
   assert(fixed.equals(fs.readFileSync(path.join(samples,'lake.bin'))),'Bundled lake.bin must match the desktop title repair');
   assert.deepEqual(Engine.inspect(fixed),{...info,titleLayout:'complete'});
   assert.equal(after[0].entries.length,before[0].entries.length+4);
   for(const {name,data} of before[0].entries){
     if(name.startsWith('bin/aod/res/string/js_font_'))assert.notDeepEqual(Engine.find(after,name),data);
     else assert.deepEqual(Engine.find(after,name),data);
   }
   await click('#bv-undo');assert(!await p.isChecked('#bv-fill-title'));
   assert(original.equals(await save('old-undo')));
   await click('#bv-fill-title');await click('#bv-revert');assert(!await p.isChecked('#bv-fill-title'));
   await click('#bv-undo');assert(await p.isChecked('#bv-fill-title'));
   assert(fixed.equals(await save('old-redo')));
   const english=before[0].entries.find(e=>e.name==='bin/font_en.bin');
   english.data=Engine.makeFontDescriptor('Lake',3,2);
   const mixed=Buffer.from(Engine.pack(before));
   await p.setInputFiles('#bv-file',{name:'mixed.bin',mimeType:'application/octet-stream',buffer:mixed});
   await p.waitForFunction(()=>document.getElementById('bv-name').textContent==='mixed.bin');
   assert(!await p.isVisible('#bv-title-option'));assert(mixed.equals(await save('mixed-original')));
   await click('#bv-back');
   console.log('PASS 16 title resources, opt-in completion, original bytes, undo, revert and mixed language preservation');
 }
 async function testBundledTitles(){
   const library=path.resolve(__dirname,'../../samples'),base=path.join(library,'基础模板');
   const presets=await p.evaluate(()=>Art.presets.map(({name,mode})=>({name,preview:mode==='data'})));
   const ids=new Set();
   function checkPackage(dir,title,suffix){
     const files=fs.readdirSync(dir).filter(n=>n.endsWith('.bin')),identity=Engine.identity(suffix);
     assert.deepEqual(files,[identity.packageName+'.bin']);
     const bytes=fs.readFileSync(path.join(dir,files[0]));
     verifyTitles(bytes,title);
     assert.deepEqual(Engine.inspect(bytes),{...identity,title,titleLayout:'complete',hasScript:true,oronReady:true,issues:[]});
     assert(!ids.has(identity.id),'Duplicate watch face ID in '+dir);ids.add(identity.id);
     return bytes;
   }
   async function checkProject(dir,title,index,preview){
     const project=fs.readFileSync(path.join(dir,title+'.s2face'));
     const data=await p.evaluate(arr=>Packager.decode(new Uint8Array(arr)).data,Array.from(project));
     assert.equal(data.name,title);assert.equal(data.original,index);assert.equal(data.mode==='data',preview);
     const png=fs.readFileSync(path.join(dir,title+'.png'));
     assert.equal(png.readUInt32BE(16),468);assert.equal(png.readUInt32BE(20),468);
     if(preview)assert(!fs.readdirSync(dir).some(n=>n.endsWith('.bin')));
     else checkPackage(dir,title,data.suffix);
   }
   const folders=fs.readdirSync(base,{withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>e.name).sort();
   assert.equal(folders.length,presets.length);
   for(const [i,{name,preview}] of presets.entries()){
     await checkProject(path.join(base,folders[i]),name,i,preview);
   }
   await checkProject(path.join(library,'星云时刻'),'星云时刻',6,false);
   for(const [file,title,id] of [['pine.bin','松影','5AB2026001'],['lake.bin','暮色湖光','5AB2026002']]){
     const dir=path.join(library,'经典样例',title),bytes=checkPackage(dir,title,id);
     assert(bytes.equals(fs.readFileSync(path.join(samples,file))));
     assert(fs.readFileSync(path.join(dir,title+'.png')).equals(Engine.previewPng(bytes)));
   }
   const catalog=fs.readFileSync(path.join(library,'表盘图录.html'),'utf8');
   const links=await p.evaluate(html=>{
     const doc=new DOMParser().parseFromString(html,'text/html');
     return Array.from(doc.querySelectorAll('article a'),a=>decodeURIComponent(a.getAttribute('href')));
   },catalog);
   const files=fs.readdirSync(library,{recursive:true}).filter(f=>/\.(bin|png|s2face)$/.test(f)).map(f=>f.split(path.sep).join('/'));
   assert.deepEqual(links.sort(),files.sort(),'Each bundled file must appear once in the catalog');
   console.log('PASS bundled titles, matching project IDs, previews, catalog links and '+ids.size+' unique BINs');
 }
 await p.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
 await p.click('#st-classic');
 assert.equal(await p.locator('.tpl').count(),8);
 await testBundledTitles();
 const orig=await imgSig();
 await click('[data-set=style][data-value=leaf]');assert.notEqual(await imgSig(),orig);
 await click('#undo');assert.equal(await imgSig(),orig);
 await click('#redo');assert.notEqual(await imgSig(),orig);
 await click('[data-dim="1"]');const night=await imgSig();
 await click('[data-dim="0"]');assert.notEqual(await imgSig(),night);
 await click('[data-pane="layers"]');await click('[data-toggle="showSec"]');assert(!await p.isChecked('[data-key="showSec"]'));
 await click('[data-pane="materials"]');await click('[data-texture="2"]');await click('[data-pane="templates"]');await click('#reset');
 assert.equal(await imgSig(),orig);
 const signatures=new Set();
 for(let i=0;i<8;i++){await click('[data-preset="'+i+'"]');signatures.add(await imgSig())}
 assert.equal(signatures.size,8);
 console.log('templates, AOD, layers, materials, history OK');
 await click('[data-preset="1"]');const sig=await imgSig();
 await p.locator('[data-key="d.steps"]').fill('26800');assert.notEqual(await imgSig(),sig);
 await p.locator('[data-key="d.weather"]').selectOption('3');
 await click('#goPreview');await click('[data-set=at][data-value="23:59"]');await click('[data-set=speed][data-value="600"]');
 await wait(520);assert.match(await val('#readout'),/^00:/);assert.equal(await val('#simDate'),'2026-12-27');
 await click('#export');assert(await p.locator('#outBin').isDisabled());await click('#closePop');await click('#reset');await click('#goDesign');
 await click('[data-preset="0"]');await p.setInputFiles('#inputPhoto',path.join(samples,'analog-background.png'));
 await p.locator('[data-key=scale]').waitFor({state:'attached'});
 assert(!await p.isChecked('[data-key="showNums"]'));assert(!await p.isChecked('[data-key=showDate]'));
 await click('[data-set=mode][data-value=digital]');await click('[data-set=stack][data-value=true]');
 await p.locator('[data-key=rotate]').fill('22');await p.locator('[data-key=scale]').fill('120');
 const box=await p.locator('#face').boundingBox();
 await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await p.mouse.move(box.x+box.width/2+32,box.y+box.height/2+30,{steps:5});await p.mouse.up();
 assert(+(await val('[data-key=tx]'))>250);
 await click('[data-band="2"]');const photo=await imgSig();
 const saved=await download('#save','saved');await click('#reset');
 await p.setInputFiles('#inputOpen',saved);await wait(400);assert.equal(await imgSig(),photo);
 await click('#export');const png=await download('#outPng','saved');assert.equal(fs.readFileSync(png).readUInt32BE(16),468);
 console.log('motion, calendar rollover, portrait, drag, zoom, project roundtrip, PNG OK');
 await click('#reset');await click('[data-band="0"]');
 await testBin(0);await testBin(3);
 await testOldTitles();
 for (const f of fs.readdirSync(samples).filter(n=>n.endsWith('.wface'))){
   await p.setInputFiles('#inputOpen',path.join(samples,f));await wait(200);assert.match(await txt('#notice'),/已迁移/);
 }
 if(process.argv[2]){
 await p.setInputFiles('#inputBin',path.resolve(process.argv[2]));await wait(550);
 assert.equal(await txt('#bv-lit'),'177 张');assert.equal(await txt('#bv-dim'),'63 张');
 console.log('community',await txt('#bv-status'),await txt('#bv-reason'));
 }else{await p.click('#parseBin')}
 await p.setInputFiles('#bv-file',{name:'empty.bin',mimeType:'application/octet-stream',buffer:Buffer.from('a')});await wait(200);
 console.log('invalid sample:',await txt('#bv-notice'));assert(await p.isVisible('#bv-notice'));
 assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
 console.log('All UI checks passed offline.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

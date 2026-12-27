'use strict';
// The repository contains editable, asset-free example sources, not exported
// packages. Build both generations with the same browser used for the tests.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),samples=path.join(root,'samples'),legacy=path.join(root,'android/samples');
require('../web/engine.js');
function write(file,bytes){
 fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,bytes)
}
function oldLake(bytes){
 const blocks=Engine.parse(bytes);
 // Reproduce the incomplete 0.4 build 9 descriptors from the same source.
 blocks[0].entries=blocks[0].entries.filter(v=>!v.name.startsWith('bin/res/string/js_font_'));
 for(const entry of blocks[0].entries)if(entry.name.startsWith('bin/aod/res/string/js_font_')){
   entry.data=Engine.makeFontDescriptor('暮色湖光',new DataView(entry.data.buffer,entry.data.byteOffset).getUint32(4,true),1);
 }
 const old=Engine.pack(blocks);assert.equal(Engine.inspect(old).titleLayout,'legacy');return old
}
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 const error=[],ids=new Set();
 try{
   const p=await browser.newPage();
   p.on('pageerror',e=>error.push(e.message));
   p.on('request',r=>{if(/^https?:/.test(r.url()))error.push(r.url())});
   await p.goto(pathToFileURL(path.join(root,'web/index.html')).href);
   const loaded=await p.evaluate(async()=>(await window.TimeplateFontsReady).filter(f=>f.status==='loaded').length);
   assert.equal(loaded,4,'Desktop fonts must be embedded and loaded offline');
   const disk=fs.readdirSync(samples,{recursive:true}).filter(a=>a.endsWith('.s2face')).map(a=>path.join(samples,a));
   const sources=fs.readdirSync(legacy).filter(a=>a.endsWith('.wface')).map(a=>path.join(legacy,a));
   assert.equal(disk.length,9);assert.equal(sources.length,2);
   for(const source of [...sources,...disk]){
     const old=source.endsWith('.wface');
     const res=await p.evaluate(async([bytes,old])=>{
       const {data:d,image}=Packager.decode(new Uint8Array(bytes));
       if(image||d.photoOn)throw Error('Unexpected external artwork');
       const render=old?Faces:Art,bg=render.background(d,null);
       const preview=render.compose(d,bg,new Date(2026,11,26,10,9,34));
       const pkg=d.mode==='data'?null:await Packager.build(d,bg,undefined,render);
       window.fetchedSample=pkg?.bytes;
       return {name:d.name,preview:Packager.to64(Packager.png(preview)),length:pkg?.bytes.length||0,
         background:old&&d.demo==='pine'?Packager.to64(Packager.png(bg)):null};
     },[Array.from(fs.readFileSync(source)),old]);
     const {name,preview,length}=res;
     if(res.background)write(path.join(legacy,'analog-background.png'),Buffer.from(res.background,'base64'));
     assert.equal(old?path.basename(source).split('-')[0]:path.basename(source,'.s2face'),name);
     const dir=old?path.join(samples,'经典样例',name):path.dirname(source);
     let picture=Buffer.from(preview,'base64');
     if(length){
       const chunks=[];
       for(let first=0;first<length;first+=720000){
         chunks.push(Buffer.from(await p.evaluate(offset=>Packager.to64(window.fetchedSample.subarray(offset,offset+720000)),first),'base64'))
       }
       const bytes=Buffer.concat(chunks),info=Engine.inspect(bytes);
       assert.equal(info.title,name);assert.equal(info.titleLayout,'complete');assert(info.oronReady&&!info.issues.length);
       assert(!ids.has(info.packageName));ids.add(info.packageName);
       write(path.join(dir,info.packageName+'.bin'),bytes);
       if(old){
         picture=Engine.previewPng(bytes);const lake=name==='暮色湖光';
         write(path.join(legacy,lake?'lake.bin':'pine.bin'),bytes);
         if(lake)write(path.join(root,'web/tests/fixtures/lake-build9.bin'),oldLake(bytes))
       }
     }
     write(path.join(dir,name+'.png'),picture);
   }
   assert.equal(ids.size,9);assert.deepEqual(error,[]);
   console.log('PASS 11 classic projects rendered, 9 distinct named watch packages and the legacy name test fixture');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

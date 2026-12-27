'use strict';
// Run on the local static page. Both scene players consume actual atlas PNGs.
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),runtime=require('./studio-runtime.cjs');
const root=path.resolve(__dirname,'../..'),out=path.resolve(root,'test-results/studio/roundtrip');
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true});
 try{
   const p=await b.newPage(),errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
   await p.goto(pathToFileURL(path.join(root,'web/index.html')).href);
   const n=await p.evaluate(()=>StudioPanels.themes.length);
   for(let i=0;i<n+2;i++){
     const result=await p.evaluate(async([i,n])=>{
       const W=StudioWorkspace,D=StudioDraw,M=StudioModel,P=StudioPack,F=StudioFiles;
       const assets=new Map();
       let d;
       if(i<n)d=W.sample(i);
       else if(i===n){
         d=M.make('hybrid','多数据组合');
         d.layers.push(M.layer('weekday',{weekLang:'zh',x:310,y:173,aod:true}),M.layer('date',{calendar:'dm',x:253,y:267,rotation:-8}),
           M.layer('time',{layout:'hms',x:220,y:282,rotation:9,spacing:2}),
           M.layer('value',{source:'temp',x:230,y:82,unit:true,rotation:21}),M.layer('value',{source:'high',x:336,y:179,unit:true}),
           M.layer('value',{source:'low',x:112,y:239,unit:true}),M.layer('value',{source:'steps',x:120,y:116,align:'right'}),
           M.layer('value',{source:'battery',x:320,y:298,unit:true,rotation:-45}),
           M.layer('meter',{source:'steps',goal:8000,dial:'bar',x:234,y:372,w:180,h:10,rotation:15}),
           M.layer('meter',{source:'battery',dial:'segments',x:234,y:170,w:88,h:88,thickness:3,aod:true}));
       }else{
         d=M.make('analog','自绘指针');
         const id=M.uuid(),c=Faces.canvas(26,140),g=c.getContext('2d');
         g.fillStyle='#eaaf50';g.fillRect(9,1,8,132);g.fillStyle='#fff7ee';g.fillRect(12,1,3,80);
         const item={id,name:'指针项目.png'};
         d.assets.push(item);assets.set(id,{canvas:c,png:Packager.png(c)});
         const hand=d.layers.find(a=>a.hand==='hour');
         Object.assign(hand,{asset:id,w:26,h:140,axisX:50,axisY:83,hourFrames:720});
         d.layers.splice(1,0,M.layer('image',{asset:id,w:42,h:190,rotation:35,opacity:50,x:157,y:130}));
         d.layers.splice(2,0,...M.makeWindow('heart',121,234),...M.makeWindow('humidity',347,234));
       }
       d=M.clean(d);
       const zip=F.encode(d,assets),back=await F.decode(zip);
       if(JSON.stringify(d)!==JSON.stringify(back.design))throw Error(d.name+' project round trip');
       const errors=P.preflight(d);if(errors.length)throw Error(d.name+': '+errors.join('/'));
       const pkg=await P.build(back.design,back.assets);
       const opened=BinView.prepare(pkg.bytes,pkg.file);
       if(opened.info.issues.length||!opened.exact||opened.atlases.length!==2)throw Error(d.name+' binary round trip');
       const scenes=[],t=M.date(),stats=M.sim(),images=[];
       for(const a of opened.atlases){
         const expected=P.estimate(d,a.dim).frames;
         if(d.variants.length===1?expected!==a.pngs.length:expected<a.pngs.length)throw Error(d.name+' frame estimate');
         const reader=PreviewScene.read(opened.blocks,a);
         if(!reader)throw Error(d.name+' missing scene '+a.dim);
         const layout=JSON.parse(new TextDecoder().decode(Engine.find(opened.blocks,a.prefix+'script/js_asset.js')).slice(12,-2));
         for(const item of layout.items){
           for(const k of [...item.ids,...(item.live?.frames||[]),...(item.missing==null?[]:[item.missing])]){
             if(!a.pngs[k])throw Error(d.name+' unknown sprite '+k)
           }
         }
         const samples=[];
         for(const [when,values] of [[t,stats],[new Date(2027,0,1,0,0,0),{battery:0,steps:0,temp:-13,high:2,low:-28,heart:20,humidity:0}],[new Date(2027,6,31,23,59,59),{battery:100,steps:14568,temp:36,high:37,low:9,heart:180,humidity:100}]]){
           const cv=Faces.canvas(),paint=Faces.canvas();
           D.render(d,assets,cv,when,values,a.dim);
           await reader.draw(paint,when,values,k=>a.pngs[k]);
           const aa=cv.getContext('2d').getImageData(0,0,468,468).data,bb=paint.getContext('2d').getImageData(0,0,468,468).data;
           let total=0,far=0;
           for(let j=0;j<aa.length;j++){const x=Math.abs(aa[j]-bb[j]);total+=x;if(x>30)far++}
           samples.push([Math.round(total/aa.length*10000)/10000,far]);
           if(when===t)images.push(cv.toDataURL().split(',')[1])
         }
         scenes.push({frames:a.pngs.length,fields:reader.fields,samples});reader.dispose()
       }
       window.currentPack=pkg.bytes;
       return {name:d.name,id:d.suffix,size:pkg.bytes.length,count:d.layers.length,scenes,images}
     },[i,n]);
     const parts=[];
     for(let start=0;start<result.size;start+=800000){
       const block=await p.evaluate(start=>Packager.to64(window.currentPack.subarray(start,start+800000)),start);
       parts.push(Buffer.from(block,'base64'))
     }
     const bytes=Buffer.concat(parts);
     const info=runtime(bytes);
     assert.equal(result.size,bytes.length);assert.equal(info.info.title,result.name);assert(info.info.packageName.endsWith(result.id));
     const {images,...summary}=result;
     for(const [j,img] of images.entries())fs.writeFileSync(path.resolve(out,i+'-'+(j?'aod':'lit')+'.png'),Buffer.from(img,'base64'));
     fs.writeFileSync(path.resolve(out,i+'.json'),JSON.stringify(summary,null,2));
     const diffs=result.scenes.flatMap(s=>s.samples);
     const max=Math.max(...diffs.map(x=>x[0])),far=Math.max(...diffs.map(x=>x[1]));
     console.log('PASS',result.name,result.count+' layers',bytes.length+' B',result.scenes.map(s=>s.frames).join('/')+' sprites','mean Δ '+max,far+' channels > 30');
     // Small rounding differences are expected when drawing cropped, premultiplied PNGs.
     assert(max<.2&&far<1100,'Frame mismatch '+result.name);
   }
   const bad=await p.evaluate(async()=>{
     const M=StudioModel,F=StudioFiles,P=StudioPack,W=StudioWorkspace;
     const d=M.make('analog'),clone=W.clone,pack=F.encode(d,new Map()),expectations=[];
     const reject=async fn=>{try{await fn();expectations.push(false)}catch(_){expectations.push(true)}};
     await reject(()=>F.decode(pack.slice(0,-1)));
     const modified=pack.slice();modified[71]^=7;await reject(()=>F.decode(modified));
     for(const patch of [{uid:'../file'},{suffix:'wrong'},{layers:[{type:'constructor'}]},{layers:[M.layer('image',{asset:M.uuid()})]},
       {layers:[M.layer('meter',{source:'temp'})]},{layers:[d.layers[0],d.layers[0]]},{layers:Array.from({length:73},()=>M.layer('ticks'))}]){
       await reject(()=>M.clean({...clone(d),...patch}))
     }
     await reject(()=>P.build(M.make('blank'),new Map()));
     const noAod=M.make('digital');noAod.layers[0].aod=false;await reject(()=>P.build(noAod,new Map()));
     const hidden=M.make('analog');hidden.layers.find(a=>a.hand==='min').lit=false;await reject(()=>P.build(hidden,new Map()));
     const outside=M.make('digital');outside.layers[0].x=748;await reject(()=>P.build(outside,new Map()));
     const tooMany=M.make('digital');tooMany.layers.push(...Array.from({length:9},()=>M.layer('value',{source:'temp'})));
     await reject(()=>P.build(tooMany,new Map()));
     return expectations
   });
   assert(bad.length>=12&&bad.every(Boolean));assert.deepEqual(errors,[]);
   console.log('PASS',n,'layer templates, hybrid stress project, bitmap hand, all paired AOD scenes, 3 timestamps,',bad.length,'invalid inputs rejected');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

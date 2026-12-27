'use strict';
// Generate the original examples only on an explicit --write. The default
// test builds them in memory and compares to the bundled project and BIN.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright'),runtime=require('./studio-runtime.cjs'),motion=require('./studio-motion.cjs');
const base=path.resolve(__dirname,'../..'),dest=path.join(base,'自由设计示例');
const examples=[['远航计时','392ACDF5D1'],['零点信号','E8B77A52B5'],['砂岩双显','80FF49FEE4'],['星环玑纹','6B109DF84C']];
const write=process.argv.includes('--write');
function all(dir,ext){
 return fs.readdirSync(dir,{withFileTypes:true}).flatMap(ent=>{
   const f=path.join(dir,ent.name);
   return ent.isDirectory()?all(f,ext):ent.name.endsWith(ext)?[f]:[]
 })
}
function result(file,content){
 if(write)fs.writeFileSync(file,content);
 const stored=fs.readFileSync(file);
 assert(stored.equals(content),'Mismatch '+file);
 return stored
}
(async()=>{
 const original=path.join(base,'samples'),ids=new Set(all(original,'.bin').map(file=>Engine.inspect(fs.readFileSync(file)).packageName));
 const errors=[],b=await chromium.launch({channel:'msedge',headless:true});
 try{
  const p=await b.newPage(),phone=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  for(const page of [p,phone]){
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
    page.setDefaultTimeout(10000)
  }
  await p.goto(pathToFileURL(path.join(base,'web/index.html')).href);
  await p.evaluate(async()=>{await window.TimeplateFontsReady});
  await phone.goto(pathToFileURL(path.join(base,'web/mobile.html')).href);
  for(const [i,[name,suffix]] of examples.entries()){
    const folder=path.join(dest,name);
    if(write)fs.mkdirSync(folder,{recursive:true});
    const {png,dim,project,binName,size,other}=await p.evaluate(async([i,suffix,name])=>{
      const M=StudioModel,D=StudioDraw,F=StudioFiles,doc=StudioDesigns.sample(i),assets=new Map();
      if(doc.name!==name)throw Error('Unexpected starter');
      // Stable file and layer identities keep the examples reproducible.
      const uid=n=>suffix.toLowerCase()+n.toString(16).padStart(14,'0'),groups=new Map();
      doc.uid=uid(0);doc.suffix=suffix;
      for(const [n,o] of doc.layers.entries()){
        const old=o.id;o.id=uid(n+1);
        for(const v of doc.variants)if(v.paint){v.paint.layers[o.id]=v.paint.layers[old];delete v.paint.layers[old]}
        if(o.group){if(!groups.has(o.group))groups.set(o.group,uid(n+100));o.group=groups.get(o.group)}
      }
      const bytes=F.encode(doc,assets),restored=await F.decode(bytes);
      if(Packager.to64(F.encode(restored.design,restored.assets))!==Packager.to64(bytes))throw Error('Non-repeatable S2FACE');
      const preview=aod=>{
        const image=Faces.canvas(),g=image.getContext('2d');
        g.save();g.beginPath();g.arc(234,234,234,0,Math.PI*2);g.clip();
        D.render(doc,assets,image,M.date(),M.sim(),aod);g.restore();
        return Packager.to64(Packager.png(image))
      };
      const pkg=await StudioPack.build(restored.design,restored.assets);
      window.verifiedBin=pkg.bytes;
      const other=doc.variants.slice(1).map((v,j)=>{StudioPalette.choose(doc,j+1);return [v.name,preview(false)]});
      StudioPalette.choose(doc,0);
      if(doc.variants.length>1)other.push(['配色对照',Packager.to64(Packager.png(StudioPalette.proof(doc,assets,M.date(),M.sim())))]);
      return {png:preview(false),dim:preview(true),project:Packager.to64(bytes),binName:pkg.file,size:pkg.bytes.length,other};
    },[i,suffix,name]);
    const packet=[];
    for(let start=0;start<size;start+=720000){
      const data=await p.evaluate(start=>Packager.to64(window.verifiedBin.subarray(start,start+720000)),start);
      packet.push(Buffer.from(data,'base64'))
    }
    const payload=Buffer.concat(packet);assert.equal(payload.length,size);
    const {lit,aod,info}=runtime(payload);
    const stats=motion.check(payload);
    assert.equal(stats.colors,i===3?4:1);assert.equal(stats.period,i===3?67:1000);
    assert.equal(info.title,name);assert.equal(binName,info.packageName+'.bin');
    assert(info.packageName.endsWith('CUSTOM_'+suffix));assert(!ids.has(info.packageName));ids.add(info.packageName);
    assert(lit.keys.includes('steps')&&lit.keys.includes('battery_num'));
    assert(aod.keys.includes('hour')||aod.keys.includes('hour_hi'));
    const file=path.join(folder,binName);
    result(file,payload);
    result(path.join(folder,name+'.png'),Buffer.from(png,'base64'));
    result(path.join(folder,name+'-息屏.png'),Buffer.from(dim,'base64'));
    for(const [label,img] of other)result(path.join(folder,name+'-'+label+'.png'),Buffer.from(img,'base64'));
    result(path.join(folder,name+'.s2face'),Buffer.from(project,'base64'));
    const old=await p.evaluate(()=>StudioWorkspace.s.doc.uid);
    await p.setInputFiles('#st-file',path.join(folder,name+'.s2face'));
    await p.waitForFunction(([id,key])=>StudioWorkspace.s.doc.uid!==id&&StudioWorkspace.s.doc.suffix===key,[old,suffix]);
    assert.equal(await p.innerText('#st-title'),name);
    await phone.setInputFiles('#file',file);
    await phone.waitForFunction(t=>document.querySelector('#title').textContent.includes(t),name);
    await phone.tap('[data-mode=dim]');await phone.tap('[data-mode=lit]');
    console.log('PASS',name,suffix,size+' bytes, S2FACE and S2 BIN, paired PNG, watch mock and build 10 mobile')
  }
  const stock=await p.evaluate(()=>Packager.to64(Packager.png(StudioDigits.sheet())));
  result(path.join(dest,'数字底稿-0123456789.png'),Buffer.from(stock,'base64'));
  for(const file of all(original,'.s2face')){
    await p.setInputFiles('#st-file',file);await p.waitForSelector('#st-modal[open] [data-cmd=old-convert]');
    const old=await p.evaluate(()=>StudioWorkspace.s.doc.uid);
    const meta=await p.evaluate(s=>{const {data}=Packager.decode(Uint8Array.from(atob(s),c=>c.charCodeAt(0)));return [data.name,data.suffix]},fs.readFileSync(file).toString('base64'));
    await p.click('[data-cmd=old-convert]');await p.waitForFunction(id=>StudioWorkspace.s.doc.uid!==id,old);
    const tuple=await p.evaluate(()=>{const d=StudioWorkspace.s.doc;StudioFiles.encode(d,StudioWorkspace.s.assets);return [d.name,d.suffix]});
    assert.deepEqual(tuple,meta)
  }
  console.log('PASS',all(original,'.s2face').length,'legacy projects, including the two former preview-only layouts');
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

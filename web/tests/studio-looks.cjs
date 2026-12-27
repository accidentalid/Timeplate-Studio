'use strict';
// Render the SDK calls from the local watch runtime at real PNG positions.
// Compare those frames, including tint and pivot changes, to the design canvas.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url'),vm=require('./studio-motion.cjs');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'test-results/studio/looks');
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
   const p=await browser.newPage(),errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
   await p.goto(pathToFileURL(path.join(root,'web/index.html')).href);
   const count=await p.evaluate(()=>StudioDesigns.names.length);
   const only=process.argv.slice(2).map(Number);
   let total=0;
   for(const i of only.length?only:Array.from({length:count},(_,k)=>k)){
     const state=await p.evaluate(async i=>{
       const W=StudioWorkspace,M=StudioModel,B=StudioPalette,F=StudioFiles,P=StudioPack;
       const d=M.clean(W.sample(i)),assets=new Map();
       for(let k=d.variants.length;k<B.max;k++){
         B.choose(d,0);B.add(d,k);
       }
       if(d.name==='星环玑纹')d.layers.find(o=>o.hand==='sec').motion='sweep';
       B.choose(d,i%d.variants.length);
       const before=JSON.stringify(M.clean(d));
       const r=await F.decode(F.encode(d,assets));
       if(JSON.stringify(r.design)!==before)throw Error('Project changed '+d.name);
       const progress=[];
       const pkg=await P.build(r.design,r.assets,x=>progress.push(x));
       if(progress.at(-1)!==100||progress.some((x,k)=>k&&x<progress[k-1]))throw Error('Progress');
       const v=BinView.prepare(pkg.bytes,pkg.file);
       if(!v.exact||v.atlases.length!==2)throw Error('Atlas readback');
       for(const a of v.atlases){
         const player=PreviewScene.read(v.blocks,a);if(!player)throw Error('Missing preview');
         player.dispose();
       }
       const list=B.order(d).map(k=>B.resolve(d,k));
       window.fixture={v,list,raw:pkg.bytes};
       return {name:d.name,size:pkg.bytes.length,id:d.suffix,keys:B.table(d).map(row=>row[0])};
     },i);
     const parts=[];
     for(let start=0;start<state.size;start+=900000){
       parts.push(Buffer.from(await p.evaluate(start=>Packager.to64(window.fixture.raw.subarray(start,start+900000)),start),'base64'))
     }
     const bytes=Buffer.concat(parts),summary=vm.check(bytes);
     assert.equal(summary.colors,5);
     assert.equal(Engine.inspect(bytes).title,state.name);
     let worst=0,bad=0;
     for(const dim of [false,true]){
       const v=vm.view(bytes,dim),engine=vm.open(v);
       assert.deepEqual(v.choices,state.keys);
       const packets=[];
       const times=[[10,9,36,76,6852,23],[23,59,59,15,100000,-8],[0,0,0,0,0,19]];
       for(const [h,m,s,battery,steps,temp] of times){
         Object.assign(engine.watch,{hour:h,min:m,sec:s,battery,steps,temperature:temp});
         engine.event('timeChange');
         for(const k of [0,1,2,3,4,0]){
           engine.choose(k);
           packets.push({k,t:[h,m,s],stats:{battery,steps,temp},layers:engine.active()});
         }
       }
       const result=await p.evaluate(async({packets,dim})=>{
         const {v,list}=window.fixture,a=v.atlases.find(at=>at.dim===dim);
         const cache=new Map();let max=0,above=0,report;
         try{
           for(const {k,t,stats,layers} of packets){
             const canvas=Faces.canvas(),c=canvas.getContext('2d',{willReadFrequently:true});
             c.fillStyle='#000';c.fillRect(0,0,468,468);
             for(const {id,x,y,angle,px,py,tint} of layers){
               if(!cache.has(id))cache.set(id,await createImageBitmap(new Blob([a.pngs[id]],{type:'image/png'})));
               const png=cache.get(id);let src=png;
               if(tint!==null){
                 src=Faces.canvas(png.width,png.height);const g=src.getContext('2d');
                 g.drawImage(png,0,0);g.globalCompositeOperation='source-in';g.fillStyle='#'+tint.toString(16).padStart(6,'0');
                 g.fillRect(0,0,src.width,src.height)
               }
               c.save();c.translate(x+px,y+py);c.rotate(angle*Math.PI/1800);c.drawImage(src,-px,-py);c.restore()
             }
             const clock=StudioModel.date();clock.setHours(...t,0);
             const check=StudioDraw.render(list[k],new Map(),Faces.canvas(),clock,{...StudioModel.sim(),...stats},dim);
             const expected=check.getContext('2d').getImageData(0,0,468,468).data,actual=c.getImageData(0,0,468,468).data;
             let diff=0,n=0;
             for(let p=0;p<expected.length;p++){const q=Math.abs(expected[p]-actual[p]);diff+=q;if(q>48)n++}
             const avg=diff/expected.length;
             if(avg>max||n>above)report={k,t,avg,n};
             if(avg>.8||n>4500)return {failure:true,report,expected:check.toDataURL().split(',')[1],render:canvas.toDataURL().split(',')[1]};
             max=Math.max(avg,max);above=Math.max(above,n)
           }
         }finally{for(const q of cache.values())q.close()}
         return {max,above,report}
       },{dim,packets});
       if(result.failure){
         for(const key of ['expected','render'])fs.writeFileSync(path.join(out,i+'-'+key+'.png'),Buffer.from(result[key],'base64'));
         throw Error('Watch output differs '+state.name+' '+dim+' '+JSON.stringify(result.report))
       }
       total+=packets.length;worst=Math.max(worst,result.max);bad=Math.max(bad,result.above);
     }
     console.log('PASS',state.name,'5 styles',summary.frames.join('/'),'images',state.size+' B','mean delta',worst.toFixed(4),'channels > 48',bad)
   }
   assert.deepEqual(errors,[]);console.log('PASS',total,'frames rendered from SDK commands, including theme changes, rollover and switching back');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

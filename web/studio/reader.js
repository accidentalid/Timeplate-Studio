'use strict';
// The desktop reader understands our extra thermometer and goal frames. It
// validates only inert layout data. Imported scripts never enter a JS context.
(()=>{
 const base=window.PreviewScene,dec=new TextDecoder('utf-8',{fatal:true});
 function read(blocks,atlas){
   const reader=base.read(blocks,atlas);
   if(!reader)return null;
   try{
     const raw=Engine.find(blocks,atlas.prefix+'script/js_asset.js');
     const end=raw.indexOf(10),obj=JSON.parse(dec.decode(raw.subarray(0,end<0?raw.length:end)).trim().slice(12,-1));
     if(obj.studio!==2)return reader;
     const extras=new Map(),fields=new Set(reader.fields);
     for(const item of obj.items){
       const live=item.live;
       if(!live||item.type!=='static')continue;
       const {field,frames,goal}=live,steps=field==='steps';
       if(!steps&&!['temp','high','low','humidity','heart'].includes(field))continue;
       const [start,end]=steps?[0,100]:StudioModel.readings[field];
       if(live.start!==undefined&&live.start!==start)continue;
       if(!Array.isArray(frames)||frames.length!==end-start+1)continue;
       if(steps&&(!Number.isInteger(goal)||goal<1||goal>999999))continue;
       const ref=atlas.dims[item.ids[0]];
       if(!frames.every(v=>Number.isInteger(v)&&v>=0&&v<atlas.pngs.length&&atlas.dims[v].w===ref.w&&atlas.dims[v].h===ref.h))continue;
       extras.set(item.ids[0],{field,frames,goal,start});fields.add(field);
     }
     if(!extras.size)return reader;
     return {fields:[...fields],dispose:reader.dispose,draw(canvas,t,stats,png){
       return reader.draw(canvas,t,stats,k=>{
         const e=extras.get(k);if(!e)return png(k);
         const val=stats?.[e.field]===undefined?StudioModel.sim()[e.field]:stats[e.field];
         if(!Number.isFinite(val))return png(k);
         const index=e.field==='steps'?Math.min(100,Math.round(100*val/e.goal)):Math.round(val)-e.start;
         return png(e.frames[index]??k)
       })
     }};
   }catch(_){return reader}
 }
 window.PreviewScene=Object.freeze({read});
})();

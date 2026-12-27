'use strict';
const FaceSources=(()=>{
 const simulated={steps:6580,battery:82,heart:76,kcal:350,temp:23,distance:5.13,weather:0};
 function design(s,bg){
   const data=s.mode==='data',analog=s.mode==='analog';
   const fields=['time'];if(data||s.showDate)fields.push('date');
   const layer=dim=>({
     fields:data&&!dim?[...fields,'steps','battery','heart','kcal','temp','weather']:fields,
     draw:(c,t,d)=>{Art.compose(s,bg,t,dim,d,c)}
   });
   return {title:s.name,kind:data?'多数据':analog?'机械指针':'电子数字',origin:'当前设计',lit:layer(false),dim:layer(true),dispose(){}};
 }
 function fromBin(doc){
   const layers={},readers=[];
   for(const a of doc.atlases){
     if(doc.info.issues.length)break;
     const reader=PreviewScene.read(doc.blocks,a);if(!reader)continue;
     readers.push(reader);
     layers[a.dim?'dim':'lit']={fields:reader.fields,draw:(c,t,d)=>reader.draw(c,t,d,i=>a.edits.get(i)||a.pngs[i])};
   }
   let thumb;
   if(doc.preview){
     layers.cover={fields:[],static:true,async draw(c){
       const pic=await(thumb ||= createImageBitmap(new Blob([doc.preview],{type:'image/png'})));
       const g=c.getContext('2d'),n=Math.min(pic.width,pic.height);g.fillStyle='#000';g.fillRect(0,0,c.width,c.height);g.imageSmoothingQuality='high';g.drawImage(pic,(pic.width-n)/2,(pic.height-n)/2,n,n,0,0,c.width,c.height)
     }}
   }
   const title=doc.info.title||doc.name.replace(/\.bin$/i,'').replace(/^com\.heytap\.wearable\.enginewf\./,'');
   const edited=doc.fillTitle||doc.atlases.some(a=>a.edits.size||a.shift.size);
   return {...layers,title,filename:doc.name,edited,origin:edited?'导入表盘 · 已修改':'导入表盘',kind:'BIN',size:(doc.bytes.length/1048576).toFixed(2)+' MB',dispose(){
     readers.forEach(r=>r.dispose());if(thumb)thumb.then(pic=>pic.close()).catch(()=>{});
   }}
 }
 // Render the most recent request, even if an older decode is still in progress.
 function renderer(canvas,onError){
   let serial=0,running=false,next=null,dead=false;
   async function run(){
     if(running)return;
     running=true;
     try{
       while(next&&!dead){
         const {layer,t,d,id}=next;next=null;
         const temp=Faces.canvas();
         try{
           await layer.draw(temp,t,d);
           if(!dead&&id===serial){const g=canvas.getContext('2d');g.clearRect(0,0,canvas.width,canvas.height);g.drawImage(temp,0,0,canvas.width,canvas.height)}
         }catch(e){if(!dead&&id===serial)onError(e)}
       }
     }finally{running=false}
   }
   return {paint(layer,t,d){next={layer,t:new Date(t),d:{...d},id:++serial};run()},dispose(){dead=true;next=null;serial++}}
 }
 return {design,fromBin,renderer,simulated};
})();

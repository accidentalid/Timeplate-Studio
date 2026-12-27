// Read-only preview of recognised enginewf sprite layouts. Only the JSON
// declaration is read. Neither drawing nor validation loads watch programs.
(() => {
  'use strict';
  const edge=468;
  const num=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi;
  const coord=n=>num(n,-edge,edge);
  const pair=p=>Array.isArray(p)&&p.length===2&&p.every(coord);
  const digit=/^(hour|min|sec|second|month|day)_(hi|lo)$/;
  const selectors=new Map([['weekday',7],['month',12],['day',31],['battery_num',101]]);
  const ordered=['time','date','steps','battery'];
  const limits=(x,max)=>Math.min(max,Math.max(0,Math.round(Number(x)||0)));

  function parse(blocks,a) {
    if (!a || !Array.isArray(a.pngs) || !a.pngs.length || a.pngs.length>1600 ||
        !Array.isArray(a.dims) || a.dims.length!==a.pngs.length ||
        a.prefix!==(a.dim?'bin/aod/':'bin/')) return null;
    const bytes=Engine.find(blocks,a.prefix+'script/js_asset.js');
    if (!bytes || !bytes.length || bytes.length>524288) return null;
    const stop=bytes.indexOf(10);
    const line=new TextDecoder('utf-8',{fatal:true}).decode(stop<0?bytes:bytes.subarray(0,stop)).trim();
    const prefix='var scene = ';
    if (!line.startsWith(prefix) || !line.endsWith(';')) return null;
    const obj=JSON.parse(line.slice(prefix.length,-1));
    if (!obj || typeof obj.name!=='string' || obj.dim!==a.dim ||
        !Array.isArray(obj.items) || !num(obj.items.length,1,96)) return null;
    const fields=new Set(), layers=[];
    let paintCost=0;
    for (const item of obj.items) {
      if (!item || !coord(item.x) || !coord(item.y) ||
          !Array.isArray(item.ids) || !num(item.ids.length,1,1440)) return null;
      const {key,ids,type}=item;
      if (key!=null && typeof key!=='string') return null;
      let cost=0;
      for (const i of ids) {
        if (!num(i,0,a.pngs.length-1)) return null;
        const {w,h}=a.dims[i];
        if (!num(w,1,2048) || !num(h,1,2048) || w*h>2097152) return null;
        cost=Math.max(cost,w*h);
      }
      let shift='', field='', high=false;
      if (type==='static') {
        if (ids.length!==1 || (key!=null && !['background','pin','colon','slash'].includes(key))) return null;
        shift=key==='pin'?'hands':key==='colon'?'time':key==='slash'?'date':'';
      } else if (type==='digits') {
        const m=digit.exec(key);
        if (!m || ids.length!==10) return null;
        field=m[1]; high=m[2]==='hi';
        shift=['day','month'].includes(field)?'date':'time';
        fields.add(shift);
      } else if (type==='hand'||type==='second') {
        if (!['hour','min','sec','second'].includes(key) ||
            (type==='second' && key!=='sec' && key!=='second') ||
            (key==='hour'?ids.length<12:ids.length!==60) ||
            !Array.isArray(item.offs) || item.offs.length!==ids.length ||
            !item.offs.every(pair)) return null;
        shift='hands';fields.add('time');
      } else if (type==='select') {
        if (ids.length!==selectors.get(key)) return null;
        fields.add(key==='battery_num'?'battery':'date');
      } else if (type==='group') {
        if (key!=='steps' || ids.length!==10 || !num(item.slots,1,6) ||
            !num(item.advance,1,edge) || !['left','center','right'].includes(item.align)) return null;
        cost*=item.slots;fields.add('steps');
      } else return null;
      paintCost+=cost;
      if (paintCost>8*1024*1024) return null;
      layers.push({item,shift,field,high});
    }
    return fields.has('time') ? {fields:ordered.filter(f=>fields.has(f)),layers} : null;
  }

  function read(blocks,a) {
    let scene;
    try {scene=parse(blocks,a)} catch (_) {return null}
    if (!scene) return null;
    // The key is the exact Uint8Array from the atlas or replacement map.
    // Edits therefore invalidate the corresponding cached picture immediately.
    const cache=new Map();
    let pixels=0,disposed=false;
    const flush=image=>{if (image && image.close) image.close()};
    function dispose() {
      disposed=true;
      for (const image of cache.values()) flush(image);
      cache.clear();pixels=0;
    }
    async function picture(bytes) {
      const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
      if (disposed) {flush(bitmap);return null}
      if (cache.has(bytes)) {flush(bitmap);return cache.get(bytes)}
      cache.set(bytes,bitmap);pixels+=bitmap.width*bitmap.height;
      while (cache.size>80 || (cache.size>1 && pixels>3*1024*1024)) {
        const first=cache.keys().next().value, image=cache.get(first);
        cache.delete(first);pixels-=image.width*image.height;flush(image);
      }
      return bitmap;
    }
    async function draw(canvas,when,stats,getPNG) {
      if (disposed) return;
      const sec=when.getSeconds(), h=when.getHours(), m=when.getMinutes();
      const values={hour:h,min:m,sec,second:sec,month:when.getMonth()+1,day:when.getDate()};
      const index={weekday:when.getDay(),month:values.month-1,day:values.day-1,
                   battery_num:limits(stats?.battery??82,100)};
      // Composite offscreen so delayed image decodes never expose half a frame.
      const frame=document.createElement('canvas');
      frame.width=frame.height=edge;
      const ctx=frame.getContext('2d');
      ctx.fillStyle='#000';ctx.fillRect(0,0,edge,edge);
      const blit=async (id,x,y)=>{
        if (disposed) return;
        const bytes=getPNG(id);
        let bitmap=cache.get(bytes);
        if (bitmap) {cache.delete(bytes);cache.set(bytes,bitmap)}
        else bitmap=await picture(bytes);
        if (!disposed && bitmap) ctx.drawImage(bitmap,x,y);
      };
      for (const {item,shift,field,high} of scene.layers) {
        if (disposed) return;
        const {ids,key,type}=item;
        const offset=shift&&a.shift?.get(shift);
        let x=item.x,y=item.y,k=0;
        if (pair(offset)) {x+=offset[0];y+=offset[1]}
        if (type==='digits') k=high?Math.floor(values[field]/10):values[field]%10;
        if (type==='hand'||type==='second') {
          k=key==='hour'?Math.round((h%12*60+m)*ids.length/720)%ids.length:values[key];
          x+=item.offs[k][0];y+=item.offs[k][1];
        }
        if (type==='select') k=index[key];
        if (type==='group') {
          const text=String(limits(stats?.steps??6580,10**item.slots-1));
          const spare=(item.slots-text.length)*item.advance;
          if (item.align==='right') x+=spare;
          else if (item.align==='center') x+=Math.round(spare/2);
          for (const c of text) {await blit(ids[+c],x,y);x+=item.advance}
          continue;
        }
        await blit(ids[k],x,y);
      }
      if (!disposed) canvas.getContext('2d').drawImage(frame,0,0,canvas.width,canvas.height);
    }
    return {fields:scene.fields,draw,dispose};
  }
  window.PreviewScene=Object.freeze({read});
})();

/* Local .bin inspector. Never evaluate imported scripts, HTML or file URLs. */
(function () {
  'use strict';
  const MiB = 1024 * 1024, maxBin = 32 * MiB, pageSize = 10;
  const palette = { time: '数字时间', date: '日期', hands: '指针中心' };
  const groupFor = { hour_hi:'time', hour_lo:'time', min_hi:'time', min_lo:'time', colon:'time',
    month_hi:'date', month_lo:'date', day_hi:'date', day_lo:'date', slash:'date', hour:'hands', min:'hands', second:'hands', sec:'hands', pin:'hands' };
  const digits = new Set(['hour_hi','hour_lo','min_hi','min_lo','month_hi','month_lo','day_hi','day_lo','second_hi','second_lo','sec_hi','sec_lo']);
  Object.assign(groupFor, {second_hi:'time',second_lo:'time',sec_hi:'time',sec_lo:'time'});
  const dimText = dim => dim ? '息屏' : '亮屏';
  const size = n => n >= MiB ? (n / MiB).toFixed(2) + ' MB' : Math.ceil(n / 1024) + ' KB';
  const same = (a,b) => a.length === b.length && a.every((v,i) => v === b[i]);
  const fail = message => { throw new Error(message); };
  const el = (tag, label) => { const node = document.createElement(tag); if (label != null) node.textContent = label; return node; };
  const $ = id => document.getElementById('bv-' + id);
  const show = (id, yes) => { $(id).hidden = !yes; };
  const put = (id, text) => { $(id).textContent = text; };
  const makeURL = bytes => URL.createObjectURL(new Blob([bytes], { type:'image/png' }));
  let root, active, busy = false, renderSerial = 0, dragDepth = 0, thumbURLs = [];

  const roles = {all:'全部素材', background:'背景', hour:'时针', min:'分针', second:'秒针', pin:'轴帽', 
    time:'时间数字', date:'日期数字', colon:'冒号', slash:'日期分隔', weekday:'星期', month:'月份', day:'日历',
    battery_num:'电量', steps:'步数', extra:'其他素材'};
  const icon = (d,w=16) => '<svg width="'+w+'" height="'+w+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+d+'"/></svg>';
  const symbols = {
    open:icon('M3 18V5h7l2 3h9v3M3 19l3-8h16l-3 8z'), back:icon('M20 12H4m7-7-7 7 7 7'),
    save:icon('M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4'), undo:icon('M8 5 3 10l5 5M3 10h12a6 6 0 0 1 6 6v3'),
    reset:icon('M4 4v6h6M4 10a8.5 8.5 0 1 1 1 7'), img:icon('M3 4h18v16H3zM3 18l6-7 4 5 3-3 5 6M16 8h-1v1h1z'),
    yes:icon('M5 12l4 4L19 6'), no:icon('M6 12h12'), left:icon('M15 6l-6 6 6 6'), right:icon('M9 6l6 6-6 6'),
    layers:icon('M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5'),
    inspect:icon('M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8 12l3 3 5-6'),
    clock:icon('M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2'),
    file:icon('M6 2h8l5 5v15H6zM14 2v6h5M9 13h7M9 17h5')
  };
  const pad = n=>String(n).padStart(2,'0');
  let mode='face', seconds=36634, dismissError;
  function init() {
    if (root) return;
    root=document.getElementById('inspect');
    if (!root) return;
    const s=symbols;
    root.innerHTML=`
      <input id="bv-file" type="file" accept=".bin,application/octet-stream" hidden>
      <input id="bv-image" type="file" accept="image/png,image/jpeg,image/webp" hidden>
      <header class="bv-head">
        <button type="button" id="bv-back">${s.back} 返回编辑器</button>
        <span class="bv-rule"></span><h2>BIN 检查与编辑</h2>
        <span id="bv-name"></span>
        <div class="bv-actions" id="bv-toolbar" hidden>
          <span id="bv-modified" role="status"></span>
          <button type="button" id="bv-undo" title="撤销上次编辑">${s.undo}撤销</button>
          <button type="button" id="bv-revert">全部还原</button>
          <span class="bv-rule"></span>
          <button type="button" id="bv-another">${s.open}打开文件</button>
          <button type="button" id="bv-try" title="上手预览 (P)" aria-haspopup="dialog">${ico("preview",17)}上手预览</button>
          <button type="button" id="bv-save" class="bv-primary">${s.save}<span id="bv-save-label">导出副本</span></button>
          <button type="button" id="bv-send" title="传到手机预览，并在电脑确认安装到手表" aria-haspopup="dialog">${UsbClient.phone}传输与安装</button>
        </div>
      </header>
      <div id="bv-notice" role="status" hidden></div>
      <div id="bv-start">
        <div class="bv-start-inner">
          <button type="button" id="bv-drop">
            <svg class="bv-art" viewBox="0 0 230 146" fill="none" aria-hidden="true">
              <g stroke="#54565b" stroke-width="1.2" stroke-linejoin="round">
                <path d="M18 91 115 50 212 91 115 132Z" fill="#212224"/>
                <path d="M18 73 115 32 212 73 115 114Z" fill="#2c2e31"/>
                <path d="M18 55 115 14 212 55 115 96Z" fill="#37393d" stroke="#77797e"/>
                <ellipse cx="115" cy="55" rx="64" ry="27" fill="#151617" stroke="#949499"/>
                <ellipse cx="115" cy="55" rx="55" ry="22" stroke="#b6b7b9" stroke-dasharray="1 5"/>
              </g>
              <path d="M79 46l36 9 41-14" stroke="#f5ebe4" stroke-width="3.5" stroke-linecap="round"/>
              <path d="M101 48l50 25" stroke="#ff743d" stroke-width="2" stroke-linecap="round"/>
              <ellipse cx="115" cy="55" rx="5" ry="2.6" fill="#ff743d"/>
              <path d="M18 73 115 114 212 73" stroke="#ff743d" stroke-width="1.8" stroke-linejoin="round"/>
            </svg>
            <strong>打开本地 BIN 表盘</strong>
            <span>将文件拖到这里，或从电脑选择一个 OPPO 表盘包</span>
            <span class="bv-primary">${s.open}选择 .bin 文件</span>
            <small>单个文件不超过 32 MB</small>
          </button>
          <div class="bv-tour">
            <div>${s.inspect}<b>检查结构</b><span>读取封面、资源目录与校验结果</span></div>
            <div>${s.layers}<b>编辑素材</b><span>为可识别图集换图、改色或微调布局</span></div>
            <div>${s.save}<b>导出副本</b><span>重新校验文件，保留原包与表盘 ID</span></div>
          </div>
        </div>
      </div>
      <div id="bv-doc" hidden>
        <aside class="bv-left">
          <div class="bv-box">
            <div class="bv-row"><h3>文件检查</h3><span id="bv-status"></span></div>
            <p id="bv-meta"></p>
            <dl>
              <dt>表盘名称</dt><dd id="bv-title" dir="auto"></dd>
              <dt>结构校验</dt><dd id="bv-structure"></dd>
              <dt>亮屏素材</dt><dd id="bv-lit"></dd>
              <dt>息屏素材</dt><dd id="bv-dim"></dd>
              <dt>脚本</dt><dd id="bv-script"></dd>
            </dl>
            <div id="bv-title-option" hidden>
              <label><input type="checkbox" id="bv-fill-title" aria-describedby="bv-title-note">补全名称资源</label>
              <p id="bv-title-note">导出或传输时更新亮屏、息屏的名称表，保留原 ID。显示效果以手表为准。</p>
            </div>
            <p id="bv-warning" hidden></p>
          </div>
          <div class="bv-box">
            <h3>当前图集可用操作</h3>
            <div id="bv-abilities"></div>
            <p id="bv-reason"></p>
          </div>
          <div class="bv-box bv-ident">
            <h3>表盘标识</h3>
            <p>表盘 ID</p><code id="bv-id"></code>
            <p id="bv-package-label">包名</p><code id="bv-package"></code>
          </div>
          <details class="bv-box"><summary>${s.file} 原包文件 <span id="bv-total"></span></summary><ul id="bv-entries"></ul></details>
        </aside>
        <section class="bv-stage">
          <div class="bv-row bv-stage-top">
            <div id="bv-tabs" class="bv-switch" role="group" aria-label="选择亮屏或息屏"></div>
            <div id="bv-modes" class="bv-switch" role="group" aria-label="选择查看内容">
              <button type="button" id="bv-sim">模拟</button>
              <button type="button" id="bv-original">封面</button>
              <button type="button" id="bv-single">单图</button>
            </div>
          </div>
          <div class="bv-space">
            <div id="bv-watch">
              <canvas id="bv-face" width="468" height="468" aria-label="表盘布局模拟" hidden></canvas>
              <img id="bv-preview" alt="原包封面" hidden>
              <img id="bv-single-image" alt="当前素材" hidden>
              <span id="bv-noimg" hidden>未找到可预览的图片</span>
            </div>
          </div>
          <div class="bv-under">
            <p id="bv-caption"></p>
            <div id="bv-clock">
              <div class="bv-row">
                <label>${s.clock}<input type="time" aria-label="模拟时间" id="bv-time" step="1" value="10:10:00"></label>
                <div class="bv-actions">
                  <button type="button" data-bv-time="12600">03:30</button>
                  <button type="button" data-bv-time="36600">10:10</button>
                  <button type="button" data-bv-time="86340">23:59</button>
                </div>
              </div>
              <input type="range" id="bv-range" aria-label="拖动模拟时间" min="0" max="1439" step="1" value="610">
            </div>
          </div>
        </section>
        <aside class="bv-right">
          <div id="bv-gallery" class="bv-box">
            <div class="bv-row"><h3>${s.layers} 图集素材</h3><select id="bv-category" aria-label="选择素材分类"></select></div>
            <div id="bv-thumbs"></div>
            <div class="bv-row bv-pager">
              <span id="bv-page"></span>
              <div class="bv-actions"><button type="button" id="bv-prev" aria-label="上一页">${s.left}</button><button type="button" id="bv-next" aria-label="下一页">${s.right}</button></div>
            </div>
          </div>
          <div id="bv-focus" class="bv-box">
            <div class="bv-selected">
              <button type="button" id="bv-focus-image" aria-label="放大查看选中素材"><img id="bv-focus-img" alt=""></button>
              <div><h3 id="bv-item"></h3><p id="bv-dimensions"></p><button type="button" id="bv-reset">${s.reset}还原素材</button></div>
            </div>
            <div id="bv-tools">
              <button type="button" id="bv-replace">${s.img}替换图片</button>
              <div class="bv-row bv-colorbar">
                <label id="bv-color-chip"><input id="bv-tint" aria-label="选择颜色" type="color" value="#ff743d"><span id="bv-hex">#FF743D</span></label>
                <button id="bv-colorize" type="button">单色填充</button>
              </div>
              <label id="bv-batch-row"><input type="checkbox" id="bv-batch"><span id="bv-batch-label"></span></label>
              <p>换图会居中裁切至原尺寸。填色保留透明度，覆盖原有纹理。</p>
            </div>
            <p id="bv-readonly" hidden>此包仅可查看，原始素材不会被改动。</p>
          </div>
          <div class="bv-box" id="bv-move" hidden>
            <div class="bv-row"><h3>布局偏移</h3><select id="bv-group" aria-label="选择要移动的组件"></select></div>
            <div id="bv-shift">
              <label>X<input id="bv-x" aria-label="水平偏移像素" type="number" min="-468" max="468" step="1" value="0"></label>
              <label>Y<input id="bv-y" aria-label="垂直偏移像素" type="number" min="-468" max="468" step="1" value="0"></label>
              <button type="button" id="bv-center" title="归零" aria-label="归零">${s.reset}</button>
            </div>
          </div>
          <div class="bv-box" id="bv-unknown" hidden>
            <h3>未识别到可用图集</h3><p>这个包没有可读的 PNG 图集，或采用了其他布局。可以查看原始目录并导出原样副本。</p>
          </div>
        </aside>
      </div>
      <div class="bv-foot"><span>${s.inspect}离线处理 · 不执行包内脚本</span><span id="bv-foot-note">仅在本机读取文件</span></div>`;
    bind();
  }

  function notice(text, bad) {
    clearTimeout(dismissError);
    put('notice', text || '');
    $('notice').classList.toggle('bv-error', !!bad);
    show('notice', !!text);
    if (bad) {
      if (window.FaceIO && FaceIO.toast) FaceIO.toast(text);
      dismissError=setTimeout(()=>show('notice',false),5500);
    }
  }
  async function task(fn) {
    if (busy) return false;
    busy = true;
    root.setAttribute('aria-busy', 'true');
    notice('');
    try { await fn(); return true; }
    catch(e) { notice(String(e.message || '无法完成操作，请检查文件。').slice(0,240), true); return false; }
    finally { busy = false; root.removeAttribute('aria-busy'); }
  }

  // Read dimensions before decoding any image into memory.
  function imageInfo(b, pngOnly) {
    const d = new DataView(b.buffer,b.byteOffset,b.byteLength);
    let w=0, h=0, mime='';
    if (b.length>=45 && d.getUint32(0)===0x89504e47 && d.getUint32(4)===0x0d0a1a0a &&
        d.getUint32(8)===13 && d.getUint32(12)===0x49484452 && d.getUint32(b.length-8)===0x49454e44) {
      w = d.getUint32(16); h = d.getUint32(20); mime = 'image/png';
      let p=8, count=0;
      while (p+12<=b.length) {
        const type=d.getUint32(p+4);
        if (++count>4096 || type===0x6163544c || (p>8 && type===0x49484452)) fail('图集中包含动画或异常 PNG。');
        p += 12+d.getUint32(p);
        if (type===0x49454e44) break;
      }
      if (p!==b.length) fail('PNG 结构不完整。');
    } else if (!pngOnly && b.length>12 && b[0]===255 && b[1]===216) {
      let p=2;
      while (p+9<=b.length && b[p]===255) {
        const tag=b[p+1], len=d.getUint16(p+2);
        if (tag===255) {p++;continue;}
        if (len<2 || p+len+2>b.length || tag===218) break;
        if ([192,193,194].includes(tag)) {
          h=d.getUint16(p+5); w=d.getUint16(p+7); mime='image/jpeg'; break;
        }
        p+=2+len;
      }
    } else if (!pngOnly && b.length>=30 && d.getUint32(0)===0x52494646 && d.getUint32(8)===0x57454250) {
      const type=d.getUint32(12);
      if (type===0x56503858 && !(b[20]&2)) {
        w=1+b[24]+256*b[25]+65536*b[26]; h=1+b[27]+256*b[28]+65536*b[29];
      } else if (type===0x5650384c && b[20]===47) {
        const n=d.getUint32(21,true); w=1+(n&16383); h=1+((n>>>14)&16383);
      } else if (type===0x56503820) { w=d.getUint16(26,true)&16383; h=d.getUint16(28,true)&16383; }
      mime='image/webp';
    }
    if (!w || !h) fail(pngOnly ? '包含无法识别的 PNG 素材。' : '请选择一张静态 PNG、JPEG 或 WebP 图片。');
    if (Math.max(w,h)>(pngOnly?2048:8192) || w*h>(pngOnly?2:16)*MiB) fail('图片像素超出限制，请先缩小图片。');
    return {w,h,mime};
  }

  function imageFrom(bytes,mime) {
    return new Promise((resolve,reject)=>{
      const url=URL.createObjectURL(new Blob([bytes],{type:mime||'image/png'})), img=new Image();
      img.onload=()=>{URL.revokeObjectURL(url);resolve(img);};
      img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('这张图片无法解码。'));};
      img.src=url;
    });
  }

  const isHand = it => it.type==='hand' || (it.type==='second' && ['sec','second'].includes(it.key));
  // Classification is advisory. Unrecognised keys never activate the layout writer.
  function classify(a,blocks) {
    const rolesByIndex=a.pngs.map(()=>null);
    const label=(id,role,k,n)=>{
      if (Number.isInteger(id) && id>=0 && id<rolesByIndex.length && !rolesByIndex[id]) rolesByIndex[id]={role,k,n};
    };
    try {
      const b=Engine.find(blocks,a.prefix+'script/js_asset.js');
      if(b && b.length<=512*1024) {
        const line=new TextDecoder('utf-8',{fatal:true}).decode(b).split('\n',1)[0].trim();
        if (line.startsWith('var scene = ') && line.endsWith(';')) {
          const obj=JSON.parse(line.slice(12,-1));
          if (obj.dim===a.dim && Array.isArray(obj.items) && obj.items.length<=96) {
            for (const t of obj.items) {
              if (!t || !Array.isArray(t.ids) || t.ids.length>1440) continue;
              const k=t.key;
              let role=null;
              if (isHand(t) && ['hour','min','sec','second'].includes(k)) role=k==='sec'?'second':k;
              else if (t.type==='digits'&&digits.has(k)) role=groupFor[k];
              else if (t.type==='static'&&['pin','background','colon','slash'].includes(k)) role=k;
              else if (['select','group'].includes(t.type) && ['weekday','day','month','steps','battery_num'].includes(k)) role=k;
              if (role) t.ids.forEach((id,j)=>label(id,role,j,t.ids.length));
            }
          }
        }
      }
    } catch (_) { /* Leave unfamiliar resources unclassified. */ }
    if (a.dims[0].w===468 && a.dims[0].h===468) label(0,'background',0,1);
    a.meta=rolesByIndex.map(v=>v||{role:'extra',k:0,n:1});
    a.categories={all:a.meta.map((_,i)=>i)};
    a.meta.forEach((m,i)=>{if (!a.categories[m.role]) a.categories[m.role]=[];a.categories[m.role].push(i);});
    a.filter='all';
  }

  // Only an exact, known JSON declaration may be moved. No script evaluation.
  function getScene(blocks, a) {
    const records=[];
    function read(path, variable) {
      const bytes=Engine.find(blocks,path);
      if (!bytes || bytes.length>512*1024) return null;
      const txt=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
      const prefix='var '+variable+' = ', end=txt.indexOf('\n');
      const line=txt.slice(0,end<0?txt.length:end).replace(/\r$/,'');
      if (!line.startsWith(prefix) || !line.endsWith(';')) return null;
      const raw=line.slice(prefix.length,-1), obj=JSON.parse(raw);
      if (JSON.stringify(obj)!==raw || !same(bytes,new TextEncoder().encode(txt))) return null;
      records.push({path,prefix,tail:txt.slice(prefix.length+raw.length)});
      return obj;
    }
    const obj=read(a.prefix+'script/js_asset.js','scene');
    if (!obj || typeof obj.packageName!=='string' || !obj.packageName || typeof obj.name!=='string' || obj.dim!==a.dim ||
        !Array.isArray(obj.items) || !obj.items.length || obj.items.length>96) return null;
    if (a.dim) {
      const other=read(a.prefix+'script/main.js','sceneAod');
      if (JSON.stringify(obj)!==JSON.stringify(other)) return null;
    }
    const groups=new Set();
    const valid=obj.items.every(item=>{
      if (!item || !Array.isArray(item.ids) || !item.ids.length || item.ids.length>1440 ||
          !item.ids.every(id=>Number.isInteger(id)&&id>=0&&id<a.pngs.length) ||
          ![item.x,item.y].every(v=>Number.isInteger(v)&&v>=-468&&v<=468)) return false;
      const key=item.key;
      if (isHand(item)) {
        if (!['hour','min','sec','second'].includes(key) || (key!=='hour'&&item.ids.length!==60) ||
            !Array.isArray(item.offs) || item.offs.length!==item.ids.length ||
            !item.offs.every(pt=>Array.isArray(pt)&&pt.length===2&&pt.every(n=>Number.isInteger(n)&&Math.abs(n)<=468))) return false;
      } else if (item.type==='digits') {
        if (!digits.has(key) || item.ids.length!==10) return false;
      } else if (item.type!=='static'|| (key!=null&&!['colon','slash','pin','background'].includes(key))) return false;
      if (key!=null && groupFor[key]) groups.add(groupFor[key]);
      return true;
    });
    if (!valid || !groups.size) return null;
    return {obj,records,groups:[...groups]};
  }
  function getAtlas(blocks,dim,exact) {
    const prefix=dim?'bin/aod/':'bin/', path=prefix+'res/drawable/pic.bin';
    const raw=Engine.find(blocks,path);
    if (!raw) return null;
    const a={path,dim,prefix,index:0,edits:new Map(),shift:new Map(),editable:false,pngs:[]};
    try {
      const pngs=Engine.parseAtlas(raw);
      if (!pngs.length || pngs.length>1600) fail('图集张数超出支持范围。');
      const dims=pngs.map(png=>imageInfo(png,true));
      if (dims.reduce((s,v)=>s+v.w*v.h,0)>48*MiB) fail('图集像素总量过大。');
      a.pngs=pngs; a.dims=dims;
      const d=new DataView(raw.buffer,raw.byteOffset,raw.byteLength);
      a.w=d.getUint16(12,true); a.h=d.getUint16(14,true);
      a.editable=exact && same(Engine.packAtlas(pngs,a.w,a.h),raw);
      if (a.editable) {
        try { a.scene=getScene(blocks,a); } catch (_) { a.scene=null; }
      }
      classify(a,blocks);
      if (!a.editable) a.reason='原始布局无法逐字节还原，仅可查看。';
    } catch (_) { a.reason='图集格式或尺寸不受支持，仅可查看原包。'; }
    return a;
  }

  function prepare(data, name) {
    if (!window.Engine) fail('打包组件尚未加载。');
    if (!(data instanceof ArrayBuffer || data instanceof Uint8Array) || !data.byteLength || data.byteLength>maxBin) fail('请选择 32 MB 以内的 .bin 表盘。');
    const bytes=new Uint8Array(data instanceof ArrayBuffer?data.slice(0):data);
    const blocks=Engine.parse(bytes), info=Engine.inspect(bytes);
    const entries=blocks.flatMap(b=>b.entries);
    const unique=new Set(entries.map(e=>e.name)).size===entries.length;
    let exact=false;
    try { exact=unique && same(Engine.pack(blocks),bytes); } catch (_) {}
    const atlases=[false,true].map(d=>getAtlas(blocks,d,exact)).filter(Boolean);
    if (info.issues.length || atlases.some(a=>!a.editable)) {
      for (const a of atlases) {
        a.editable=false; a.scene=null;
        if (!a.reason) a.reason='文件或其他图集未通过检查，已停用编辑。';
      }
    }
    let preview=null;
    try {
      const p=Engine.previewPng(bytes);
      if (p && imageInfo(p,true)) preview=p;
    } catch (_) {}
    return {bytes,blocks,name:String(name||'watchface.bin').split(/[\\/]/).pop().slice(0,180),
      info,entries,atlases,atlas:atlases[0],preview,history:[],unique,exact};
  }


  // Match the old Timeplate exporter, not just a face with the same file names.
  // Only rebuild the script string tables. Preserve scripts, settings, fonts and art.
  function titlePatch(doc) {
    const {info,blocks,entries,atlases}=doc;
    if (!doc.exact || !info.oronReady || info.titleLayout!=='legacy' || !info.hasScript ||
        blocks.length!==1 || blocks[0].version!==1 || entries.length!==22 || atlases.length!==2 ||
        !entries.every((e,i)=>!i || entries[i-1].name<e.name)) return null;
    const suffix=/^com\.heytap\.wearable\.enginewf\.CUSTOM_([A-F0-9]{10})$/.exec(info.packageName)?.[1];
    if (!suffix || Engine.identity(suffix).id!==info.id || !doc.preview || !Engine.find(blocks,'bin/view_img.bin')) return null;
    const settings=Engine.makeSetting(info.id);
    for (const a of atlases) {
      const scene=a.scene?.obj, setting=Engine.find(blocks,a.prefix+'setting.bin');
      if (!a.editable || !setting || !same(setting,settings) || scene?.packageName!==info.packageName ||
          scene.name!=='wf'+suffix.slice(0,6)) return null;
    }
    return Engine.titleEntries(info.title).filter(e=>e.name.includes('/res/string/js_font_'));
  }

  function installDoc(doc) {
    if(active)for(const a of active.atlases)a.reader?.dispose();
    active=doc;
    if(!doc.info.issues.length)for(const a of doc.atlases)a.reader=PreviewScene.read(doc.blocks,a);
    seconds=36634;
    show('start',false); show('doc',true); show('toolbar',true);
    const {name,info,entries,atlases}=doc;
    put('name',name); $('name').title=name;
    put('meta','原包 '+size(doc.bytes.length)+'  ·  '+doc.blocks.length+' 个区块  ·  '+entries.length+' 个条目');
    put('title',info.title||'未识别');
    doc.titlePatch=titlePatch(doc);
    doc.fillTitle=false;
    show('title-option',!!doc.titlePatch);
    const edit=atlases.some(a=>a.editable);
    $('send').disabled=!edit;
    $('send').title=edit?'传到手机预览，并在电脑确认安装到手表':'只读或结构异常的表盘不可传输';
    put('status',edit?'可编辑':'只读');
    $('status').classList.toggle('bv-good',edit);
    put('structure',info.issues.length?'存在异常':'通过');
    put('script',info.hasScript?'已隔离':'未检测到');
    for (const dim of [false,true]) {
      const entry=atlases.find(a=>a.dim===dim);
      put(dim?'dim':'lit',entry ? entry.pngs.length ? entry.pngs.length+' 张' : '不可解析' : '无');
    }
    put('id',info.id || '未找到');
    put('package-label',info.packageName&&!info.oronReady?'包名（未验证）':'包名');
    put('package',info.packageName || '未找到');
    const warnings=[...info.issues];
    if (!doc.exact) warnings.push('原包无法无损还原，已禁用编辑。');
    put('warning',warnings.join(' ').slice(0,480)); show('warning',warnings.length);
    const list=$('entries');list.textContent='';
    put('total',entries.length);
    for (const entry of entries.slice(0,200)) {
      const li=el('li'); li.append(el('span',entry.name),el('span',size(entry.data.length)));list.append(li);
    }
    if (entries.length>200) list.append(el('li','只展示前 200 项'));
    list.parentElement.open=false;
    const img=$('preview');
    if (img.src) URL.revokeObjectURL(img.src);
    img.removeAttribute('src');
    if (doc.preview) {
      img.onerror=()=>{ if (active===doc) {doc.preview=null;mode=bestMode();draw();} };
      img.src=makeURL(doc.preview);
    }
    const tabs=$('tabs');tabs.textContent='';
    for (const a of atlases) {
      const btn=el('button',dimText(a.dim));btn.type='button';
      btn.onclick=()=>{
        if (busy || active!==doc) return;
        doc.atlas=a;
        mode=a.reader?'face':a.pngs.length?'single':'cover';
        render();
      };
      tabs.append(btn);
    }
    show('tabs',atlases.length);
    mode=bestMode();
    for (const panel of root.querySelectorAll('.bv-left,.bv-right,#bv-doc')) panel.scrollTop=0;
    render();
  }

  const currentPNG=(a,i)=>a.edits.get(i)||a.pngs[i];
  function moveXY(a,item) {
    const [dx,dy]=a.shift.get(groupFor[item.key])||[0,0];
    return [item.x+dx,item.y+dy];
  }
  function bestMode() {
    if (active.atlas && active.atlas.reader) return 'face';
    if (active.preview) return 'cover';
    return active.atlas && active.atlas.pngs.length ? 'single' : 'none';
  }
  function refreshClock() {
    $('time').value=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(pad).join(':');
    $('range').value=Math.floor(seconds/60);
    for (const btn of root.querySelectorAll('[data-bv-time]')) btn.setAttribute('aria-pressed',String(+btn.dataset.bvTime===seconds-seconds%60));
  }
  function setTime(t) {
    if (Number.isFinite(t) && t>=0 && t<86400) {
      seconds=Math.floor(t);refreshClock();draw();
    } else refreshClock();
  }
  async function draw() {
    const run=++renderSerial, a=active.atlas;
    if ((mode==='face' && !(a&&a.reader)) || (mode==='cover' && !active.preview) || (mode==='single' && !(a&&a.pngs.length))) mode=bestMode();
    for (const [id,key,ok] of [['sim','face',a&&a.reader],['original','cover',active.preview],['single','single',a&&a.pngs.length]]) {
      $(id).disabled=!ok;
      $(id).setAttribute('aria-pressed',String(mode===key));
    }
    $('watch').classList.toggle('bv-flat',mode==='single');
    show('noimg',mode==='none');show('face',mode==='face');
    show('preview',mode==='cover');show('single-image',mode==='single');
    show('clock',mode==='face');
    if (mode==='none') {put('caption','只能查看文件结构');return;}
    if (mode==='cover') {put('caption','原包封面 · 不随素材修改或亮息屏切换更新');return;}
    if (mode==='single') {
      $('single-image').src=$('focus-img').src;
      const {w,h}=a.dims[a.index];
      put('caption',dimText(a.dim)+' · '+assetTitle(a,a.index)+' · '+w+' × '+h+' px');return;
    }
    const canvas=el('canvas');canvas.width=468;canvas.height=468;
    try {
      await a.reader.draw(canvas,new Date(2026,8,24,0,0,seconds),{steps:6580,battery:82},i=>currentPNG(a,i));
      if(run!==renderSerial)return;
      const out=$('face').getContext('2d');out.drawImage(canvas,0,0);
      put('caption',dimText(a.dim)+'布局模拟'+(a.reader.fields.includes('date')?' · 示例日期 9 月 24 日':'')+' · 导出时保留原封面');
    } catch (_) {
      if (run===renderSerial) {
        mode=active.preview?'cover':'single';
        draw();notice('某张素材无法解码，已切换预览。',true);
      }
    }
  }
  function assetTitle(a,i) {
    const m=a.meta[i];
    if (m.role==='extra') return '素材 #'+(i+1);
    if (m.role==='time' || m.role==='date') return roles[m.role]+' '+m.k;
    return roles[m.role]+(m.n>1?' · '+(m.k+1)+' / '+m.n:'');
  }
  function selectAsset(a,i,look) {
    a.index=i;
    if (look) {
      const {role,k,n}=a.meta[i], hour=Math.floor(seconds/3600);
      if (a.scene && role==='hour') seconds=(hour>=12?43200:0)+Math.round(k*720/n)%720*60+seconds%60;
      if (a.scene && role==='min') seconds=hour*3600+60*k+seconds%60;
      if (a.scene && role==='second') seconds=Math.floor(seconds/60)*60+k;
      if (mode!=='single' && a.reader) mode='face';
      if (!a.reader) mode='single';
    }
    gallery(a);refreshClock();draw();
  }
  function gallery(a) {
    for (const url of thumbURLs) URL.revokeObjectURL(url);
    thumbURLs=[];
    const grid=$('thumbs'); grid.textContent='';
    if (!a || !a.pngs.length) return;
    const ids=a.categories[a.filter], start=Math.floor(ids.indexOf(a.index)/pageSize)*pageSize, end=Math.min(start+pageSize,ids.length);
    for (const i of ids.slice(start,end)) {
      const btn=el('button'),img=el('img');
      btn.type='button';btn.setAttribute('aria-pressed',String(i===a.index));
      btn.title=assetTitle(a,i)+' · '+a.dims[i].w+' × '+a.dims[i].h+(a.edits.has(i)?' · 已修改':'');
      btn.setAttribute('aria-label',btn.title);
      img.alt='';img.src=makeURL(currentPNG(a,i));thumbURLs.push(img.src);
      btn.append(img,el('span',String(i+1)));
      if (a.edits.has(i)) btn.classList.add('bv-changed');
      btn.onclick=()=>{if(!busy){selectAsset(a,i,true);}};
      grid.append(btn);
      if (a.index===i) $('focus-img').src=img.src;
    }
    $('prev').disabled=start===0;$('next').disabled=end===ids.length;
    put('page',(start+1)+' – '+end+' / '+ids.length+' 张');
    put('item',assetTitle(a,a.index)+(a.edits.has(a.index)?' · 已修改':''));
    const {w,h}=a.dims[a.index];
    put('dimensions',w+' × '+h+' px · '+size(currentPNG(a,a.index).length));
    $('reset').disabled=!a.edits.has(a.index);
    const role=a.meta[a.index].role, n=a.categories[role].length;
    $('batch').checked=false;
    show('batch-row',n>1 && n<=256 && role!=='extra');
    put('batch-label','填色应用到整组'+roles[role]+'（'+n+' 张）');
  }
  function changes() {
    return active.atlases.reduce((total,a)=>total+a.edits.size+a.shift.size,active.fillTitle?1:0);
  }
  function showOffset() {
    const [dx,dy]=active.atlas.shift.get($('group').value)||[0,0];
    $('x').value=dx;$('y').value=dy;
    $('center').disabled=dx===0&&dy===0;
  }
  function refresh() {
    const count=changes();
    $('fill-title').checked=active.fillTitle;
    put('modified',count?'已改 '+count+' 项':'未修改');
    $('undo').disabled=!active.history.length;$('revert').disabled=!count;
    put('save-label',count?'导出修改副本':'导出副本');
    put('foot-note',count?'保留原包 ID 和封面 · 导出前会重新校验':'导出副本不会覆盖原文件');
  }
  function render() {
    const a=active.atlas, available=a&&a.pngs.length, editable=a&&a.editable;
    const list=$('tabs').children;
    active.atlases.forEach((v,i)=>list[i].setAttribute('aria-pressed',String(v===a)));
    show('gallery',available);show('focus',available);show('unknown',!available);
    show('tools',editable);show('reset',editable);show('readonly',!editable);show('move',editable&&a.scene);
    const capabilities=$('abilities');capabilities.textContent='';
    for (const [key,yes] of [['查看原包封面',active.preview],['查看分层图片',available],['替图与改色',editable],['模拟走时',a&&a.reader],['移动组件',a&&a.scene]]) {
      const row=el('div'),indicator=el('span');
      indicator.innerHTML=yes?symbols.yes:symbols.no;
      indicator.title=yes?'支持':'不可用';
      indicator.setAttribute('aria-label',indicator.title);
      if (yes) indicator.className='bv-good';
      row.append(el('span',key),indicator);capabilities.append(row);
    }
    put('reason',!a?'未找到受支持的图集。':a.reason||(a.scene?'可移动已识别的组件。亮屏、息屏分别编辑。':a.reader?'上手预览可试走时与数据。当前布局仅能改图。':'未识别完整布局。预览仅显示原包封面。'));
    gallery(a);
    if (available) {
      const cat=$('category');cat.textContent='';
      for (const [key,label] of Object.entries(roles)) {
        if(a.categories[key]) cat.add(new Option(label+' · '+a.categories[key].length,key));
      }
      cat.value=a.filter;
    }
    if (a&&a.scene) {
      const group=$('group'), old=group.value;group.textContent='';
      for (const g of a.scene.groups) group.add(new Option(palette[g],g));
      if (a.scene.groups.includes(old)) group.value=old;
      showOffset();
    }
    refreshClock();draw();refresh();
  }

  async function tintOne(a,i,input,color) {
    const {w,h}=a.dims[i];
    if (!a.editable) fail('此图集仅支持查看。');
    if (input && input.size>12*MiB) fail('替换图片不能超过 12 MB。');
    const bytes=input ? new Uint8Array(await input.arrayBuffer()) : currentPNG(a,i);
    const meta=imageInfo(bytes,!input);
    const img=await imageFrom(bytes,meta.mime);
    const canvas=el('canvas'); canvas.width=w; canvas.height=h;
    const ctx=canvas.getContext('2d'), sw=img.naturalWidth, sh=img.naturalHeight;
    const ratio=Math.max(w/sw,h/sh);
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(img,(w-sw*ratio)/2,(h-sh*ratio)/2,sw*ratio,sh*ratio);
    if (!input) {
      ctx.globalCompositeOperation='source-in';
      ctx.fillStyle=color;
      ctx.fillRect(0,0,w,h);
    }
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if (!blob) fail('图片编码失败，请换一张图片。');
    const png=new Uint8Array(await blob.arrayBuffer());
    const dims=imageInfo(png,true);
    if (dims.w!==w || dims.h!==h) fail('生成图片与原尺寸不一致。');
    return png;
  }


  function remember(a,field,key,pairs) {
    const h=active.history;
    h.push({a,field,key,pairs:pairs||[[key,a[field].get(key)]]});
    const weight=()=>h.reduce((sum,e)=>sum+e.pairs.reduce((s,p)=>s+(p[1]&&p[1].byteLength||0),0),0);
    while(h.length>32 || (h.length>1&&weight()>24*MiB))h.shift();
  }
  function replaceSeveral(a,pairs) {
    let total=active.bytes.length;
    for(const v of active.atlases) for(const [j,b] of v.edits) total+=b.length-v.pngs[j].length;
    const edits=pairs.filter(([i,png])=>!same(png,currentPNG(a,i)));
    if(!edits.length) return;
    for(const [i,png] of edits) total+=png.length-currentPNG(a,i).length;
    if(total>maxBin)fail('处理后超过 32 MB，请缩小素材或减少帧数。');
    remember(a,'edits',a.index,edits.map(([i])=>[i,a.edits.get(i)]));
    for(const [i,png] of edits) {
      if(same(png,a.pngs[i])) a.edits.delete(i);
      else a.edits.set(i,png);
    }
    if(mode==='cover') mode=a.reader?'face':'single';
    render();
  }
  async function changeImage(input) {
    const a=active.atlas, i=a.index;
    if(!a.editable)fail('当前图集只读。');
    const ids=!input&&$('batch').checked&&!$('batch-row').hidden?a.categories[a.meta[i].role]:[i];
    const color=$('tint').value,pairs=[];
    let weight=0;
    for(const j of ids) {
      if(ids.length>1&&pairs.length%5===0) notice('正在为素材填色  '+(pairs.length+1)+' / '+ids.length);
      const png=await tintOne(a,j,input,color);
      if((weight+=png.length)>maxBin)fail('整组素材超出容量限制，已取消修改。');
      pairs.push([j,png]);
    }
    notice('');replaceSeveral(a,pairs);
  }

  function shift(reset) {
    const a=active.atlas, key=$('group').value;
    const dx=reset?0:$('x').valueAsNumber, dy=reset?0:$('y').valueAsNumber;
    const prev=a.shift.get(key)||[0,0];
    if (prev[0]===dx && prev[1]===dy) return;
    const valid=[dx,dy].every(v=>Number.isInteger(v)&&Math.abs(v)<=468) &&
      a.scene.obj.items.filter(item=>groupFor[item.key]===key).every(item=>{
        const {w,h}=a.dims[item.ids[0]], x=item.x+dx,y=item.y+dy;
        return x>=0 && y>=0 && (isHand(item) ? x<468&&y<468 : x+w<=468&&y+h<=468);
      });
    if (!valid) {showOffset(); notice('偏移量必须为整数，且不能把组件移出画布。',true);return;}
    notice('');remember(a,'shift',key);
    if (dx||dy) a.shift.set(key,[dx,dy]);else a.shift.delete(key);
    mode='face';showOffset(); draw(); refresh();
  }

  function undo() {
    const h=active.history.pop();
    if(!h)return;
    if(h.field==='title') {
      active.fillTitle=h.key;
      refresh();return;
    }
    const a=active.atlas=h.a;
    if(h.field==='all') {
      active.fillTitle=h.fillTitle;
      for(const [v,edits,shift] of h.snap){v.edits=edits;v.shift=shift;}
      render();return;
    }
    const map=a[h.field];
    for (const [key,previous] of h.pairs) {
      if(previous===undefined)map.delete(key);
      else map.set(key,previous);
    }
    if(h.field==='edits'){
      a.index=h.key;
      if(!a.categories[a.filter].includes(a.index))a.filter='all';
    }
    mode=a.reader?'face':'single';
    render();
    if(h.field==='shift'){$('group').value=h.key;showOffset();}
  }

  function exportBin() {
    if (!changes()) return active.bytes;
    const modified=new Map();
    for (const a of active.atlases) {
      if (a.edits.size) {
        const pngs=a.pngs.map((_,i)=>currentPNG(a,i)), next=Engine.packAtlas(pngs,a.w,a.h);
        const check=Engine.parseAtlas(next);
        if (check.length!==pngs.length || check.some((p,i)=>!same(p,pngs[i]))) fail('图集回读不一致，已取消保存。');
        modified.set(a.path,next);
      }
      if (a.shift.size) {
        const obj=a.scene.obj;
        const items=obj.items.map(item=>{
          const [x,y]=moveXY(a,item);
          return {...item,x,y};
        });
        const json=JSON.stringify({...obj,items});
        for (const record of a.scene.records) modified.set(record.path,new TextEncoder().encode(record.prefix+json+record.tail));
      }
    }
    const blocks=active.blocks.map(b=>({...b,entries:b.entries.map(e=>({...e,data:modified.get(e.name)||e.data}))}));
    if (active.fillTitle) {
      const names=new Set(active.titlePatch.map(e=>e.name));
      blocks[0].entries=blocks[0].entries.filter(e=>!names.has(e.name)).concat(active.titlePatch);
      blocks[0].entries.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
    }
    const out=Engine.pack(blocks);
    if (out.length>maxBin) fail('输出超过 32 MB，已取消保存。');
    const check=Engine.parse(out), meta=Engine.inspect(out);
    if (active.fillTitle && (meta.title!==active.info.title || meta.titleLayout!=='complete')) {
      fail('名称资源回读不一致，已取消导出。');
    }
    if (meta.packageName!==active.info.packageName || meta.id!==active.info.id || meta.oronReady!==active.info.oronReady ||
        meta.issues.some(issue=>!active.info.issues.includes(issue)) || check.length!==blocks.length ||
        blocks.some((b,i)=>b.version!==check[i].version || b.entries.length!==check[i].entries.length ||
          b.entries.some((e,j)=>e.name!==check[i].entries[j].name || !same(e.data,check[i].entries[j].data)))) {
      fail('重新解析后的包名或条目不一致，已取消保存。');
    }
    return out;
  }

  async function deliver() {
    const out=exportBin();
    const title=active.name.replace(/\.bin$/i,'').replace(/[^a-zA-Z0-9._\u4e00-\u9fff-]/g,'_').slice(0,108)||'watchface';
    await FaceIO.save(title+(changes()?'-edited':'-copy')+'.bin','application/octet-stream',out);
  }
  async function load(bytes,name) {
    init();
    if (!root) return false;
    return task(()=>installDoc(prepare(bytes,name)));
  }
  function loadFile(file) {
    if (!file) return;
    task(async()=>{
      if(file.size>maxBin || !file.size)fail('请选择 32 MB 以内的非空 .bin 文件。');
      if(!/\.bin$/i.test(file.name))fail('请选择 .bin 格式的 OPPO 表盘文件。');
      installDoc(prepare(await file.arrayBuffer(),file.name));
    });
  }
  function bind() {
    function on(id,fn){$(id).addEventListener('click',()=>{if(!busy)fn();});}
    function pick(id){$(id).value='';$(id).click();}
    on('back',()=>{root.classList.remove('bv-drag');dragDepth=0;notice('');window.closeBinView();});
    on('drop',()=>pick('file'));on('another',()=>pick('file'));
    $('file').onchange=()=>loadFile($('file').files[0]);
    $('image').onchange=()=>{const input=$('image').files[0]; if(input)task(()=>changeImage(input));};
    on('replace',()=>pick('image'));on('colorize',()=>task(()=>changeImage(null)));
    $('tint').oninput=()=>put('hex',$('tint').value.toUpperCase());
    on('reset',()=>task(()=>{const a=active.atlas;replaceSeveral(a,[[a.index,a.pngs[a.index]]]);}));
    function page(step) {
      const a=active.atlas,ids=a.categories[a.filter],n=Math.floor(ids.indexOf(a.index)/pageSize);
      selectAsset(a,ids[(n+step)*pageSize],false);
    }
    on('prev',()=>page(-1));on('next',()=>page(1));
    $('category').onchange=()=>{
      if(busy)return;
      const a=active.atlas; a.filter=$('category').value;
      selectAsset(a,a.categories[a.filter][0],false);
    };
    $('group').onchange=showOffset;
    $('x').onchange=$('y').onchange=()=>{if(!busy)shift(false);};
    on('center',()=>shift(true));on('undo',undo);
    $('fill-title').onchange=()=>{
      if(busy || !active?.titlePatch) { $('fill-title').checked=!!active?.fillTitle;return; }
      remember(active.atlas,'title',active.fillTitle,[]);
      active.fillTitle=$('fill-title').checked;
      refresh();
    };
    on('revert',()=>{
      const a=active.atlas;
      remember(a,'all',a.index,[]);
      const step=active.history.at(-1);
      step.fillTitle=active.fillTitle;
      active.fillTitle=false;
      step.snap=active.atlases.map(v=>[v,new Map(v.edits),new Map(v.shift)]);
      step.pairs=step.snap.flatMap(v=>[...v[1]]);
      for(const v of active.atlases) {v.shift.clear();v.edits.clear();}
      render();
    });
    on('save',()=>task(deliver));
    on('send',()=>{
      if(!active?.atlases.some(a=>a.editable))return;
      UsbClient.open({title:(changes()?'已修改 · ':'')+active.name,imported:true,
        build:()=>exportBin(),secondary:()=>task(deliver)})
    });
    on('try',()=>{if(active)window.previewImported(active,seconds)});
    for (const [id,key] of [['sim','face'],['original','cover'],['single','single'],['focus-image','single']]) {
      on(id,()=>{mode=key;draw();});
    }
    $('range').oninput=()=>setTime(+$('range').value*60);
    $('time').onchange=()=>setTime($('time').valueAsNumber/1000);
    for(const b of root.querySelectorAll('[data-bv-time]'))b.onclick=()=>setTime(+b.dataset.bvTime);
    root.addEventListener('dragenter',e=>{e.preventDefault();e.stopPropagation();dragDepth++;root.classList.add('bv-drag');});
    root.addEventListener('dragover',e=>{e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='copy';});
    root.addEventListener('dragleave',()=>{if(--dragDepth<=0){root.classList.remove('bv-drag');dragDepth=0;}});
    root.addEventListener('drop',e=>{
      e.preventDefault();e.stopPropagation();dragDepth=0;root.classList.remove('bv-drag');
      const file=e.dataTransfer.files[0];
      if(file && active && active.atlas && active.atlas.editable && e.target.closest('#bv-focus') && !/\.bin$/i.test(file.name))task(()=>changeImage(file));
      else loadFile(file);
    });
  }
  window.BinView=Object.freeze({init,load,prepare});
})();


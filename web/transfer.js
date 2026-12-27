// Local-only illustration. The host controls the preview pixels, phase and progress.
(() => {
  'use strict';
  const phases = new Set(['review','transfer','install','done','paused']);
  const style = `
  .s2ta {
    --ta-hot:#ff7846; --ta-glow:#ff784660;
    position:relative; display:block; width:100%; aspect-ratio:1;
    pointer-events:none; isolation:isolate; overflow:hidden;
    user-select:none; -webkit-user-select:none;
  }
  .s2ta * {box-sizing:border-box}
  .s2ta .ta-box,.s2ta .ta-pulse,.s2ta .ta-ring {
    display:block; position:absolute; inset:0; width:100%; height:100%;
  }
  .s2ta .ta-box {transform:scale(.735);transition:transform .52s cubic-bezier(.22,.8,.29,1)}
  .s2ta[data-phase=review] .ta-box {transform:scale(.925)}
  .s2ta .ta-frame {
    width:100%; height:136.666667%; position:absolute; top:50%; left:0;
    transform:translateY(-50%);
    filter:drop-shadow(0 7px 8px #0009);
    mask-image:linear-gradient(transparent 0%,#000 16%,#000 84%,transparent 100%);
    transition:mask-size .5s;
  }
  .s2ta[data-phase=review] .ta-frame {mask-image:linear-gradient(transparent 10.5%,#000 20%,#000 80%,transparent 89.5%)}
  .s2ta .ta-glass {
    position:absolute; inset:11%; border-radius:50%; overflow:hidden; background:#000;
    box-shadow:0 0 0 .8px #050607;
  }
  .s2ta .ta-glass::after {
    content:""; position:absolute; inset:0; border-radius:50%; pointer-events:none;
    box-shadow:inset 0 3px 5px #0003,inset 0 0 1px #0006;
    background:linear-gradient(138deg,#ffffff10,transparent 43%);
  }
  .s2ta .ta-glass canvas {display:block; width:100%; height:100%}
  .s2ta .ta-pulse {
    background:radial-gradient(circle closest-side,transparent 45%,var(--ta-glow) 72%,transparent 97%);
    opacity:.45; transition:opacity .42s;
  }
  .s2ta .ta-ring {overflow:visible; color:var(--ta-hot); transition:opacity .32s,transform .5s,color .42s}
  .s2ta[data-phase=review] :is(.ta-ring,.ta-pulse) {opacity:0; transform:scale(.93)}
  .s2ta .ta-trace {filter:drop-shadow(0 0 3px var(--ta-glow))}
  .s2ta .ta-dot {filter:drop-shadow(0 0 3px var(--ta-hot))}
  .s2ta .ta-flux,.s2ta .ta-wave,.s2ta .ta-dot {opacity:0}
  .s2ta:is([data-phase=transfer],[data-phase=install]) .ta-dot {opacity:1}
  .s2ta[data-phase=transfer] .ta-flux {opacity:1; transform-origin:center; animation:s2ta-orbit 3.2s linear infinite}
  .s2ta[data-phase=install] .ta-wave {animation:s2ta-wave 1.1s cubic-bezier(.33,0,.2,1) infinite;transform-origin:center}
  .s2ta:is([data-phase=transfer],[data-phase=install]) .ta-pulse {animation:s2ta-breathe 2.2s ease-in-out infinite}
  .s2ta[data-phase=paused] {--ta-hot:#ffb65d;--ta-glow:#ff9e4655}
  .s2ta[data-phase=done] {--ta-hot:#60d5a0;--ta-glow:#52e59f61}
  .s2ta .ta-status {
    position:absolute; display:block; width:16%; height:16%; top:72.2%; left:72.2%;
    border-radius:50%; background:var(--ta-hot); color:#0e1715;
    box-shadow:0 0 0 4px #131416,0 3px 9px #0005; transform:scale(0);
  }
  .s2ta .ta-status path {display:none}
  .s2ta:is([data-phase=done],[data-phase=paused]) .ta-status {transform:scale(1);animation:s2ta-pop .47s cubic-bezier(.16,.9,.25,1.4)}
  .s2ta[data-phase=done] .ta-good {display:block;stroke-dasharray:1;animation:s2ta-tick .32s .12s both}
  .s2ta[data-phase=paused] .ta-stop {display:block}
  #phone[data-state=error] .s2ta[data-phase=paused] .ta-stop {display:none}
  #phone[data-state=error] .s2ta[data-phase=paused] .ta-warning {display:block}
  @keyframes s2ta-pop {from {transform:scale(.1);opacity:0}to{transform:scale(1);opacity:1}}
  @keyframes s2ta-tick {from {stroke-dashoffset:1}to{stroke-dashoffset:0}}
  @keyframes s2ta-orbit {to {transform:rotate(360deg)}}
  @keyframes s2ta-wave {0% {transform:scale(.92);opacity:0}30% {opacity:.8}100% {transform:scale(1.1);opacity:0}}
  @keyframes s2ta-breathe {0%,100% {opacity:.38}50% {opacity:.78}}
  @media (prefers-reduced-motion:reduce) {
    .s2ta * {transition:none!important;animation:none!important}
    .s2ta .ta-flux {opacity:0!important}
  }`;
  const indices=Array.from({length:60},(_,i)=>
    '<path transform="rotate('+i*6+' 150 150)" d="M150 10v'+(i%5?2.5:5)+'" opacity="'+(i%5?.17:.5)+'"/>'
  ).join('');
  const sparks=[0,120,240].map(angle=>
    '<g transform="rotate('+angle+' 150 150)">'+
    '<path d="M117 34.6 A120 120 0 0 1 150 30" fill="none" stroke="currentColor" stroke-width="1.5" opacity=".47"/>'+
    '<circle cx="150" cy="30" r="2.2" fill="#ffdfbe"/>'+
    '<circle cx="110" cy="36.9" r="1.3" fill="currentColor"/>'+
    '<circle cx="103" cy="39.6" r=".9" fill="currentColor" opacity=".6"/></g>'
  ).join('');
  function mount(el){
    const node=document.createElement('div');
    node.className='s2ta';
    node.setAttribute('aria-hidden','true');
    node.dataset.phase='review';
    node.innerHTML=`
      <style>${style}</style>
      <div class="ta-pulse"></div>
      <div class="ta-box">
        <div class="ta-frame">${window.s2Case('#fa7638')}</div>
        <div class="ta-glass"><canvas width="468" height="468"></canvas></div>
      </div>
      <svg class="ta-ring" viewBox="0 0 300 300" fill="none">
        <g stroke="#e7ebed" stroke-width="1.3" stroke-linecap="round">${indices}</g>
        <circle cx="150" cy="150" r="128" stroke="#141517" stroke-width="8" opacity=".72"/>
        <circle cx="150" cy="150" r="128" stroke="#474a4e" stroke-width="3"/>
        <circle class="ta-wave" cx="150" cy="150" r="128" stroke="currentColor" stroke-width="1.5"/>
        <circle class="ta-trace" cx="150" cy="150" r="128" transform="rotate(-90 150 150)"
                pathLength="1" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"
                stroke-dasharray="1 1" stroke-dashoffset="1"/>
        <circle class="ta-dot" cx="150" cy="22" r="4.1" stroke="currentColor" stroke-width="2" fill="#fff6eb"/>
        <g class="ta-flux">${sparks}</g>
      </svg>
      <svg class="ta-status" viewBox="0 0 40 40" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round">
        <path class="ta-good" pathLength="1" d="M10.8 20.5l6.4 6.2 12.7-13.3" stroke-width="3.6"/>
        <path class="ta-stop" d="M16 13v14M24 13v14" stroke-width="4"/>
        <path class="ta-warning" d="M20 10.5v12M20 29v.1" stroke-width="4"/>
      </svg>`;
    el.appendChild(node);
    const canvas=node.querySelector('canvas'),trace=node.querySelector('.ta-trace'),dot=node.querySelector('.ta-dot');
    let previous=-1;
    function update(progress,phase='review'){
      if(!phases.has(phase))phase='review';
      if(node.dataset.phase!==phase)node.dataset.phase=phase;
      const amount=phase==='done'?1:phase==='review'?0:Math.min(1,Math.max(0,Number(progress)||0));
      if(amount===previous)return;
      previous=amount;
      trace.setAttribute('stroke-dashoffset',String(1-amount));
      dot.setAttribute('transform','rotate('+amount*360+' 150 150)');
    }
    function destroy(){node.remove()}
    return {canvas,update,destroy};
  }
  window.TransferArt=Object.freeze({mount});
})();

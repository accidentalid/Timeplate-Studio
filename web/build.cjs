'use strict';
const fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const modules=['engine','faces','art','sport','case','compile','icons','panels','scene-reader','sources','usb-client','binview','try-on','app',
  'studio/surfaces','studio/celestial','studio/cycles','studio/model','studio/palette','studio/designs','studio/digits','studio/fonts','studio/handcraft','studio/draw','studio/files','studio/history','studio/reader','studio/pack','studio/panels','studio/workspace','studio/canvas','studio/layer-sort','studio/projects','studio/dialogs','studio/editor'];
const notices=fs.readdirSync(path.join(__dirname,'licenses')).sort((a,b)=>a.toLowerCase()<b.toLowerCase()?-1:1).map(n=>read('licenses/'+n)).join('\n\n');
const watch=read('studio/runtime.js');
const cycleIndex=watch.match(/\/\/ BEGIN CYCLE\s+([\s\S]+?)\/\/ END CYCLE/)[1];
const cycles=read('studio/cycles.js').replace('/* WATCH_INDEX */',()=>cycleIndex);
if(!process.argv.includes('--mobile')){
const fonts=require('./builtin-fonts.cjs');
const desktopSource=n=>{
  if(n==='studio/cycles')return cycles;
  const src=read(n+'.js');
  if(n==='icons')return src.replace('const p={',()=> 'const p={\n'+read('studio/icons.inc'));
  // These classic renderers also run on the unchanged companion.
  if(['art','sport','faces'].includes(n))return src.replaceAll('Arial Black','TP Inter')
    .replaceAll('Arial','TP Inter').replaceAll('Georgia','TP Serif').replaceAll('Consolas','TP Mono');
  return src;
};
const credits=[read('../NOTICE'),read('../LICENSE'),notices,fonts.notices].join('\n\n');
const js='/*TIMEPLATE_TOKEN*/\nwindow.NOTICES='+JSON.stringify(credits)+';\n'+fonts.bootstrap+modules.map(desktopSource).join('\n;\n')
  .replace('__WATCH_SCRIPT__',()=>JSON.stringify(read('watch-runtime.js')))
  .replace('__STUDIO_WATCH__',()=>JSON.stringify(watch));
new Function(js);
const css=read('desk.css')+'\n'+read('binview.css')+'\n'+read('try-on.css')+'\n'+read('usb-client.css')+'\n#notice{z-index:1005}\n';
const html=read('desk.tpl.html').replace('<!--STUDIO-->',()=>read('studio/editor.tpl.html')).replace('/*CSS*/',()=>css+read('studio/editor.css')+'\n'+read('studio/projects.css')).replace('/*ALL*/',()=>js.replace(/<\/script/ig,'<\\/script'));
fs.writeFileSync(path.join(__dirname,'index.html'),html);
console.log('S2 Studio · '+Buffer.byteLength(html)+' bytes');
}
if(!process.argv.includes('--desktop')){
const phoneModules=['engine','faces','art','sport','case','icons','scene-reader','sources','binview','transfer','mobile'];
const phoneJS='window.NOTICES='+JSON.stringify(notices)+';\n'+cycles+'\n;\n'+phoneModules.map(n=>read(n+'.js')).join('\n;\n');
new Function(phoneJS);
const mobile=read('mobile.tpl.html').replace('/*CSS*/',()=>read('mobile.css')).replace('/*ALL*/',()=>phoneJS.replace(/<\/script/ig,'<\\/script'));
fs.writeFileSync(path.join(__dirname,'mobile.html'),mobile);
console.log('S2 Mobile · '+Buffer.byteLength(mobile)+' bytes');
}

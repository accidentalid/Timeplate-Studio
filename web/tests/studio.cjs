'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright'),runtime=require('./studio-runtime.cjs');
const base=path.resolve(__dirname,'../..'),out=path.join(base,'test-results/studio');
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 const p=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
 const failures=[],log=[];
 const check=page=>{
   page.on('pageerror',e=>{console.error(e);failures.push(e.message)});
   page.on('request',r=>{if(!/^(?:file|data|blob|about):/.test(r.url()))failures.push(r.url())});
   page.on('console',e=>{if(e.type()==='error')log.push(e.text().slice(0,140))});
   page.setDefaultTimeout(12000)
 };
 check(p);
 const shot=name=>p.screenshot({path:path.join(out,name+'.png')});
 const click=sel=>p.locator(sel).first().click(),get=sel=>p.locator(sel).first().innerText();
 const cmd=(op,id)=>click('[data-cmd="'+op+'"]'+(id===undefined?'':'[data-id="'+id+'"]'));
 const field=k=>'#st-props [data-k="'+k+'"]';
 const tab=k=>click('[data-st-tab="'+k+'"]');
 const insert=async id=>{await tab('add');await cmd('insert',id)};
 const kin=async(k,v)=>{await p.fill(field(k),String(v));await p.press(field(k),'Enter')};
 const choose=(k,v)=>p.selectOption(field(k),String(v));
 const state=()=>p.evaluate(()=>StudioWorkspace.s.doc);
 const pick=()=>p.evaluate(()=>StudioWorkspace.selected());
 const closed=()=>p.waitForSelector('#st-modal',{state:'hidden'});
 const name=title=>p.waitForFunction(v=>document.getElementById('st-title').textContent===v,title);
 const pixels=()=>p.evaluate(()=>Packager.crc(Packager.png(document.querySelector('#st-face'))));
 const fresh=async(kind,title)=>{
   await click('#st-new');await p.fill('#st-name',title);await cmd('kind',kind);await cmd('create');await closed();await name(title)
 };
 const download=async(action,key)=>{
   const [dl]=await Promise.all([p.waitForEvent('download',{timeout:35000}),action()]);
   const file=path.join(out,key+path.extname(dl.suggestedFilename()));
   await dl.saveAs(file);return {file,name:dl.suggestedFilename(),bytes:fs.readFileSync(file)}
 };
 const build=async key=>{
   await click('#st-export');const pkg=await download(()=>cmd('export-bin'),key);
   await p.waitForSelector('#st-modal [data-cmd=review]');
   const report=runtime(pkg.bytes);assert.equal(pkg.name,report.info.packageName+'.bin');
   return {...pkg,...report}
 };
 const finger=async(x,y)=>{const b=await p.locator('#st-board').boundingBox();return [b.x+x*b.width/468,b.y+y*b.height/468]};
 const slide=async(from,to)=>{
   await p.mouse.move(...await finger(...from));await p.mouse.down();
   await p.mouse.move(...await finger(...to),{steps:8});await p.mouse.up()
 };
 const fileURL=name=>pathToFileURL(path.join(base,'web',name+'.html')).href;
 try{
  await p.goto(fileURL('index'));
  await name('远航计时');assert.equal((await state()).layers.length,19);
  const defaultId=(await state()).suffix;
  await shot('editor');
  for(const [width,height] of [[820,560],[1000,650],[1280,720],[1440,900]]){
    await p.setViewportSize({width,height});
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const problems=await p.evaluate(()=>{
      const boxes=['.st-top','.st-identity','.st-mode','.st-actions','.st-left','.st-right','.st-middle','.st-toolbar','.st-playbar','#st-props','.st-nav','.st-left-foot','.st-timing','.st-zoom','.st-project-row','#st-fit','#st-send','.st-foot'].map(sel=>{
        const e=document.querySelector(sel),rect=e.getBoundingClientRect();
        return {sel,overflow:e.scrollWidth-e.clientWidth,right:rect.right,left:rect.left,width:rect.width}
      });
      const bad=boxes.filter(b=>b.width&&b.sel!=='#st-props'&&(b.overflow>2||b.right>innerWidth+.5||b.left<-.5));
      for(const [a,b] of [[1,2],[2,3],[11,12]])if(boxes[a].right>boxes[b].left+1)bad.push([boxes[a].sel,boxes[b].sel]);
      return bad
    });
    assert.deepEqual(problems,[],'Layout '+width+' '+JSON.stringify(problems));
    if(width===820)await shot('narrow')
  }
  await tab('add');await shot('palette');await tab('templates');await shot('templates');
  await tab('layers');const initial=await pixels();
  await click('#st-simulate');
  for(const key of ['steps','battery','temp']){
    const before=await pixels();
    await p.fill('[data-sim='+key+']',String({battery:5,steps:13090,temp:-18}[key]));
    assert.notEqual(await pixels(),before,key+' must affect actual rendering')
  }
  await shot('data');await p.check('#st-none');await shot('missing');assert.notEqual(await pixels(),initial);
  await p.fill('[data-readout=steps]','123456');await p.press('[data-readout=steps]','Enter');
  assert.equal(await p.evaluate(()=>StudioWorkspace.s.mock.steps),123456);
  assert(!await p.isVisible('[data-sim=humidity]'));
  await cmd('reset-sim');assert.equal(await pixels(),initial);
  await click('#st-dim');assert.notEqual(await pixels(),initial);await shot('aod');await click('#st-lit');
  await cmd('compare');assert.equal(await p.getAttribute('#try-modes [data-view=pair]','aria-pressed'),'true');
  await p.waitForSelector('#try-sleep canvas');await shot('compare');await click('#try-close');
  await click('#st-design');
  await click('#st-new');await shot('create');await click('#st-modal-close');
  const flagship=await build('marine');
  assert.equal(flagship.info.title,'远航计时');assert(flagship.info.packageName.endsWith(defaultId));
  for(const tag of ['steps','temp','battery_num','hour','min','sec'])assert(flagship.lit.keys.includes(tag));
  await shot('export');await cmd('review');
  await p.waitForSelector('#bv-title');assert.equal(await get('#bv-title'),'远航计时');assert.equal(await get('#bv-structure'),'通过');
  await shot('review');await click('#bv-back');await p.waitForSelector('#st-title');
  assert(!await p.locator('#studio').evaluate(n=>n.inert));
  const mobile=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844}});check(mobile);
  await mobile.goto(fileURL('mobile'));await mobile.setInputFiles('#file',flagship.file);
  await mobile.waitForSelector('#display');assert.match(await mobile.innerText('#title'),/远航计时/);
  await mobile.tap('[data-mode=dim]');await mobile.tap('[data-mode=lit]');
  assert.equal(await mobile.locator('#run,#again').count(),0);
  await mobile.screenshot({path:path.join(out,'phone.png')});await mobile.close();
  console.log('PASS Studio layout, simulator, AOD, wrist preview, BIN review and build 10 mobile layout');
  await fresh('blank','留白练习');assert.equal((await state()).layers.length,0);
  assert((await state()).suffix!==defaultId);
  await click('#st-export');assert(await p.isDisabled('[data-cmd=export-bin]'));assert.match(await get('.st-warn'),/时或分/);
  await click('#st-modal-close');
  await tab('add');
  const board=await p.locator('#st-board').boundingBox();
  await p.locator('[data-cmd=insert][data-id=sWindow]').dragTo(p.locator('#st-board'),{targetPosition:{x:board.width*353/468,y:board.height*.5}});
  let placed=await pick();assert.equal(placed.length,3);
  assert(Math.abs(placed[0].x-353)<=1);assert.equal(placed[0].y,234);
  assert(await p.isVisible('[data-cmd=insert][data-id=hands]'));
  await choose('windowSource','temp');placed=await pick();
  assert.equal(placed[1].content,'TEMP');assert.equal(placed[2].source,'temp');assert.equal(placed[0].groupName,'气温窗口');
  await kin('gw',184);placed=await pick();assert.equal(placed[0].w,184);assert.equal(placed[2].size,40);
  await p.check(field('groupAod'));assert((await pick()).every(o=>o.aod));
  for(let i=0;i<4;i++)await p.keyboard.press('Control+z');
  assert.equal((await state()).layers.length,0);
  await insert('ticks');await kin('count',120);await kin('major',10);
  await insert('numbers');await cmd('omit',2);assert.equal((await pick())[0].skip,4);
  await insert('hands');assert.equal((await pick()).length,4);
  await insert('sWindow');assert.equal((await pick()).length,3);
  await p.fill(field('gx'),'358');await p.click(field('gy'));
  assert(await p.locator(field('gy')).evaluate(e=>e===document.activeElement));
  await kin('gy',234);
  let sel=await pick();assert.deepEqual(sel.map(a=>[a.x,a.y]),[[358,234],[358,222],[358,242]]);
  await insert('tWindow');await kin('gx',108);await kin('gy',234);await insert('bWindow');
  await insert('meter');await choose('source','steps');await choose('dial','segments');
  await kin('goal',11000);await kin('w',406);await kin('h',406);await kin('y',234);await kin('thickness',3);
  await insert('text');await kin('content','STUDIO');await kin('y',116);await kin('size',19);
  await p.fill(field('color')+'.st-hex','a1c4fe');await p.press(field('color')+'.st-hex','Enter');
  assert.equal((await pick())[0].color.toLowerCase(),'#a1c4fe');
  await slide([234,116],[248,128]);sel=await pick();assert(Math.abs(sel[0].x-248)<=1&&Math.abs(sel[0].y-128)<=1);
  await p.keyboard.press('ArrowRight');await p.keyboard.press('Shift+ArrowDown');
  const shifted=(await pick())[0];assert.equal(shifted.x,sel[0].x+1);assert.equal(shifted.y,sel[0].y+10);
  await p.keyboard.press('Control+z');assert.equal((await pick())[0].y,sel[0].y);
  await p.keyboard.press('Control+y');assert.equal((await pick())[0].y,shifted.y);
  await p.keyboard.press('Control+d');await p.keyboard.press('Delete');assert(!(await pick()).length);
  await p.mouse.dblclick(...await finger(358,242));
  assert.equal((await pick())[0]?.source,'steps');assert.equal((await pick()).length,1);assert(await p.isDisabled(field('rotation')));
  await cmd('toggle-lock');await p.keyboard.press('Delete');assert((await pick())[0]?.locked);await cmd('toggle-lock');
  await click('#st-grid');await click('#st-guides');await click('#st-plus');await shot('manual');
  await click('#st-fit');await click('#st-grid');await click('#st-guides');await click('#st-focus');await p.keyboard.press('Escape');
  await tab('assets');
  const pic=path.join(base,'samples/星云时刻/星云时刻.png');
  await p.setInputFiles('#st-import',[pic,pic]);await p.waitForFunction(()=>StudioWorkspace.s.doc.assets.length===2);
  assert.equal((await pick()).length,2);await p.keyboard.press('Control+g');assert((await pick())[0].group);
  await p.keyboard.press('Control+g');assert(!(await pick())[0].group);await p.keyboard.press('Delete');
  await tab('assets');assert.equal(await p.locator('[data-cmd=place]').count(),2);await cmd('remove-asset');
  await cmd('place');await kin('w',76);await kin('x',213);await kin('y',70);
  assert.equal((await pick())[0].h,76);await kin('opacity',22);await kin('rotation',28);
  await cmd('photo-bg');assert.equal((await state()).layers[0].type,'image');assert.equal((await pick())[0].w,468);
  await kin('cropZoom',130);await kin('cropX',25);await choose('clip','ellipse');
  const mask=await pixels();await choose('clip','round');await kin('radius',9);
  await kin('w',281);assert.notEqual(await pixels(),mask);
  await insert('rect');await choose('gradient','linear');await kin('gradientAngle',33);await kin('opacity',32);
  const doc=await state(),suffix=doc.suffix,id=doc.uid;
  const saved=await download(()=>click('#st-save'),'exercise');assert.equal(saved.name,'留白练习.s2face');
  await p.waitForFunction(()=>!StudioWorkspace.s.busy&&!StudioWorkspace.s.dirty);
  const before=await pixels();
  await click('#st-projects');await p.waitForSelector('#st-query');await p.fill('#st-query',suffix);
  assert.equal(await p.locator('#st-recents .st-project-card').count(),1);await shot('library');
  await cmd('recent-copy',id);await closed();assert.notEqual((await state()).suffix,suffix);
  await click('#st-rename');await p.fill('#st-name','复制习作');await cmd('rename-ok');
  const copyID=(await state()).uid;
  await click('#st-projects');await p.waitForSelector('#st-query');await cmd('recent',id);await closed();
  assert.deepEqual(await state(),doc);assert.equal(await pixels(),before);
  await click('#st-projects');await p.waitForSelector('#st-query');await cmd('recent-hide',copyID);
  await cmd('hide-ok',copyID);await p.waitForSelector('#st-query');assert.equal(await p.locator('[data-cmd=recent][data-id="'+copyID+'"]').count(),0);
  await cmd('archived');await p.waitForSelector('[data-cmd=restore][data-id="'+copyID+'"]');await cmd('restore',copyID);
  await p.waitForSelector('[data-cmd=recent][data-id="'+copyID+'"]');
  await click('#st-modal-close');await p.reload();await name('远航计时');
  await click('#st-library');await p.waitForSelector('#st-query');await cmd('recent',id);await closed();
  assert.deepEqual(await state(),doc);assert.equal(await pixels(),before);
  await p.setInputFiles('#st-file',saved.file);await p.waitForFunction(old=>StudioWorkspace.s.doc.uid!==old,id);
  const imported=await state();assert.deepEqual({...imported,uid:id},doc);assert.equal(await pixels(),before);
  const custom=await build('exercise');assert(custom.info.packageName.endsWith(suffix));
  await click('#st-modal-close');console.log('PASS blank to layered watch face, focus, drag, lock, undo, image library, groups, file and app restarts, ID stability');
  const legacy=path.join(base,'samples/星云时刻/星云时刻.s2face');
  await p.setInputFiles('#st-file',legacy);await p.waitForSelector('[data-cmd=old-convert]');await cmd('old-convert');await closed();
  assert.equal((await state()).suffix,'1CE8F082EE');assert.equal((await state()).name,'星云时刻');
  await p.setInputFiles('#st-file',legacy);await p.waitForSelector('[data-cmd=old-classic]');await cmd('old-classic');await closed();
  await p.waitForSelector('#st-convert');await p.waitForFunction(()=>ClassicEditor.getDesign().settings.name==='星云时刻');
  await click('#st-convert');await p.waitForSelector('#st-title');assert.equal((await state()).suffix,'1CE8F082EE');
  await click('#st-classic');await click('#st-return');await name('星云时刻');
  console.log('PASS original editor, v1 opening and layer conversion');
  await fresh('digital','光栅数字');
  await cmd('pick',(await state()).layers[0].id);
  const original=await pixels();await choose('family','segments');assert.notEqual(await pixels(),original);
  const strip=await download(()=>cmd('digits-example'),'glyphs');
  assert.equal(strip.bytes.readUInt32BE(16),600);assert.equal(strip.bytes.readUInt32BE(20),106);
  const [picker]=await Promise.all([p.waitForEvent('filechooser'),cmd('digits-import')]);
  await picker.setFiles(strip.file);await p.waitForFunction(()=>!!StudioWorkspace.selected()[0].digits);
  const ref=(await pick())[0].digits;
  await p.check(field('recolor'));await choose('layout','hms');
  await insert('date');await choose('digits',ref);await kin('y',315);
  await insert('value');await choose('digits',ref);await kin('y',352);
  await insert('hWindow');await kin('gx',165);await insert('rhWindow');await kin('gx',305);await kin('gy',144);
  await click('#st-simulate');await shot('custom-font');
  const sample=await pixels();await p.fill('[data-sim=humidity]','18');assert.notEqual(await pixels(),sample);
  await click('#st-design');const customFile=await download(()=>click('#st-save'),'glyph-project');
  await p.waitForFunction(()=>!StudioWorkspace.s.busy);
  const old=(await state()).uid;await p.setInputFiles('#st-file',customFile.file);
  await p.waitForFunction(last=>StudioWorkspace.s.doc.uid!==last,old);
  assert.equal((await state()).layers.filter(a=>a.digits===ref).length,3);assert.equal((await state()).assets.length,1);
  assert.equal(await pixels(),sample);
  const digitBin=await build('glyph-project');assert(digitBin.lit.keys.includes('humidity'));assert(digitBin.lit.keys.includes('heart'));
  await click('#st-modal-close');console.log('PASS digital glyph strip import, reuse across time/date/steps, heart and humidity, clean save and runtime');
  assert.deepEqual(failures,[]);assert.deepEqual(log,[]);
  console.log('PASS no external requests or browser errors');
 }catch(e){
  console.error(await p.evaluate(()=>({title:document.querySelector('#st-title')?.innerText,notice:document.querySelector('#notice')?.innerText,modal:document.querySelector('#st-modal[open]')?.innerText.slice(-180),status:document.querySelector('#st-status')?.innerText,inspect:!document.querySelector('#inspect')?.hidden,selected:StudioWorkspace.selected().map(o=>o.name)})).catch(()=>null));
  await shot('failed').catch(()=>{});throw e
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

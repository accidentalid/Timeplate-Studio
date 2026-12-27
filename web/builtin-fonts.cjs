'use strict';
const fs=require('node:fs'),path=require('node:path');
// Embed the upstream WOFF2 files intact. The desktop can render watch digits
// without downloading a font or relying on a particular Windows installation.
const faces=[
  ['inter','TP Inter','100 900'],
  ['jetbrains-mono','TP Mono','100 800'],
  ['roboto-condensed','TP Condensed','100 900'],
  ['source-serif-4','TP Serif','200 900']
].map(([id,family,weight])=>{
  const root=path.join(__dirname,'../node_modules/@fontsource-variable',id);
  const file=path.join(root,'files',id+'-latin-wght-normal.woff2');
  const data=fs.readFileSync(file),license=fs.readFileSync(path.join(root,'LICENSE'),'utf8');
  if(data.toString('ascii',0,4)!=='wOF2'||!license.includes('SIL Open Font License, Version 1.1')){
    throw Error('Check bundled font and license for '+id);
  }
  return {id,family,weight,data:data.toString('base64'),license};
});
function loadFonts(items){
  return Promise.all(items.map(([name,weight,base64])=>{
    const bytes=Uint8Array.from(atob(base64),x=>x.charCodeAt(0));
    const face=new FontFace(name,bytes,{weight});
    document.fonts.add(face);
    return face.load();
  }));
}
module.exports={
  notices:faces.map(f=>f.id+'\n'+f.license).join('\n\n'),
  bootstrap:'window.TimeplateFontsReady=('+loadFonts.toString()+')('+
    JSON.stringify(faces.map(f=>[f.family,f.weight,f.data]))+');\n'
};

'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const tagPattern=/^v\d+\.\d+\.\d+(?:-[a-zA-Z0-9]+(?:[.-][a-zA-Z0-9]+)*)?$/;
const hashPattern=/^[a-f0-9]{64}$/;
const apk='Timeplate-Android.apk';
function phoneDigest(dir=root){
  const sha=crypto.createHash('sha256');
  function add(name,bytes){
    sha.update(name+'\0'+bytes.length+'\0').update(bytes);
  }
  function file(rel){
    const name=path.join(dir,rel),info=fs.lstatSync(name);
    if(info.isSymbolicLink())throw Error('Unexpected symlink '+rel);
    if(info.isDirectory()){
      for(const entry of fs.readdirSync(name).sort())file(rel+'/'+entry);
    }else if(info.isFile())add(rel,fs.readFileSync(name));
    else throw Error('Unexpected build input '+rel);
  }
  // Use the actual generated phone page. Editing a desktop-only module,
  // README, test or watch sample is not an Android change.
  for(const rel of ['android/AndroidManifest.xml','android/res','android/src','android/THIRD_PARTY.txt',
    'web/mobile.html','web/licenses','LICENSE','NOTICE','build-android.ps1'])file(rel);
  const {maven}=JSON.parse(fs.readFileSync(path.join(dir,'ci/dependencies.json'),'utf8'));
  add('maven',Buffer.from(JSON.stringify(Object.keys(maven).sort().map(k=>[k,maven[k]]))));
  return sha.digest('hex');
}
function selectPhone(input,previous,lookup){
  if(!hashPattern.test(input))throw Error('Missing phone fingerprint');
  const p=previous?.phone;
  const fresh={build_mobile:'true',phone_input:input,previous_tag:'',previous_sha:''};
  if(previous?.schema!==1||p?.inputSha256!==input||typeof p.tag!=='string'||!tagPattern.test(p.tag)||
     p.asset!==apk||typeof p.sha256!=='string'||!hashPattern.test(p.sha256))return fresh;
  const release=lookup(p.tag);
  if(!release||release.draft||release.tag_name!==p.tag)return fresh;
  const file=release.assets.find(a=>a.name===apk&&a.state==='uploaded');
  if(!file||file.digest!=='sha256:'+p.sha256)return fresh;
  return {build_mobile:'false',phone_input:input,previous_tag:p.tag,previous_sha:p.sha256};
}
function releasePlan(input,previous,lookup,pin){
  if(pin===undefined)return selectPhone(input,previous,lookup);
  // Only an explicitly named desktop release may defer an Android change.
  // Never substitute a newly signed APK if the selected companion is unavailable.
  if(!pin||typeof pin.tag!=='string'||!tagPattern.test(pin.tag)||
     typeof pin.inputSha256!=='string'||!hashPattern.test(pin.inputSha256)||
     previous?.tag!==pin.tag||previous.phone?.tag!==pin.tag||previous.phone.sha256!==pin.sha256)
    throw Error('Desktop-only release does not match the pinned phone metadata');
  const reuse=selectPhone(pin.inputSha256,previous,lookup);
  if(reuse.build_mobile!=='false')throw Error('Cannot verify the pinned Android package');
  // Test the current source, but record the inputs of the actual published APK.
  return {...reuse,phone_input:input,previous_input:pin.inputSha256};
}
function gh(...args){
  return JSON.parse(execFileSync('gh',args,{encoding:'utf8',windowsHide:true,maxBuffer:4*1024*1024}));
}
function main(){
  const env=process.env,repo=env.GITHUB_REPOSITORY;
  if(!/^[\w.-]+\/[\w.-]+$/.test(repo))throw Error('Missing GitHub repository');
  const tag='v'+require('../package.json').version;
  if(!tagPattern.test(tag))throw Error('Check package.json version');
  const publish=env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_REF_TYPE==='tag';
  if(publish&&env.GITHUB_REF_NAME!==tag)throw Error('Release tag must equal '+tag);
  const releases=gh('api','repos/'+repo+'/releases?per_page=100');
  const published=releases.filter(r=>!r.draft&&tagPattern.test(r.tag_name))
    .sort((a,b)=>b.published_at.localeCompare(a.published_at));
  if(publish&&published.some(r=>r.tag_name===tag))throw Error('Release already published');
  const pin=publish?require('./desktop-only.json')[tag]:undefined;
  const lookup=t=>published.find(r=>r.tag_name===t)||gh('api','repos/'+repo+'/releases/tags/'+t);
  if(pin!==undefined&&(typeof pin?.tag!=='string'||!tagPattern.test(pin.tag)||pin.tag===tag))
    throw Error('Invalid desktop-only companion tag');
  const reference=pin?lookup(pin.tag):published[0];
  let previous=null;
  if(reference?.assets.some(a=>a.name==='timeplate-release.json'&&a.state==='uploaded'&&a.size<8192)){
    previous=gh('release','download',reference.tag_name,'--repo',repo,'--pattern','timeplate-release.json','--output','-');
    if(previous.tag!==reference.tag_name)throw Error('Release metadata tag mismatch');
  }
  const plan=releasePlan(phoneDigest(),previous,lookup,pin);
  const result={...plan,tag,publish:String(publish),prerelease:String(tag.includes('-'))};
  console.log('Build plan',result);
  if(env.GITHUB_OUTPUT)fs.appendFileSync(env.GITHUB_OUTPUT,Object.entries(result).map(([k,v])=>k+'='+v+'\n').join(''));
}
if(require.main===module)main();
module.exports={phoneDigest,selectPhone,releasePlan,tagPattern,hashPattern,apk};

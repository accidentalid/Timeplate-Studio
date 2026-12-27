'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'runtime'),exe=path.join(root,'test-only.exe');
const code=fs.readFileSync(exe);
assert(code.includes(Buffer.from('mock-adb.exe','utf16le'))&&!code.includes(Buffer.from('platform-tools\\adb.exe','utf16le')));
const sample=Buffer.from('No Android devices or real APK used in this test.');
const write=(f,val)=>fs.writeFileSync(path.join(root,f),val);
const sum=crypto.createHash('sha256').update(sample).digest('hex');
const run=(input,sha='bad',state='ok')=>{
  write('Timeplate-Android.apk',sample);write('app.sha256',sha);write('mode.txt',state);write('mock.log','');
  const result=spawnSync(exe,['--install-app'],{cwd:root,input:input+'\n',encoding:'utf8',windowsHide:true,timeout:20000});
  const log=fs.readFileSync(path.join(root,'mock.log'),'utf8');
  return [result.status,/ install -r /.test(log)]
};
assert.deepEqual(run('Y'),[1,false]);
assert.deepEqual(run('N',sum),[2,false]);
assert.deepEqual(run('Y',sum,'multi'),[1,false]);
assert.deepEqual(run('Y',sum),[0,true]);
console.log('PASS staged APK mismatch, declined update, ambiguous device, accepted update (mock-only).')

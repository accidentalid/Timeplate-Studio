'use strict';
// Inspect only version-controlled source. Nothing from a developer's project
// store, connected phone, signing directory or local SDK belongs in Git.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const tracked=(...args)=>execFileSync('git',['ls-files','--cached','-z',...args],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean);
const files=tracked();
// Catch forced additions too. Use the project's ignore rules, not a contributor's global config.
const ignored=tracked('--ignored','--exclude-per-directory=.gitignore');
assert.equal(ignored.length,0,'Tracked local files: '+ignored.join(', '));
const read=file=>fs.readFileSync(path.join(root,file));
const manifest=require('../package.json'),examples=require('./examples.json');
assert.equal(manifest.license,'PolyForm-Noncommercial-1.0.0');
assert.equal(require('../package-lock.json').packages[''].license,manifest.license);
assert.match(read('LICENSE').toString(),/^# PolyForm Noncommercial License 1\.0\.0/);
assert.match(read('NOTICE').toString(),/^Required Notice: Copyright .+Timeplate Studio contributors/m);
assert.equal(examples.length,new Set(examples).size);
assert.equal(examples.filter(n=>n.endsWith('.s2face')).length,13);
assert.equal(examples.filter(n=>n.endsWith('.bin')).length,13);
const forbidden=/(^|\/)(?:private|node_modules|dist|out|\.authentication-state|\.env(?:\..*)?|test-results|\.deps)(?:\/|$)|\.(?:apk|aab|aar|p12|pfx|pass|pem|jks|key|keystore|zip|7z|rar|exe|msi|msix|dll|pdb|nupkg|jar|bin|studio|archived|version|log|ttf|otf|woff2?)$/i;
const ids=new Set();
for(const file of files){
  assert(!forbidden.test(file),'Not a source file: '+file);
  assert(!fs.lstatSync(path.join(root,file)).isSymbolicLink(),'Unexpected symlink '+file);
  if(/\.(?:ico|png)$/.test(file)){
    assert(/^docs\/images\/(?:editor|history|library)\.png$|^windows\/Timeplate\.ico$/.test(file),'Unexpected artwork '+file);
    continue;
  }
  const raw=read(file),text=raw.toString('utf8');
  assert(!/(?:-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----|gh[pousr]_[a-z0-9A-Z]{30,}|github_pat_[\w]{40,}|[A-Z]:[\\/]Users[\\/][^/\\\s]+)/i.test(text),'Review sensitive content in '+file);
  if(!/\.(s2face|wface)$/i.test(file))continue;
  assert(examples.includes(file)||/^android\/samples\/[^/]+\.wface$/.test(file)||/^web\/tests\/fixtures\/v2\/[^/]+\.s2face$/.test(file),'Unlisted project '+file);
  // Editable examples are single-entry, uncompressed design.json files.
  assert(raw.length<65536&&raw.readUInt32LE(0)===0x04034b50&&raw.readUInt16LE(8)===0);
  assert.equal(raw.readUInt32LE(raw.length-22),0x06054b50);
  assert.equal(raw.readUInt16LE(raw.length-12),1);
  assert.equal(raw.toString('utf8',30,41),'design.json');
  const end=41+raw.readUInt32LE(18);
  assert.equal(raw.readUInt32LE(end),0x02014b50);
  const {design,photo}=JSON.parse(raw.toString('utf8',41,end));
  assert(!photo&&!design.photoOn&&!design.media?.length&&!design.fonts?.length&&!text.includes('data:'),'Embedded asset '+file);
  assert(!design.layers?.some(o=>o.fontRef||o.systemFont),'External typeface '+file);
  assert(/^[A-F0-9]{10}$/.test(design.suffix)&&!ids.has(design.suffix),'Duplicate ID '+file);
  assert(path.basename(file).startsWith(design.name),'Unexpected title '+file);
  ids.add(design.suffix);
}
assert.equal(ids.size,14);
for(const file of ['README.md','BUILD.md','docs/THIRD_PARTY.md','docs/RELEASE.md']){
  for(const link of read(file).toString().matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)){
    if(/^https:\/\//.test(link[1]))continue;
    const target=path.posix.normalize(path.posix.join(path.posix.dirname(file),link[1]));
    assert(files.includes(target),'Broken documentation link '+target);
  }
}
const workflow=read('.github/workflows/build.yml').toString();
for(const [,target] of workflow.matchAll(/uses:\s*(\S+)/g)){
  assert(target.startsWith('./')||/^actions\/[a-z-]+@[a-f0-9]{40}$/.test(target),'Unpinned action '+target);
}
const signing=workflow.split('\n  sign:\n')[1].split('\n  package:\n')[0];
assert(!/checkout@|uses:\s*\.\//.test(signing));
assert.equal(workflow.match(/environment: release/g)?.length,1);
assert.equal(workflow.replace(signing,'').includes('secrets.'),false);
assert.equal(workflow.match(/contents: write/g)?.length,1);
console.log('PASS',files.length,'tracked files, notices, local links, 14 parameter-only examples, pinned actions and isolated release credentials');

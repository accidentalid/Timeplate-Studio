'use strict';
const {selectPhone,releasePlan,phoneDigest,apk,hashPattern}=require('./plan.cjs');
const assert=require('node:assert/strict');
const input=phoneDigest(),sha256='a'.repeat(64),tag='v0.7.0-beta.1';
assert(hashPattern.test(input));
const phone={asset:apk,tag,sha256,inputSha256:input};
const metadata={schema:1,tag,phone};
const source={draft:false,tag_name:tag,assets:[{name:apk,state:'uploaded',digest:'sha256:'+sha256}]};
const unexpected=()=>assert.fail('Unexpected request for an invalid tag');
const build={build_mobile:'true',phone_input:input,previous_tag:'',previous_sha:''};
const reuse={build_mobile:'false',phone_input:input,previous_tag:tag,previous_sha:sha256};
assert.deepEqual(selectPhone(input,null,unexpected),build);
assert.deepEqual(selectPhone(input,metadata,t=>t===tag&&source),reuse);
assert.deepEqual(selectPhone(input,{...metadata,tag:'v0.7.1'},t=>t===tag&&source),reuse);
assert.deepEqual(selectPhone(input,{...metadata,schema:0},unexpected),build);
for(const change of [{asset:'unknown.apk'},{inputSha256:'b'.repeat(64)},{tag:'v0.7.0\ninjection=1'},
  {tag:'main'},{tag:[tag]},{sha256:'invalid'},{sha256:[sha256]}]){
  assert.deepEqual(selectPhone(input,{...metadata,phone:{...phone,...change}},unexpected),build);
}
for(const change of [{assets:[]},{draft:true},{tag_name:'v0.6.0'},
  {assets:[{...source.assets[0],state:'new'}]},{assets:[{...source.assets[0],digest:'sha256:'+input}]}]){
  assert.deepEqual(selectPhone(input,metadata,()=>({...source,...change})),build);
}
const pin={tag,sha256,inputSha256:input},changed='c'.repeat(64);
const pinned=releasePlan(changed,metadata,()=>source,pin);
assert.deepEqual(pinned,{...reuse,phone_input:changed,previous_input:input});
for(const invalid of [null,{...metadata,tag:'v0.6.0'},{...metadata,schema:0},
  {...metadata,phone:{...phone,inputSha256:changed}},{...metadata,phone:{...phone,sha256:changed}}]){
  assert.throws(()=>releasePlan(changed,invalid,unexpected,pin),/pinned/);
}
assert.throws(()=>releasePlan(changed,metadata,()=>({...source,assets:[]}),pin),/pinned/);
assert.throws(()=>releasePlan(changed,metadata,()=>({...source,draft:true}),pin),/pinned/);
// The following unpinned release must still detect the deferred Android change.
assert.equal(releasePlan(changed,{...metadata,tag:'v0.7.0-beta.2'},unexpected).build_mobile,'true');
console.log('PASS first release, Android update, pinned and automatic desktop releases, input checks and missing/modified APK');

'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {verifiedSdkArchive}=require('../src/core/sdk-archive');
const index='https://dl.google.com/android/repository/repository2-3.xml';
const url='https://dl.google.com/android/repository/platform-test.zip';
const good=Buffer.from('synthetic developer SDK archive transport fixture, not a runtime');
const digest=createHash('sha256').update(good).digest('hex');
const xml=(archive='platform-test.zip',size=good.length,sum=digest)=>'<remotePackage path="platform-tools"><revision><major>1</major></revision><archives><archive><host-os>windows</host-os><complete><size>'+size+'</size><checksum type="sha256">'+sum+'</checksum><url>'+archive+'</url></complete></archive></archives></remotePackage>';
test('SDK acquisition verifies bytes, denies redirects and wrong sources, removes failed partials',async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'asi-sdk-fixture-'));
 const original=global.fetch;
 try {
  const run=async(meta,body=good,status=200)=>{
   const requested=[];
   global.fetch=async(u,options)=>{
    requested.push(u);
    assert.equal(options.redirect,'error');
    assert.ok(options.signal);
    if(u===index)return new Response(meta,{status:200});
    assert.equal(u,url);
    return new Response(body,{status});
   };
   return {requested,task:verifiedSdkArchive(index,'platform-tools',tmp,()=>{})};
  };
  let r=await run(xml());
  const file=await r.task;
  assert.deepEqual(fs.readFileSync(file),good);
  assert.deepEqual(r.requested,[index,url]);
  fs.unlinkSync(file);
  r=await run(xml(),Buffer.alloc(good.length,0));await assert.rejects(r.task,/checksum/);
  assert.deepEqual(fs.readdirSync(tmp),[]);
  r=await run(xml(),good.subarray(0,5));await assert.rejects(r.task,/checksum/);
  assert.deepEqual(fs.readdirSync(tmp),[]);
  r=await run(xml(),Buffer.concat([good,Buffer.from('extra')]));await assert.rejects(r.task,/exceeds/);
  assert.deepEqual(fs.readdirSync(tmp),[]);
  r=await run(xml('https://example.invalid/file.zip'));await assert.rejects(r.task,/Unexpected Android SDK source/);
  assert.deepEqual(r.requested,[index]);
  r=await run(xml(),good,302);await assert.rejects(r.task,/HTTP 302/);
  assert.deepEqual(fs.readdirSync(tmp),[]);
 } finally {global.fetch=original;fs.rmSync(tmp,{recursive:true,force:true});}
});

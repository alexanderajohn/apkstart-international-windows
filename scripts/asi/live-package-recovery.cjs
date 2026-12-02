'use strict';
// Read-only regression on the actual disposable Android guest. A delayed
// package-path reply is injected at the host boundary, never in the guest.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {createHash,randomBytes}=require('node:crypto');
const store=require('../../src/core/store');
const {AdbClient}=require('../../src/core/adb');
const {readOwner,verifyOwnerWhenReady}=require('../../src/core/runtime-owner');
const {readPackageState}=require('../../src/core/package-state');
const {confirmInstalledParts,reconcileExistingApproved}=require('../../src/core/install-session');
async function main(){
 if(process.env.GITHUB_ACTIONS!=='true'||process.env.ASI_RUNNER_KIND!=='github-hosted'||process.env.RUNNER_OS!=='Windows')
  throw Error('Requires a disposable hosted Windows runner');
 const [adbPath,id,pkg,fixture,digest]=process.argv.slice(2);
 assert.equal(store.profiles.currentId(),id);
 assert.match(id,/^p_[a-f0-9]{16}$/);
 assert.match(digest,/^[a-f0-9]{64}$/);
 assert.equal(createHash('sha256').update(fs.readFileSync(fixture)).digest('hex'),digest);
 const owner=readOwner(store.profiles,id);
 assert.ok(owner);
 const client=new AdbClient({adbPath,serial:owner.serial});
 const checkGuest=()=>verifyOwnerWhenReady(client,store.profiles,id,owner);
 await checkGuest();
 const missing='com.apkstart.ci.missing_'+randomBytes(8).toString('hex');
 const absent=await readPackageState(client,missing,{checkGuest});
 assert.equal(absent.status,'absent');
 assert.deepEqual(absent.paths,[]);
 let delayed=0;
 const diagnostics=[];
 const wrapped={exec:async(args,opts)=>{
   if(args[0]==='shell'&&args[1]==='pm'&&args[2]==='path'&&args[3]===pkg&&delayed++===0){
     throw Object.assign(Error('Command failed: pm path (simulated delayed visibility)'),{code:1,stdout:'',stderr:'',killed:false});
   }
   return client.exec(args,opts);
 }};
 const parts=[{sha256:digest}];
 assert.equal(await confirmInstalledParts(wrapped,parts,{pkg,checkGuest,attempts:4,pause:async()=>{},onDiagnostic:m=>diagnostics.push(m)}),true);
 assert.ok(diagnostics.includes('Commit verification package state: pending'));
 assert.equal(await reconcileExistingApproved(client,parts,{pkg,checkGuest,attempts:2}),true);
 assert.equal(await confirmInstalledParts(client,[{sha256:'0'.repeat(64)}],{pkg,checkGuest,attempts:1}),false);
 await checkGuest();
 console.log('LIVE_PACKAGE_RECOVERY_OK: real missing package, injected delayed path, matching and mismatching APK digests; no guest mutation');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});

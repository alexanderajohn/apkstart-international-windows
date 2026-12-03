'use strict';
// Real read-only evidence for an isolated, explicitly approved CI fixture.
// This script cannot install, launch, clear or uninstall anything.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const store=require('../../src/core/store');
const {AdbClient}=require('../../src/core/adb');
const {readOwner,verifyOwnerWhenReady}=require('../../src/core/runtime-owner');
const {readPackageState}=require('../../src/core/package-state');
async function main(){
  assert.equal(process.env.GITHUB_ACTIONS,'true');
  assert.equal(process.env.ASI_RUNNER_KIND,'github-hosted');
  assert.equal(process.env.RUNNER_OS,'Windows');
  const [mode,adbPath,id,pkg,arg]=process.argv.slice(2);
  assert.match(id,/^p_[a-f0-9]{16}$/);
  assert.equal(store.profiles.currentId(),id);
  assert.equal(pkg,'org.fossify.math');
  const owner=readOwner(store.profiles,id);
  assert.ok(owner);
  const client=new AdbClient({adbPath,serial:owner.serial});
  const checkGuest=()=>verifyOwnerWhenReady(client,store.profiles,id,owner);
  await checkGuest();
  // Early failures may occur before Package Manager responds. Diagnostic
  // mode must not depend on package presence or a responsive package manager.
  const state=mode==='diagnostic'?null:await readPackageState(client,pkg,{checkGuest});
  if(mode==='capture'||mode==='diagnostic'){
    if(mode==='capture')assert.equal(state.status,'present');
    const output=path.resolve(arg);
    const rel=path.relative(path.resolve(process.env.RUNNER_TEMP),output);
    assert.ok(rel && !rel.startsWith('..')&&!path.isAbsolute(rel));
    let pngLength=0, captureError=null;
    await checkGuest();
    try{
      const png=await client.screenshot();
      assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
      await checkGuest();
      fs.writeFileSync(output,png);
      pngLength=png.length;
    }catch(e){captureError=String(e.message).slice(0,1000);}
    const {readGuestUi}=require('../../src/core/guest-ui-health');
    const stateFile=output.replace(/\.png$/i,'.state.txt');
    await checkGuest();
    let health;
    try{health=await readGuestUi(client,pkg);}
    catch(e){health={ready:false,error:String(e.message).slice(0,1000)};}
    await checkGuest();
    fs.writeFileSync(stateFile,JSON.stringify({...health,captureError},null,2)+'\n');
    if(!health.ready||mode==='diagnostic'){
      // Hosted fixture only: retain ANR reason and process timings, not a
      // blanket device log or production-user data.
      await checkGuest();
      for(const [suffix,args] of [
        ['anr',['shell','dumpsys','activity','lastanr']],
        ['events',['logcat','-b','events','-d','-v','threadtime','-t','300','am_anr:I','am_crash:I','am_proc_start:I','am_proc_died:I','*:S']],
        ['cpu',['shell','dumpsys','cpuinfo']],
      ]){
        await checkGuest();
        try{
          const result=await client.exec(args,{timeout:15000});
          fs.writeFileSync(output.replace(/\.png$/i,'.'+suffix+'.txt'),String(result.stdout).slice(-180000));
        }catch(e){fs.writeFileSync(output.replace(/\.png$/i,'.'+suffix+'.txt'),String(e.message).slice(0,2000));}
      }
    }
    console.log('GUEST_FRAME_CAPTURED '+pngLength+' '+JSON.stringify(health).slice(0,2500));
    if(mode==='capture'){
      assert.ok(pngLength>0,'Android screenshot unavailable: '+captureError);
      assert.ok(health.ready,'Calculator does not own healthy Android input focus');
    }

  }else if(mode==='present'){
    assert.equal(state.status,'present');
    const app=store.getApp(pkg);
    assert.ok(app);
    assert.ok(app.apkPath && fs.existsSync(app.apkPath));
    const digest=createHash('sha256').update(fs.readFileSync(app.apkPath)).digest('hex');
    assert.equal(digest,arg);
    console.log('OWNED_PACKAGE_AND_CACHE_PRESENT');
  }else if(mode==='absent'){
    assert.equal(state.status,'absent');
    assert.equal(store.getApp(pkg),null);
    console.log('OWNED_PACKAGE_AND_CATALOG_ABSENT');
  }else throw Error('Unknown evidence mode');
  await checkGuest();
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});

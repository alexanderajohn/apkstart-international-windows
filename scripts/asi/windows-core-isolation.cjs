'use strict';
// Exercise the actual production core on a disposable Windows runner,
// without Electron, WinAgent, desktop attachment, or a mocked Runtime.
// This is a diagnostic, never a substitute for the exact Setup release gate.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict'),net=require('node:net');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const run=promisify(execFile);
const pkg='org.fossify.math';
const digest='7c5443c22d6d62c67dfe80df33ea9161ff0fa440f92590bcb45d7008b57613ed';
async function main(){
  assert(process.platform==='win32'&&process.env.GITHUB_ACTIONS==='true'&&process.env.TEST_RUNNER_ENVIRONMENT==='github-hosted','Disposable Windows CI only');
  const temp=fs.realpathSync(process.env.RUNNER_TEMP),root=fs.mkdtempSync(path.join(temp,'asi-core-'));
  const out=path.join(temp,'windows-core-isolation');fs.mkdirSync(out,{recursive:true});
  const sdk=fs.realpathSync(process.env.ANDROID_HOME);
  const adb=path.join(sdk,'platform-tools','adb.exe');
  const emulator=path.join(sdk,'emulator','emulator.exe');
  const source=path.join(temp,'baseline-calculator.apk');
  const userHome=path.join(root,'.android'),key=path.join(userHome,'adbkey');
  // Environment must be set before any product module loads store/ADB.
  Object.assign(process.env,{APPDATA:path.join(root,'roaming'),LOCALAPPDATA:path.join(root,'local'),
    USERPROFILE:root,HOME:root,ANDROID_SDK_HOME:root,ANDROID_USER_HOME:userHome,
    ANDROID_EMULATOR_HOME:userHome,ANDROID_AVD_HOME:path.join(root,'avd'),
    ANDROID_ADB_SERVER_PORT:'5045',APKSTART_ADB_PORT:'5045',ADB_VENDOR_KEYS:key});
  fs.mkdirSync(userHome,{recursive:true});
  fs.mkdirSync(process.env.ANDROID_AVD_HOME,{recursive:true});
  const {Runtime}=require('../../src/core/engine');
  const {Installer}=require('../../src/core/installer');
  const store=require('../../src/core/store');
  const {prepareInstall}=require('../../src/core/apk-install-guard');
  const {withApprovedCopy}=require('../../src/core/install-staging');
  const {readOwner,verifyOwner}=require('../../src/core/runtime-owner');
  const {waitGuestUi}=require('../../src/core/guest-ui-health');
  const {sha256File}=require('../../src/core/smartcheck');
  const {packagePresent}=require('./guest-evidence.cjs');
  assert.equal(store.DATA_DIR,path.join(root,'roaming','apkstart-international'));
  assert.equal(await sha256File(source),digest,'Unexpected signed fixture');
  const profile=store.profiles.create('Core isolation '+process.env.ASI_CORE_REPLICATE).id;
  store.profiles.activate(profile);store.ensureDirs();
  // Keep the shipped runtime configuration; only point at the already
  // verified SDK, turn off prewarm (as Setup smoke does), and avoid shortcuts.
  store.saveSettings({runtime:{dir:sdk},createShortcutOnInstall:false,createStartMenuShortcut:false,engine:{prewarm:false}});
  const appRoot=path.resolve(__dirname,'../..');
  const runtime=new Runtime(appRoot);
  const installer=new Installer(runtime,{desktopDir:path.join(root,'desktop')});
  const settings=store.getSettings();
  const report={scope:'Actual core, no Electron or window agent; pre-provisioned official SDK, not Setup release validation',
    revision:process.env.GITHUB_SHA,replicate:process.env.ASI_CORE_REPLICATE,
    host:{logicalCpus:os.availableParallelism(),memoryMB:Math.round(os.totalmem()/1048576),freeMB:Math.round(os.freemem()/1048576)},
    profile,engine:settings.engine,display:settings.display,phases:[],complete:false};
  const save=()=>fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(report,null,2)+'\n');
  const log=message=>console.log('CORE '+String(message).slice(0,1000));
  const hostCmd=(args,timeout=30000)=>run(adb,['-P','5045',...args],{timeout,windowsHide:true,maxBuffer:8*1024*1024});
  let portReserved=false;
  let cached;
  const current=()=>{
    const owner=readOwner(store.profiles,profile);
    if(!owner)throw Error('No verified core runtime owner');
    return {owner,client:runtime.client(owner.serial)};
  };
  async function capture(label,requireFocus=false){
    const {owner,client}=current();
    const check=()=>verifyOwner(client,store.profiles,profile,owner);
    await check();
    if(requireFocus){
      const ui=await waitGuestUi(client,{pkg,checkGuest:check,timeoutMs:45000,intervalMs:4000,minStableMs:12000,onDiagnostic:log});
      assert(ui.ready,'Fixture lacks stable Android input focus: '+ui.error);
    }
    const observed={boot:owner.boot,serial:owner.serial};
    for(const [name,args] of [['window',['shell','dumpsys','window']],['cpu',['shell','dumpsys','cpuinfo']],
      ['anr',['shell','dumpsys','activity','lastanr']],['events',['logcat','-d','-b','events','-t','300']]]){
      try{await check();const text=(await client.exec(args,{timeout:12000})).stdout;
        fs.writeFileSync(path.join(out,label+'-'+name+'.txt'),text);
        if(name==='cpu')log('CPU '+text.split(/\r?\n/).filter(l=>/Load:|TOTAL|system_server|com\.android\.systemui/.test(l)).slice(0,16).join(' | '));
      }catch(error){log(name+' diagnostic unavailable: '+error.message);}
    }
    try{await check();const frame=(await run(adb,['-P','5045','-s',owner.serial,'exec-out','screencap','-p'],{timeout:15000,encoding:'buffer',maxBuffer:8*1024*1024})).stdout;
      if(frame.length>1000&&frame.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))){
        fs.writeFileSync(path.join(out,label+'.png'),frame);observed.guestPngBytes=frame.length;
      }
    }catch(error){log('Guest frame unavailable: '+error.message);}
    return observed;
  }
  async function phase(name,fn){
    const item={name,status:'running'};report.phases.push(item);save();const start=Date.now();
    try{item.evidence=await fn();item.status='passed';return item.evidence;}
    catch(error){item.status='failed';item.error=String(error.message).slice(0,1500);throw error;}
    finally{item.elapsedMs=Date.now()-start;save();console.log('CORE_PHASE '+JSON.stringify(item));}
  }
  try{
    await phase('SDK identity and private authenticated ADB preflight',async()=>{
      await new Promise((resolve,reject)=>{
        const socket=net.createServer();socket.once('error',reject);
        socket.listen(5045,'127.0.0.1',()=>socket.close(e=>e?reject(e):resolve()));
      });
      portReserved=true;
      await hostCmd(['keygen',key]);
      assert(fs.statSync(key).size>0&&fs.statSync(key+'.pub').size>0);
      const version=await run(emulator,['-version'],{timeout:30000,windowsHide:true});
      const accel=await run(emulator,['-accel-check'],{timeout:30000,windowsHide:true});
      const properties=fs.readFileSync(path.join(sdk,'system-images','android-34','google_apis_playstore','x86_64','source.properties'),'utf8');
      assert.match(accel.stdout+'\n'+accel.stderr,/installed and usable|is working/i);
      assert.equal(runtime.provisioner.paths().root,sdk);
      assert(runtime.provisioner.paths().avdHome.startsWith(store.DATA_DIR+path.sep));
      return {version:(version.stdout+version.stderr).split(/\r?\n/).find(l=>l.includes('Android emulator version')),
        imageProperties:properties,accel:accel.stdout,authEnabled:true,privatePort:5045};
    });
    await phase('Actual Runtime.ensure via approved Installer.install',async()=>{
      const approved=await prepareInstall(source,profile);
      assert.equal(approved.package,pkg);assert.equal(approved.sha256,digest);
      assert.equal(store.getApps().length,0);
      const result=await runtime.withApkOperation(()=>withApprovedCopy(approved,profile,staged=>installer.install(staged,false,event=>log(event.stage+': '+event.message))));
      assert.equal(result.app.package,pkg);assert.equal(result.engine,'emulator');
      const {client,owner}=current();await verifyOwner(client,store.profiles,profile,owner);
      assert(await packagePresent(client,pkg));
      cached=result.app.apkPath;assert(cached&&await sha256File(cached)===digest);
      return {profile,boot:owner.boot,serial:owner.serial,apkSha256:digest,engine:result.engine,plan:runtime.emulator.profile};
    });
    await phase('Actual Installer.launch after installation and foreground evidence',async()=>{
      return runtime.withApkOperation(async()=>{
        const result=await installer.launch(pkg,{afterInstall:true,onLog:log,onMark:log});
        assert.equal(result.ok,true);assert.equal(result.permissionPending,false);
        const {client,owner}=current();await verifyOwner(client,store.profiles,profile,owner);
        await runtime.beginApp(pkg);
        return capture('first-launch',true);
      });
    });
    await phase('Actual Runtime.endApp and verify process exited',async()=>{
      return runtime.withApkOperation(async()=>{
        const {client,owner}=current(),check=()=>verifyOwner(client,store.profiles,profile,owner);
        await check();await runtime.endApp(pkg);await check();
        assert(!runtime.activeApps.includes(pkg));
        const pid=await client.shell('pidof '+pkg,{timeout:8000}).catch(()=> '');
        // A separate successful process list distinguishes absent PID from
        // a transport failure. Do not force-stop again to mask endApp failure.
        const rows=(await client.exec(['shell','ps','-A','-o','NAME'],{timeout:8000})).stdout.trim().split(/\r?\n/).map(x=>x.trim());
        assert.equal(rows.shift(),'NAME');assert(rows.length>0);
        assert(!rows.some(x=>x===pkg||x.startsWith(pkg+':')),'endApp left a fixture process alive');
        await check();return {pid:String(pid).trim(),stopped:true};
      });
    });
    await phase('Actual Installer.launch on same owned guest after close',async()=>{
      return runtime.withApkOperation(async()=>{
        // Mirror the non-window part of the existing main-process beforeStart
        // callback, but omit orientation/window attachment and pointer hooks.
        const result=await installer.launch(pkg,{onLog:log,onMark:log,beforeStart:async rt=>{await rt.client.prepareForeground();return null;}});
        assert.equal(result.ok,true);assert.equal(result.permissionPending,false);
        await runtime.beginApp(pkg);
        const observed=await capture('relaunch',true);
        assert.equal(observed.boot,report.phases.find(p=>p.name.startsWith('Actual Runtime.ensure')).evidence.boot,'Unexpected guest reboot');
        return observed;
      });
    });
    await phase('Actual Installer.uninstall retains approved APK cache',async()=>{
      return runtime.withApkOperation(async()=>{
        const {owner,client}=current();await verifyOwner(client,store.profiles,profile,owner);
        await runtime.endApp(pkg);
        await installer.uninstall(pkg);
        await verifyOwner(client,store.profiles,profile,owner);
        assert(!await packagePresent(client,pkg));assert(!store.getApp(pkg));
        assert.equal(await sha256File(cached),digest);assert.equal(await sha256File(source),digest);
        return {packageAbsent:true,approvedCacheRetained:true};
      });
    });
    await phase('Orderly owned runtime shutdown',async()=>{
      const {client,owner}=current();await verifyOwner(client,store.profiles,profile,owner);
      await runtime.stop();
      assert(!await runtime.emulator._consoleAlive());
      return {closed:true};
    });
    report.complete=true;
  }catch(error){
    try{report.failureObservation=await capture('failure');}catch(e){report.failureObservation={unavailable:e.message};}
    throw error;
  }finally{
    // Only upload runtime logs, not user directories, credentials, AVD data,
    // or SDK credentials. The runner itself is disposable.
    const file=path.join(store.DATA_DIR,'logs','emulator.log');
    if(fs.existsSync(file))fs.copyFileSync(file,path.join(out,'emulator.log'));
    report.bootLog=runtime.bootLog;
    save();
    if(!report.complete){
      try{const {client,owner}=current();await verifyOwner(client,store.profiles,profile,owner);
        runtime.emulator.snapshotWorthSaving=false;await runtime.stop();
      }catch(e){log('Owned cleanup unavailable; leave guest to disposable runner cleanup: '+e.message);}
    }
    runtime.dispose();
    if(portReserved&&!await runtime.emulator._consoleAlive().catch(()=>true)){
      try{await hostCmd(['kill-server'],6000);}catch(_){}
    }
  }
}
main().catch(error=>{console.error('CORE_ISOLATION_FAILED '+error.stack);process.exitCode=1;});

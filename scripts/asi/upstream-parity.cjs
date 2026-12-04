'use strict';
// Diagnostic, not a release gate. Run pinned, unmodified source modules in
// independent disposable Windows VMs. No external emulator or user data.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),net=require('node:net');
const {execFile,execFileSync}=require('node:child_process');
const {promisify}=require('node:util');
const {setTimeout:delay}=require('node:timers/promises');
const run=promisify(execFile);
const PKG='org.fossify.math',DIGEST='7c5443c22d6d62c67dfe80df33ea9161ff0fa440f92590bcb45d7008b57613ed';
const sources={
 'upstream-import':['c5ee14be9ce75e05761a537c4286688fcdb7a7de',false],
 'upstream-latest-reviewed':['16790ddc426b9f94111a2a8f84f24671bdc70481',false],
 'international-rc2':['13ef781f7d5dd7782ee9a97776afb422a882e397',true]
};
const normal=x=>String(x).replace(/\r+\n/g,'\n').trim();
const exactAvd=(raw,expected)=>assert.equal(normal(raw),expected+'\nOK');
function parseUi(raw,pkg){
  const lines=normal(raw).split('\n').map(x=>x.trim());
  const errors=lines.filter(x=>/^(?:mCurrentFocus=|Window #\d+ Window\{)/.test(x)&&/Application Not Responding|Application Error|ANR:/i.test(x));
  const focus=lines.find(x=>/^mCurrentFocus=Window\{/.test(x)&&(!pkg||x.includes(' '+pkg+'/')));
  return {ready:!!focus&&!errors.length,focus:focus||null,errors};
}
function packagePath(raw){
  const lines=normal(raw).split('\n').filter(Boolean);
  assert.equal(lines.length,1,'Expected exactly one installed APK');
  assert.match(lines[0],/^package:\/data\/app\/[A-Za-z0-9_./=~+-]+\/base\.apk$/);
  return lines[0].slice(8);
}
function assertPlan(p){
  assert(p&&p.gpu==='swiftshader'&&p.memoryMB===3072&&p.cores===3&&p.accel==='auto'&&
    p.lcd?.w===540&&p.lcd?.h===960&&p.lcd?.dpi===240&&!p.wipe,
    'Runtime did not use the matched first-boot configuration');
}
function selfTest(){
  for(const e of ['\n','\r\n','\r\r\n'])exactAvd('apkstart'+e+'OK'+e,'apkstart');
  assert.throws(()=>exactAvd('other\nOK','apkstart'));
  assert(parseUi('mCurrentFocus=Window{12 u0 org.fossify.math/.Main}',PKG).ready);
  assert(!parseUi('mCurrentFocus=Window{12 u0 org.fossify.math.other/.Main}',PKG).ready);
  assert(!parseUi('mCurrentFocus=Window{12 u0 org.fossify.math/.Main}\nWindow #7 Window{2 u0 Application Not Responding: system}:',PKG).ready);
  assert.equal(packagePath('package:/data/app/~~abcd==/org.fossify.math-abc==/base.apk\r\r\n'),'/data/app/~~abcd==/org.fossify.math-abc==/base.apk');
  assert.throws(()=>packagePath('package:/data/app/unsafe;cmd/base.apk'));
  const plan={gpu:'swiftshader',memoryMB:3072,cores:3,accel:'auto',lcd:{w:540,h:960,dpi:240},wipe:false};
  assertPlan(plan);assert.throws(()=>assertPlan({...plan,gpu:'software'}));assert.throws(()=>assertPlan({...plan,wipe:true}));
  console.log('UPSTREAM_PARITY_PARSER_SELF_TEST_OK');
}
async function hash(file){
  const h=crypto.createHash('sha256');
  for await(const chunk of fs.createReadStream(file))h.update(chunk);
  return h.digest('hex');
}
async function main(){
  assert(process.platform==='win32'&&process.env.GITHUB_ACTIONS==='true'&&process.env.TEST_RUNNER_ENVIRONMENT==='github-hosted','Disposable Windows runner only');
  const label=process.env.ASI_PARITY_LABEL,entry=sources[label];
  assert(entry&&entry[0]===process.env.ASI_PARITY_REVISION);
  const [revision,international]=entry;
  assert.equal(process.env.ASI_PARITY_INTERNATIONAL,international?'yes':'no');
  const source=fs.realpathSync(path.join(process.env.GITHUB_WORKSPACE,'comparison-source'));
  assert.equal(normal(execFileSync('git',['-C',source,'rev-parse','HEAD'],{encoding:'utf8'})),revision);
  const temp=fs.realpathSync(process.env.RUNNER_TEMP);
  const root=fs.mkdtempSync(path.join(temp,'asi-parity-')),out=path.join(temp,'upstream-parity');
  fs.mkdirSync(out,{recursive:true});
  const sdk=fs.realpathSync(process.env.ANDROID_HOME),adb=path.join(sdk,'platform-tools','adb.exe'),emulator=path.join(sdk,'emulator','emulator.exe');
  const fixture=path.join(temp,'parity-calculator.apk'),userHome=path.join(root,'.android'),key=path.join(userHome,'adbkey');
  for(const dir of ['roaming','local','tmp','.android','desktop'])fs.mkdirSync(path.join(root,dir));
  Object.assign(process.env,{HOME:root,USERPROFILE:root,APPDATA:path.join(root,'roaming'),LOCALAPPDATA:path.join(root,'local'),
    TEMP:path.join(root,'tmp'),TMP:path.join(root,'tmp'),ANDROID_SDK_HOME:root,ANDROID_USER_HOME:userHome,ANDROID_EMULATOR_HOME:userHome,
    ANDROID_ADB_SERVER_PORT:'5044',ADB_VENDOR_KEYS:key});
  // The report never includes key contents, full profile data or secrets.
  const report={scope:'Source Runtime and Installer only; not Explorer, native window controls, packaging, provisioning, or physical Windows validation',
    label,revision,workflowRevision:process.env.GITHUB_SHA,configuration:{gpu:'swiftshader',memoryMB:3072,cores:3,panel:'540x960@240',image:'android-34/google_apis_playstore/x86_64',snapshot:false,locale:'off',chineseIme:false},
    osRelease:require('node:os').release(),phases:[],plans:[],complete:false};
  const save=()=>fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(report,null,2)+'\n');
  async function phase(name,fn){
    const p={name,status:'running',start:new Date().toISOString()};report.phases.push(p);save();
    try{p.evidence=await fn();p.status='passed';return p.evidence;}
    catch(e){p.status='failed';p.error=String(e.message).slice(0,2000);throw e;}
    finally{p.end=new Date().toISOString();save();console.log('PARITY_PHASE '+JSON.stringify(p));}
  }
  const host=async(args,timeout=15000)=>normal((await run(adb,['-P','5044',...args],{timeout,windowsHide:true,maxBuffer:8*1024*1024})).stdout);
  let rt,store,installer,serial,bootId,avd;
  const cmd=(args,timeout=15000)=>{assert(/^emulator-\d{4,5}$/.test(serial||''));return host(['-s',serial,...args],timeout);};
  async function checkGuest(){
    exactAvd(await cmd(['emu','avd','name']),avd);
    const actual=await cmd(['shell','cat','/proc/sys/kernel/random/boot_id']);
    assert.match(actual,/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i);
    if(bootId)assert.equal(actual,bootId,'Guest boot identity changed');
    return actual;
  }
  async function capture(label){
    if(!serial||!avd)return;
    try{await checkGuest();}catch(_){return;}
    for(const [file,args] of [['window',['shell','dumpsys','window']],['cpu',['shell','dumpsys','cpuinfo']],['anr',['shell','dumpsys','activity','lastanr']],['events',['logcat','-d','-b','events','-t','300']]]){
      try{await checkGuest();fs.writeFileSync(path.join(out,label+'-'+file+'.txt'),await cmd(args,12000));}catch(_){console.log('Evidence unavailable: '+file);}
    }
    try{
      await checkGuest();
      const png=(await run(adb,['-P','5044','-s',serial,'exec-out','screencap','-p'],{timeout:15000,encoding:'buffer',maxBuffer:8*1024*1024})).stdout;
      if(png.length>1000&&png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))fs.writeFileSync(path.join(out,label+'.png'),png);
    }catch(_){console.log('Guest screenshot unavailable');}
  }
  async function stableWindow(pkg=null,timeout=180000){
    const end=Date.now()+timeout;let since=0,count=0,last={},captured=false;
    while(Date.now()<end){
      try{
        await checkGuest();last=parseUi(await cmd(['shell','dumpsys','window'],12000),pkg);
        if(last.errors.length&&!captured){captured=true;await capture('first-anr');}
        if(last.ready){if(!since)since=Date.now();count++;if(count>=3&&Date.now()-since>=12000)return {focus:last.focus,samples:count};}
        else{since=0;count=0;}
      }catch(e){since=0;count=0;last={error:String(e.message).slice(0,500)};}
      await delay(4000);
    }
    throw Error('No stable Android window: '+JSON.stringify(last));
  }
  const operation=fn=>international?rt.withApkOperation(fn):fn();
  const progress=p=>console.log('PARITY_INSTALL '+p.stage+' '+String(p.message||''));
  const log=m=>console.log('PARITY_RUNTIME '+String(m));
  async function present(){
    await checkGuest();const p=packagePath(await cmd(['shell','pm','path',PKG]));
    const digest=(await cmd(['shell','sha256sum',p],30000)).split(/\s+/)[0];
    assert.equal(digest,DIGEST,'Installed APK differs from pinned fixture');
    return {apkSha256:digest};
  }
  try{
    await phase('Matched official SDK, source and test host',async()=>{
      assert.equal(await hash(fixture),DIGEST);
      const version=await run(emulator,['-version'],{timeout:30000});
      const versionText=normal(version.stdout+'\n'+version.stderr);
      assert.match(versionText,/Android emulator version 37\.3\.10(?:\.0)?\b/,'SDK changed; results would not match the validated control');
      const accel=await run(emulator,['-accel-check'],{timeout:30000});
      assert.match(accel.stdout+'\n'+accel.stderr,/installed and usable|is working/i);
      const imageDir=path.join(sdk,'system-images','android-34','google_apis_playstore','x86_64');
      const fingerprints={};
      for(const [name,file] of [['emulator.exe',emulator],['adb.exe',adb],...['source.properties','system.img','vendor.img','ramdisk.img','kernel-ranchu','userdata.img'].map(n=>[n,path.join(imageDir,n)])]){
        if(!fs.existsSync(file)){if(['emulator.exe','adb.exe','source.properties','system.img'].includes(name))throw Error('Required SDK file missing: '+name);continue;}
        fingerprints[name]=await hash(file);
      }
      return {version:versionText.split('\n').find(l=>l.includes('Android emulator version')),acceleration:normal(accel.stdout+'\n'+accel.stderr),
        imageProperties:fs.readFileSync(path.join(imageDir,'source.properties'),'utf8'),fingerprints,fixtureSha256:DIGEST};
    });
    await phase('Isolate ADB, app data and settings',async()=>{
      const existing=normal(execFileSync('powershell.exe',['-NoProfile','-Command',"(Get-Process -Name 'emulator','qemu-system-*' -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Id) -join ','"],{encoding:'utf8',windowsHide:true,timeout:10000}));
      assert(!existing,'Another emulator is already running');
      await new Promise((resolve,reject)=>{const s=net.createServer();s.once('error',reject);s.listen(5044,'127.0.0.1',()=>s.close(e=>e?reject(e):resolve()));});
      await host(['keygen',key],30000);await host(['start-server'],30000);
      assert.equal(await host(['devices']),'List of devices attached','Unexpected device on isolated ADB server');
      store=require(path.join(source,'src/core/store.js'));
      assert.equal(path.resolve(store.DATA_DIR),path.join(process.env.APPDATA,international?'apkstart-international':'apkstart'));
      store.ensureDirs();
      store.saveSettings({runtime:{dir:sdk,avdDir:''},engine:{autoMemory:false,memoryMB:3072,cores:3,gpuMode:'swiftshader',
        renderSize:'540x960',dataPartitionGB:6,locale:'off',chineseIme:false,chineseImeDefault:false,fastDns:false,
        keepSnapshot:false,prewarm:false,headless:false,audio:false,idleShutdownMinutes:60,deepTrim:false,autoGrantAppPermissions:false},
        display:{windowEmbed:false,landscape:false},freeform:false,createShortcutOnInstall:false,createStartMenuShortcut:false});
      if(international){const profile=store.profiles.create('Disposable upstream comparison');store.profiles.activate(profile.id);store.ensureDirs();}
      avd=international?store.profiles.avdName():'apkstart';
      const {Runtime}=require(path.join(source,'src/core/engine.js'));
      const {Installer}=require(path.join(source,'src/core/installer.js'));
      rt=new Runtime(source);
      const p=rt.provisioner.paths();
      assert.equal(path.resolve(p.root),sdk);
      assert.equal(path.resolve(p.adbExe),adb);
      assert(path.resolve(p.avdHome).toLowerCase().startsWith(root.toLowerCase()+path.sep));
      installer=new Installer(rt,{launcherTarget:'',launcherArgs:'',cwd:source,isDev:true,desktopDir:path.join(root,'desktop')});
      // Observe the real launch plan without changing the source or its arguments.
      const original=rt.emulator.spawnOnce;
      rt.emulator.spawnOnce=function(plan,options){
        report.plans.push({gpu:plan.gpu,accel:plan.accel,memoryMB:plan.memoryMB,cores:plan.cores,lcd:plan.lcd,wipe:!!plan.wipe,snapshot:plan.snapshot});
        save();
        return original.call(this,plan,options);
      };
      return {freshDataRoot:true,isolatedAdb:true,avd,settings:report.configuration};
    });
    await phase('Cold boot through actual Runtime.ensure',async()=>{
      const ready=await operation(()=>rt.ensure({onLog:log}));
      serial=ready?.client?.serial||rt.emulator.serial;
      assert(ready?.ok&&ready.engine==='emulator',String(ready?.error||'Runtime did not become ready'));
      assert(!ready.reused,'Expected a fresh, not adopted guest');
      assertPlan(report.plans[0]);
      assert.equal(report.plans.length,1,'Runtime needed fallback; not a matched single cold boot');
      bootId=await checkGuest();
      assert.equal(await cmd(['shell','getprop','sys.boot_completed']),'1');
      assert.match(await cmd(['shell','am','get-started-user-state','0']),/RUNNING_UNLOCKED/);
      const evidence=await stableWindow();await capture('boot');return evidence;
    });
    await phase('Install approved signed APK through actual Installer',async()=>{
      await checkGuest();
      assert(!(await cmd(['shell','pm','list','packages','--user','0',PKG])).split('\n').includes('package:'+PKG));
      let result;
      if(international){
        const {prepareInstall}=require(path.join(source,'src/core/apk-install-guard.js'));
        const {withApprovedCopy}=require(path.join(source,'src/core/install-staging.js'));
        const id=store.profiles.currentId(),preview=await prepareInstall(fixture,id);
        assert.equal(preview.sha256,DIGEST);assert.equal(preview.package,PKG);
        result=await operation(()=>withApprovedCopy(preview,id,staged=>installer.install(staged,false,progress)));
      }else result=await installer.install(fixture,progress);
      assert.equal(result?.app?.package,PKG);assert(store.getApp(PKG));
      return await present();
    });
    async function launch(){
      await checkGuest();
      const result=await operation(()=>installer.launch(PKG,{onLog:log,onMark:log}));
      assert(result?.ok&&!result.permissionPending,'Installer did not report a completed launch');
      return await stableWindow(PKG);
    }
    await phase('Launch through actual Installer and verify healthy foreground',async()=>{const e=await launch();await capture('open');return e;});
    await phase('Stop only the fixture and relaunch through actual Installer',async()=>{
      await checkGuest();await cmd(['shell','am','force-stop','--user','0',PKG]);
      const end=Date.now()+30000;let stopped=false;
      while(Date.now()<end){await checkGuest();const state=parseUi(await cmd(['shell','dumpsys','window']),PKG);if(!state.focus&&!state.errors.length){stopped=true;break;}await delay(1000);}
      assert(stopped,'Fixture did not leave foreground');
      const e=await launch();await capture('reopen');return e;
    });
    await phase('Uninstall through actual Installer and verify package absence',async()=>{
      await present();await operation(()=>installer.uninstall(PKG));
      await checkGuest();
      assert(!(await cmd(['shell','pm','list','packages','--user','0',PKG])).split('\n').includes('package:'+PKG));
      assert(!store.getApp(PKG),'App catalog still contains removed fixture');
      assert.equal(report.plans.length,1,'Unexpected extra boot in comparison');
      return {packageAbsent:true,catalogAbsent:true};
    });
    report.complete=true;
  }catch(e){report.error=String(e.message).slice(0,2000);if(!serial&&rt)serial=rt.emulator.serial;await capture('failure');throw e;}
  finally{
    if(rt){
      // Capture only known diagnostic files. Never archive the AVD or ADB keys.
      for(const name of ['emulator.log','runtime.log']){
        try{fs.copyFileSync(path.join(store.DATA_DIR,'logs',name),path.join(out,name));}catch(_){}
      }
      try{
        const cfg=path.join(rt.provisioner.paths().avdHome,avd+'.avd','config.ini');
        fs.copyFileSync(cfg,path.join(out,'avd-config.ini'));
      }catch(_){}
      try{await checkGuest();await cmd(['emu','kill'],15000);}catch(_){}
      try{rt.dispose();}catch(_){}
    }
    save();
  }
}
if(process.argv.includes('--self-test'))selfTest();
else main().then(()=>process.exit(0),e=>{console.error(String(e.stack||e.message));process.exit(1);});

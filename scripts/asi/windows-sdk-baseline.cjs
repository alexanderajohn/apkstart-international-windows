'use strict';
// Independent SDK control; custom variant calls only the fork's userdata preparation method.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),net=require('node:net');
const {spawn,execFile,execFileSync}=require('node:child_process');
const {promisify}=require('node:util');
const {setTimeout:delay}=require('node:timers/promises');
const run=promisify(execFile),gpu=process.env.ASI_BASELINE_GPU,tag=process.env.ASI_BASELINE_IMAGE;
const pkg='org.fossify.math',name='asi_stock_baseline',serial='emulator-5560';
const os=require('node:os');
const cores=Number(process.env.ASI_BASELINE_CORES||3),audio=process.env.ASI_BASELINE_AUDIO||'off',config=process.env.ASI_BASELINE_CONFIG||'stock';
const userdataMode=process.env.ASI_BASELINE_USERDATA||'sdk';
function minimalConfig(imagePath,tag,gpu,cores){
  return [
    'AvdId='+name,'avd.ini.displayname=ApkStart','avd.ini.encoding=UTF-8','abi.type=x86_64','hw.cpu.arch=x86_64',
    'hw.cpu.ncore='+cores,'hw.ramSize=3072','vm.heapSize=384','image.sysdir.1='+imagePath.replace(/\\/g,'/')+'/',
    'tag.id='+tag,'tag.display=Google Play','disk.dataPartition.size=6144M','hw.gpu.enabled=yes','hw.gpu.mode='+gpu,
    'hw.keyboard=yes','hw.wifi=yes','hw.lcd.width=540','hw.lcd.height=960','hw.lcd.density=240','hw.mainKeys=no',
    'ShowDeviceFrame=no','PlayStore.enabled=true','hw.sdCard=no','hw.audioInput=none','hw.camera.back=none',
    'hw.camera.front=none','hw.gps=no','hw.sensors.orientation=no'
  ].join('\n')+'\n';
}
function launchArgs(gpu,cores,audio){
  return ['-avd',name,'-port','5560','-accel','on','-gpu',gpu,'-memory','3072','-cores',String(cores),
    '-skin','540x960','-no-snapshot','-no-boot-anim',...(audio==='off'?['-noaudio']:[]),'-no-metrics'];
}
// Windows adb console output can contain CR CR LF, not just CR LF.
// Normalize line separators only. The AVD name and success token remain exact.
const normalizeSdkText=text=>String(text).replace(/\r+\n/g,'\n').trim();
const assertAvdName=(text,expected)=>assert.equal(normalizeSdkText(text),expected+'\nOK');
function selfTest(){
  for(const ending of ['\n','\r\n','\r\r\n'])assertAvdName(name+ending+'OK'+ending,name);
  assert.throws(()=>assertAvdName('different_avd\r\r\nOK',name));
  assert.throws(()=>assertAvdName(name+'\r\r\nKO',name));
  assert.throws(()=>assertAvdName(name+'\r\r\nOK\r\r\nextra',name));
  assert.equal(normalizeSdkText('1\r\r\npackage:/system/base.apk\r\r\nRUNNING_UNLOCKED\r\r\n'),'1\npackage:/system/base.apk\nRUNNING_UNLOCKED');
  const ini=minimalConfig('C:\\sdk\\image','google_apis_playstore','swiftshader',2);
  assert.match(ini,/^hw\.cpu\.ncore=2$/m);assert.match(ini,/^image\.sysdir\.1=C:\/sdk\/image\/$/m);
  assert(launchArgs('swiftshader',2,'off').includes('-noaudio'));
  assert(!launchArgs('swiftshader',2,'on').includes('-noaudio'));
  assert.equal(launchArgs('swiftshader',3,'off')[launchArgs('swiftshader',3,'off').indexOf('-cores')+1],'3');
  console.log('SDK_TEXT_PARSER_SELF_TEST_OK');
}
async function main(){
  assert(process.platform==='win32'&&process.env.GITHUB_ACTIONS==='true'&&process.env.TEST_RUNNER_ENVIRONMENT==='github-hosted','Disposable Windows CI only');
  assert(['software','swiftshader'].includes(gpu));
  assert(['google_apis_playstore','google_apis'].includes(tag));
  assert([2,3].includes(cores));assert(['on','off'].includes(audio));assert(['stock','minimal'].includes(config));
  if(config==='minimal')assert.equal(tag,'google_apis_playstore');
  assert(['sdk','custom'].includes(userdataMode));
  if(userdataMode==='custom')assert.equal(config,'minimal');
  const temp=fs.realpathSync(process.env.RUNNER_TEMP),root=fs.mkdtempSync(path.join(temp,'asi-stock-'));
  const out=path.join(temp,'windows-sdk-baseline');fs.mkdirSync(out,{recursive:true});
  // Scope the same key directory to both SDK processes. Never change the
  // runner account's existing Android credentials or disable ADB authentication.
  // The private key stays outside uploaded evidence and lives only in this job.
  const userHome=path.join(root,'.android'),key=path.join(userHome,'adbkey');
  process.env.APPDATA=path.join(root,'roaming');
  process.env.LOCALAPPDATA=path.join(root,'local');
  process.env.HOME=root;
  process.env.USERPROFILE=root;
  process.env.ANDROID_SDK_HOME=root;
  process.env.ANDROID_USER_HOME=userHome;
  process.env.ANDROID_EMULATOR_HOME=userHome;
  process.env.ANDROID_AVD_HOME=path.join(root,'avd');
  process.env.ANDROID_ADB_SERVER_PORT='5045';
  process.env.ADB_VENDOR_KEYS=key;
  fs.mkdirSync(process.env.ANDROID_AVD_HOME);fs.mkdirSync(userHome);
  const sdk=process.env.ANDROID_HOME,emulator=path.join(sdk,'emulator','emulator.exe'),adb=path.join(sdk,'platform-tools','adb.exe');
  const image='system-images;android-34;'+tag+';x86_64';
  const report={scope:'Independent SDK control, not release validation; isolate exact fork userdata creation from SDK-managed seed',revision:process.env.GITHUB_SHA,case:process.env.ASI_BASELINE_CASE,gpu,image,cores,audio,config,userdataMode,host:{logicalCpus:os.availableParallelism(),totalMB:Math.round(os.totalmem()/1048576),freeMB:Math.round(os.freemem()/1048576)},phases:[],complete:false};
  console.log('CONTROL_CONFIGURATION '+JSON.stringify(report));
  const save=()=>fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(report,null,2)+'\n');
  const hostCmd=async(args,timeout=15000)=>normalizeSdkText((await run(adb,['-P','5045',...args],{timeout,windowsHide:true,maxBuffer:8*1024*1024})).stdout);
  const cmd=(args,timeout=15000)=>hostCmd(['-s',serial,...args],timeout);
  let previousState='',serverStarted=false;
  const transport=async()=>{
    try{
      const list=await hostCmd(['devices']);
      return list.split(/\r?\n/).map(line=>line.trim().split(/\s+/))
        .find(parts=>parts[0]===serial)?.[1]||'no-device';
    }catch(_){return 'adb-server-unavailable';}
  };
  const observeState=async()=>{
    const state=await transport();
    if(state!==previousState){
      previousState=state;
      (report.transportHistory||(report.transportHistory=[])).push({at:new Date().toISOString(),state});
      save();console.log('Stock AVD transport: '+state);
    }
    return state;
  };
  let guest;
  const alive=()=>guest&&guest.exitCode===null&&guest.signalCode===null;
  async function phase(label,fn){
    const step={label,status:'running'};report.phases.push(step);save();
    try{step.evidence=await fn();step.status='passed';}
    catch(e){step.status='failed';step.error=String(e.message).slice(0,1000);throw e;}
    finally{save();console.log(JSON.stringify(step));}
  }
  async function checkAvd(){assertAvdName(await cmd(['emu','avd','name']),name);}
  async function capture(label){
    for(const [file,args] of [['window',['shell','dumpsys','window']],['cpu',['shell','dumpsys','cpuinfo']],['anr',['shell','dumpsys','activity','lastanr']],['events',['logcat','-d','-b','events','-t','300']]]){
      try{await checkAvd();const evidence=await cmd(args,12000);fs.writeFileSync(path.join(out,label+'-'+file+'.txt'),evidence);
        // Emit bounded diagnostic summaries on disposable test devices, not keys or arbitrary user logs.
        if(file==='anr')console.log('CONTROL_ANR '+evidence.split(/\r?\n/).filter(l=>/ANR in |Reason:|CPU usage|Load:|system_server|com\.android\.systemui/i.test(l)).slice(0,24).join(' | ').slice(0,3000));
        if(file==='cpu')console.log('CONTROL_CPU '+evidence.split(/\r?\n/).filter(l=>/Load:|TOTAL|system_server|com\.android\.systemui/i.test(l)).slice(0,15).join(' | ').slice(0,1800));
      }catch(_){console.log(file+' unavailable');}
    }
    try{await checkAvd();const png=(await run(adb,['-s',serial,'exec-out','screencap','-p'],{timeout:15000,encoding:'buffer',maxBuffer:8*1024*1024})).stdout;
      if(png.length>1000&&png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))fs.writeFileSync(path.join(out,label+'.png'),png);
    }catch(_){console.log('Screenshot unavailable');}
  }
  async function stableWindow(packageName=null,timeout=180000){
    const end=Date.now()+timeout;let since=0,samples=0,last='',anrCaptured=false;
    while(Date.now()<end&&alive()){
      try{
        await checkAvd();
        const lines=(await cmd(['shell','dumpsys','window'],12000)).split(/\r?\n/).map(x=>x.trim());
        const errors=lines.filter(x=>/^(?:mCurrentFocus=|Window #\d+ Window\{)/.test(x)&&/Application Not Responding|Application Error|ANR:/i.test(x));
        const focus=lines.find(x=>/^mCurrentFocus=Window\{/.test(x)&&(!packageName||x.includes(' '+packageName+'/')));
        last=JSON.stringify({focus,errors});
        if(errors.length&&!anrCaptured){anrCaptured=true;console.log('Stock AVD ANR '+last);await capture(packageName?'launch-anr':'boot-anr');}
        if(focus&&!errors.length){if(!since)since=Date.now();samples++;if(samples>=3&&Date.now()-since>=12000)return {focus,samples};}
        else{since=0;samples=0;}
      }catch(e){last=String(e.message).slice(0,500);since=0;samples=0;}
      await delay(4000);
    }
    throw Error('No stable Android window: '+last);
  }
  try{
    await phase('Record SDK and acceleration',async()=>{
      const version=await run(emulator,['-version'],{timeout:30000}),accel=await run(emulator,['-accel-check'],{timeout:30000});
      const source=fs.readFileSync(path.join(sdk,'system-images','android-34',tag,'x86_64','source.properties'),'utf8');
      assert.match(accel.stdout+'\n'+accel.stderr,/installed and usable|is working/i);
      return {version:(version.stdout+version.stderr).trim(),acceleration:accel.stdout.trim(),imageProperties:source};
    });
    await phase('Prepare shared authenticated ADB identity before emulator start',async()=>{
      // Do not take over an existing server. Hosted test runner is disposable;
      // the binding is only a preflight check, then adb owns the private port.
      await new Promise((resolve,reject)=>{
        const socket=net.createServer();
        socket.once('error',reject);
        socket.listen(5045,'127.0.0.1',()=>socket.close(error=>error?reject(error):resolve()));
      });
      await hostCmd(['keygen',key],30000);
      assert(fs.statSync(key).size>0&&fs.statSync(key+'.pub').size>0,'ADB key generation incomplete');
      await hostCmd(['start-server'],30000);
      serverStarted=true;
      const devices=await hostCmd(['devices']);
      assert.equal(devices.split(/\r?\n/).slice(1).filter(line=>line.trim()).length,0,'Unexpected device on isolated ADB server');
      return {freshKeyPair:true,serverStartedBeforeEmulator:true,authenticationEnabled:true,port:5045};
    });
    await phase('Create stock AVD with avdmanager',async()=>{
      execFileSync('cmd.exe',['/d','/c','avdmanager.bat','create','avd','-n',name,'-k',image,'-d','pixel_2'],
        {input:'no\n',stdio:['pipe','inherit','inherit'],timeout:90000});
      const cfg=path.join(process.env.ANDROID_AVD_HOME,name+'.avd','config.ini');
      let ini=fs.readFileSync(cfg,'utf8').replace(/^(?:disk\.dataPartition\.size|hw\.lcd\.(?:width|height|density)|skin\.(?:name|path))\s*=.*$/gm,'');
      ini+='\ndisk.dataPartition.size=6G\nhw.lcd.width=540\nhw.lcd.height=960\nhw.lcd.density=240\nskin.name=540x960\nskin.path=540x960\n';
      if(config==='minimal')ini=minimalConfig(path.join(sdk,'system-images','android-34',tag,'x86_64'),tag,gpu,cores);
      fs.writeFileSync(cfg,ini);fs.writeFileSync(path.join(out,'avd-config.txt'),ini);
      return {memoryMB:3072,cores,display:'540x960',gpu,audio,config};
    });
    await phase('Record or prepare fresh userdata seed',async()=>{
      const avd=path.join(process.env.ANDROID_AVD_HOME,name+'.avd');
      assert.equal(path.dirname(fs.realpathSync(avd)),fs.realpathSync(process.env.ANDROID_AVD_HOME));
      const candidates=['userdata-qemu.img','userdata-qemu.img.qcow2'];
      const inventory=()=>candidates.filter(f=>fs.existsSync(path.join(avd,f))).map(f=>({name:f,bytes:fs.statSync(path.join(avd,f)).size}));
      const before=inventory();
      const source=path.join(sdk,'system-images','android-34',tag,'x86_64','userdata.img');
      const sourceBytes=fs.existsSync(source)?fs.statSync(source).size:null;
      if(userdataMode==='custom'){
        // Only a newly created, disposable AVD; preserve SDK-generated seed files.
        const quarantine=path.join(root,'sdk-seed');fs.mkdirSync(quarantine);
        for(const f of before)fs.renameSync(path.join(avd,f.name),path.join(quarantine,f.name));
        assert.equal(inventory().length,0);
        const {EmulatorEngine}=require('../../src/core/emulator');
        const engine=Object.create(EmulatorEngine.prototype);
        engine.locate=()=>({emulatorExe:emulator});
        engine.log=line=>console.log('CONTROL_USERDATA '+String(line).slice(0,500));
        const result=engine.ensureDataPartition(avd,6144);
        assert(result?.ok&&result.created===true,'Exact fork fresh userdata preparation failed: '+JSON.stringify(result));
      }
      const evidence={mode:userdataMode,sourceBytes,before,after:inventory()};
      console.log('CONTROL_USERDATA_EVIDENCE '+JSON.stringify(evidence));
      return evidence;
    });
    await phase('Cold boot and verify interactive Android',async()=>{
      const fd=fs.openSync(path.join(out,'emulator.log'),'w');
      try{const args=launchArgs(gpu,cores,audio);report.launchArgs=args;save();console.log('CONTROL_ARGS '+JSON.stringify(args));
        guest=spawn(emulator,args,{stdio:['ignore',fd,fd],windowsHide:true});}
      finally{fs.closeSync(fd);}
      guest.on('error',e=>console.error('Emulator spawn error',e.message));guest.unref();
      const end=Date.now()+12*60000;let previous='',ready=false,lastError='';
      let authorized=false;
      while(Date.now()<end&&alive()){
        const state=await observeState();
        if(state==='device'){
          authorized=true;
          try{await checkAvd();
            const props=await cmd(['shell','getprop sys.boot_completed; pm path android; am get-started-user-state 0; cat /proc/sys/kernel/random/boot_id']);
            const id=props.match(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/im)?.[0];
            if(/^1\r?$/m.test(props)&&/^package:\/.+/m.test(props)&&/RUNNING_UNLOCKED/.test(props)&&id){
              if(id===previous){ready=true;break;}previous=id;
            }else previous='';
          }catch(error){previous='';lastError=String(error.message).slice(0,300);}
        }else previous='';
        await delay(5000);
      }
      report.bootEvidence={authorized,bootAndUnlocked:ready,lastTransport:previousState,lastError};
      save();
      assert(authorized,'Stock AVD did not establish authenticated ADB transport; last state: '+previousState);
      assert(ready,'Stock Android did not complete boot and unlock; last state: '+previousState+'; '+lastError);
      const ui=await stableWindow(null,300000);await capture('boot-ready');return ui;
    });
    await phase('Install pinned Calculator APK',async()=>{
      await checkAvd();assert.match(await cmd(['install',path.join(temp,'baseline-calculator.apk')],120000),/^Success\r?$/m);
      const result=await cmd(['shell','pm','path',pkg]);assert.match(result,/^package:\/.+base\.apk\r?$/m);return result;
    });
    let activity;
    await phase('Launch and verify foreground focus',async()=>{
      await checkAvd();const result=await cmd(['shell','cmd','package','resolve-activity','--brief','-a','android.intent.action.MAIN','-c','android.intent.category.LAUNCHER',pkg]);
      activity=result.split(/\r?\n/).find(x=>x.startsWith(pkg+'/')&&/^[\w.$]+\/[\w.$]+$/.test(x));assert(activity);
      assert.match(await cmd(['shell','am','start','-W','-n',activity],60000),/^Status:\s*ok\r?$/m);
      const ui=await stableWindow(pkg);await capture('calculator');return ui;
    });
    await phase('Close and relaunch',async()=>{
      await checkAvd();await cmd(['shell','am','force-stop','--user','0',pkg]);
      assert.match(await cmd(['shell','am','start','-W','-n',activity],60000),/^Status:\s*ok\r?$/m);
      return await stableWindow(pkg);
    });
    await phase('Uninstall fixture and verify absence',async()=>{
      await checkAvd();assert.match(await cmd(['uninstall',pkg],120000),/^Success\r?$/m);
      assert(!(await cmd(['shell','pm','list','packages','--user','0',pkg])).split(/\r?\n/).includes('package:'+pkg));
      return {absent:true};
    });
    report.complete=true;
  }catch(e){report.error=String(e.message).slice(0,1000);if(alive())await capture('failure');throw e;}
  finally{
    save();
    if(serverStarted){try{await checkAvd();await cmd(['emu','kill']);}catch(_){} }
    // Do not upload or print adbkey/adbkey.pub. The runner destroys the job-local identity.
  }
}
if(process.argv.includes('--self-test'))selfTest();
else main().catch(e=>{console.error(e.message);process.exitCode=1;});

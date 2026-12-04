'use strict';
// Independent control: official SDK only; no ApkStart runtime code.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn,execFile,execFileSync}=require('node:child_process');
const {promisify}=require('node:util');
const {setTimeout:delay}=require('node:timers/promises');
const run=promisify(execFile),gpu=process.env.ASI_BASELINE_GPU;
const pkg='org.fossify.math',name='asi_stock_baseline',serial='emulator-5560';
async function main(){
  assert(process.platform==='win32'&&process.env.GITHUB_ACTIONS==='true'&&process.env.TEST_RUNNER_ENVIRONMENT==='github-hosted','Disposable Windows CI only');
  assert(['software','swiftshader'].includes(gpu));
  const temp=fs.realpathSync(process.env.RUNNER_TEMP),root=fs.mkdtempSync(path.join(temp,'asi-stock-'));
  const out=path.join(temp,'windows-sdk-baseline');fs.mkdirSync(out,{recursive:true});
  process.env.ANDROID_AVD_HOME=path.join(root,'avd');
  process.env.ANDROID_EMULATOR_HOME=path.join(root,'emulator-home');
  process.env.ANDROID_ADB_SERVER_PORT='5045';
  fs.mkdirSync(process.env.ANDROID_AVD_HOME);fs.mkdirSync(process.env.ANDROID_EMULATOR_HOME);
  const sdk=process.env.ANDROID_HOME,emulator=path.join(sdk,'emulator','emulator.exe'),adb=path.join(sdk,'platform-tools','adb.exe');
  const image='system-images;android-34;google_apis_playstore;x86_64';
  const report={scope:'Stock SDK only, not release validation',revision:process.env.GITHUB_SHA,gpu,image,phases:[],complete:false};
  const save=()=>fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(report,null,2)+'\n');
  const cmd=async(args,timeout=15000)=>(await run(adb,['-s',serial,...args],{timeout,windowsHide:true,maxBuffer:8*1024*1024})).stdout.trim();
  let guest;
  const alive=()=>guest&&guest.exitCode===null&&guest.signalCode===null;
  async function phase(label,fn){
    const step={label,status:'running'};report.phases.push(step);save();
    try{step.evidence=await fn();step.status='passed';}
    catch(e){step.status='failed';step.error=String(e.message).slice(0,1000);throw e;}
    finally{save();console.log(JSON.stringify(step));}
  }
  async function checkAvd(){assert.equal((await cmd(['emu','avd','name'])).replace(/\r\n/g,'\n'),name+'\nOK');}
  async function capture(label){
    for(const [file,args] of [['window',['shell','dumpsys','window']],['cpu',['shell','dumpsys','cpuinfo']],['anr',['shell','dumpsys','activity','lastanr']],['events',['logcat','-d','-b','events','-t','300']]]){
      try{await checkAvd();fs.writeFileSync(path.join(out,label+'-'+file+'.txt'),await cmd(args,12000));}catch(_){console.log(file+' unavailable');}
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
      const source=fs.readFileSync(path.join(sdk,'system-images','android-34','google_apis_playstore','x86_64','source.properties'),'utf8');
      assert.match(accel.stdout+'\n'+accel.stderr,/installed and usable|is working/i);
      return {version:(version.stdout+version.stderr).trim(),acceleration:accel.stdout.trim(),imageProperties:source};
    });
    await phase('Create stock AVD with avdmanager',async()=>{
      execFileSync('cmd.exe',['/d','/c','avdmanager.bat','create','avd','-n',name,'-k',image,'-d','pixel_2'],
        {input:'no\n',stdio:['pipe','inherit','inherit'],timeout:90000});
      const cfg=path.join(process.env.ANDROID_AVD_HOME,name+'.avd','config.ini');
      let ini=fs.readFileSync(cfg,'utf8').replace(/^(?:disk\.dataPartition\.size|hw\.lcd\.(?:width|height|density)|skin\.(?:name|path))\s*=.*$/gm,'');
      ini+='\ndisk.dataPartition.size=6G\nhw.lcd.width=540\nhw.lcd.height=960\nhw.lcd.density=240\nskin.name=540x960\nskin.path=540x960\n';
      fs.writeFileSync(cfg,ini);fs.writeFileSync(path.join(out,'avd-config.txt'),ini);
      return {memoryMB:3072,cores:3,display:'540x960',gpu};
    });
    await phase('Cold boot and verify interactive Android',async()=>{
      const fd=fs.openSync(path.join(out,'emulator.log'),'w');
      try{guest=spawn(emulator,['-avd',name,'-port','5560','-accel','on','-gpu',gpu,'-memory','3072','-cores','3',
        '-skin','540x960','-no-snapshot','-no-boot-anim','-noaudio','-no-metrics'],{stdio:['ignore',fd,fd],windowsHide:true});}
      finally{fs.closeSync(fd);}
      guest.on('error',e=>console.error('Emulator spawn error',e.message));guest.unref();
      const end=Date.now()+12*60000;let previous='',ready=false;
      while(Date.now()<end&&alive()){
        try{await checkAvd();
          const props=await cmd(['shell','getprop sys.boot_completed; pm path android; am get-started-user-state 0; cat /proc/sys/kernel/random/boot_id']);
          const id=props.match(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/im)?.[0];
          if(/^1\r?$/m.test(props)&&/^package:\/.+/m.test(props)&&/RUNNING_UNLOCKED/.test(props)&&id){
            if(id===previous){ready=true;break;}previous=id;
          }else previous='';
        }catch(_){previous='';}
        await delay(5000);
      }
      assert(ready,'Stock Android did not complete boot and unlock');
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
  finally{save();try{await checkAvd();await cmd(['emu','kill']);}catch(_){}}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});

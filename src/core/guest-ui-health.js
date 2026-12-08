'use strict';
const {validPackageName}=require('./pkgname');
const {isTransientAdbError}=require('./adb-transport');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const SYSTEM_UI_ERROR='Android System UI is not responding. Restart Android from Runtime Manager; installed app data has been retained.';
const FOCUS_ERROR='Android app did not acquire input focus. Check the Android window and Runtime Manager.';
function parseGuestWindows(raw,pkg=null){
  if(pkg!==null&&!validPackageName(pkg))throw Error('Invalid package name');
  const lines=String(raw||'').split(/\r?\n/).map(s=>s.trim());
  const current=lines.filter(s=>/^mCurrentFocus=/.test(s));
  const focused=current.filter(s=>/Window\{[^}]+\}/.test(s)).map(s=>s.slice('mCurrentFocus='.length));
  const errors=lines.filter(s=>/^(?:mCurrentFocus=|Window #\d+ Window\{)/.test(s)&&/(Application Not Responding|Application Error|ANR:)/i.test(s));
  const systemAnr=errors.some(s=>/(?:com\.android\.systemui\b|(?:Application Not Responding|Application Error|ANR)\s*:\s*(?:system|system_server)(?:[}\s:]|$))/i.test(s));
  const matchPkg=s=>pkg!==null&&s.includes(' '+pkg+'/');
  // Android permission requests belong to the OS and require user action.
  const permissionPrompt=focused.some(s=>/\bcom\.(?:android|google\.android)\.permissioncontroller\//.test(s));
  const focusedApp=lines.filter(s=>/^mFocusedApp=/.test(s));
  const ready=!errors.length&&focused.length>0&&
    (pkg===null||focused.some(matchPkg));
  return {ready,systemAnr,errors,focused,focusedApp,permissionPrompt:!errors.length&&permissionPrompt};
}
function needsNativeForegroundPreparation(health,power){
  // Only an observed awake guest with normal focus can skip wake/unlock.
  // Missing evidence, lockscreen or a non-awake state requires preparation.
  return !health?.ready || !/^\s*mWakefulness=Awake\s*$/m.test(String(power||'')) ||
    !health.focused?.length || health.focused.some(line=>/keyguard|lockscreen|notificationshade|statusbar/i.test(line));
}
async function readGuestUi(client,pkg=null){
  // 'dumpsys window windows' omits the display's mCurrentFocus on API 34.
  const raw=await client.shell('dumpsys window',{timeout:12000});
  return parseGuestWindows(raw,pkg);
}
async function waitGuestUi(client,{pkg=null,checkGuest,timeoutMs=45000,intervalMs=2000,stableSamples=2,minStableMs=0,pause=sleep,now=Date.now,onDiagnostic=()=>{},allowPermissionPrompt=false}={}){
  if(typeof checkGuest!=='function')throw Error('Guest UI inspection requires Profile ownership');
  const deadline=now()+timeoutMs;
  let consecutive=0,stableSince=null,last=null,reported=false;
  const reset=()=>{consecutive=0;stableSince=null;};
  for(;;){
    let result=null;
    try {
      await checkGuest();
      try{result=await readGuestUi(client,pkg);}catch(_){/* unavailable is never success */}
      await checkGuest();
    } catch(error) {
      // A lost transport resets the stable window; authorization and identity
      // errors must still abort immediately. Never adopt a new guest here.
      if(!isTransientAdbError(error))throw error;
      result=null;
    }
    if(result){
      last=result;
      if(result.systemAnr&&!reported){
        reported=true;onDiagnostic('Android System UI ANR observed; waiting for a healthy window.');
      }
      if(result.ready){
        if(stableSince===null)stableSince=now();
        if(++consecutive>=stableSamples&&now()-stableSince>=minStableMs)return {...result,status:'ready'};
      } else reset();
      if(allowPermissionPrompt&&pkg&&result.permissionPrompt&&result.focusedApp.some(s=>s.includes(' '+pkg+'/')))
        return {...result,status:'permission-pending'};
    }else reset();
    if(now()>=deadline)break;
    await pause(intervalMs);
  }
  return {...last,ready:false,status:'blocked',error:last?.systemAnr?SYSTEM_UI_ERROR:FOCUS_ERROR};
}
// Send one orderly emulator shutdown request to the same verified fresh
// guest. Do not kill a process, wipe data, or retry the command on uncertainty.
async function requestFreshGuestStop(client,{checkGuest,stillEligible,isStopped,pause=sleep,now=Date.now,timeoutMs=45000}={}){
  if(typeof checkGuest!=='function'||typeof stillEligible!=='function'||typeof isStopped!=='function')
    throw Error('Fresh Android recovery requires ownership and shutdown checks');
  if(!stillEligible())return false;
  await checkGuest();
  if(!stillEligible())return false;
  try{await client.exec(['emu','kill'],{timeout:10000});}
  catch(error){if(!isTransientAdbError(error))throw error;}
  const deadline=now()+timeoutMs;
  while(stillEligible()){
    if(await isStopped())return stillEligible();
    if(now()>=deadline)return false;
    await pause(500);
  }
  return false;
}
// A failed boot must retire the exact tracked AVD before changing port or GPU.
// Never force-kill an unverified console or an authorization prompt.
async function retireBootAttempt({eligible,ownsProcess,consoleAlive,deviceState,readAvd,expectedAvd,client,waitRelease}){
  if(!eligible())throw Error('Android Profile changed during recovery');
  if(await consoleAlive()){
    const checkGuest=async()=>{
      if(!eligible()||!ownsProcess())throw Error('Cannot verify failed Android startup ownership; close its window before retrying.');
      const state=await deviceState();
      if(state==='unauthorized')throw Error('Android debugging authorization is pending. Close Android normally before retrying.');
      if(await readAvd()!==expectedAvd||!eligible()||!ownsProcess())
        throw Error('Cannot verify failed Android startup ownership; close its window before retrying.');
    };
    const stopped=await requestFreshGuestStop(client,{
      checkGuest,stillEligible:eligible,isStopped:async()=>!ownsProcess()&&!await consoleAlive()
    });
    if(!stopped)throw Error('Android did not close cleanly. Close its window and retry; Profile data was not reset.');
  }
  if(!eligible())throw Error('Android Profile changed during recovery');
  await waitRelease();
  if(!eligible())throw Error('Android Profile changed during recovery');
}
module.exports={parseGuestWindows,needsNativeForegroundPreparation,readGuestUi,waitGuestUi,requestFreshGuestStop,retireBootAttempt,SYSTEM_UI_ERROR,FOCUS_ERROR};

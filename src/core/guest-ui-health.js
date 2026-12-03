'use strict';
const {validPackageName}=require('./pkgname');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const SYSTEM_UI_ERROR='Android System UI is not responding. Restart Android from Runtime Manager; installed app data has been retained.';
const FOCUS_ERROR='Android app did not acquire input focus. Check the Android window and Runtime Manager.';
function parseGuestWindows(raw,pkg=null){
  if(pkg!==null&&!validPackageName(pkg))throw Error('Invalid package name');
  const lines=String(raw||'').split(/\r?\n/).map(s=>s.trim());
  const current=lines.filter(s=>/^mCurrentFocus=/.test(s));
  const focused=current.filter(s=>/Window\{[^}]+\}/.test(s)).map(s=>s.slice('mCurrentFocus='.length));
  const errors=lines.filter(s=>/^(?:mCurrentFocus=|Window #\d+ Window\{)/.test(s)&&/(Application Not Responding|Application Error|ANR:)/i.test(s));
  const systemAnr=errors.some(s=>/com\.android\.systemui\b/i.test(s));
  const matchPkg=s=>pkg!==null&&s.includes(' '+pkg+'/');
  // Android permission requests belong to the OS and require user action.
  const permissionPrompt=focused.some(s=>/\bcom\.(?:android|google\.android)\.permissioncontroller\//.test(s));
  const focusedApp=lines.filter(s=>/^mFocusedApp=/.test(s));
  const ready=!errors.length&&focused.length>0&&
    (pkg===null||focused.some(matchPkg));
  return {ready,systemAnr,errors,focused,focusedApp,permissionPrompt:!errors.length&&permissionPrompt};
}
async function readGuestUi(client,pkg=null){
  // 'dumpsys window windows' omits the display's mCurrentFocus on API 34.
  const raw=await client.shell('dumpsys window',{timeout:12000});
  return parseGuestWindows(raw,pkg);
}
async function waitGuestUi(client,{pkg=null,checkGuest,timeoutMs=45000,intervalMs=2000,stableSamples=2,pause=sleep,now=Date.now,onDiagnostic=()=>{},allowPermissionPrompt=false}={}){
  if(typeof checkGuest!=='function')throw Error('Guest UI inspection requires Profile ownership');
  const deadline=now()+timeoutMs;
  let consecutive=0,last=null,reported=false;
  for(;;){
    await checkGuest();
    let result=null;
    try{result=await readGuestUi(client,pkg);}catch(_){/* unavailable is never success */}
    await checkGuest();
    if(result){
      last=result;
      if(result.systemAnr&&!reported){
        reported=true;onDiagnostic('Android System UI ANR observed; waiting for a healthy window.');
      }
      if(result.ready){if(++consecutive>=stableSamples)return {...result,status:'ready'};}
      else consecutive=0;
      if(allowPermissionPrompt&&pkg&&result.permissionPrompt&&result.focusedApp.some(s=>s.includes(' '+pkg+'/')))
        return {...result,status:'permission-pending'};
    }else consecutive=0;
    if(now()>=deadline)break;
    await pause(intervalMs);
  }
  return {...last,ready:false,status:'blocked',error:last?.systemAnr?SYSTEM_UI_ERROR:FOCUS_ERROR};
}
module.exports={parseGuestWindows,readGuestUi,waitGuestUi,SYSTEM_UI_ERROR,FOCUS_ERROR};

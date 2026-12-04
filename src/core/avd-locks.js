'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {randomUUID} = require('node:crypto');
const ERROR = 'AVD lock is held or stale. Close the owning emulator before starting this Profile.';
// The emulator may append .lock to snapshot.lock itself. These are the
// specific emulator locks only, not an arbitrary *.lock removal policy.
const pidLocks = new Set(['hardware-qemu.ini.lock','userdata-qemu.img.lock','cache.img.lock','snapshot.lock','snapshot.lock.lock','multiinstance.lock']);
const markerLocks = new Set(['snapshot.lock','multiinstance.lock']);
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

function blocked(reason,name='') {
  return Object.assign(Error(ERROR),{
    code:'ASI_AVD_LOCK_BLOCKED',lockReason:reason,lockName:pidLocks.has(name.toLowerCase())?name.toLowerCase():''
  });
}
function pidGone(pid) {
  try { process.kill(pid, 0); return false; }
  catch (e) { return e.code === 'ESRCH'; }
}

// Require that no Android emulator/QEMU process is alive and that any
// specified lock file is exclusively readable. Never terminate processes.
function windowsIdle(file = '') {
  const script = [
    "$ErrorActionPreference='Stop'",
    "$running=@(Get-Process | Where-Object { $_.ProcessName -match '^(emulator(?:64)?(?:[-_].*)?|qemu(?:[-_].*)?)$' })",
    "if ($running.Count -ne 0) { exit 2 }",
    "if ($env:ASI_LOCK_PROBE_PATH) { $item=Get-Item -LiteralPath $env:ASI_LOCK_PROBE_PATH -Force; if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { exit 3 }; $f=[System.IO.File]::Open($item.FullName,[System.IO.FileMode]::Open,[System.IO.FileAccess]::Read,[System.IO.FileShare]::None); $f.Dispose() }",
    "Write-Output ASI_LOCK_PROBE_IDLE"
  ].join('; ');
  const result = spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{
    env:{...process.env,ASI_LOCK_PROBE_PATH:file}, windowsHide:true, encoding:'utf8', timeout:10000
  });
  return !result.error && result.status===0 && String(result.stdout).trim()==='ASI_LOCK_PROBE_IDLE';
}

function readPidRecord(entry,name) {
  const info=fs.lstatSync(entry);
  if(info.isSymbolicLink())throw blocked('redirected-lock',name);
  let file;
  if(info.isDirectory()){
    const entries=fs.readdirSync(entry);
    if(entries.length!==1||entries[0]!=='pid')throw blocked('unknown-pid-directory',name);
    file=path.join(entry,'pid');
  } else if(info.isFile()) {
    file=entry;
  } else throw blocked('unknown-lock-type',name);
  const st=fs.lstatSync(file);
  if (!st.isFile() || st.isSymbolicLink() || st.nlink!==1 || st.size<1 || st.size>64)
    throw blocked('invalid-pid-record',name);
  // Android Studio's AVD manager reads the first NUL-delimited decimal PID.
  // Preserve/compare every byte, including any trailing identity metadata.
  const raw=fs.readFileSync(file).toString('latin1');
  const first=raw.split('\x00',1)[0].replace(/[\r\n]+$/,'');
  if (!/^[1-9]\d{0,9}$/.test(first))throw blocked('invalid-pid-record',name);
  const pid=Number(first);
  if (!Number.isSafeInteger(pid) || pid>0xffffffff)throw blocked('invalid-pid-record',name);
  return {pid,raw,file,ino:st.ino,mtime:st.mtimeMs,size:st.size,entryIno:info.ino};
}
const sameRecord=(a,b)=>a.pid===b.pid&&a.raw===b.raw&&a.ino===b.ino&&a.mtime===b.mtime&&a.size===b.size&&a.entryIno===b.entryIno&&a.file===b.file;
function recoverAvdLocks(avdDir,{platform=process.platform,isGone=pidGone,isIdle=windowsIdle,onRecovered=()=>{},requireIdle=false,stillEligible=()=>true}={}) {
  const names=fs.readdirSync(avdDir).filter(n=>/\.lock$/i.test(n));
  if (!names.length&&!requireIdle)return [];
  // Unknown platforms, symlinks/reparse redirects, live or unverifiable
  // owners remain blocked. Never touch a lock outside the selected AVD.
  const normalized=p=>path.resolve(p).toLowerCase();
  if(platform!=='win32'||fs.lstatSync(avdDir).isSymbolicLink()||
     normalized(fs.realpathSync(avdDir))!==normalized(avdDir))throw blocked('unverified-avd-path');
  if(!stillEligible())throw Error('Android Profile changed during recovery');
  if(!isIdle())throw blocked('emulator-process-or-probe-busy');
  const stale=[],markers=[];
  for(const name of names) {
    const entry=path.join(avdDir,name),lower=name.toLowerCase();
    if(!pidLocks.has(lower))throw blocked('unknown-lock-name');
    const info=fs.lstatSync(entry);
    if(info.isSymbolicLink())throw blocked('redirected-lock',lower);
    if(info.isFile() && markerLocks.has(lower)) {
      if(info.nlink!==1)throw blocked('invalid-marker',lower);
      if(!isIdle(entry))throw blocked('marker-in-use',lower);
      markers.push({entry,name:lower,ino:info.ino});
    } else {
      const record=readPidRecord(entry,lower);
      if(!isGone(record.pid))throw blocked('pid-live-or-unverified',lower);
      if(!isIdle(record.file))throw blocked('pid-file-in-use',lower);
      stale.push({entry,record,name:lower});
    }
  }
  // Complete validation before changing anything. Preserve all bytes of a
  // verified stale PID lock by renaming it in place, never deleting userdata.
  if(!stillEligible())throw Error('Android Profile changed during recovery');
  if(!isIdle())throw blocked('emulator-process-or-probe-busy');
  for(const item of stale) {
    const current=readPidRecord(item.entry,item.name);
    if(!sameRecord(current,item.record))throw blocked('lock-changed',item.name);
    if(!isGone(current.pid))throw blocked('pid-live-or-unverified',item.name);
  }
  for(const item of markers){
    const info=fs.lstatSync(item.entry);
    if(!info.isFile()||info.isSymbolicLink()||info.nlink!==1||info.ino!==item.ino)throw blocked('lock-changed',item.name);
    if(!isIdle(item.entry))throw blocked('marker-in-use',item.name);
  }
  const moved=[];
  for(const item of stale) {
    if(!stillEligible())throw Error('Android Profile changed during recovery');
    if(!isIdle(item.record.file)||!isGone(item.record.pid))throw blocked('pid-file-in-use',item.name);
    const current=readPidRecord(item.entry,item.name);
    if(!sameRecord(current,item.record))throw blocked('lock-changed',item.name);
    const dest=item.entry+'.asi-stale-'+randomUUID();
    fs.renameSync(item.entry,dest);
    moved.push(path.basename(dest));
    onRecovered(item.name);
  }
  return moved;
}

// A wrapper exit and closed console do not prove that disk locks are released.
// Wait for the actual owner/process and handle checks, with a firm deadline.
// Unknown lock types are not guessed at, and a cancelled Profile stops recovery.
async function waitForAvdLocks(avdDir,{timeoutMs=90000,intervalMs=2000,now=Date.now,pause=sleep,
  ready=async()=>true,stillEligible=()=>true,onBlocked=()=>{},...options}={}){
  const deadline=now()+timeoutMs;
  let lastKey='';
  const transient=new Set(['emulator-process-or-probe-busy','marker-in-use','pid-live-or-unverified','pid-file-in-use','lock-changed','adb-or-console-busy']);
  for(;;){
    if(!stillEligible())throw Error('Android Profile changed during recovery');
    try{
      if(!await ready())throw blocked('adb-or-console-busy');
      if(!stillEligible())throw Error('Android Profile changed during recovery');
      const moved=recoverAvdLocks(avdDir,{...options,requireIdle:true,stillEligible});
      if(!stillEligible())throw Error('Android Profile changed during recovery');
      return moved;
    }catch(error){
      if(error.code!=='ASI_AVD_LOCK_BLOCKED'&&!['ENOENT','EBUSY','EACCES','EPERM'].includes(error.code))throw error;
      const reason=error.lockReason||'filesystem-'+error.code;
      const key=reason+':'+(error.lockName||'');
      if(key!==lastKey){lastKey=key;onBlocked(reason,error.lockName||'');}
      if(error.lockReason&&!transient.has(error.lockReason))throw error;
      if(now()>=deadline)throw error;
      await pause(Math.min(intervalMs,Math.max(0,deadline-now())));
    }
  }
}
module.exports={recoverAvdLocks,waitForAvdLocks,ERROR};

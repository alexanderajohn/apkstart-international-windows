'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {randomUUID} = require('node:crypto');
const ERROR = 'AVD lock is held or stale. Close the owning emulator before starting this Profile.';
const pidLocks = new Set(['hardware-qemu.ini.lock','userdata-qemu.img.lock','snapshot.lock','multiinstance.lock']);
const markerLocks = new Set(['snapshot.lock','multiinstance.lock']);

function pidGone(pid) {
  try { process.kill(pid, 0); return false; }
  catch (e) { return e.code === 'ESRCH'; }
}

// Probe Windows without killing processes. An exclusive read on a persistent
// marker proves that it is not open; leave the marker intact for the emulator.
function windowsIdle(file = '') {
  const script = [
    "$ErrorActionPreference='Stop'",
    "$running=@(Get-Process | Where-Object { $_.ProcessName -match '^(emulator(?:64)?(?:[-_].*)?|qemu(?:[-_].*)?)$' })",
    "if ($running.Count -ne 0) { exit 2 }",
    "if ($env:ASI_LOCK_PROBE_PATH) { $f=[System.IO.File]::Open($env:ASI_LOCK_PROBE_PATH,[System.IO.FileMode]::Open,[System.IO.FileAccess]::Read,[System.IO.FileShare]::None); $f.Dispose() }",
    "Write-Output ASI_LOCK_PROBE_IDLE"
  ].join('; ');
  const result = spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{
    env:{...process.env,ASI_LOCK_PROBE_PATH:file}, windowsHide:true, encoding:'utf8', timeout:10000
  });
  return !result.error && result.status===0 && String(result.stdout).trim()==='ASI_LOCK_PROBE_IDLE';
}
function readPidRecord(dir) {
  const info=fs.lstatSync(dir);
  if (!info.isDirectory() || info.isSymbolicLink()) throw Error(ERROR);
  const entries=fs.readdirSync(dir);
  if (entries.length!==1 || entries[0]!=='pid') throw Error(ERROR);
  const file=path.join(dir,'pid');
  const st=fs.lstatSync(file);
  if (!st.isFile() || st.isSymbolicLink() || st.nlink!==1 || st.size<1 || st.size>64) throw Error(ERROR);
  const raw=fs.readFileSync(file,'utf8');
  if (!/^[1-9]\d{0,9}\x00?[\r\n]*$/.test(raw)) throw Error(ERROR);
  const pid=Number.parseInt(raw,10);
  if (!Number.isSafeInteger(pid) || pid>0xffffffff) throw Error(ERROR);
  return {pid,raw,ino:st.ino,mtime:st.mtimeMs,dirIno:info.ino};
}
function recoverAvdLocks(avdDir,{platform=process.platform,isGone=pidGone,isIdle=windowsIdle,onRecovered=()=>{}}={}) {
  const names=fs.readdirSync(avdDir).filter(n=>/\.lock$/i.test(n));
  if (!names.length) return [];
  // Unknown platforms, symlinks/reparse redirects, live or unverifiable
  // owners remain blocked. Never touch a lock outside the selected AVD.
  const normalized=p=>path.resolve(p).toLowerCase();
  if(platform!=='win32'||fs.lstatSync(avdDir).isSymbolicLink()||
     normalized(fs.realpathSync(avdDir))!==normalized(avdDir)||!isIdle())throw Error(ERROR);
  const stale=[], markers=[];
  for(const name of names) {
    const entry=path.join(avdDir,name), lower=name.toLowerCase();
    if(!pidLocks.has(lower))throw Error(ERROR);
    const info=fs.lstatSync(entry);
    if(info.isSymbolicLink())throw Error(ERROR);
    if(info.isFile() && markerLocks.has(lower)) {
      if(info.nlink!==1||!isIdle(entry))throw Error(ERROR);
      markers.push(entry);
    } else {
      const record=readPidRecord(entry);
      if(!isGone(record.pid))throw Error(ERROR);
      stale.push({entry,record});
    }
  }
  // Revalidate before touching anything. Preserve stale lock directories by
  // renaming them in place; never delete the Android disk, snapshots or data.
  if(!isIdle())throw Error(ERROR);
  for(const item of stale) {
    const now=readPidRecord(item.entry), old=item.record;
    if(now.raw!==old.raw||now.ino!==old.ino||now.mtime!==old.mtime||now.dirIno!==old.dirIno||!isGone(now.pid))throw Error(ERROR);
  }
  for(const entry of markers)if(!isIdle(entry))throw Error(ERROR);
  const moved=[];
  for(const item of stale) {
    if(!isIdle()||!isGone(item.record.pid))throw Error(ERROR);
    const now=readPidRecord(item.entry);
    if(now.raw!==item.record.raw||now.ino!==item.record.ino||now.mtime!==item.record.mtime||now.dirIno!==item.record.dirIno)throw Error(ERROR);
    const dest=item.entry+'.asi-stale-'+randomUUID();
    fs.renameSync(item.entry,dest);
    moved.push(path.basename(dest));
    onRecovered(path.basename(item.entry));
  }
  return moved;
}
module.exports={recoverAvdLocks,ERROR};

'use strict';
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { execFile } = require('node:child_process');
const { validPackageName } = require('./pkgname');
const {isTransientAdbError}=require('./adb-transport');
const {readPackageState}=require('./package-state');
const {redactText}=require('./diagnostic-privacy');

// Hash the bytes written to the child's stdin. An uncommitted Android session
// can receive bytes before the digest is known, but cannot publish the package.
async function writePart(client, session, index, part, platform = process.platform) {
  if (!/^\d{1,10}$/.test(session) || !Number.isSafeInteger(index) || index < 0 ||
      !Number.isSafeInteger(part.bytes) || part.bytes < 1) throw Error('Invalid install-write arguments');
  // Windows adb shell reads redirected stdin in CRT text mode. Byte 0x1a
  // terminates the input and CRLF can change bytes. Send ASCII to that client
  // and decode inside Android before Package Manager reads the original APK.
  const encode = platform === 'win32';
  const hash = createHash('sha256');
  let count = 0;
  let tail = Buffer.alloc(0);
  const meter = new Transform({
    transform(chunk, _enc, cb) {
      count += chunk.length;
      if (count > part.bytes) return cb(Error('APK grew during transfer'));
      hash.update(chunk);
      if (!encode) return cb(null, chunk);
      const data = tail.length ? Buffer.concat([tail, chunk]) : chunk;
      const end = data.length - (data.length % 3);
      tail = data.subarray(end);
      cb(null, data.toString('base64', 0, end));
    },
    flush(cb) { cb(null, tail.length ? tail.toString('base64') : undefined); }
  });
  const args = ['shell', '-T', ...(encode ? ['base64', '-d', '|'] : []),
    'pm', 'install-write', '-S', String(part.bytes), session, 'part' + index + '.apk', '-'];
  let child;
  const reply = new Promise((resolve, reject) => {
    child = execFile(client.adbPath, client._args(args), {
      env: client._adbEnv(), windowsHide: true, timeout: 1200000, maxBuffer: 65536
    }, (error, stdout, stderr) => {
      if (error || !/^Success(?:[: ]|$)/.test(stdout.trim())) {
        const detail = String(stderr || stdout || error?.message || 'No package-manager reply').trim();
        const status = error ? ' (adb ' + (error.signal || 'exit ' + error.code) + ')' : '';
        const failure = Error('Android install-write failed' + status + ': ' + detail.slice(0,400));
        if (error?.code === 255 || /device offline|device .*not found/i.test(stderr || '')) failure.code = 'ADB_WRITE_INTERRUPTED';
        reject(failure);
      } else resolve();
    });
  });
  const transfer = pipeline(fs.createReadStream(part.path), meter, child.stdin);
  try {
    await Promise.all([reply, transfer]);
    if (count !== part.bytes || hash.digest('hex') !== part.sha256)
      throw Error('APK bytes changed during transfer. Installation was stopped.');
  } finally {
    if (child.exitCode === null) child.kill();
    await Promise.allSettled([reply, transfer]);
  }
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const transportInterrupted=isTransientAdbError;

// A boot-completed property alone does not mean Package Manager is stable.
// Require consecutive read-only probes on the original, authorized guest.
async function waitForInstallReady(client, checkGuest, {attempts=20, pause=sleep, consecutive=3}={}) {
  let stable=0;
  for(let i=0;i<attempts;i++) {
    let ready=false;
    try { await checkGuest(); }
    catch(error) {
      if (!transportInterrupted(error)) throw error;
      stable=0;
      if(i+1<attempts) await pause(2000);
      continue;
    }
    try {
      const {stdout}=await client.exec(['shell','getprop sys.boot_completed; pm path android'],{timeout:10000});
      const lines=String(stdout).trim().split(/\r?\n/);
      ready=lines[0]==='1' && lines.slice(1).some(line=>/^package:\/[^\r\n]+\.apk$/.test(line));
    } catch (_) { /* read-only Package Manager probe; try again within the bound */ }
    if(ready) {
      try { await checkGuest(); }
      catch(error) { if(!transportInterrupted(error))throw error; ready=false; }
    }
    stable=ready?stable+1:0;
    if(stable>=consecutive)return true;
    if(i+1<attempts)await pause(2000);
  }
  return false;
}

// An unanswered commit is never replayed. On a new installation without
// permission auto-grants, prove the desired package bytes are already present.
// Name, version or pm path alone cannot distinguish a different signed APK.
async function confirmInstalledParts(client, parts, {pkg,checkGuest,attempts=30,pause=sleep,onDiagnostic=()=>{}}={}) {
  if(!validPackageName(pkg) || !Array.isArray(parts) || !parts.length ||
    parts.some(p=>!/^[a-f0-9]{64}$/.test(p.sha256)))return false;
  const expected=parts.map(p=>p.sha256).sort();
  const deadline=Date.now()+120000;
  let lastState;
  for(let i=0;i<attempts && Date.now()<deadline;i++){
    try {
      const state=await readPackageState(client,pkg,{checkGuest});
      const paths=state.paths;
      if(state.status!==lastState){
        lastState=state.status;
        onDiagnostic('Commit verification package state: '+state.status);
      }
      // Restrict every remote path to literal /data/app APK names.
      if(state.status==='present' && paths.length===expected.length &&
        paths.every(p=>/^\/data\/app\/[A-Za-z0-9_./=~+-]+\.apk$/.test(p)&&!p.includes('/../')&&!p.includes('/./')) &&
        new Set(paths).size===paths.length){
        const actual=[];
        for(const entry of paths){
          await checkGuest();
          const file=entry;
          const result=await client.exec(['shell','sha256sum',file],{timeout:120000});
          const match=/^([a-fA-F0-9]{64})[ \t]+\*?([^\r\n]+)$/.exec(String(result.stdout).trim());
          if(!match || match[2]!==file){onDiagnostic('Commit verification: APK digest response invalid');return false;}
          actual.push(match[1].toLowerCase());
        }
        await checkGuest();
        const same=JSON.stringify(actual.sort())===JSON.stringify(expected);
        onDiagnostic('Commit verification APK digest: '+(same?'match':'mismatch'));
        return same;
      }
    }catch(error){
      if(!transportInterrupted(error))throw error;
      if(lastState!=='transport-interrupted'){
        lastState='transport-interrupted';
        onDiagnostic('Commit verification: ADB interrupted; retrying read-only probe');
      }
    }
    if(i+1<attempts && Date.now()<deadline)await pause(3000);
  }
  return false;
}

// A previous interrupted install may have completed without a host catalog
// entry. Explicit approval of the same bytes permits catalog reconciliation,
// not a second Android installation or a change to guest permissions.
async function reconcileExistingApproved(client,parts,{pkg,checkGuest,onDiagnostic=()=>{},attempts=30,pause=sleep}={}) {
  const state=await readPackageState(client,pkg,{checkGuest});
  if(state.status==='absent')return false;
  onDiagnostic('An existing uncataloged Android package was detected; verifying approved bytes');
  if(!await confirmInstalledParts(client,parts,{pkg,checkGuest,onDiagnostic,attempts,pause}))
    throw Error('Android already has this package, but the approved APK bytes could not be verified. Existing app and data were preserved.');
  await checkGuest();
  return true;
}

function diagnosticError(error) {
  // Keep actual remote output and exit status even when ADB supplied no text.
  const raw=String(error?.raw || error?.message || error || 'No response').replace(/[\r\n]+/g,' ').trim();
  return redactText('code='+String(error?.code??'unknown')+'; '+(raw||'No response')).slice(0,420);
}

async function installSession(client, parts, { pkg, replace, grant, checkGuest, recoverWrite, recoverCommit, onDiagnostic=()=>{}, write = writePart }) {
  if (!validPackageName(pkg) || !parts.length || parts.some(p =>
    !Number.isSafeInteger(p.bytes) || p.bytes < 1 || !/^[a-f0-9]{64}$/.test(p.sha256)))
    throw Error('Invalid approved Android installation');
  const command = async (args, timeout) =>
    (await client.exec(['shell', 'pm', ...args], { timeout })).stdout.trim();
  await checkGuest();
  const created = await command(['install-create', replace ? '-r' : '-R', '--pkg', pkg,
    ...(grant ? ['-g'] : []), '-S', String(parts.reduce((sum, p) => sum + p.bytes, 0))], 30000);
  const match = /^Success: created install session \[(\d{1,10})\]$/.exec(created);
  if (!match) throw Error('Android refused the install session: ' + created.slice(0, 400));
  const id = match[1];
  let commitSent = false;
  try {
    for (const [i, part] of parts.entries()) {
      await checkGuest();
      await write(client, id, i, part);
    }
    await checkGuest();
    commitSent = true;
    const result = await command(['install-commit', id], 1200000);
    if (result !== 'Success') throw Error(result.slice(0, 400));
  } catch (error) {
    const detail = String(error.raw || error.message);
    onDiagnostic('Install '+(commitSent?'commit':'write')+' failure: '+diagnosticError(error));
    const tag = /INSTALL_(?:FAILED|PARSE_FAILED)_[A-Z_]+/.exec(detail)?.[0];
    const rejected = /^Failure\s*\[\s*INSTALL_(?:FAILED|PARSE_FAILED)_[A-Z_]+\b/m.test(detail);
    if (commitSent && !rejected) {
      // No replay or abandonment after submission. Only exact installed-byte
      // evidence on the same guest can reconcile a new install; updates and
      // permission-grant requests require an explicit commit response.
      let recoveryFailure='';
      if(!replace && !grant && recoverCommit){
        try {
          if(await recoverCommit())return {reconciled:true};
          recoveryFailure='; approved APK not confirmed before timeout or digest mismatch';
        }catch(recoveryError){
          recoveryFailure='; recovery check: '+diagnosticError(recoveryError);
          onDiagnostic('Commit verification failure: '+diagnosticError(recoveryError));
        }
      }
      const diagnostic=diagnosticError(error);
      // Preserve the original commit failure even if the read-only probe fails.
      throw Error('Check the package in this Profile before retrying. Android commit result: ' +
        pkg + ' (session ' + id + '): ' + diagnostic + recoveryFailure, { cause:error });
    }
    const interrupted = transportInterrupted(error);
    const reconnected = !commitSent && interrupted && recoverWrite && await recoverWrite();
    let abandoned = false;
    try {
      await checkGuest();
      abandoned = await command(['install-abandon', id], 15000) === 'Success';
    } catch { /* The emulator may have disconnected or already closed the session. */ }
    if (reconnected && abandoned) {
      // The old, uncommitted session is gone. Rehash the approved files in a fresh
      // session once. Omitting recoverWrite prevents a second automatic recovery.
      return installSession(client, parts, {pkg, replace, grant, checkGuest, recoverCommit, onDiagnostic, write});
    }
    const reason = {
      INSTALL_FAILED_VERIFICATION_FAILURE: /integrity verification timed out/i.test(detail)
        ? 'Android stopped the installation because its integrity check timed out. Check the emulator network and the package status in this Profile before retrying.'
        : 'Android rejected this package during integrity verification.',
      INSTALL_FAILED_VERSION_DOWNGRADE: 'Android already has a newer version.',
      INSTALL_FAILED_UPDATE_INCOMPATIBLE: 'Select an update signed by the original publisher.',
      INSTALL_PARSE_FAILED_INCONSISTENT_CERTIFICATES: 'APK signing certificates differ.',
      INSTALL_FAILED_INSUFFICIENT_STORAGE: 'Free space in this Android Profile before retrying.',
      INSTALL_FAILED_ALREADY_EXISTS: 'This install was approved only for a new package.'
    }[tag];
    if (reason) throw Error(reason + ' (' + tag + ')');
    if (commitSent) throw Error('Check the package in this Profile before retrying. Android commit result: ' + error.message);
    throw error;
  }
}
module.exports = { installSession, writePart, waitForInstallReady, confirmInstalledParts, reconcileExistingApproved };

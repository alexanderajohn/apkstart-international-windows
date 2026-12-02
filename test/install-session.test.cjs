'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { prepareInstall } = require('../src/core/apk-install-guard');
const { withApprovedCopy } = require('../src/core/install-staging');
const { installSession, writePart } = require('../src/core/install-session');
const { buildApkBytes } = require('./lib/make-apk');

async function fixture(fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'asi-source-'));
  try {
    const file = path.join(dir, 'approved.apk');
    await fs.writeFile(file, buildApkBytes({ abis: ['x86_64'] }));
    return await fn(await prepareInstall(file, 'default'));
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
}
test('consumer receives an independent reviewed copy; failures clean it and preserve the source', () => fixture(async preview => {
  let staged;
  await assert.rejects(withApprovedCopy(preview, 'default', async p => {
    staged = p.path;
    assert.notEqual(p.path, preview.path);
    await fs.writeFile(preview.path, 'replacement source');
    assert.equal((await prepareInstall(staged, 'default')).sha256, preview.sha256);
    throw Error('simulated Android failure');
  }), /simulated/);
  await assert.rejects(fs.stat(staged), { code: 'ENOENT' });
  assert.equal(await fs.readFile(preview.path, 'utf8'), 'replacement source');
}));
test('modified source and changed profile fail before Android is called', () => fixture(async preview => {
  await assert.rejects(withApprovedCopy(preview, 'p_0123456789abcdef', assert.fail), /Profile changed/);
  await fs.appendFile(preview.path, 'changed');
  await assert.rejects(withApprovedCopy(preview, 'default', assert.fail), /changed/);
}));
test('mutated install stream cannot commit; Android only abandons its own session', () => fixture(async p => {
  // An actual child consuming stdin exercises both pipe completion and the hash check.
  const part = { path: p.path, bytes: p.bytes, sha256: '0'.repeat(64) };
  const commands = [];
  const client = { adbPath: process.execPath, _adbEnv: () => process.env,
    _args: () => ['-e', "process.stdin.resume().on('end', () => console.log('Success: streamed'))"],
    exec: async args => {
      commands.push(args);
      return { stdout: args.includes('install-create') ? 'Success: created install session [73]' : 'Success' };
    } };
  const options = { pkg: p.package, replace: false, checkGuest: async () => {} };
  await assert.rejects(installSession(client, [part], options), /changed/);
  assert.ok(commands[0].includes('-R'));
  assert.deepEqual(commands.slice(1), [['shell','pm','install-abandon','73']]);
  await writePart(client, '74', 0, { ...part, sha256: p.sha256 });
}));
test('loss of guest ownership blocks commit and cleanup on an unknown guest', async () => {
  let owns = true;
  const cmds = [];
  const client = {exec: async a => {cmds.push(a);return {stdout:'Success: created install session [11]'};}};
  await assert.rejects(installSession(client, [{bytes:1,sha256:'a'.repeat(64)}], {
    pkg:'com.example.demo', replace:true, checkGuest:async()=>{if(!owns)throw Error('lost ownership');},
    write:async()=>{owns=false;}
  }), /lost ownership/);
  assert.equal(cmds.length,1);
});

test('host approval stages the binary Android manifest and the exact APK bytes', () => fixture(async approved => {
  const bytes = await fs.readFile(approved.path);
  const sha256 = require('node:crypto').createHash('sha256').update(bytes).digest('hex');
  assert.equal(approved.package, 'com.example.test');
  assert.equal(approved.sha256, sha256);
  let copy;
  await withApprovedCopy(approved, 'default', async staged => {
    copy = staged.path;
    assert.notEqual(copy, approved.path);
    assert.equal(staged.version, '1.2.3');
    assert.equal(staged.bytes, bytes.length);
    assert.equal(staged.sha256, sha256);
    assert.deepEqual(await fs.readFile(copy), bytes);
  });
  await assert.rejects(fs.stat(copy), { code: 'ENOENT' });
}));

test('Windows adb receives text-safe input and Android recovers the approved bytes', async () => {
  const {createHash} = require('node:crypto');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'asi-adb-bytes-'));
  try {
    for (const length of [65537, 131073, 131074]) {
      const data = Buffer.alloc(length);
      for (let i = 0; i < length; i++) data[i] = i % 256;
      data.set([0x1a, 13, 10, 0], 489);
      const file = path.join(dir, 'payload.apk');
      await fs.writeFile(file, data);
      const sha256 = createHash('sha256').update(data).digest('hex');
      const child = `
        const chunks = [];
        process.stdin.on('data', c => chunks.push(c)).on('end', () => {
          const s = Buffer.concat(chunks).toString('latin1');
          if (!/^[a-zA-Z0-9+/]+=*$/.test(s)) process.exit(1);
          const actual = require('node:crypto').createHash('sha256').update(Buffer.from(s, 'base64')).digest('hex');
          if (actual !== process.argv[1]) process.exit(2);
          console.log('Success: streamed');
        });
      `;
      const client = {adbPath:process.execPath, _adbEnv:()=>process.env, _args:args=>{
        assert.deepEqual(args,['shell','-T','base64','-d','|','pm','install-write','-S',String(length),'37','part0.apk','-']);
        return ['-e',child,sha256];
      }};
      await writePart(client,'37',0,{path:file,bytes:length,sha256},'win32');
    }
  } finally { await fs.rm(dir,{recursive:true,force:true}); }
});

test('Android integrity rejection is reported without replaying the commit', async () => {
  const commands = [];
  const client = {exec:async args => {
    commands.push(args);
    if (args.includes('install-create')) return {stdout:'Success: created install session [42]'};
    if (args.includes('install-commit')) throw Error('Failure [INSTALL_FAILED_VERIFICATION_FAILURE: Integrity verification timed out for file:///data/app/vmdl42.tmp]');
    return {stdout:'Success'};
  }};
  await assert.rejects(installSession(client,[{bytes:100,sha256:'a'.repeat(64)}], {
    pkg:'com.example.demo',replace:false,grant:false,checkGuest:async()=>{},write:async()=>{}
  }), /integrity check timed out.*INSTALL_FAILED_VERIFICATION_FAILURE/);
  assert.deepEqual(commands.map(args=>args[2]),['install-create','install-commit','install-abandon']);
});

test('only a confirmed abandoned, pre-commit transfer on the same guest can be replayed once', async () => {
  for (const mode of ['recovered','write-eof','still-offline','abandon-refused','second-write-fails','commit-lost']) {
    let created=0, writes=0, commits=0, waits=0;
    const parts=[{bytes:1,sha256:'a'.repeat(64)}];
    const client={exec:async args=>{
      if (args.includes('install-create')) return {stdout:'Success: created install session ['+(++created)+']'};
      if (args.includes('install-abandon')) return {stdout:mode==='abandon-refused'?'Failure':'Success'};
      commits++;
      if (mode==='commit-lost') throw Object.assign(Error('commit result lost'),{code:'EPIPE'});
      return {stdout:'Success'};
    }};
    const run=installSession(client,parts,{
      pkg:'com.example.app',grant:false,replace:false,checkGuest:async()=>{},
      recoverWrite:async()=>{waits++;return mode!=='still-offline';},
      write:async()=>{
        writes++;
        if (mode!=='commit-lost' && (writes===1 || mode==='second-write-fails'))
          throw Object.assign(Error('disconnected during write'),{code:mode==='write-eof'?'EOF':'ADB_WRITE_INTERRUPTED'});
      }
    });
    if (mode==='recovered' || mode==='write-eof') await run;
    else await assert.rejects(run,/disconnected|result lost/);
    assert.equal(created,['recovered','write-eof','second-write-fails'].includes(mode)?2:1);
    assert.equal(commits,['recovered','write-eof','commit-lost'].includes(mode)?1:0);
    assert.equal(waits,mode==='commit-lost'?0:1);
  }
});

test('loss of the install-commit reply preserves the submitted session and identifies the affected package', async () => {
  for (const reply of ['', 'unrecognized response', 'unconfirmed INSTALL_FAILED_ALREADY_EXISTS', 'offline']) {
    const commands = [];
    const client = { exec: async args => {
      commands.push(args.slice(2));
      if (args[2] === 'install-create') return { stdout: 'Success: created install session [81]' };
      if (reply === 'offline') throw Object.assign(Error('ADB disconnected'), { code: 'EPIPE' });
      return { stdout: reply };
    }};
    await assert.rejects(installSession(client, [{ bytes: 1, sha256: '4'.repeat(64) }], {
      pkg: 'com.example.pending', replace: false, checkGuest: async () => {},
      write: async () => {}, recoverWrite: async () => assert.fail('Submitted session was retried')
    }), /Check the package in this Profile.*com\.example\.pending \(session 81\)/);
    assert.deepEqual(commands.map(args => args[0]), ['install-create', 'install-commit']);
  }
});


test('install readiness requires consecutive successful probes and refuses identity changes', async()=>{
 const {waitForInstallReady}=require('../src/core/install-session');
 const responses=['1','1\npackage:/system/framework/framework-res.apk','0','1\npackage:/system/framework/framework-res.apk','1\npackage:/system/framework/framework-res.apk','1\npackage:/system/framework/framework-res.apk'];
 let count=0;
 const client={exec:async()=>({stdout:responses[count++]})};
 assert.equal(await waitForInstallReady(client,async()=>{},{attempts:6,pause:async()=>{}}),true);
 assert.equal(count,6);
 assert.equal(await waitForInstallReady({exec:async()=>({stdout:'1'})},async()=>{},{attempts:2,pause:async()=>{}}),false);
 await assert.rejects(waitForInstallReady(client,async()=>{throw Error('Android boot identity changed');},{pause:async()=>{}}),/boot identity/);
});

test('commit recovery verifies every approved APK digest, never trusts name or paths alone',async()=>{
 const {confirmInstalledParts}=require('../src/core/install-session');
 const a='/data/app/~~foo/com.example.app-abc==/base.apk',b='/data/app/~~foo/com.example.app-abc==/split_config.x86_64.apk';
 const parts=[{sha256:'a'.repeat(64)},{sha256:'b'.repeat(64)}];
 let paths='package:'+a+'\npackage:'+b, hashes=['a','b'], commands=[];
 const client={exec:async args=>{
   commands.push(args);
   if(args[1]==='pm')return {stdout:paths};
   return {stdout:hashes[args[2]===a?0:1].repeat(64)+'  '+args[2]};
 }};
 const run=()=>confirmInstalledParts(client,parts,{pkg:'com.example.app',checkGuest:async()=>{},attempts:1,pause:async()=>{}});
 assert.equal(await run(),true);
 hashes=['a','c'];assert.equal(await run(),false);
 paths='package:'+a;assert.equal(await run(),false);
 paths='package:'+a+'\npackage:/data/app/evil;rm.apk';commands=[];assert.equal(await run(),false);
 assert.equal(commands.length,1);
 paths='package:'+a+'\npackage:'+b;
 await assert.rejects(confirmInstalledParts(client,parts,{pkg:'com.example.app',checkGuest:async()=>{throw Error('wrong Profile');}}),/wrong Profile/);
});

test('unanswered commit reconciles only verified fresh installs, never submits another commit',async()=>{
 for(const mode of ['verified','mismatch','update','grant','explicit-rejection']){
   let recovery=0;const commands=[];
   const client={exec:async args=>{
     commands.push(args[2]);
     if(args[2]==='install-create')return {stdout:'Success: created install session [91]'};
     if(args[2]==='install-commit')throw Error(mode==='explicit-rejection'?'Failure [INSTALL_FAILED_ALREADY_EXISTS]':'transport closed');
     return {stdout:'Success'};
   }};
   const run=installSession(client,[{bytes:1,sha256:'a'.repeat(64)}],{pkg:'com.example.app',replace:mode==='update',grant:mode==='grant',checkGuest:async()=>{},write:async()=>{},recoverCommit:async()=>{recovery++;return mode==='verified';}});
   if(mode==='verified')assert.deepEqual(await run,{reconciled:true});
   else await assert.rejects(run,/Check the package|INSTALL_FAILED_ALREADY_EXISTS/);
   assert.deepEqual(commands,mode==='explicit-rejection'?['install-create','install-commit','install-abandon']:['install-create','install-commit']);
   assert.equal(recovery,['verified','mismatch'].includes(mode)?1:0);
 }
});


test('silent pm path exit 1 during an unanswered commit is pending, not a fatal ADB exception',async()=>{
 const {confirmInstalledParts}=require('../src/core/install-session');
 const apk='/data/app/~~foo/com.example.app-abc==/base.apk';
 const pkg='com.example.app',digest='a'.repeat(64);
 const silent=()=>Object.assign(Error('Command failed: adb shell pm path '+pkg),{code:1,stdout:'',stderr:'',killed:false,signal:null});
 const calls=[];let probes=0, lists=0, waits=0, checks=0;
 const client={exec:async args=>{
   calls.push(args.join(' '));
   if(args[2]==='path'){
     if(++probes<=2)throw silent();
     return {stdout:'package:'+apk};
   }
   if(args[2]==='list'){
     return {stdout:++lists===1?'package:com.example.app.other':'package:'+pkg};
   }
   return {stdout:digest+'  '+apk};
 }};
 const diagnostics=[];
 const confirmed=await confirmInstalledParts(client,[{sha256:digest}],{pkg,checkGuest:async()=>{checks++;},attempts:4,pause:async()=>{waits++;},onDiagnostic:m=>diagnostics.push(m)});
 assert.equal(confirmed,true);
 assert.equal(probes,3);assert.equal(lists,2);assert.equal(waits,2);
 assert.ok(checks>=6);
 assert.ok(diagnostics.includes('Commit verification package state: absent'));
 assert.ok(diagnostics.includes('Commit verification package state: pending'));
 assert.ok(diagnostics.includes('Commit verification APK digest: match'));
 assert.equal(calls.filter(c=>c.includes('install-commit')).length,0);
});

test('missing pm path never masks authorization, malformed output or guest changes',async()=>{
 const {readPackageState}=require('../src/core/package-state');
 const pkg='com.example.app';
 for(const error of [
   Object.assign(Error('unauthorized'),{code:1,stdout:'',stderr:'error: device unauthorized'}),
   Object.assign(Error('killed'),{code:1,stdout:'',stderr:'',killed:true}),
   Object.assign(Error('remote failure'),{code:1,stdout:'Exception',stderr:''})
 ]){
  let n=0;
  await assert.rejects(readPackageState({exec:async()=>{n++;throw error;}},pkg),e=>e===error);
  assert.equal(n,1);
 }
 const silent=Object.assign(Error('pm path exit 1'),{code:1,stdout:'',stderr:''});
 const client={exec:async args=>{if(args[2]==='path')throw silent;return {stdout:'Permission denied'};}};
 await assert.rejects(readPackageState(client,pkg),/invalid package list/);
 let checks=0;
 await assert.rejects(readPackageState(client,pkg,{checkGuest:async()=>{if(++checks===2)throw Error('Profile changed');}}),/Profile changed/);
});

test('lost commit retains original exit status when recovery probe fails, never replays',async()=>{
 const commands=[],diagnostics=[];
 const client={exec:async args=>{
  commands.push(args[2]);
  if(args[2]==='install-create')return {stdout:'Success: created install session [92]'};
  if(args[2]==='install-commit')throw Object.assign(Error('Original commit reply lost'),{code:1});
  assert.fail('Unexpected mutating command '+args.join(' '));
 }};
 await assert.rejects(installSession(client,[{bytes:1,sha256:'a'.repeat(64)}],{
  pkg:'com.example.app',checkGuest:async()=>{},write:async()=>{},
  recoverCommit:async()=>{throw Error('Package Manager probe failed');},onDiagnostic:m=>diagnostics.push(m)
 }),/code=1; Original commit reply lost; recovery check:.*Package Manager probe failed/);
 assert.deepEqual(commands,['install-create','install-commit']);
 assert.ok(diagnostics.some(m=>m.includes('Original commit reply lost')));
 assert.ok(diagnostics.some(m=>m.includes('Package Manager probe failed')));
});


test('previously completed uncataloged APK is adopted only when approved digest matches',async()=>{
 const {reconcileExistingApproved}=require('../src/core/install-session');
 const pkg='com.example.app',apk='/data/app/~~foo/com.example.app-abc==/base.apk';
 const parts=[{sha256:'a'.repeat(64)}];
 let present=false,digest='a'.repeat(64);const commands=[];
 const client={exec:async args=>{
  commands.push(args);
  if(args[2]==='path') {
    if(!present)throw Object.assign(Error('no path'),{code:1,stdout:'',stderr:''});
    return {stdout:'package:'+apk};
  }
  if(args[2]==='list')return {stdout:''};
  if(args[1]==='sha256sum')return {stdout:digest+'  '+apk};
  assert.fail('Unexpected mutation');
 }};
 const run=()=>reconcileExistingApproved(client,parts,{pkg,checkGuest:async()=>{},attempts:1,pause:async()=>{}});
 assert.equal(await run(),false);
 present=true;assert.equal(await run(),true);
 digest='b'.repeat(64);
 await assert.rejects(run,/Existing app and data were preserved/);
 assert.ok(commands.every(args=>args[1]==='pm'&&['path','list'].includes(args[2]) || args[1]==='sha256sum'));
});

'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const { createRegistry } = require('../src/core/profiles');
const { identifyGuest, readOwner, recordOwner, verifyOwner } = require('../src/core/runtime-owner');

test('only the recorded profile, serial, AVD and boot can be resumed after host restart', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'asi-owner-'));
  try {
    const profiles = createRegistry(root);
    const id = profiles.create('First').id;
    profiles.activate(id);
    let boot = randomUUID();
    let name = profiles.avdName(id);
    const client = { serial:'emulator-5554', deviceState:async()=>'device',
      exec: async args => ({stdout:args[0]==='emu' ? name+'\nOK' : boot}) };
    await assert.rejects(verifyOwner(client, profiles, id), /Unmanaged/);
    recordOwner(profiles, await identifyGuest(client,profiles,id));
    const restarted = createRegistry(root);
    await verifyOwner(client, restarted,id);
    assert.equal(readOwner(restarted,'default'),null);
    name = 'another-avd';
    await assert.rejects(verifyOwner(client,restarted,id), /AVD/);
    name = profiles.avdName(id);
    boot = randomUUID();
    await assert.rejects(verifyOwner(client,restarted,id), /boot identity/);
    client.serial = 'emulator-5560';
    await assert.rejects(verifyOwner(client,restarted,id), /Unmanaged/);
  } finally { fs.rmSync(root,{recursive:true,force:true}); }
});

test('concurrent snapshot saves coalesce and an invalidation during I/O survives the old completion', async () => {
  const {EmulatorEngine}=require('../src/core/emulator');
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'asi-quickboot-'));
  const marker=path.join(root,'quickboot.stale');
  let finish, count=0;
  const engine=Object.assign(Object.create(EmulatorEngine.prototype), {
    snapshotMarker:()=>marker, hasSnapshot:()=>true,
    _saveViaAdb:()=>{count++;return new Promise(r=>{finish=r;});}
  });
  try {
    const first=engine.saveSnapshotNow('adb'), second=engine.saveSnapshotNow('adb');
    assert.equal(count,1);
    engine.invalidateSnapshot();finish(true);
    assert.deepEqual(await Promise.all([first,second]),[false,false]);
    assert.ok(fs.existsSync(marker));
    const fresh=engine.saveSnapshotNow('adb');finish(true);
    assert.equal(await fresh,true);
    assert.equal(fs.existsSync(marker),false);
  } finally {fs.rmSync(root,{recursive:true,force:true});}
});

test('write recovery refuses a different boot or unauthorized transport on the same serial', async () => {
  const {waitForOwnedReconnect} = require('../src/core/runtime-owner');
  const id='p_0123456789abcdef', serial='emulator-5554', boot=randomUUID();
  const owner={profileId:id,serial,boot};
  const profiles={currentId:()=>id};
  const client={serial,deviceState:async()=>'unauthorized'};
  assert.equal(await waitForOwnedReconnect(client,profiles,id,owner),false);
  let probes=0;
  client.deviceState=async()=>probes++?'device':'offline';
  client.exec=async args=>({stdout:args[0]==='emu'?'apkstart_'+id+'\nOK':randomUUID()});
  await assert.rejects(waitForOwnedReconnect(client,profiles,id,owner), /boot identity/);
});

test('first ownership after offline startup requires the observed kernel, exact AVD and authorized serial', async () => {
  const {identifyStartedGuest} = require('../src/core/runtime-owner');
  const boot = randomUUID(), id = 'default';
  let avd = 'apkstart', actual = boot, state = 'offline';
  const profiles = {currentId:()=>id};
  const client = {serial:'emulator-5554',
    deviceState:async()=>{const observed=state;state='device';return observed;},
    exec:async args=>({stdout:args[0]==='emu'?avd+'\nOK':actual})};
  assert.deepEqual(await identifyStartedGuest(client,profiles,id,boot), {serial:client.serial,profileId:id,boot});
  state='unauthorized';
  await assert.rejects(identifyStartedGuest(client,profiles,id,boot), /unauthorized/);
  actual=randomUUID();
  await assert.rejects(identifyStartedGuest(client,profiles,id,boot), /boot identity changed/);
  avd='foreign';
  await assert.rejects(identifyStartedGuest(client,profiles,id,boot), /exact Android AVD/);
});

test('snapshot save requires a responsive package manager and the recorded boot on the same ADB client', async t => {
  const { AdbClient } = require('../src/core/adb');
  const { EmulatorEngine } = require('../src/core/emulator');
  const profiles = require('../src/core/store').profiles;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'asi-snapshot-guard-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  t.mock.method(profiles, 'currentId', () => 'default');
  t.mock.method(profiles, 'profileRoot', () => root);
  const serial = 'emulator-5554', boot = randomUUID();
  recordOwner(profiles, { profileId: 'default', serial, boot });
  const marker = path.join(root, 'stale');
  fs.writeFileSync(marker, 'keep');
  const engine = Object.assign(Object.create(EmulatorEngine.prototype), {
    port: 5554, log() {}, snapshotMarker: () => marker, hasSnapshot: () => true
  });
  let state = 'device', pm = '1', currentBoot = boot, reply = 'OK';
  let windows = 'mCurrentFocus=Window{123 u0 com.android.launcher3/.Launcher}';
  let healthProbes=0;
  let checkedClient, writes = 0;
  t.mock.method(AdbClient.prototype, 'deviceState', async () => state);
  t.mock.method(AdbClient.prototype, 'exec', async function(args, opts) {
    assert.equal(this.serial, serial);
    const cmd = args.join(' ');
    if (cmd === 'shell getprop sys.boot_completed; pm path android') {
      assert.equal(opts.timeout, 10000);
      checkedClient = this;
      if (pm === 'timeout') throw Error('Package Manager timed out');
      return { stdout: pm };
    }
    if (cmd === 'emu avd name') return { stdout: 'apkstart\nOK' };
    if (cmd === 'shell cat /proc/sys/kernel/random/boot_id') return { stdout: currentBoot };
    if (cmd === 'shell dumpsys window') {assert.equal(opts.timeout,12000);healthProbes++;return {stdout:windows};}
    assert.equal(cmd, 'emu avd snapshot save apkstart');
    assert.equal(this, checkedClient);
    writes++;
    return { stdout: reply, stderr: '' };
  });
  const save = () => engine.saveSnapshotNow('adb');
  for (pm of ['1', '1\ncommand timed out', 'timeout', '0\npackage:/system/framework/framework-res.apk']) {
    assert.equal(await save(), false);
  }
  pm = '1\npackage:/system/framework/framework-res.apk';
  state = 'unauthorized'; assert.equal(await save(), false); state = 'device';
  const probesBefore=healthProbes;
  currentBoot = randomUUID(); assert.equal(await save(), false); currentBoot = boot;
  assert.equal(healthProbes,probesBefore,'foreign boot must not be inspected');
  const healthy=windows;
  for(windows of ['', 'mCurrentFocus=null', healthy+'\nWindow #6 Window{345 u0 Application Not Responding: com.android.systemui}:']){
    assert.equal(await save(),false);
    assert.equal(fs.readFileSync(marker,'utf8'),'keep');
  }
  windows=healthy;
  engine.snapshotWorthSaving=false;
  assert.equal(await save(),false);
  engine.snapshotWorthSaving=true;
  assert.equal(writes, 0);
  reply = 'KO: snapshot refused'; assert.equal(await save(), false);
  reply = ''; assert.equal(await save(), false);
  assert.equal(fs.readFileSync(marker, 'utf8'), 'keep');
  reply = 'OK'; assert.equal(await save(), true);
  assert.equal(writes, 3);
  assert.equal(fs.existsSync(marker), false);
});

test('shutdown keeps prior snapshot bytes and marks them stale before stopping on a refused checkpoint', async t => {
  const { EmulatorEngine } = require('../src/core/emulator');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'asi-stop-checkpoint-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const marker = path.join(root, 'quickboot.stale');
  const image = path.join(root, 'ram.img');
  fs.writeFileSync(image, 'existing snapshot');
  let saves = 0, stops = 0, enabled = true, accepted = false;
  const engine = Object.assign(Object.create(EmulatorEngine.prototype), {
    port: 5554, proc: {}, snapshotMarker: () => marker, hasSnapshot: () => true,
    _saveViaAdb: async () => { saves++; return accepted; },
    _consoleAlive: async () => false,
    killAttempt: async () => {
      assert.equal(fs.existsSync(marker), !accepted || !enabled);
      stops++;
    }
  });
  Object.defineProperty(engine, 'settings', { get: () => ({ engine: { keepSnapshot: enabled } }) });
  // No external emulator or ADB is started in this lifecycle test.
  const adbPath = path.join(root, 'unavailable-adb');
  for (const [allow, ready] of [[true, false], [true, true], [false, true]]) {
    enabled = allow; accepted = ready; engine.proc = {};
    assert.equal(await engine.stop({ adbPath }), true);
    assert.equal(fs.readFileSync(image, 'utf8'), 'existing snapshot');
  }
  assert.equal(await engine.saveSnapshotNow(adbPath), false);
  assert.equal(saves, 2);
  assert.equal(stops, 3);
});


test('a raw adb offline failure between AVD and boot-id checks is retried without replacing ownership', async()=>{
 const {identifyStartedGuest,verifyOwnerWhenReady}=require('../src/core/runtime-owner');
 const boot=randomUUID(),id='default',serial='emulator-5554';
 const profiles={currentId:()=>id};let reads=0, waits=0, actual=boot;
 const client={serial,deviceState:async()=>'device',exec:async args=>{
   if(args[0]==='emu')return {stdout:'apkstart\nOK'};
   if(++reads===1)throw Object.assign(Error('Command failed'),{code:1,raw:'adb.exe: device offline'});
   return {stdout:actual};
 }};
 assert.deepEqual(await identifyStartedGuest(client,profiles,id,boot,{pause:async()=>{waits++;},attempts:3}),{profileId:id,serial,boot});
 assert.equal(waits,1);
 const owner={profileId:id,serial,boot};
 reads=0;assert.equal(await verifyOwnerWhenReady(client,profiles,id,owner,{pause:async()=>{},attempts:3}),true);
 actual=randomUUID();
 await assert.rejects(verifyOwnerWhenReady(client,profiles,id,owner,{pause:async()=>{},attempts:3}),/boot identity changed/);
 client.deviceState=async()=>'unauthorized';
 await assert.rejects(verifyOwnerWhenReady(client,profiles,id,owner,{pause:async()=>assert.fail('authorization is not retryable'),attempts:3}),/unauthorized/);
});

test('a verified already-reconnected guest permits pre-commit cleanup without server reset',async()=>{
 const {waitForOwnedReconnect}=require('../src/core/runtime-owner');
 const boot=randomUUID(),id='default',serial='emulator-5554';
 const client={serial,deviceState:async()=>'device',exec:async args=>({stdout:args[0]==='emu'?'apkstart\nOK':boot})};
 assert.equal(await waitForOwnedReconnect(client,{currentId:()=>id},id,{profileId:id,serial,boot}),true);
});

test('APK operations wait for an in-flight snapshot and suppress new snapshots through launch',async()=>{
 const {Runtime}=require('../src/core/engine');
 let complete,allowed,entered=false;
 const runtime=Object.assign(Object.create(Runtime.prototype),{
   _apkOperations:0,_activeApps:new Set(),vmStarting:false,
   adbPath:()=> 'adb', emulator:{running:()=>true,_snapshotWrite:new Promise(r=>complete=r),
   scheduleSnapshotSave:(_path,opts)=>{allowed=opts.isIdle;}}
 });
 const {GuestObservationGate}=require('../src/core/guest-observation');
 runtime._guestReads=new GuestObservationGate(()=>runtime.guestObservationBlocked);
 runtime._armSnapshotSave();
 assert.equal(allowed(),true);
 const work=runtime.withApkOperation(async()=>{entered=true;assert.equal(allowed(),false);return 'ok';});
 assert.equal(entered,false);
 assert.equal(allowed(),false);
 complete(true);
 assert.equal(await work,'ok');
 assert.equal(entered,true);
 assert.equal(allowed(),true);
 await assert.rejects(runtime.withApkOperation(async()=>{throw Error('test failure');}),/test failure/);
 assert.equal(runtime.apkOperationBusy,false);
});

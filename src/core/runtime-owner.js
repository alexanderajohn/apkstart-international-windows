'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { assertProfileGuest } = require('./profile-runtime-guard');
const {isTransientAdbError,disconnectedError}=require('./adb-transport');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function identifyGuest(client, profiles, profileId) {
  const serial = client.serial;
  if (!/^emulator-\d{4,5}$/.test(serial)) throw Error('Unmanaged Android emulator detected');
  await assertProfileGuest({ expectedProfileId: profileId, getProfileId: profiles.currentId, client, serial, engine: 'emulator' });
  let boot;
  try {
    boot=(await client.exec(['shell','cat','/proc/sys/kernel/random/boot_id'],{timeout:8000})).stdout.trim();
  } catch(error) {
    if(isTransientAdbError(error))throw disconnectedError(error);
    throw error;
  }
  if (!uuid.test(boot) || profiles.currentId() !== profileId || client.serial !== serial)
    throw Error('Cannot verify the active Android boot');
  return { profileId, serial, boot };
}
// The startup probe observed this kernel before first ownership registration.
async function identifyStartedGuest(client, profiles, id, boot, {pause=sleep,attempts=40}={}) {
  if (!uuid.test(boot)) throw Error('Missing Android startup boot identity');
  const serial = client.serial;
  const deadline = Date.now() + 90000;
  for (let attempt=0;;attempt++) {
    if (client.serial !== serial || profiles.currentId() !== id) throw Error('Android startup target changed');
    try {
      const owner = await identifyGuest(client, profiles, id);
      if (owner.boot !== boot) throw Error('Android boot identity changed during startup');
      return owner;
    } catch (error) {
      if (!isTransientAdbError(error) || Date.now() >= deadline || attempt+1>=attempts) throw error;
      await pause(1500);
    }
  }
}
function ownerFile(profiles, id) { return path.join(profiles.profileRoot(id), 'runtime-owner.json'); }
function readOwner(profiles, id) {
  const file = ownerFile(profiles,id);
  try {
    const st = fs.lstatSync(file);
    if (!st.isFile() || st.size > 512) throw Error('Invalid runtime owner record');
    const owner = JSON.parse(fs.readFileSync(file,'utf8'));
    if (owner.profileId !== id || !/^emulator-\d{4,5}$/.test(owner.serial) || !uuid.test(owner.boot))
      throw Error('Invalid runtime owner record');
    return owner;
  } catch(e) { if (e.code === 'ENOENT') return null; throw e; }
}
function recordOwner(profiles, owner) {
  const dest = ownerFile(profiles,owner.profileId);
  const tmp = dest + '.' + randomUUID() + '.tmp';
  try {
    fs.writeFileSync(tmp, JSON.stringify(owner), { flag: 'wx', mode: 0o600 });
    fs.renameSync(tmp, dest);
  } finally { fs.rmSync(tmp,{force:true}); }
}
async function verifyOwner(client, profiles, id, owner = readOwner(profiles,id)) {
  if (!owner || owner.serial !== client.serial || owner.profileId !== id) throw Error('Unmanaged Android emulator detected');
  const actual = await identifyGuest(client, profiles, id);
  if (owner.boot !== actual.boot) throw Error('Android boot identity changed. Close the unverified emulator.');
}
// Retry read-only ownership verification for the same recorded boot only.
// Never register a new owner, bypass consent, or restart a guest here.
async function verifyOwnerWhenReady(client,profiles,id,owner=readOwner(profiles,id),{pause=sleep,attempts=40}={}) {
  const deadline=Date.now()+90000;
  for(let attempt=0;;attempt++){
    if(!owner || profiles.currentId()!==id || client.serial!==owner.serial)
      throw Error('Android Profile or target changed during reconnection');
    try { await verifyOwner(client,profiles,id,owner); return true; }
    catch(error){
      if(!isTransientAdbError(error)||Date.now()>=deadline||attempt+1>=attempts)throw error;
      await pause(1500);
    }
  }
}
// Write recovery is called only after a failed pre-commit transfer.
// The transport may already be back by the time we check it.
async function waitForOwnedReconnect(client, profiles, id, owner) {
  const state=await client.deviceState();
  if(!['device','offline','no-device'].includes(state))return false;
  try { return await verifyOwnerWhenReady(client,profiles,id,owner); }
  catch(error){if(isTransientAdbError(error))return false;throw error;}
}
module.exports = { identifyGuest, identifyStartedGuest, readOwner, recordOwner, verifyOwner, verifyOwnerWhenReady, waitForOwnedReconnect };

'use strict';

async function readBootSample(client, api34, previousReadyBoot) {
  const bootId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const lines = raw => String(raw || '').split(/\r?\n/).map(s => s.trim());
  // Cheap property/procfs reads first. Do not invoke PackageManager or
  // ActivityManager while the framework is still initializing.
  const phase = lines(await client.shell('getprop sys.boot_completed' +
    (api34 ? '; cat /proc/sys/kernel/random/boot_id' : ''), {timeout:8000}));
  if (phase[0] !== '1') return {status:'booting'};
  const initialBoot = api34 ? phase.find(s => bootId.test(s)) : undefined;
  if (api34 && !initialBoot) return {status:'pending'};
  const services = lines(await client.shell('pm path android' +
    (api34 ? '; am get-started-user-state 0; cat /proc/sys/kernel/random/boot_id' : ''),
    {timeout:8000}));
  if (!services.some(s => /^package:/.test(s))) return {status:'pending'};
  if (!api34) return {status:'ok'};
  const boot = services.find(s => bootId.test(s));
  if (!boot || boot !== initialBoot || !services.includes('RUNNING_UNLOCKED')) return {status:'pending'};
  return {status:previousReadyBoot === boot ? 'ok' : 'booting', boot};
}

function bootPollDelay(coldStart, previous=0) {
  // A true cold boot does not need a rapid quickboot polling cadence.
  return coldStart ? 3000 : (previous > 0 ? Math.min(1200, Math.round(previous * 1.6)) : 200);
}

module.exports={readBootSample,bootPollDelay};

'use strict';
// Do not queue destructive confirmation across a profile switch. The caller
// acquires the mutation flag synchronously after this read-only wait.
async function waitForPackageIdle({profileId,getProfileId,isBusy,isBlocked,notify=()=>{},pause=ms=>new Promise(r=>setTimeout(r,ms)),timeoutMs=90000,now=Date.now}) {
  const deadline=now()+timeoutMs;
  let notified=false;
  for(;;) {
    if(getProfileId()!==profileId)throw Error('The Profile changed while waiting. Please select the app again.');
    if(isBlocked())throw Error('Profile is busy');
    if(!isBusy())return;
    if(now()>=deadline)throw Error('App operation still running. Retry when Android is ready.');
    if(!notified){notify();notified=true;}
    await pause(250);
  }
}
module.exports={waitForPackageIdle};

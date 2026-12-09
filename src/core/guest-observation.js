'use strict';
// Nonessential, read-only guest observations must not compete with boot,
// authenticated ownership checks, package writes or activity launches.
// The caller raises its busy flag BEFORE draining; this is not a mutex
// for foreground APK operations and must never wrap a write/ensure().
class GuestObservationGate {
  constructor(blocked) {
    if(typeof blocked!=='function')throw Error('Guest observation gate requires a busy predicate');
    this.blocked=blocked;
    this.pending=new Set();
  }
  run(read,fallback=null) {
    if(this.blocked())return Promise.resolve(fallback);
    const p=Promise.resolve().then(()=>this.blocked()?fallback:read());
    this.pending.add(p);
    const clear=()=>this.pending.delete(p);
    p.then(clear,clear);
    return p;
  }
  async drain() {
    await Promise.allSettled([...this.pending]);
  }
}
module.exports={GuestObservationGate};

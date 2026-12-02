'use strict';
// Distinguish a transient transport failure from authorization, package
// rejection, or an identity mismatch. A generic process exit code is not proof.
function isTransientAdbError(error) {
  const detail=[error?.raw,error?.stderr,error?.message].filter(Boolean).join('\n');
  if (/unauthorized|authorization required|authentication failed|permission denied|boot identity changed|profile changed|target changed|unmanaged android|INSTALL_(?:FAILED|PARSE_FAILED)_/i.test(detail)) return false;
  return ['ADB_DISCONNECTED','ADB_WRITE_INTERRUPTED','EPIPE','ECONNRESET','EOF'].includes(error?.code) ||
    /device offline|device ['"]?emulator-\d{4,5}['"]? not found|no devices\/emulators found|closed transport|transport (?:is )?closed|connection reset|unexpected EOF/i.test(detail);
}
function disconnectedError(error) {
  return Object.assign(Error('Android debugging connection interrupted: '+String(error?.message||error),{cause:error}),{code:'ADB_DISCONNECTED'});
}
module.exports={isTransientAdbError,disconnectedError};

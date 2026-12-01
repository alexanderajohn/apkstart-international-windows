'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { ZipArchive } = require('../src/core/zip');

const version = '5.8.4';
const url = 'https://github.com/tukaani-project/xz/releases/download/v5.8.4/xz-5.8.4-windows.zip';
const sha256 = 'f31af7638391ecf286d48bc8555ce6e131691a1c52a9e44303bce57069e9de56';
const members = [
  'bin_x86-64/xz.exe', 'doc/COPYING.txt', 'doc/COPYING.0BSD.txt',
  'doc/COPYING.MinGW-w64-runtime.txt', 'doc/README-Windows.txt', 'doc/AUTHORS.txt',
];

async function stage(destination) {
  let bytes;
  if (process.env.APKSTART_XZ_ARCHIVE) {
    bytes = fs.readFileSync(process.env.APKSTART_XZ_ARCHIVE);
  } else {
    const response = await fetch(url, { signal: AbortSignal.timeout(90000) });
    if (!response.ok) throw Error('XZ Utils download returned HTTP ' + response.status);
    bytes = Buffer.from(await response.arrayBuffer());
  }
  if (createHash('sha256').update(bytes).digest('hex') !== sha256) throw Error('XZ Utils archive SHA-256 mismatch');
  const archive = new ZipArchive(bytes);
  fs.mkdirSync(destination, { recursive: true });
  for (const member of members) {
    const name = archive.names().find(entry => entry.replaceAll('\\', '/') === member);
    const data = name && archive.read(name);
    if (!data?.length) throw Error('Missing pinned XZ Utils file: ' + member);
    fs.writeFileSync(path.join(destination, path.posix.basename(member)), data, {flag: 'wx'});
  }
}
if (require.main === module) stage(process.argv[2]).catch(err => { console.error(err.message); process.exitCode = 1; });
module.exports = { members, version, url, sha256 };

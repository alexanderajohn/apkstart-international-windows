'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {version, url, sha256} = require('../../build/xz-windows.cjs');
const [app, file] = process.argv.slice(2);
const bom = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const exeHash = createHash('sha256').update(fs.readFileSync(path.join(app, 'vendor/xz/xz.exe'))).digest('hex');
bom.components.push({
  type:'application', name:'XZ Utils for Windows x86-64', version,
  'bom-ref':'xz-utils-win64-' + version,
  hashes:[{alg:'SHA-256', content:exeHash}],
  externalReferences:[{type:'distribution', url, hashes:[{alg:'SHA-256', content:sha256}]}],
  properties:[{name:'apkstart:shipped-notices',value:'resources/app/vendor/xz/COPYING.0BSD.txt, resources/app/vendor/xz/COPYING.MinGW-w64-runtime.txt'}]
});
fs.writeFileSync(file, JSON.stringify(bom, null, 2) + '\n');

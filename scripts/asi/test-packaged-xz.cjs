'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {createHash} = require('node:crypto');
const spec = require('../../build/xz-windows.cjs');

// Independent CRC64 fixture produced with Python lzma and a 128 MiB LZMA2 dictionary.
const fixture = Buffer.from('/Td6WFoAAATm1rRGAgAhAR4AAACbB1Fm4f//AUBdAAAAUlAKhPmbsoAhqWnWJ+A+BlpfBI1T1AS6OVcFCcFVJN6duHFZMWChn/lvSXPyyOqMuhqLKWkhgP4zg2avRm3snomKC4PwPA6Jjj/tX+eekNkc/zL0suA5UbLSFBW0xXG62wbjeZqfuzjBsACskwuqBhkDEggVW5vISPAyLv4toIfI8KTg0lHrjWdWkrJNhMXxhjHfamJbwnkt2fc8c7p0dAfYPKlWIiShZvhahF8wZ9L2S0kufyDr2/gQDpR4d8c/a++0zZXib/ZEbgbPC4Iay9t68FeNmP+QwD7mwRJBde4DKJbrE/unKMyvMrukDiXyWLDe2FYcZvDiGzl2+Zf/j6PIL/St8ts4MTB6wHciJIXqAgQCoTxE5SEz63i8/mKVVmp4LYP/SyZIUgcx1z91vZXToukClFibNKVafAAAAAl6CPUZ7GlCAAHcAoCACABafNwYscRn+wIAAAAABFla', 'base64');
async function check(appDir) {
  const vendor = path.join(appDir, 'vendor/xz');
  for (const member of spec.members) assert(fs.statSync(path.join(vendor, path.basename(member))).size > 0);
  assert(!fs.existsSync(path.join(appDir, 'node_modules/@napi-rs')));
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'apkstart-xz-'));
  const oldAppdata = process.env.APPDATA;
  try {
    process.env.APPDATA = temp;
    const store = require(path.join(appDir, 'src/core/store'));
    const {Provisioner} = require(path.join(appDir, 'src/core/provision'));
    const runtime = path.join(temp, 'runtime');
    store.saveSettings({runtime:{dir:runtime}});
    const prov = new Provisioner(appDir);
    const images = path.join(runtime, 'system-images', 'folder with spaces');
    fs.mkdirSync(images, {recursive:true});
    const source = path.join(images, 'system.img.xz');
    const dest = path.join(prov.paths().sysImgRoot, 'folder with spaces', 'system.img');
    fs.writeFileSync(source, fixture);
    assert.equal(await prov.materializeImages(), 1);
    const output = fs.readFileSync(dest);
    assert.equal(createHash('sha256').update(output).digest('hex'), '59f410ae5e17962412e2aed4f815918f634932f2abf084f00bb638c4db017850');
    fs.writeFileSync(source, fixture.subarray(0, fixture.length - 8));
    await assert.rejects(prov.materializeImages(), {code:'MATERIALIZE_FAILED'});
    assert.deepEqual(fs.readFileSync(dest), output);
    assert(!fs.readdirSync(path.dirname(dest)).some(n => n.endsWith('.part')));
    console.log('Packaged XZ image and notices verified; interrupted image preserved original bytes.');
  } finally {
    if (oldAppdata === undefined) delete process.env.APPDATA; else process.env.APPDATA = oldAppdata;
    fs.rmSync(temp, {recursive:true, force:true});
  }
}
check(path.resolve(process.argv[2])).catch(err => { console.error(err); process.exitCode = 1; });

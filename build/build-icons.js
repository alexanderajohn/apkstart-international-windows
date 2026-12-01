'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { drawAppIcon } = require('../src/core/png');
const root = path.join(__dirname, '..');

function icoFrom(entries) {
  const items = entries.slice().sort((a, b) => a.size - b.size);
  const head = Buffer.alloc(6);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(items.length, 4);
  const dir = Buffer.alloc(items.length * 16);
  let offset = 6 + items.length * 16;
  items.forEach((it, i) => {
    const p = i * 16;
    dir.writeUInt8(it.size >= 256 ? 0 : it.size, p);
    dir.writeUInt8(it.size >= 256 ? 0 : it.size, p + 1);
    dir.writeUInt8(0, p + 2);
    dir.writeUInt8(0, p + 3);
    dir.writeUInt16LE(1, p + 4);
    dir.writeUInt16LE(32, p + 6);
    dir.writeUInt32LE(it.buf.length, p + 8);
    dir.writeUInt32LE(offset, p + 12);
    offset += it.buf.length;
  });
  return Buffer.concat([head, dir, ...items.map((i) => i.buf)]);
}

function write(file, data) {
  const output = path.join(root, file);
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, data);
}

for (const size of [64, 128, 256, 512]) {
  const name = size === 512 ? 'logo.png' : 'logo-' + size + '.png';
  write('src/ui/assets/' + name, drawAppIcon(size));
}
for (const size of [16, 20, 24, 32]) {
  write('src/ui/assets/tray-' + size + '.png', drawAppIcon(size));
}
const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256];
write('src/ui/assets/appicon.ico', icoFrom(sizes.map(size => ({ size, buf: drawAppIcon(size) }))));

for (const size of [44, 71, 150, 310]) {
  write('build/store-assets/Square' + size + 'x' + size + 'Logo.png', drawAppIcon(size));
}
write('build/store-assets/StoreLogo.png', drawAppIcon(50));
write('build/store-assets/Wide310x150Logo.png', drawAppIcon(310, 150));
write('build/store-assets/SplashScreen.png', drawAppIcon(620, 300));
write('docs/images/logo.png', drawAppIcon(1024));
write('docs/promo/assets/logo.png', drawAppIcon(512));

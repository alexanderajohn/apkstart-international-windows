'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');

async function expandXzImage(source, output) {
  const decoder = path.join(__dirname, '../../vendor/xz/xz.exe');
  if (process.platform !== 'win32' || !fs.existsSync(decoder)) {
    // Source checkouts and the separate legacy full-runtime builder use the Node binding.
    const binding = path.join(path.dirname(require.resolve('@napi-rs/lzma')), 'index.js');
    const input = fs.createReadStream(source);
    try {
      const decoded = require(binding).xz.decompressStream(Readable.toWeb(input));
      await pipeline(Readable.fromWeb(decoded), fs.createWriteStream(output, { flags: 'wx' }));
    } finally { input.destroy(); }
    return;
  }

  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^XZ_(DEFAULTS|OPT)$/i.test(key)) delete env[key];
  }
  const fd = fs.openSync(output, 'wx', 0o600);
  try {
    await new Promise((resolve, reject) => {
      const child = spawn(decoder, ['--format=xz', '--decompress', '--stdout', '--', source], {
        env, windowsHide: true, stdio: ['ignore', fd, 'pipe']
      });
      let detail = '';
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', chunk => { detail = (detail + chunk).slice(-1000); });
      child.once('error', reject);
      child.once('close', code => {
        if (code === 0) resolve();
        else reject(Error('XZ image decompression failed: ' + (detail.trim() || 'exit ' + code)));
      });
    });
  } finally { fs.closeSync(fd); }
}
module.exports = { expandXzImage };

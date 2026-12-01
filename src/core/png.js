'use strict';
/**
 * 零依赖 PNG 编码器 + 程序图标绘制
 * 这样不必往仓库里塞二进制素材，也便于换主题色时动态重绘。
 */
const zlib = require('zlib');

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

/** RGBA 像素（Uint8Array，长度 w*h*4）→ PNG Buffer */
function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;   // bit depth
  ihdr[9] = 6;   // RGBA
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride)
      .copy(raw, y * (stride + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// The two diagonals and the crossbar form the International fork's own A mark.
function iconPixels(width, height) {
  const pixels = new Uint8Array(width * height * 4);
  const backdrop = [27, 37, 73];
  const left = [147, 176, 255];
  const right = [244, 246, 255];
  const crossbar = [255, 159, 118];
  const wide = width !== height;
  const side = Math.min(width, height) * (wide ? 0.78 : 1);
  const scale = 64 / side;
  const x0 = (width - side) / 2;
  const y0 = (height - side) / 2;

  function color(x, y) {
    const dx = Math.max(16 - x, x - 48, 0);
    const dy = Math.max(16 - y, y - 48, 0);
    if (dx * dx + dy * dy > 196) return wide ? backdrop : null;
    if (y >= 17 && y < 48) {
      const spread = (y - 17) * 0.51;
      if (x >= 27 + spread && x < 36 + spread) return right;
      if (x >= 27 - spread && x < 36 - spread) return left;
      if (y >= 37 && y < 43 && x > 34 - spread && x < 28 + spread) return crossbar;
    }
    return backdrop;
  }

  // Average only covered samples for straight-alpha PNGs at rounded corners.
  const samples = 3;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let red = 0, green = 0, blue = 0, covered = 0;
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const rgb = color((x + (sx + 0.5) / samples - x0) * scale,
                            (y + (sy + 0.5) / samples - y0) * scale);
          if (rgb) {
            red += rgb[0]; green += rgb[1]; blue += rgb[2]; covered++;
          }
        }
      }
      if (covered) {
        const i = 4 * (y * width + x);
        pixels[i] = Math.round(red / covered);
        pixels[i + 1] = Math.round(green / covered);
        pixels[i + 2] = Math.round(blue / covered);
        pixels[i + 3] = Math.round(255 * covered / (samples * samples));
      }
    }
  }
  return pixels;
}

function drawAppIcon(width = 256, height = width) {
  return encodePng(width, height, iconPixels(width, height));
}

module.exports = { encodePng, drawAppIcon };

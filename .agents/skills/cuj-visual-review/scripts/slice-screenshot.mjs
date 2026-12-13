// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-dependency PNG slicer/cropper for 1:1 visual inspection of dense Retina CUJ screenshots.
 * Decodes standard 8-bit RGB/RGBA non-interlaced PNGs (such as Playwright captures) using
 * Node built-ins (`node:fs`, `node:zlib`) and emits zoomed horizontal bands or explicit crops
 * into a scratch directory so micro-alignment and truncation flaws are never lost to downscaling.
 *
 * Usage:
 *   node .agents/skills/cuj-visual-review/scripts/slice-screenshot.mjs <input.png> <out-dir> \
 *     [--trim-sidebar <px>] [--band-height <px>] [--overlap <px>] [--crop x,y,w,h]
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

function decodePng(fileBuf) {
  if (fileBuf.length < 8 || !fileBuf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('Input is not a valid PNG file.');
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idatParts = [];

  while (offset + 8 <= fileBuf.length) {
    const len = fileBuf.readUInt32BE(offset);
    const type = fileBuf.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + len;
    if (type === 'IHDR') {
      width = fileBuf.readUInt32BE(dataStart);
      height = fileBuf.readUInt32BE(dataStart + 4);
      bitDepth = fileBuf[dataStart + 8];
      colorType = fileBuf[dataStart + 9];
      interlace = fileBuf[dataStart + 12];
    } else if (type === 'IDAT') {
      idatParts.push(fileBuf.subarray(dataStart, dataEnd));
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }

  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6) || interlace !== 0) {
    throw new Error(
      `Unsupported PNG format (bitDepth=${bitDepth}, colorType=${colorType}, interlace=${interlace}).`,
    );
  }

  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const inflated = zlib.inflateSync(Buffer.concat(idatParts));
  const pixels = Buffer.alloc(height * stride);

  for (let y = 0; y < height; y += 1) {
    const srcRow = y * (stride + 1);
    const filter = inflated[srcRow];
    const dstRow = y * stride;
    for (let i = 0; i < stride; i += 1) {
      const filt = inflated[srcRow + 1 + i];
      const a = i >= bpp ? pixels[dstRow + i - bpp] : 0;
      const b = y > 0 ? pixels[dstRow - stride + i] : 0;
      const c = y > 0 && i >= bpp ? pixels[dstRow - stride + i - bpp] : 0;
      let val = filt;
      if (filter === 1) val = (filt + a) & 0xff;
      else if (filter === 2) val = (filt + b) & 0xff;
      else if (filter === 3) val = (filt + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) val = (filt + paeth(a, b, c)) & 0xff;
      else if (filter !== 0) throw new Error(`Unknown PNG scanline filter ${filter}.`);
      pixels[dstRow + i] = val;
    }
  }

  return { width, height, colorType, bpp, pixels };
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePngCrop(img, x, y, w, h) {
  const cx = Math.max(0, Math.min(img.width - 1, Math.trunc(x)));
  const cy = Math.max(0, Math.min(img.height - 1, Math.trunc(y)));
  const cw = Math.max(1, Math.min(img.width - cx, Math.trunc(w)));
  const ch = Math.max(1, Math.min(img.height - cy, Math.trunc(h)));

  const rowBytes = cw * img.bpp;
  const raw = Buffer.alloc((rowBytes + 1) * ch);
  const srcStride = img.width * img.bpp;

  for (let row = 0; row < ch; row += 1) {
    const dstOff = row * (rowBytes + 1);
    raw[dstOff] = 0;
    const srcOff = (cy + row) * srcStride + cx * img.bpp;
    img.pixels.copy(raw, dstOff + 1, srcOff, srcOff + rowBytes);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(cw, 0);
  ihdr.writeUInt32BE(ch, 4);
  ihdr[8] = 8;
  ihdr[9] = img.colorType;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 6 });
  const png = Buffer.concat([
    PNG_SIG,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
  return { png, cx, cy, cw, ch };
}

function parseArgs(argv) {
  const positional = [];
  const opts = { trimSidebar: null, bandHeight: 1150, overlap: 160, crop: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--trim-sidebar') opts.trimSidebar = Number(argv[++i]);
    else if (arg === '--band-height') opts.bandHeight = Number(argv[++i]);
    else if (arg === '--overlap') opts.overlap = Number(argv[++i]);
    else if (arg === '--crop') opts.crop = argv[++i];
    else positional.push(arg);
  }
  if (positional.length < 2) {
    console.error(
      'Usage: slice-screenshot.mjs <input.png> <out-dir> [--trim-sidebar px] [--band-height px] [--overlap px] [--crop x,y,w,h]',
    );
    process.exit(1);
  }
  return { inputPath: positional[0], outDir: positional[1], opts };
}

function main() {
  const { inputPath, outDir, opts } = parseArgs(process.argv.slice(2));
  const img = decodePng(fs.readFileSync(inputPath));
  fs.mkdirSync(outDir, { recursive: true });
  const stem = path.basename(inputPath, path.extname(inputPath));

  if (opts.crop) {
    const [x, y, w, h] = opts.crop.split(',').map(Number);
    const res = encodePngCrop(img, x, y, w, h);
    const outPath = path.join(outDir, `${stem}-crop.png`);
    fs.writeFileSync(outPath, res.png);
    console.log(`${outPath} (${res.cw}x${res.ch} from ${res.cx},${res.cy})`);
    return;
  }

  const trimX = opts.trimSidebar != null ? opts.trimSidebar : img.width >= 2000 ? 440 : 0;
  const cropW = Math.max(1, img.width - trimX);
  const bandH = Math.max(200, opts.bandHeight);
  const step = Math.max(100, bandH - Math.max(0, opts.overlap));

  let idx = 1;
  for (let y = 0; y < img.height; y += step) {
    const h = Math.min(bandH, img.height - y);
    const res = encodePngCrop(img, trimX, y, cropW, h);
    const outPath = path.join(outDir, `${stem}-band-${idx}.png`);
    fs.writeFileSync(outPath, res.png);
    console.log(`${outPath} (${res.cw}x${res.ch} from ${res.cx},${res.cy})`);
    idx += 1;
    if (y + h >= img.height) break;
  }
}

main();

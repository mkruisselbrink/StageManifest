// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure-WebAssembly image decode, EXIF auto-orient, uniform outer margin trim,
 * Lanczos3 aspect-ratio-preserving resize, and WebP encode pipeline backed by
 * `@jsquash/{avif,jpeg,png,webp,resize}` (zero native C++ addons).
 */

import fs from 'node:fs';
import { createRequire } from 'node:module';
import decodeAvif, { init as initAvifDecode } from '@jsquash/avif/decode.js';
import decodeJpeg, { init as initJpegDecode } from '@jsquash/jpeg/decode.js';
import decodePng, { init as initPngDecode } from '@jsquash/png/decode.js';
import resizeImage, { initResize } from '@jsquash/resize';
import decodeWebp, { init as initWebpDecode } from '@jsquash/webp/decode.js';
import encodeWebp, { init as initWebpEncode } from '@jsquash/webp/encode.js';

const require = createRequire(import.meta.url);

/** Minimal RGBA pixel buffer matching browser `ImageData` for Node 26. */
export interface RgbaImage {
  readonly data: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
}

class NodeImageData {
  public readonly data: Uint8ClampedArray;
  public readonly width: number;
  public readonly height: number;
  public readonly colorSpace = 'srgb' as const;
  constructor(dataOrWidth: Uint8ClampedArray | number, widthOrHeight: number, height?: number) {
    if (typeof dataOrWidth === 'number') {
      this.width = dataOrWidth;
      this.height = widthOrHeight;
      this.data = new Uint8ClampedArray(this.width * this.height * 4);
    } else {
      this.data = dataOrWidth;
      this.width = widthOrHeight;
      this.height = height ?? Math.floor(dataOrWidth.length / (widthOrHeight * 4));
    }
  }
}

interface NodeGlobals {
  ImageData?: typeof NodeImageData;
  WebAssembly: { Module: new (bytes: Uint8Array) => WebAssembly.Module };
}

function ensureNodeImageDataGlobal(): void {
  const g = globalThis as unknown as NodeGlobals;
  if (typeof g.ImageData === 'undefined') {
    g.ImageData = NodeImageData;
  }
}

let codecsReady: Promise<void> | null = null;

function ensureCodecsInitialized(): Promise<void> {
  if (!codecsReady) {
    codecsReady = (async () => {
      ensureNodeImageDataGlobal();
      const wasmModCtor = (globalThis as unknown as NodeGlobals).WebAssembly.Module;
      const readWasm = (spec: string) => fs.readFileSync(require.resolve(spec));
      const avifDecMod = new wasmModCtor(readWasm('@jsquash/avif/codec/dec/avif_dec.wasm'));
      const jpegDecMod = new wasmModCtor(readWasm('@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm'));
      const webpDecMod = new wasmModCtor(readWasm('@jsquash/webp/codec/dec/webp_dec.wasm'));
      const webpEncMod = new wasmModCtor(readWasm('@jsquash/webp/codec/enc/webp_enc.wasm'));
      const pngDecBuf = readWasm('@jsquash/png/codec/pkg/squoosh_png_bg.wasm');
      const resizeBuf = readWasm('@jsquash/resize/lib/resize/pkg/squoosh_resize_bg.wasm');

      await Promise.all([
        initAvifDecode(avifDecMod),
        initJpegDecode(jpegDecMod),
        initPngDecode(pngDecBuf),
        initWebpDecode(webpDecMod),
        initWebpEncode(webpEncMod as unknown as Parameters<typeof initWebpEncode>[0]),
        initResize(resizeBuf),
      ]);
    })();
  }
  return codecsReady;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const ab = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(ab).set(bytes);
  return ab;
}

/**
 * Trims uniform outer transparent or near-white product-shot margins from `img`
 * while preserving at least 8×8 px of content. Never crops non-uniform edges.
 */
export function trimUniformBorder(img: RgbaImage, threshold = 12): RgbaImage {
  const { data, width, height } = img;
  if (width < 16 || height < 16) return img;

  const a0 = data[3] ?? 255;
  const r0 = data[0] ?? 255;
  const g0 = data[1] ?? 255;
  const b0 = data[2] ?? 255;

  // Only trim when the corner is transparent OR near-white (manufacturer product shots).
  const isTransparentBg = a0 <= threshold;
  const isWhiteBg = !isTransparentBg && r0 >= 245 && g0 >= 245 && b0 >= 245;
  if (!isTransparentBg && !isWhiteBg) return img;

  const isBg = (x: number, y: number): boolean => {
    const idx = (y * width + x) * 4;
    const a = data[idx + 3]!;
    if (isTransparentBg) return a <= threshold;
    if (a <= threshold) return true;
    return (
      Math.abs(data[idx]! - r0) <= threshold &&
      Math.abs(data[idx + 1]! - g0) <= threshold &&
      Math.abs(data[idx + 2]! - b0) <= threshold
    );
  };

  let top = 0;
  let bottom = height - 1;
  let left = 0;
  let right = width - 1;

  while (top < bottom) {
    let rowEmpty = true;
    for (let x = 0; x < width; x++) {
      if (!isBg(x, top)) {
        rowEmpty = false;
        break;
      }
    }
    if (!rowEmpty) break;
    top++;
  }
  while (bottom > top) {
    let rowEmpty = true;
    for (let x = 0; x < width; x++) {
      if (!isBg(x, bottom)) {
        rowEmpty = false;
        break;
      }
    }
    if (!rowEmpty) break;
    bottom--;
  }
  while (left < right) {
    let colEmpty = true;
    for (let y = top; y <= bottom; y++) {
      if (!isBg(left, y)) {
        colEmpty = false;
        break;
      }
    }
    if (!colEmpty) break;
    left++;
  }
  while (right > left) {
    let colEmpty = true;
    for (let y = top; y <= bottom; y++) {
      if (!isBg(right, y)) {
        colEmpty = false;
        break;
      }
    }
    if (!colEmpty) break;
    right--;
  }

  const newW = right - left + 1;
  const newH = bottom - top + 1;
  if (newW < 8 || newH < 8 || (newW === width && newH === height)) return img;

  const out = new Uint8ClampedArray(newW * newH * 4);
  for (let y = 0; y < newH; y++) {
    const srcStart = ((top + y) * width + left) * 4;
    const dstStart = y * newW * 4;
    out.set(data.subarray(srcStart, srcStart + newW * 4), dstStart);
  }
  return { data: out, width: newW, height: newH };
}

/** Sniffs JPEG, PNG, WebP, or AVIF MIME types from leading magic bytes. */
export function sniffImageMime(bytes: Uint8Array): string | null {
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(bytes[8]!, bytes[9]!, bytes[10]!, bytes[11]!);
    if (brand === 'avif' || brand === 'avis' || brand === 'mif1') {
      return 'image/avif';
    }
  }
  return null;
}

/**
 * Decodes a JPEG, PNG, WebP, or AVIF buffer, applies EXIF orientation (for JPEGs),
 * trims uniform empty margins, resizes to fit inside `maxPx × maxPx` preserving
 * exact aspect ratio (never upscaling), and encodes to WebP.
 */
export async function renderThumbnailWebp(
  bytes: Uint8Array,
  mimeType: string,
  maxPx: number,
): Promise<{ readonly data: Uint8Array; readonly width: number; readonly height: number }> {
  await ensureCodecsInitialized();
  const effectiveMime = mimeType.startsWith('image/')
    ? mimeType
    : (sniffImageMime(bytes) ?? mimeType);
  const ab = toArrayBuffer(bytes);
  let decoded: RgbaImage;
  if (effectiveMime === 'image/jpeg') {
    decoded = await decodeJpeg(ab, { preserveOrientation: false });
  } else if (effectiveMime === 'image/png') {
    decoded = await decodePng(ab);
  } else if (effectiveMime === 'image/webp') {
    decoded = await decodeWebp(ab);
  } else if (effectiveMime === 'image/avif') {
    const avif = await decodeAvif(ab);
    if (!avif) throw new Error('Failed to decode AVIF image');
    decoded = avif;
  } else {
    throw new Error(`Unsupported thumbnail source MIME: ${mimeType}`);
  }

  const trimmed = trimUniformBorder(decoded);
  const longest = Math.max(trimmed.width, trimmed.height);
  const scale = longest > maxPx ? maxPx / longest : 1;
  const targetW = Math.max(1, Math.round(trimmed.width * scale));
  const targetH = Math.max(1, Math.round(trimmed.height * scale));

  const imgObj = new NodeImageData(
    new Uint8ClampedArray(trimmed.data),
    trimmed.width,
    trimmed.height,
  ) as unknown as Parameters<typeof resizeImage>[0];
  const finalImg =
    targetW === trimmed.width && targetH === trimmed.height
      ? imgObj
      : await resizeImage(imgObj, { width: targetW, height: targetH, method: 'lanczos3' });

  const webpAb = await encodeWebp(finalImg, { quality: 82 });
  return {
    data: new Uint8Array(webpAb),
    width: finalImg.width,
    height: finalImg.height,
  };
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-dependency ZIP / ZIP64 reader using Central Directory headers and
 * Web-standard `DecompressionStream('deflate-raw')` (Node 26 & browser safe).
 */

/** Single extracted file entry from a ZIP archive. */
export interface ZipEntry {
  readonly name: string;
  readonly data: Uint8Array;
}

/** Options controlling ZIP extraction safety caps. */
export interface ReadZipOptions {
  /** Maximum cumulative decompressed bytes allowed (default `256 MB`). */
  readonly maxTotalBytes?: number;
  /** Optional predicate to skip inflating irrelevant entries. */
  readonly filter?: (entryName: string) => boolean;
}

const EOCD_SIG = 0x06054b50;
const ZIP64_EOCD_LOC_SIG = 0x07064b50;
const ZIP64_EOCD_SIG = 0x06064b50;
const CD_SIG = 0x02014b50;
const LFH_SIG = 0x04034b50;

const utf8Decoder = new TextDecoder('utf-8', { fatal: false });

async function inflateRaw(compressed: Uint8Array, maxBytes: number): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const writePromise = writer
    .write(compressed as Uint8Array<ArrayBuffer>)
    .then(() => writer.close());

  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error(`ZIP entry exceeds decompressed size cap (${maxBytes} bytes).`);
    }
    chunks.push(value);
  }
  await writePromise;

  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

function readUint64AsNumber(view: DataView, offset: number): number {
  const lo = view.getUint32(offset, true);
  const hi = view.getUint32(offset + 4, true);
  return hi * 0x100000000 + lo;
}

function findEocd(bytes: Uint8Array, view: DataView): number {
  const minOffset = Math.max(0, bytes.byteLength - 65557);
  for (let i = bytes.byteLength - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === EOCD_SIG) {
      const commentLen = view.getUint16(i + 20, true);
      if (i + 22 + commentLen === bytes.byteLength) {
        return i;
      }
    }
  }
  throw new Error('Invalid ZIP archive: End-of-Central-Directory record not found.');
}

/**
 * Extracts entries from a ZIP/ZIP64 buffer, rejecting password-protected/encrypted
 * archives clearly and enforcing a cumulative decompressed byte cap.
 */
export async function readZipEntries(
  zipBytes: Uint8Array,
  options: ReadZipOptions = {},
): Promise<ZipEntry[]> {
  const maxTotalBytes = options.maxTotalBytes ?? 256 * 1024 * 1024;
  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  const eocdOffset = findEocd(zipBytes, view);

  let cdEntryCount = view.getUint16(eocdOffset + 10, true);
  let cdSize = view.getUint32(eocdOffset + 12, true);
  let cdOffset = view.getUint32(eocdOffset + 16, true);

  // Check for ZIP64 EOCD Locator immediately preceding EOCD
  if (eocdOffset >= 20 && view.getUint32(eocdOffset - 20, true) === ZIP64_EOCD_LOC_SIG) {
    const zip64EocdOffset = readUint64AsNumber(view, eocdOffset - 12);
    if (
      zip64EocdOffset + 56 <= zipBytes.byteLength &&
      view.getUint32(zip64EocdOffset, true) === ZIP64_EOCD_SIG
    ) {
      cdEntryCount = readUint64AsNumber(view, zip64EocdOffset + 32);
      cdSize = readUint64AsNumber(view, zip64EocdOffset + 40);
      cdOffset = readUint64AsNumber(view, zip64EocdOffset + 48);
    }
  }

  const cdEnd = Math.min(zipBytes.byteLength, cdOffset + cdSize);
  const entries: ZipEntry[] = [];
  let cursor = cdOffset;
  let totalDecompressed = 0;

  for (let idx = 0; idx < cdEntryCount && cursor + 46 <= cdEnd; idx++) {
    if (view.getUint32(cursor, true) !== CD_SIG) {
      throw new Error(`Invalid ZIP central directory signature at offset ${cursor}.`);
    }

    const flags = view.getUint16(cursor + 8, true);
    const method = view.getUint16(cursor + 10, true);
    let compressedSize = view.getUint32(cursor + 20, true);
    let uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    let localHeaderOffset = view.getUint32(cursor + 42, true);

    const nameStart = cursor + 46;
    const name = utf8Decoder.decode(zipBytes.subarray(nameStart, nameStart + nameLen));

    // Parse ZIP64 extra field if any 32-bit field is 0xffffffff
    if (
      compressedSize === 0xffffffff ||
      uncompressedSize === 0xffffffff ||
      localHeaderOffset === 0xffffffff
    ) {
      let ex = nameStart + nameLen;
      const exEnd = ex + extraLen;
      while (ex + 4 <= exEnd) {
        const headerId = view.getUint16(ex, true);
        const dataSize = view.getUint16(ex + 2, true);
        let p = ex + 4;
        if (headerId === 0x0001) {
          if (uncompressedSize === 0xffffffff && p + 8 <= ex + 4 + dataSize) {
            uncompressedSize = readUint64AsNumber(view, p);
            p += 8;
          }
          if (compressedSize === 0xffffffff && p + 8 <= ex + 4 + dataSize) {
            compressedSize = readUint64AsNumber(view, p);
            p += 8;
          }
          if (localHeaderOffset === 0xffffffff && p + 8 <= ex + 4 + dataSize) {
            localHeaderOffset = readUint64AsNumber(view, p);
          }
          break;
        }
        ex += 4 + dataSize;
      }
    }

    cursor = nameStart + nameLen + extraLen + commentLen;

    if (name.endsWith('/')) continue;
    if (options.filter && !options.filter(name)) continue;

    if ((flags & 0x01) !== 0) {
      throw new Error(
        `Encrypted/password-protected ZIP entry "${name}" is not supported; decrypt the backup first.`,
      );
    }

    if (localHeaderOffset + 30 > zipBytes.byteLength) {
      throw new Error(`Invalid local header offset for "${name}".`);
    }
    if (view.getUint32(localHeaderOffset, true) !== LFH_SIG) {
      throw new Error(`Invalid local file header signature for "${name}".`);
    }

    const lfhNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lfhExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lfhNameLen + lfhExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > zipBytes.byteLength) {
      throw new Error(`Truncated ZIP entry data for "${name}".`);
    }

    const rawSlice = zipBytes.subarray(dataStart, dataEnd);
    const remainingBudget = maxTotalBytes - totalDecompressed;
    if (uncompressedSize > remainingBudget) {
      throw new Error(
        `ZIP entry "${name}" exceeds decompressed size cap (${maxTotalBytes} bytes).`,
      );
    }
    let data: Uint8Array;

    if (method === 0) {
      if (rawSlice.byteLength > remainingBudget) {
        throw new Error(`ZIP archive exceeds decompressed size cap (${maxTotalBytes} bytes).`);
      }
      data = new Uint8Array(rawSlice);
    } else if (method === 8) {
      data = await inflateRaw(rawSlice, remainingBudget);
    } else {
      throw new Error(`Unsupported ZIP compression method ${method} for "${name}".`);
    }

    totalDecompressed += data.byteLength;
    entries.push({ name, data });
  }

  return entries;
}

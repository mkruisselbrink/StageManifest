// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Resolves and validates attachment bytes for `@stagemanifest/mcp` from a local
 * file path, base64 payload, or remote HTTPS URL (verifying PDF/JSON/image magic
 * bytes so HTML error pages are never uploaded as manuals).
 */

import fs from 'node:fs';
import path from 'node:path';
import type { AttachmentKind } from '@stagemanifest/core';

const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;

/** Input options for resolving attachment bytes to upload to StageManifest. */
export interface LoadAttachmentInput {
  readonly kind: AttachmentKind;
  readonly filename?: string;
  readonly filePath?: string;
  readonly contentBase64?: string;
  readonly sourceUrl?: string;
  readonly mimeType?: string;
  readonly fetchImpl?: typeof fetch;
}

/** Validated attachment payload ready for raw-binary upload. */
export interface LoadedAttachmentPayload {
  readonly filename: string;
  readonly mimeType: string;
  readonly data: Uint8Array;
  readonly sourceUrl?: string;
}

function isPdfBytes(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

function detectImageMime(bytes: Uint8Array): string | null {
  if (bytes.byteLength >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.byteLength >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  if (
    bytes.byteLength >= 12 &&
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
    bytes.byteLength >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    return 'image/gif';
  }
  return null;
}

function inferFilenameFromUrl(url: URL, kind: AttachmentKind): string {
  const base = path.basename(decodeURIComponent(url.pathname)).trim();
  if (base && base !== '/' && base !== '.') return base;
  if (kind === 'manual_pdf') return 'manual.pdf';
  if (kind === 'datasheet_pdf') return 'datasheet.pdf';
  if (kind === 'wss_speaker') return 'speaker.wss-speaker.json';
  return 'attachment.bin';
}

function inferMimeType(kind: AttachmentKind, filename: string, bytes: Uint8Array): string {
  if (kind === 'manual_pdf' || kind === 'datasheet_pdf') return 'application/pdf';
  if (kind === 'wss_speaker' || kind === 'wss_project') return 'application/json';
  if (kind === 'photo') return detectImageMime(bytes) ?? 'image/png';
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.pdf') return 'application/pdf';
  if (ext === '.json') return 'application/json';
  return 'application/octet-stream';
}

/** Loads and validates attachment bytes from `filePath`, `contentBase64`, or HTTPS `sourceUrl`. */
export async function loadAttachmentPayload(
  input: LoadAttachmentInput,
): Promise<LoadedAttachmentPayload> {
  let data: Uint8Array;
  let filename = input.filename?.trim() ?? '';
  const sourceUrl = input.sourceUrl?.trim() || undefined;

  if (input.filePath) {
    data = new Uint8Array(fs.readFileSync(input.filePath));
    if (!filename) filename = path.basename(input.filePath);
  } else if (input.contentBase64) {
    data = new Uint8Array(Buffer.from(input.contentBase64, 'base64'));
  } else if (sourceUrl) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(sourceUrl);
    } catch {
      throw new Error(`Invalid sourceUrl: "${sourceUrl}"`);
    }
    if (parsedUrl.protocol !== 'https:') {
      throw new Error('Remote attachment downloads must use https:// URLs.');
    }
    const fetchFn = input.fetchImpl ?? globalThis.fetch.bind(globalThis);
    const res = await fetchFn(parsedUrl.toString(), {
      redirect: 'follow',
      headers: { 'User-Agent': 'StageManifest-MCP/0.1' },
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch ${sourceUrl}: HTTP ${res.status} ${res.statusText}`);
    }
    const ab = await res.arrayBuffer();
    if (ab.byteLength > MAX_ATTACHMENT_BYTES) {
      throw new Error(`Remote file exceeds ${MAX_ATTACHMENT_BYTES} byte limit.`);
    }
    data = new Uint8Array(ab);
    if (!filename) filename = inferFilenameFromUrl(parsedUrl, input.kind);
  } else {
    throw new Error('Provide one of filePath, contentBase64, or https:// sourceUrl.');
  }

  if (data.byteLength === 0) {
    throw new Error('Attachment payload is empty.');
  }
  if (data.byteLength > MAX_ATTACHMENT_BYTES) {
    throw new Error(`Attachment exceeds ${MAX_ATTACHMENT_BYTES} byte limit.`);
  }

  if ((input.kind === 'manual_pdf' || input.kind === 'datasheet_pdf') && !isPdfBytes(data)) {
    throw new Error(
      `Expected valid PDF bytes (%PDF-) for ${input.kind}, but received non-PDF content (for example an HTML page).`,
    );
  }
  if (input.kind === 'photo' && !detectImageMime(data)) {
    throw new Error('Photo attachments must be valid JPEG, PNG, WebP, or GIF bytes.');
  }
  if (input.kind === 'wss_speaker' || input.kind === 'wss_project') {
    try {
      JSON.parse(new TextDecoder().decode(data));
    } catch {
      throw new Error(`Attachment of kind "${input.kind}" must contain valid JSON.`);
    }
  }

  if (!filename) {
    filename =
      input.kind === 'manual_pdf'
        ? 'manual.pdf'
        : input.kind === 'datasheet_pdf'
          ? 'datasheet.pdf'
          : 'attachment.bin';
  }
  const mimeType = input.mimeType?.trim() || inferMimeType(input.kind, filename, data);
  return { filename, mimeType, data, ...(sourceUrl ? { sourceUrl } : {}) };
}

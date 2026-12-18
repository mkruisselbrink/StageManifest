// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Streaming raw-binary and JSON request body readers with strict byte caps. */

import type { AppContext } from './app-env.js';
import { HttpError } from './errors.js';

/** Reads the raw request body into a `Uint8Array`, enforcing `maxBytes`. */
export async function readRawBody(c: AppContext, maxBytes: number): Promise<Uint8Array> {
  const contentLengthHeader = c.req.header('content-length');
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new HttpError(
        413,
        'payload_too_large',
        `Request body exceeds limit (${maxBytes} bytes).`,
      );
    }
  }

  const stream = c.req.raw.body;
  if (!stream) return new Uint8Array(0);

  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new HttpError(
          413,
          'payload_too_large',
          `Request body exceeds limit (${maxBytes} bytes).`,
        );
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/** Reads and parses a JSON request body (default cap `2 MB`). */
export async function readJsonBody<T = Record<string, unknown>>(
  c: AppContext,
  maxBytes: number = 2 * 1024 * 1024,
): Promise<T> {
  const raw = await readRawBody(c, maxBytes);
  if (raw.byteLength === 0) return {} as T;
  try {
    return JSON.parse(new TextDecoder('utf-8').decode(raw)) as T;
  } catch {
    throw new HttpError(400, 'invalid_json', 'Request body is not valid JSON.');
  }
}

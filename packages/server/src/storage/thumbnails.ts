// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Content-addressed on-disk thumbnail cache (`uploads/thumbs/<ab>/<sha256>-<size>.webp`)
 * with in-flight deduplication, graceful fallback to original bytes, and orphan GC.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { Attachment } from '@stagemanifest/core';
import { renderThumbnailWebp } from './thumbnail-codec.js';

/** Supported discrete thumbnail size buckets. */
export type ThumbnailSize = 'sm' | 'md' | 'lg';

/** Maximum pixel dimension (longest edge) for each thumbnail size bucket. */
export const THUMBNAIL_MAX_PX: Readonly<Record<ThumbnailSize, number>> = {
  sm: 96,
  md: 160,
  lg: 256,
};

const THUMB_SIZES: readonly ThumbnailSize[] = ['sm', 'md', 'lg'];

const IMAGE_EXT_RE = /\.(?:png|jpe?g|webp|avif|gif|svg)$/i;

/** Returns true when `raw` is a valid `ThumbnailSize`. */
export function isThumbnailSize(raw: string): raw is ThumbnailSize {
  return raw === 'sm' || raw === 'md' || raw === 'lg';
}

/**
 * Returns true when an attachment is an image eligible for thumbnail generation
 * (including legacy imports stored as `application/octet-stream` with an image extension).
 */
export function isThumbnailableAttachment(att: Pick<Attachment, 'mimeType' | 'filename'>): boolean {
  if (att.mimeType.startsWith('image/')) return true;
  return att.mimeType === 'application/octet-stream' && IMAGE_EXT_RE.test(att.filename);
}

/** Resolved thumbnail bytes and HTTP metadata. */
export interface ResolvedThumbnail {
  readonly data: Uint8Array;
  readonly mimeType: string;
  readonly byteSize: number;
  readonly etag: string;
}

const inFlight = new Map<string, Promise<ResolvedThumbnail>>();

function thumbFilePath(uploadsDir: string, sha256: string, size: ThumbnailSize): string {
  return path.join(uploadsDir, 'thumbs', sha256.slice(0, 2), `${sha256}-${size}.webp`);
}

/** Returns the strong ETag for a content-addressed attachment thumbnail. */
export function buildThumbnailEtag(sha256: string, size: ThumbnailSize): string {
  return `"thumb-${sha256}-${size}"`;
}

/**
 * Returns a cached WebP thumbnail for `att` at `size`, generating and persisting
 * it under `uploads/thumbs/<ab>/<sha256>-<size>.webp` on first request. Falls back
 * to original bytes if decoding fails (e.g., GIF or corrupt image).
 */
export async function getOrGenerateThumbnail(
  uploadsDir: string,
  att: Pick<Attachment, 'sha256' | 'storagePath' | 'mimeType'>,
  size: ThumbnailSize,
): Promise<ResolvedThumbnail> {
  const etag = buildThumbnailEtag(att.sha256, size);
  const cachePath = thumbFilePath(uploadsDir, att.sha256, size);
  if (fs.existsSync(cachePath)) {
    const cached = new Uint8Array(fs.readFileSync(cachePath));
    return { data: cached, mimeType: 'image/webp', byteSize: cached.byteLength, etag };
  }

  const key = `${uploadsDir}:${att.sha256}:${size}`;
  const existing = inFlight.get(key);
  if (existing) return existing;

  const task = (async (): Promise<ResolvedThumbnail> => {
    const origPath = path.join(uploadsDir, att.storagePath);
    const origBytes = new Uint8Array(fs.readFileSync(origPath));
    try {
      const rendered = await renderThumbnailWebp(origBytes, att.mimeType, THUMBNAIL_MAX_PX[size]);
      fs.mkdirSync(path.dirname(cachePath), { recursive: true });
      const tmpPath = `${cachePath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmpPath, rendered.data);
      fs.renameSync(tmpPath, cachePath);
      return {
        data: rendered.data,
        mimeType: 'image/webp',
        byteSize: rendered.data.byteLength,
        etag,
      };
    } catch {
      return {
        data: origBytes,
        mimeType: att.mimeType,
        byteSize: origBytes.byteLength,
        etag,
      };
    }
  })().finally(() => {
    inFlight.delete(key);
  });

  inFlight.set(key, task);
  return task;
}

/** Removes cached `sm`/`md`/`lg` thumbnails for an unreferenced `sha256`. */
export function deleteThumbnailsForSha(uploadsDir: string, sha256: string): number {
  let deleted = 0;
  for (const size of THUMB_SIZES) {
    const fp = thumbFilePath(uploadsDir, sha256, size);
    if (fs.existsSync(fp)) {
      fs.unlinkSync(fp);
      deleted++;
    }
  }
  return deleted;
}

/** Sweeps cached thumbnail files under `uploadsDir/thumbs/` whose `sha256` is not in `liveShas`. */
export function gcOrphanThumbnails(
  uploadsDir: string,
  liveShas: ReadonlySet<string>,
  minAgeMs: number,
  nowMs: number,
): number {
  const thumbsRoot = path.join(uploadsDir, 'thumbs');
  if (!fs.existsSync(thumbsRoot)) return 0;
  let deleted = 0;
  for (const bucket of fs.readdirSync(thumbsRoot)) {
    const bucketPath = path.join(thumbsRoot, bucket);
    if (!fs.statSync(bucketPath).isDirectory()) continue;
    for (const file of fs.readdirSync(bucketPath)) {
      const match = /^([0-9a-f]{64})-(?:sm|md|lg)\.webp$/i.exec(file);
      if (!match) continue;
      if (liveShas.has(match[1]!)) continue;
      const fullPath = path.join(bucketPath, file);
      const stat = fs.statSync(fullPath);
      if (nowMs - stat.mtimeMs >= minAgeMs) {
        fs.unlinkSync(fullPath);
        deleted++;
      }
    }
  }
  return deleted;
}

/** Returns safe private-cacheable HTTP headers for a thumbnail response. */
export function buildThumbnailResponseHeaders(
  thumb: ResolvedThumbnail,
  filename: string,
): Record<string, string> {
  const safeName = filename.replace(/["\\\r\n]/g, '_');
  return {
    'Content-Type': thumb.mimeType,
    'Content-Length': String(thumb.byteSize),
    'Content-Disposition': `inline; filename="${safeName}"`,
    ETag: thumb.etag,
    'Cache-Control': 'private, max-age=86400',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  };
}

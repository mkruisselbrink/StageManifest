// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Safe SVG `Blob` URL cache and Lit `ReactiveController` for rendering untrusted
 * or exported SVG snapshots strictly via `<img src="blob:...">` with deterministic
 * cleanup on update and element disconnect (zero raw SVG DOM injection).
 */

import type { ReactiveController, ReactiveControllerHost } from 'lit';

/** Creates an `image/svg+xml` `Blob` URL when `svgMarkup` starts with `<svg`. */
export function createSvgBlobUrl(svgMarkup: string): string | null {
  const trimmed = svgMarkup.trimStart();
  if (!/^<svg(?:\s|>)/i.test(trimmed)) return null;
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return null;
  const blob = new Blob([trimmed], { type: 'image/svg+xml;charset=utf-8' });
  return URL.createObjectURL(blob);
}

/** Revokes a `blob:` URL created by {@link createSvgBlobUrl} safely. */
export function revokeSvgBlobUrl(url: string | null | undefined): void {
  if (!url || !url.startsWith('blob:')) return;
  if (typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') return;
  URL.revokeObjectURL(url);
}

interface CachedBlobEntry {
  readonly svg: string;
  readonly url: string;
}

/**
 * Keyed cache of `blob:` URLs for SVG snapshots, automatically revoking superseded
 * entries and cleaning up all URLs on `clear()` (or `hostDisconnected()` when
 * attached as a Lit `ReactiveController`).
 */
export class SvgBlobUrlCache implements ReactiveController {
  private readonly entries = new Map<string, CachedBlobEntry>();

  constructor(host?: ReactiveControllerHost) {
    host?.addController(this);
  }

  public hostConnected(): void {
    // No-op; entries are populated lazily during render.
  }

  public hostDisconnected(): void {
    this.clear();
  }

  /** Returns a stable `blob:` URL for `(key, svgMarkup)`, revoking any stale URL for `key`. */
  public getUrl(key: string, svgMarkup: string): string | null {
    const existing = this.entries.get(key);
    if (existing && existing.svg === svgMarkup) {
      return existing.url;
    }
    if (existing) {
      revokeSvgBlobUrl(existing.url);
      this.entries.delete(key);
    }
    const url = createSvgBlobUrl(svgMarkup);
    if (!url) return null;
    this.entries.set(key, { svg: svgMarkup, url });
    return url;
  }

  /** Revokes any cached `blob:` URLs whose keys are not in `activeKeys`. */
  public retainKeys(activeKeys: ReadonlySet<string>): void {
    for (const [key, entry] of this.entries.entries()) {
      if (!activeKeys.has(key)) {
        revokeSvgBlobUrl(entry.url);
        this.entries.delete(key);
      }
    }
  }

  /** Revokes all cached `blob:` URLs and clears the cache. */
  public clear(): void {
    for (const entry of this.entries.values()) {
      revokeSvgBlobUrl(entry.url);
    }
    this.entries.clear();
  }
}

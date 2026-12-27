// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Unit tests for `@stagemanifest/pwa` cache policy and web manifest generation. */

import { describe, expect, it } from 'vitest';
import { isAttachmentFilePath, isNeverCacheRequest } from './sw.js';
import { buildWebManifestJson } from './vite.js';

describe('@stagemanifest/pwa', () => {
  it('never caches mutating requests, auth, or valuation endpoints', () => {
    expect(isNeverCacheRequest('POST', '/api/events')).toBe(true);
    expect(isNeverCacheRequest('GET', '/api/valuation')).toBe(true);
    expect(isNeverCacheRequest('GET', '/api/auth/me')).toBe(true);
    expect(isNeverCacheRequest('GET', '/api/models')).toBe(true);
    expect(isNeverCacheRequest('GET', '/assets/app.js')).toBe(false);
    expect(isNeverCacheRequest('GET', '/')).toBe(false);
  });

  it('recognizes attachment download paths for explicit manual cache lookup', () => {
    expect(isAttachmentFilePath('/api/attachments/att-1/file')).toBe(true);
    expect(isAttachmentFilePath('/api/attachments/att-1')).toBe(false);
  });

  it('generates a valid installable standalone web manifest', () => {
    const manifest = JSON.parse(buildWebManifestJson()) as {
      id: string;
      name: string;
      display: string;
      start_url: string;
      scope: string;
      icons: ReadonlyArray<{ src: string; sizes: string; type: string }>;
    };
    expect(manifest.id).toBe('/');
    expect(manifest.name).toBe('StageManifest');
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('/');
    expect(manifest.scope).toBe('/');
    expect(manifest.icons.map((i) => i.sizes)).toEqual(['any', '192x192', '512x512']);
  });
});

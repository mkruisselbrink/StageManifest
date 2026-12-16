// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Browser-side PWA client helpers: service worker registration, persistent storage
 * request, explicit `'sm-manuals-v1'` Cache Storage management, and online status.
 */

import {
  observeServiceWorkerUpdate,
  registerOfflineServiceWorker,
  requestPersistentStorage,
  resolveServiceWorkerPaths,
  subscribeOnlineStatus,
} from 'stagebus/pwa/client';

export {
  observeServiceWorkerUpdate,
  registerOfflineServiceWorker,
  requestPersistentStorage,
  resolveServiceWorkerPaths,
  subscribeOnlineStatus,
};

const MANUALS_CACHE_NAME = 'sm-manuals-v1';

/** Registers the StageManifest service worker via `stagebus/pwa/client` when supported by the browser. */
export async function registerServiceWorker(
  swUrlOrOptions?:
    string | { readonly baseUrl?: string; readonly scriptUrl?: string; readonly scope?: string },
): Promise<boolean> {
  if (typeof swUrlOrOptions === 'string') {
    return registerOfflineServiceWorker(undefined, swUrlOrOptions, '/');
  }
  return registerOfflineServiceWorker(undefined, swUrlOrOptions ?? {});
}

/** Downloads and caches a list of attachment/manual URLs in `'sm-manuals-v1'`. */
export async function cacheManualUrls(urls: readonly string[]): Promise<number> {
  if (typeof caches === 'undefined' || urls.length === 0) return 0;
  const cache = await caches.open(MANUALS_CACHE_NAME);
  let cached = 0;
  for (const url of urls) {
    try {
      const res = await fetch(url, { credentials: 'include' });
      if (res.ok) {
        await cache.put(url, res);
        cached++;
      }
    } catch {
      // Skip unreachable URLs during partial pin
    }
  }
  return cached;
}

/** Clears the `'sm-manuals-v1'` Cache Storage bucket (called on explicit logout). */
export async function clearManualCache(): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  return caches.delete(MANUALS_CACHE_NAME);
}

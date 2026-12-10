// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Browser-side PWA client helpers: service worker registration, persistent storage
 * request, explicit `'sm-manuals-v1'` Cache Storage management, and online status.
 */

/** Cache Storage bucket name for pinned venue manuals and photos. */
export const MANUALS_CACHE_NAME = 'sm-manuals-v1';

/** Registers the StageManifest service worker when supported by the browser. */
export async function registerServiceWorker(
  swUrl = '/sw.js',
): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    return await navigator.serviceWorker.register(swUrl, { scope: '/' });
  } catch {
    return null;
  }
}

/** Requests persistent browser storage so pinned venue bundles are not evicted. */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return false;
  }
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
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

/** Subscribes to browser `online` and `offline` events and returns an unsubscribe function. */
export function subscribeOnlineStatus(onChange: (online: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handleOnline = () => onChange(true);
  const handleOffline = () => onChange(false);
  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
  };
}

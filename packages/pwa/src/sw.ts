// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure URL classification helpers and zero-dependency Service Worker runtime for
 * StageManifest's read-only venue offline PWA.
 */

/** Cache Storage bucket for static app-shell assets. */
export const SHELL_CACHE_NAME = 'sm-shell-v1';

/** Cache Storage bucket for explicitly pinned venue manuals and photos. */
export const MANUALS_CACHE_NAME = 'sm-manuals-v1';

/**
 * Returns `true` if a request path MUST NEVER be cached by the service worker
 * (financial valuation, auth endpoints, tokens, or mutating requests).
 */
export function isNeverCacheRequest(method: string, pathname: string): boolean {
  if (method.toUpperCase() !== 'GET') return true;
  if (pathname.startsWith('/api/valuation')) return true;
  if (pathname.startsWith('/api/auth/')) return true;
  if (pathname.startsWith('/api/tokens')) return true;
  if (pathname.startsWith('/api/')) return true;
  return false;
}

/** Returns `true` if `pathname` is an attachment file eligible for `'sm-manuals-v1'` lookup. */
export function isAttachmentFilePath(pathname: string): boolean {
  return pathname.startsWith('/api/attachments/') && pathname.endsWith('/file');
}

/** Installs StageManifest's fetch/install/activate handlers on a `ServiceWorkerGlobalScope`. */
export function installStageManifestServiceWorker(
  sw: ServiceWorkerGlobalScope,
  shellUrls: readonly string[] = ['/', '/index.html'],
): void {
  sw.addEventListener('install', (event) => {
    event.waitUntil(
      caches
        .open(SHELL_CACHE_NAME)
        .then((cache) => cache.addAll([...shellUrls]))
        .then(() => sw.skipWaiting()),
    );
  });

  sw.addEventListener('activate', (event) => {
    event.waitUntil(
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((k) => k !== SHELL_CACHE_NAME && k !== MANUALS_CACHE_NAME)
              .map((k) => caches.delete(k)),
          ),
        )
        .then(() => sw.clients.claim()),
    );
  });

  sw.addEventListener('fetch', (event) => {
    const req = event.request;
    const url = new URL(req.url);

    // Pinned manuals/photos: serve from explicit sm-manuals-v1 cache when offline
    if (req.method === 'GET' && isAttachmentFilePath(url.pathname)) {
      event.respondWith(
        fetch(req).catch(async () => {
          const cached = await caches.match(req, { cacheName: MANUALS_CACHE_NAME });
          return cached ?? new Response('Offline', { status: 503 });
        }),
      );
      return;
    }

    if (isNeverCacheRequest(req.method, url.pathname)) {
      return;
    }

    // Navigation & static shell: network-first with shell cache fallback
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && url.origin === sw.location.origin) {
            const copy = res.clone();
            void caches.open(SHELL_CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(req);
          if (cached) return cached;
          if (req.mode === 'navigate') {
            const fallback = await caches.match('/index.html');
            if (fallback) return fallback;
          }
          return new Response('Offline', { status: 503 });
        }),
    );
  });
}

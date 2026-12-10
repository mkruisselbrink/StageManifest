// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Minimal offline service worker for StageManifest's read-only venue mode. */

const SHELL_CACHE = 'sm-shell-v1';
const MANUALS_CACHE = 'sm-manuals-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(['/', '/index.html']))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== SHELL_CACHE && k !== MANUALS_CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (url.pathname.startsWith('/api/attachments/') && url.pathname.endsWith('/file')) {
    event.respondWith(
      fetch(req).catch(async () => {
        const cached = await caches.match(req, { cacheName: MANUALS_CACHE });
        return cached ?? new Response('Offline', { status: 503 });
      }),
    );
    return;
  }
  if (url.pathname.startsWith('/api/')) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && url.origin === self.location.origin) {
          const copy = res.clone();
          void caches.open(SHELL_CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(
        async () =>
          (await caches.match(req)) ??
          (await caches.match('/index.html')) ??
          new Response('Offline', { status: 503 }),
      ),
  );
});

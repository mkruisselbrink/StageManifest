// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Vite configuration for the StageManifest PWA, using `stagebus/pwa/vite` plugins. */

import path from 'node:path';
import { sbusLocalDevPlugin, sbusPwaPlugin } from 'stagebus/pwa/vite';
import { defineConfig } from 'vite';

const repoRoot = path.resolve(import.meta.dirname, '..');

export default defineConfig({
  plugins: [
    sbusLocalDevPlugin({ baseDir: repoRoot }),
    sbusPwaPlugin({
      cachePrefix: 'sm-shell-',
      cacheVersion: 'v1',
      staticPaths: [
        '/index.html',
        '/manifest.webmanifest',
        '/icons/icon.svg',
        '/icons/icon-192.png',
        '/icons/icon-512.png',
        '/screenshots/01-inventory-dashboard.png',
        '/screenshots/02-equipment-catalog.png',
        '/screenshots/03-event-pack-mode.png',
        '/screenshots/04-event-stage-plot.png',
      ],
      crossOriginIsolation: false,
      excludePathPrefixes: ['/api/', '/hardware/'],
      preserveCacheNames: ['sm-manuals-v1'],
      offlineCacheRoutes: [
        { pathPrefix: '/api/attachments/', pathSuffix: '/file', cacheName: 'sm-manuals-v1' },
      ],
    }),
  ],
  resolve: {
    dedupe: ['lit'],
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:3100',
      '/hardware': 'http://127.0.0.1:3100',
      '/healthz': 'http://127.0.0.1:3100',
    },
  },
  build: {
    outDir: 'dist',
    target: 'esnext',
  },
});

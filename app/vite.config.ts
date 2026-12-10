// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Vite configuration for the StageManifest PWA. */

import { stageManifestPwaPlugin } from '@stagemanifest/pwa/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [stageManifestPwaPlugin()],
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

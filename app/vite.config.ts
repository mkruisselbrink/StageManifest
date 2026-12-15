// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Vite configuration for the StageManifest PWA, including optional `LOCAL_STAGEBUS` dev aliasing. */

import fs from 'node:fs';
import path from 'node:path';
import { stageManifestPwaPlugin } from '@stagemanifest/pwa/vite';
import { defineConfig, type Alias } from 'vite';

const repoRoot = path.resolve(import.meta.dirname, '..');

function resolveLocalStagebusDir(): string | null {
  const raw = process.env.LOCAL_STAGEBUS?.trim();
  if (!raw) return null;
  const candidates = [path.resolve(raw), path.resolve(repoRoot, raw)];
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, 'src'))) {
      return candidate;
    }
  }
  return path.resolve(repoRoot, raw);
}

const localStagebusDir = resolveLocalStagebusDir();

const stagebusAliases: Alias[] = localStagebusDir
  ? [
      {
        find: 'stagebus/pwa/client',
        replacement: path.join(localStagebusDir, 'src/pwa/register-sw.ts'),
      },
      { find: 'stagebus/pwa/sw', replacement: path.join(localStagebusDir, 'src/pwa/sw-core.ts') },
      {
        find: 'stagebus/pwa/vite',
        replacement: path.join(localStagebusDir, 'src/pwa/vite-pwa-plugin.ts'),
      },
      { find: 'stagebus/pwa/wco', replacement: path.join(localStagebusDir, 'src/pwa/wco.ts') },
      { find: /^stagebus\/([^/]+)$/, replacement: path.join(localStagebusDir, 'src/$1/index.ts') },
    ]
  : [];

export default defineConfig({
  plugins: [stageManifestPwaPlugin()],
  resolve: {
    dedupe: ['lit'],
    alias: stagebusAliases,
  },
  server: {
    port: 5173,
    fs: {
      allow: localStagebusDir ? [repoRoot, localStagebusDir] : [repoRoot],
    },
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

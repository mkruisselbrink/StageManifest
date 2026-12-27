// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Minimal zero-dependency Vite plugin emitting `manifest.webmanifest` for the
 * StageManifest PWA (no COOP/COEP headers so PDF/external links work cleanly).
 */

/** Minimal Web App Manifest shape emitted by `buildWebManifestJson`. */
export interface StageManifestPwaOptions {
  readonly id?: string;
  readonly name?: string;
  readonly shortName?: string;
  readonly description?: string;
  readonly themeColor?: string;
  readonly backgroundColor?: string;
}

/** Generates the serialized `manifest.webmanifest` JSON string. */
export function buildWebManifestJson(options: StageManifestPwaOptions = {}): string {
  return JSON.stringify(
    {
      id: options.id ?? '/',
      name: options.name ?? 'StageManifest',
      short_name: options.shortName ?? 'StageManifest',
      description:
        options.description ??
        'Offline-capable AV equipment inventory, serialized asset tracking, container & kit management, RF coordination, and event pack-list readiness.',
      start_url: '/',
      scope: '/',
      display_override: ['window-controls-overlay', 'standalone'],
      display: 'standalone',
      orientation: 'any',
      theme_color: options.themeColor ?? '#16181c',
      background_color: options.backgroundColor ?? '#101114',
      categories: ['productivity', 'utilities', 'music'],
      icons: [
        {
          src: '/icons/icon.svg',
          sizes: 'any',
          type: 'image/svg+xml',
          purpose: 'any',
        },
        {
          src: '/icons/icon-192.png',
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/icons/icon-512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any',
        },
      ],
    },
    null,
    2,
  );
}

/** Vite plugin shape (structural, avoiding a hard `vite` runtime dependency). */
export interface MinimalVitePlugin {
  readonly name: string;
  generateBundle?: (this: {
    emitFile(file: { type: 'asset'; fileName: string; source: string }): void;
  }) => void;
}

/** Creates a Vite plugin that emits `manifest.webmanifest` into the build output. */
export function stageManifestPwaPlugin(options: StageManifestPwaOptions = {}): MinimalVitePlugin {
  return {
    name: 'stagemanifest-pwa',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'manifest.webmanifest',
        source: buildWebManifestJson(options),
      });
    },
  };
}

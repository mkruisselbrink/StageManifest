// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Minimal zero-dependency Vite plugin emitting `manifest.webmanifest` for the
 * StageManifest PWA (no COOP/COEP headers so PDF/external links work cleanly).
 */

/** Minimal Web App Manifest shape emitted by `buildWebManifestJson`. */
export interface StageManifestPwaOptions {
  readonly name?: string;
  readonly shortName?: string;
  readonly themeColor?: string;
  readonly backgroundColor?: string;
}

/** Generates the serialized `manifest.webmanifest` JSON string. */
export function buildWebManifestJson(options: StageManifestPwaOptions = {}): string {
  return JSON.stringify(
    {
      name: options.name ?? 'StageManifest',
      short_name: options.shortName ?? 'StageManifest',
      start_url: '/',
      display: 'standalone',
      theme_color: options.themeColor ?? '#18181b',
      background_color: options.backgroundColor ?? '#09090b',
      icons: [],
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

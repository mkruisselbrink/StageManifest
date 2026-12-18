// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Vitest project configuration for `@stagemanifest/ui`. */

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: '@stagemanifest/ui',
    include: ['src/**/*.test.ts'],
    environment: 'happy-dom',
  },
});

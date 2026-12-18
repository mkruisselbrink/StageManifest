// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Vitest project configuration for `@stagemanifest/app`. */

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: '@stagemanifest/app',
    include: ['src/**/*.test.ts'],
    environment: 'happy-dom',
  },
});

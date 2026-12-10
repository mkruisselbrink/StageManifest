// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Vitest project configuration for `@stagemanifest/snipeit-import`. */

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: '@stagemanifest/snipeit-import',
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});

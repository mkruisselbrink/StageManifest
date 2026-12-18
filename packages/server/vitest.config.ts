// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Vitest project configuration for `@stagemanifest/server`. */

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: '@stagemanifest/server',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    environment: 'node',
  },
});

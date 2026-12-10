// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Root Vitest workspace configuration. */

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: ['packages/*'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'json', 'json-summary', 'lcov'],
      reportsDirectory: './coverage/unit',
      include: ['packages/*/src/**/*.ts'],
      exclude: ['**/*.test.ts', '**/*.d.ts', '**/index.ts', '**/main.ts', '**/vite-env.d.ts'],
    },
  },
});

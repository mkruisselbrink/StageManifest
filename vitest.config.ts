// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Root Vitest workspace configuration. */

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: ['packages/*', 'app', 'tools'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'json', 'json-summary', 'lcov'],
      reportsDirectory: './coverage/unit',
      include: ['packages/*/src/**/*.ts'],
      exclude: [
        '**/*.test.ts',
        '**/*.d.ts',
        '**/index.ts',
        '**/main.ts',
        '**/vite-env.d.ts',
        'packages/ui/src/**/*.ts',
        'app/src/**/*.ts',
        'packages/core/src/types/**/*.ts',
        'packages/core/src/interconnect/types.ts',
        'packages/core/src/wss/wss-types.ts',
        'packages/state/src/api-types.ts',
        'packages/server/src/http/mappers.ts',
        'packages/server/src/test-fixtures.ts',
      ],
      thresholds: {
        lines: 75,
        statements: 72,
        branches: 60,
        functions: 68,
      },
    },
  },
});

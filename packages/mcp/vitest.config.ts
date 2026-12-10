// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Vitest configuration for `@stagemanifest/mcp`. */

import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: '@stagemanifest/mcp',
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});

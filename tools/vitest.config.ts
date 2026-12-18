// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Vitest project configuration for repository lint and architectural probe checks in `tools/`. */

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: '@stagemanifest/tools',
    include: ['./**/*.test.ts'],
    environment: 'node',
  },
});

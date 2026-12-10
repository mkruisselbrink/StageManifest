// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Vitest configuration for `@stagemanifest/pwa`. */

import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: '@stagemanifest/pwa',
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});

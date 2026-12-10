// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Vitest configuration for `@stagemanifest/state`. */

import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: '@stagemanifest/state',
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});

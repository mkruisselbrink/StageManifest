// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Playwright end-to-end test configuration for StageManifest. */

import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './app/tests/e2e',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  use: {
    headless: true,
    viewport: { width: 1280, height: 800 },
  },
});

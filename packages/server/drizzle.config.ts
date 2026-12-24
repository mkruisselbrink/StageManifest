// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Drizzle Kit configuration generating SQLite migrations from `src/db/schema.ts`. */

import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'sqlite',
  schema: [
    './src/db/schema-catalog.ts',
    './src/db/schema-creation-proposals.ts',
    './src/db/schema-embedded-docs.ts',
    './src/db/schema-events.ts',
    './src/db/schema-share.ts',
  ],
  out: './drizzle',
});

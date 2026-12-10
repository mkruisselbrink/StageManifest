// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** CLI verification tool for lossless Snipe-IT backup imports. */

import { SNIPEIT_IMPORT_TARGET_VERSION } from '@stagemanifest/snipeit-import';

if (process.argv[1]?.endsWith('verify-snipeit.ts')) {
  console.log(`verify:snipeit target schema v${SNIPEIT_IMPORT_TARGET_VERSION} (not yet wired)`);
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shared context passed from `AppStateStore` to domain-scoped store modules. */

import type { StageManifestClient } from '../http-client.js';
import type { RefreshSlice } from '../store.js';

/** Internal bridge giving domain store facades access to transport client and slice refresh. */
export interface StoreDomainContext {
  readonly client: StageManifestClient;
  refresh(...slices: RefreshSlice[]): Promise<void>;
}

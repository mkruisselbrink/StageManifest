// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Idempotent built-in reference data seeder (`signal_types` and `connector_types`)
 * executed automatically after database migrations on server startup.
 */

import {
  DEFAULT_CONNECTOR_TYPES,
  DEFAULT_SIGNAL_TYPES,
  DEFAULT_STAND_TYPES,
} from '@stagemanifest/core';
import type { StageManifestOrm } from './adapter.js';
import { connectorTypes, signalTypes, standTypes } from './schema.js';

/**
 * Ensures all built-in signal types and physical connector definitions exist in SQLite.
 * Safe to invoke on every startup; preserves any user customizations to existing rows.
 */
export function seedBuiltins(orm: StageManifestOrm): void {
  orm.transaction((tx) => {
    for (const st of DEFAULT_SIGNAL_TYPES) {
      tx.insert(signalTypes)
        .values({
          id: st.id,
          label: st.label,
          groupName: st.groupName,
          notes: st.notes,
          sortOrder: st.sortOrder,
          isBuiltin: true,
        })
        .onConflictDoNothing()
        .run();
    }
    for (const ct of DEFAULT_CONNECTOR_TYPES) {
      tx.insert(connectorTypes)
        .values({
          id: ct.id,
          label: ct.label,
          family: ct.family,
          gender: ct.gender,
          matesWith: [...ct.matesWith],
          warnMatesWith: [...ct.warnMatesWith],
          sortOrder: ct.sortOrder,
          isBuiltin: true,
        })
        .onConflictDoNothing()
        .run();
    }
    for (const st of DEFAULT_STAND_TYPES) {
      tx.insert(standTypes)
        .values({
          id: st.id,
          label: st.label,
          defaultElevationFt: st.defaultElevationFt,
          showInMicPatch: st.showInMicPatch,
          notes: st.notes,
          sortOrder: st.sortOrder,
          isBuiltin: true,
        })
        .onConflictDoNothing()
        .run();
    }
  });
}

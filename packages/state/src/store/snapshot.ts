// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Initial state factory and offline catalog snapshot builder for `AppStateStore`. */

import {
  DEFAULT_AUTO_TAG_FORMAT,
  DEFAULT_CONNECTOR_TYPES,
  DEFAULT_SIGNAL_TYPES,
  DEFAULT_STAND_TYPES,
  DEFAULT_WIRELESS_FAMILIES,
} from '@stagemanifest/core';
import type { OfflineCatalogSnapshot } from '../offline-store.js';
import type { AppStateSnapshot } from '../store.js';

/** Creates the initial unauthenticated `AppStateSnapshot` prior to `/api/auth/me` hydration. */
export function createInitialAppState(): AppStateSnapshot {
  return {
    authLoading: true,
    authenticated: false,
    hasUsers: true,
    user: null,
    instanceCurrency: 'USD',
    instanceTimezone: 'UTC',
    companyName: null,
    autoTagFormat: DEFAULT_AUTO_TAG_FORMAT,
    offlineMode: false,
    pinnedEventIds: [],
    categories: [],
    manufacturers: [],
    suppliers: [],
    locations: [],
    signalTypes: DEFAULT_SIGNAL_TYPES,
    connectorTypes: DEFAULT_CONNECTOR_TYPES,
    standTypes: DEFAULT_STAND_TYPES,
    wirelessFamilies: DEFAULT_WIRELESS_FAMILIES,
    models: [],
    allModels: [],
    units: [],
    bulkStock: [],
    kits: [],
    kitItems: [],
    issues: [],
    events: [],
    pendingEnrichmentCount: 0,
    unitSystem: 'imperial',
    theme: 'system',
    lastSyncedAt: null,
  };
}

/** Projects the current `AppStateSnapshot` into a durable offline catalog snapshot record. */
export function toOfflineCatalogSnapshot(
  syncedAt: string,
  next: AppStateSnapshot,
): OfflineCatalogSnapshot {
  return {
    syncedAt,
    instanceTimezone: next.instanceTimezone,
    categories: next.categories,
    manufacturers: next.manufacturers,
    suppliers: next.suppliers,
    signalTypes: next.signalTypes,
    connectorTypes: next.connectorTypes,
    standTypes: next.standTypes,
    wirelessFamilies: next.wirelessFamilies,
    models: next.allModels,
    units: next.units,
    locations: next.locations,
    bulkStock: next.bulkStock,
    kits: next.kits,
    kitItems: next.kitItems,
    issues: next.issues,
  };
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Public entrypoint for `@stagemanifest/state`. */

export {
  ApiError,
  StageManifestClient,
  type AuthMeResponse,
  type ClientOptions,
  type EventDetailResponse,
  type ModelDetailResponse,
  type OfflineEventBundle,
  type UnitDetailResponse,
} from './http-client.js';
export {
  OfflineMirrorStore,
  stripCostsFromModels,
  stripCostsFromUnits,
  type OfflineCatalogSnapshot,
} from './offline-store.js';
export {
  AppStateStore,
  type AppStateSnapshot,
  type StoreListener,
  type ThemeMode,
} from './store.js';

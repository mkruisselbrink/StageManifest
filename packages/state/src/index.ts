// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Public entrypoint for `@stagemanifest/state`. */

export { ApiTransport } from './api/transport.js';
export {
  ApiError,
  StageManifestClient,
  type AuthMeResponse,
  type ClientOptions,
  type EventDetailResponse,
  type EventReadinessPatchSummary,
  type EventReadinessStagePlotSummary,
  type EventStagePlotsResponse,
  type ModelDetailResponse,
  type OfflineEventBundle,
  type UnitDetailResponse,
} from './http-client.js';
export type {
  BulkEditModelsResult,
  BulkEditUnitsResult,
  ModelMergeBlankField,
  ModelMergeCounts,
  ModelMergePreview,
  ModelMergeResult,
} from './api-types.js';
export { OfflineMirrorStore, type OfflineCatalogSnapshot } from './offline-store.js';
export {
  AppStateStore,
  type AppStateSnapshot,
  type RefreshSlice,
  type StoreListener,
  type ThemeMode,
} from './store.js';

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Public entrypoint for `@stagemanifest/state`. */

export { AuthApi } from './api/auth.js';
export { CatalogApi } from './api/catalog.js';
export { EmbeddedDocsApi } from './api/embedded-docs.js';
export { EnrichmentApi } from './api/enrichment.js';
export { EventsApi } from './api/events.js';
export { PatchApi } from './api/patch.js';
export { SharesApi } from './api/shares.js';
export { TaxonomyApi } from './api/taxonomy.js';
export { ApiTransport } from './api/transport.js';
export { UnitsApi } from './api/units.js';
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
  ApproveBulkStockProposalInput,
  ApproveModelCreationInput,
  ApproveUnitCreationInput,
  CloneEventActInput,
  CreateCategoryInput,
  CreateConnectorTypeInput,
  CreateEmbeddedDocumentInput,
  CreateEventActInput,
  CreateInputPatchInput,
  CreateKitInput,
  CreateLocationInput,
  CreateManufacturerInput,
  CreateModelInput,
  CreateOutputPatchInput,
  CreatePatchDeviceInput,
  CreateSignalTypeInput,
  CreateStandTypeInput,
  CreateSupplierInput,
  CreateUnitInput,
  CreateWirelessFamilyInput,
  KitItemInput,
  SaveEmbeddedDocumentInput,
  SaveStagePlotInput,
  TransferBulkStockInput,
  UpdateCategoryInput,
  UpdateConnectorTypeInput,
  UpdateEmbeddedSummaryInput,
  UpdateEventActInput,
  UpdateEventInput,
  UpdateInputPatchInput,
  UpdateKitInput,
  UpdateLocationInput,
  UpdateManufacturerInput,
  UpdateModelInput,
  UpdateOutputPatchInput,
  UpdatePatchDeviceInput,
  UpdateSignalTypeInput,
  UpdateStandTypeInput,
  UpdateSupplierInput,
  UpdateUnitInput,
  UpdateWirelessFamilyInput,
  UpsertBulkStockInput,
} from './api-requests.js';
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
export { StoreAuthActions } from './store/auth.js';
export { StoreCatalogActions } from './store/catalog.js';
export { StoreEnrichmentActions } from './store/enrichment.js';
export { StoreEventsActions } from './store/events.js';
export { StorePatchActions } from './store/patch.js';
export { StoreSharesActions } from './store/shares.js';
export { StoreTaxonomyActions } from './store/taxonomy.js';
export { StoreUnitsActions } from './store/units.js';

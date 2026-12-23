// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Strongly typed REST request and patch DTO interfaces for `@stagemanifest/state`
 * API clients and store domain facades.
 */

import type {
  ConnectorGender,
  EmbedAppKind,
  EmbeddedDerivedExports,
  EnrichmentStatus,
  EventActKind,
  EventDemandSummary,
  EventKind,
  EventPatchDeviceRole,
  InternalProvision,
  ModelCapability,
  ModelPort,
  ModelRequirement,
  ModelSpecs,
  MountKind,
  PatchChangeoverMode,
  PatchGearOwner,
  PatchOverrideAction,
  PatchRoutingHop,
  PatchStandType,
  SpecSchemaKey,
  StageCableRun,
  StagePlotDisplayUnit,
  StagePlotNode,
  StagePowerDrop,
  StageUnderlayConfig,
  TrackingMode,
  UnitSpecOverrides,
  UnitStatus,
  VersionedList,
} from '@stagemanifest/core';

/** Request payload for `POST /api/categories`. */
export interface CreateCategoryInput {
  readonly name: string;
  readonly slug?: string;
  readonly specSchemaKey?: SpecSchemaKey | null;
  readonly defaultTrackingMode?: TrackingMode;
  readonly defaultPorts?: VersionedList<ModelPort>;
  readonly sortOrder?: number;
}

/** Patch payload for `PATCH /api/categories/:id`. */
export type UpdateCategoryInput = Partial<CreateCategoryInput>;

/** Request payload for `POST /api/manufacturers`. */
export interface CreateManufacturerInput {
  readonly name: string;
  readonly slug?: string;
  readonly url?: string | null;
  readonly notes?: string;
}

/** Patch payload for `PATCH /api/manufacturers/:id`. */
export type UpdateManufacturerInput = Partial<CreateManufacturerInput>;

/** Request payload for `POST /api/suppliers`. */
export interface CreateSupplierInput {
  readonly name: string;
  readonly url?: string | null;
  readonly contactInfo?: string;
  readonly notes?: string;
}

/** Patch payload for `PATCH /api/suppliers/:id`. */
export type UpdateSupplierInput = Partial<CreateSupplierInput>;

/** Request payload for `POST /api/locations`. */
export interface CreateLocationInput {
  readonly name: string;
  readonly parentLocationId?: string | null;
  readonly notes?: string;
}

/** Patch payload for `PATCH /api/locations/:id`. */
export type UpdateLocationInput = Partial<CreateLocationInput>;

/** Request payload for `POST /api/signal-types`. */
export interface CreateSignalTypeInput {
  readonly id?: string;
  readonly label: string;
  readonly groupName?: string;
  readonly notes?: string;
  readonly sortOrder?: number;
}

/** Patch payload for `PATCH /api/signal-types/:id`. */
export interface UpdateSignalTypeInput {
  readonly label?: string;
  readonly groupName?: string;
  readonly notes?: string;
  readonly sortOrder?: number;
}

/** Request payload for `POST /api/connector-types`. */
export interface CreateConnectorTypeInput {
  readonly id?: string;
  readonly label: string;
  readonly family?: string;
  readonly gender?: ConnectorGender;
  readonly matesWith?: readonly string[];
  readonly warnMatesWith?: readonly string[];
  readonly sortOrder?: number;
}

/** Patch payload for `PATCH /api/connector-types/:id`. */
export interface UpdateConnectorTypeInput {
  readonly label?: string;
  readonly family?: string;
  readonly gender?: ConnectorGender;
  readonly matesWith?: readonly string[];
  readonly warnMatesWith?: readonly string[];
  readonly sortOrder?: number;
}

/** Request payload for `POST /api/stand-types`. */
export interface CreateStandTypeInput {
  readonly id?: string;
  readonly label: string;
  readonly defaultElevationFt?: number;
  readonly showInMicPatch?: boolean;
  readonly notes?: string;
  readonly sortOrder?: number;
}

/** Patch payload for `PATCH /api/stand-types/:id`. */
export interface UpdateStandTypeInput {
  readonly label?: string;
  readonly defaultElevationFt?: number;
  readonly showInMicPatch?: boolean;
  readonly notes?: string;
  readonly sortOrder?: number;
}

/** Request payload for `POST /api/wireless-families`. */
export interface CreateWirelessFamilyInput {
  readonly id?: string;
  readonly label: string;
  readonly compatibleWith?: readonly string[];
  readonly notes?: string;
  readonly sortOrder?: number;
}

/** Patch payload for `PATCH /api/wireless-families/:id`. */
export interface UpdateWirelessFamilyInput {
  readonly label?: string;
  readonly compatibleWith?: readonly string[];
  readonly notes?: string;
  readonly sortOrder?: number;
}

/** Request payload for `POST /api/models`. */
export interface CreateModelInput {
  readonly name: string;
  readonly slug?: string;
  readonly modelNumber?: string | null;
  readonly manufacturerId?: string | null;
  readonly categoryId: string;
  readonly trackingMode?: TrackingMode;
  readonly isContainer?: boolean;
  readonly isPublic?: boolean;
  readonly defaultReplacementCostCents?: number | null;
  readonly weightGrams?: number | null;
  readonly wssBuiltinSpeakerId?: string | null;
  readonly specs?: ModelSpecs;
  readonly ports?: VersionedList<ModelPort>;
  readonly requirements?: VersionedList<ModelRequirement>;
  readonly provides?: VersionedList<ModelCapability>;
  readonly providesInternally?: VersionedList<InternalProvision>;
  readonly notes?: string;
}

/** Patch payload for `PATCH /api/models/:id`. */
export interface UpdateModelInput {
  readonly name?: string;
  readonly modelNumber?: string | null;
  readonly manufacturerId?: string | null;
  readonly categoryId?: string;
  readonly trackingMode?: TrackingMode;
  readonly isContainer?: boolean;
  readonly isPublic?: boolean;
  readonly defaultReplacementCostCents?: number | null;
  readonly weightGrams?: number | null;
  readonly imageAttachmentId?: string | null;
  readonly wssBuiltinSpeakerId?: string | null;
  readonly specs?: ModelSpecs;
  readonly ports?: VersionedList<ModelPort>;
  readonly requirements?: VersionedList<ModelRequirement>;
  readonly provides?: VersionedList<ModelCapability>;
  readonly providesInternally?: VersionedList<InternalProvision>;
  readonly enrichmentStatus?: EnrichmentStatus;
  readonly archivedAt?: string | null;
  readonly notes?: string;
}

/** Request payload for `POST /api/units`. */
export interface CreateUnitInput {
  readonly modelId: string;
  readonly assetTag?: string;
  readonly name?: string | null;
  readonly serial?: string | null;
  readonly orderNumber?: string | null;
  readonly parentUnitId?: string | null;
  readonly mountKind?: MountKind | null;
  readonly homeLocationId?: string | null;
  readonly purchaseCostCents?: number | null;
  readonly purchaseDate?: string | null;
  readonly supplierId?: string | null;
  readonly warrantyMonths?: number | null;
  readonly weightGramsOverride?: number | null;
  readonly specOverrides?: UnitSpecOverrides;
  readonly status?: UnitStatus;
  readonly notes?: string;
}

/** Patch payload for `PATCH /api/units/:id`. */
export interface UpdateUnitInput {
  readonly assetTag?: string;
  readonly name?: string | null;
  readonly serial?: string | null;
  readonly orderNumber?: string | null;
  readonly parentUnitId?: string | null;
  readonly mountKind?: MountKind | null;
  readonly homeLocationId?: string | null;
  readonly purchaseCostCents?: number | null;
  readonly purchaseDate?: string | null;
  readonly supplierId?: string | null;
  readonly warrantyMonths?: number | null;
  readonly weightGramsOverride?: number | null;
  readonly specOverrides?: UnitSpecOverrides;
  readonly status?: UnitStatus;
  readonly notes?: string;
}

/** Request payload for `PUT /api/bulk-stock`. */
export interface UpsertBulkStockInput {
  readonly modelId: string;
  readonly locationId?: string | null;
  readonly containerUnitId?: string | null;
  readonly quantity: number;
  readonly notes?: string;
}

/** Request payload for `POST /api/bulk-stock/transfer`. */
export interface TransferBulkStockInput {
  readonly sourceBulkStockId: string;
  readonly targetLocationId?: string | null;
  readonly targetContainerUnitId?: string | null;
  readonly quantity: number;
}

/** Kit item entry inside `CreateKitInput` / `UpdateKitInput`. */
export interface KitItemInput {
  readonly modelId: string;
  readonly pinnedUnitId?: string | null;
  readonly quantity?: number;
  readonly notes?: string;
}

/** Request payload for `POST /api/kits`. */
export interface CreateKitInput {
  readonly name: string;
  readonly slug?: string;
  readonly description?: string;
  readonly items?: readonly KitItemInput[];
}

/** Patch payload for `PATCH /api/kits/:id`. */
export interface UpdateKitInput {
  readonly name?: string;
  readonly description?: string;
  readonly items?: readonly KitItemInput[];
}

/** Patch payload for `PATCH /api/events/:id`. */
export interface UpdateEventInput {
  readonly name?: string;
  readonly eventKind?: EventKind;
  readonly venue?: string;
  readonly address?: string;
  readonly client?: string;
  readonly contactName?: string;
  readonly contactPhone?: string;
  readonly startAt?: string;
  readonly endAt?: string;
  readonly loadOutAt?: string | null;
  readonly returnAt?: string | null;
  readonly notes?: string;
  readonly crewNotes?: string;
}

/** Request payload for `PUT /api/events/:id/acts/:actId/stage-plot`. */
export interface SaveStagePlotInput {
  readonly widthFt?: number;
  readonly depthFt?: number;
  readonly fohDepthFt?: number;
  readonly leftWingFt?: number;
  readonly rightWingFt?: number;
  readonly backstageDepthFt?: number;
  readonly displayUnit?: StagePlotDisplayUnit;
  readonly gridSizeFt?: number;
  readonly underlayAttachmentId?: string | null;
  readonly underlayConfig?: StageUnderlayConfig | null;
  readonly nodes?: readonly StagePlotNode[];
  readonly powerDrops?: readonly StagePowerDrop[];
  readonly cableRuns?: readonly StageCableRun[];
  readonly suppressedBaseIds?: readonly string[];
  readonly notes?: string;
}

/** Request payload for `POST /api/model-creation-proposals/:id/approve`. */
export interface ApproveModelCreationInput {
  readonly name?: string;
  readonly modelNumber?: string | null;
  readonly categoryId?: string;
  readonly manufacturerId?: string | null;
  readonly trackingMode?: TrackingMode;
  readonly isContainer?: boolean;
  readonly approveLinked?: boolean;
  readonly approvedAttachmentIds?: readonly string[];
}

/** Request payload for `POST /api/unit-creation-proposals/:id/approve`. */
export interface ApproveUnitCreationInput {
  readonly quantity?: number;
  readonly assetTag?: string | null;
  readonly homeLocationId?: string | null;
  readonly parentUnitId?: string | null;
  readonly mountKind?: MountKind | null;
  readonly status?: UnitStatus;
  readonly approvedAttachmentIds?: readonly string[];
}

/** Request payload for `POST /api/bulk-stock-proposals/:id/approve`. */
export interface ApproveBulkStockProposalInput {
  readonly mode?: 'add' | 'set';
  readonly quantity?: number;
  readonly locationId?: string | null;
  readonly containerUnitId?: string | null;
}

/** Request payload for `POST /api/events/:id/acts`. */
export interface CreateEventActInput {
  readonly name: string;
  readonly actKind?: EventActKind;
  readonly sortOrder?: number;
  readonly setStartAt?: string | null;
  readonly setEndAt?: string | null;
  readonly notes?: string;
}

/** Patch payload for `PATCH /api/events/:id/acts/:actId`. */
export interface UpdateEventActInput {
  readonly name?: string;
  readonly sortOrder?: number;
  readonly setStartAt?: string | null;
  readonly setEndAt?: string | null;
  readonly notes?: string;
}

/** Request payload for `POST /api/events/:id/acts/:actId/clone`. */
export interface CloneEventActInput {
  readonly name?: string;
  readonly setStartAt?: string | null;
  readonly setEndAt?: string | null;
  readonly notes?: string;
}

/** Request payload for `POST /api/events/:id/patch-devices`. */
export interface CreatePatchDeviceInput {
  readonly role: EventPatchDeviceRole;
  readonly label: string;
  readonly modelId: string;
  readonly assignedUnitId?: string | null;
  readonly upstreamDeviceId?: string | null;
  readonly upstreamStartChannel?: number | null;
  readonly upstreamReturnStartChannel?: number | null;
  readonly trunkLengthFt?: number | null;
  readonly sortOrder?: number;
  readonly notes?: string;
}

/** Patch payload for `PATCH /api/events/:id/patch-devices/:deviceId`. */
export interface UpdatePatchDeviceInput {
  readonly role?: EventPatchDeviceRole;
  readonly label?: string;
  readonly modelId?: string;
  readonly assignedUnitId?: string | null;
  readonly upstreamDeviceId?: string | null;
  readonly upstreamStartChannel?: number | null;
  readonly upstreamReturnStartChannel?: number | null;
  readonly trunkLengthFt?: number | null;
  readonly sortOrder?: number;
  readonly notes?: string;
}

/** Request payload for `POST /api/events/:id/acts/:actId/inputs`. */
export interface CreateInputPatchInput {
  readonly channelNumber?: number;
  readonly sourceName?: string;
  readonly gearModelId?: string | null;
  readonly gearOwner?: PatchGearOwner;
  readonly phantom48v?: boolean;
  readonly standType?: PatchStandType;
  readonly standNote?: string;
  readonly sharedStandWithPatchId?: string | null;
  readonly standOwner?: PatchGearOwner;
  readonly entryDeviceId?: string | null;
  readonly entryChannel?: number | null;
  readonly routingHops?: VersionedList<PatchRoutingHop>;
  readonly mixerDeviceId?: string | null;
  readonly mixerChannel?: number | null;
  readonly signalType?: string;
  readonly cableModelId?: string | null;
  readonly cableLengthFt?: number | null;
  readonly changeoverMode?: PatchChangeoverMode;
  readonly basePatchId?: string | null;
  readonly overrideAction?: PatchOverrideAction | null;
  readonly notes?: string;
  readonly sortOrder?: number;
  readonly stereoPair?: boolean;
  readonly shareStandForStereo?: boolean;
  readonly count?: number;
}

/** Patch payload for `PATCH /api/events/:id/acts/:actId/inputs/:patchId`. */
export type UpdateInputPatchInput = Omit<
  CreateInputPatchInput,
  'stereoPair' | 'shareStandForStereo' | 'count'
>;

/** Request payload for `POST /api/events/:id/acts/:actId/outputs`. */
export interface CreateOutputPatchInput {
  readonly outputNumber?: number;
  readonly busName?: string;
  readonly mixerDeviceId?: string | null;
  readonly mixerOutputLabel?: string;
  readonly routingHops?: VersionedList<PatchRoutingHop>;
  readonly returnDeviceId?: string | null;
  readonly returnChannel?: number | null;
  readonly destinationLabel?: string;
  readonly destinationModelId?: string | null;
  readonly destinationOwner?: PatchGearOwner;
  readonly signalType?: string;
  readonly cableModelId?: string | null;
  readonly cableLengthFt?: number | null;
  readonly changeoverMode?: PatchChangeoverMode;
  readonly basePatchId?: string | null;
  readonly overrideAction?: PatchOverrideAction | null;
  readonly notes?: string;
  readonly sortOrder?: number;
  readonly stereoPair?: boolean;
}

/** Patch payload for `PATCH /api/events/:id/acts/:actId/outputs/:patchId`. */
export type UpdateOutputPatchInput = Omit<CreateOutputPatchInput, 'stereoPair'>;

/** Request payload for `POST /api/events/:id/documents`. */
export interface CreateEmbeddedDocumentInput {
  readonly appKind: EmbedAppKind;
  readonly label: string;
  readonly sortOrder?: number;
  readonly documentJson?: string;
  readonly summary?: EventDemandSummary;
  readonly derivedExports?: EmbeddedDerivedExports | null;
}

/** Request payload for `PUT /api/events/:id/documents/:docId`. */
export interface SaveEmbeddedDocumentInput {
  readonly baseRevision: number | null;
  readonly documentJson: string;
  readonly removedAssetIds?: readonly string[];
  readonly label?: string;
  readonly sortOrder?: number;
  readonly summary: EventDemandSummary;
  readonly derivedExports?: EmbeddedDerivedExports | null;
}

/** Request payload for `PATCH /api/events/:id/documents/:docId/summary`. */
export interface UpdateEmbeddedSummaryInput {
  readonly baseRevision: number;
  readonly summary: EventDemandSummary;
  readonly derivedExports?: EmbeddedDerivedExports | null;
}

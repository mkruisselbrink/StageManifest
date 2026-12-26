// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared `stagebus/embed/contracts` re-exports and StageManifest domain DTOs
 * for event-scoped embedded documents (`stageplot`, `speakersim`), embed context,
 * and readiness aggregation.
 */

import type { CableRunMatchStatus } from 'stagebus/interconnect';
import type {
  DerivedPatchSheetExport,
  EmbedAppKind,
  EmbeddedDerivedExports,
  EmbeddedPlotSvgExport,
  EmbeddedPreflightHighlight,
  EventDemandSummary,
  HostAssetDescriptor,
  HostCatalogContext,
  HostEventContext,
  CompanionDocumentDescriptor,
  UnlinkedGearAdvisory,
} from 'stagebus/embed/contracts';

export {
  EMBED_DOMAIN_GROUPS,
  EMBED_PROTOCOL_VERSION,
  MAX_DERIVED_EXPORTS_BYTES,
  MAX_PLOT_SVG_BYTES,
  READINESS_CAPABILITY_DEFINITIONS,
  READINESS_CAPABILITY_KINDS,
  SUPPORTED_EMBED_PROTOCOL_VERSIONS,
  getReadinessCapabilityLabel,
  isEmbedAppKind,
  isHostCatalogModel,
  isKnownReadinessCapabilityKind,
  isStaticReadinessCapabilityKind,
  isWirelessChannelCapabilityKind,
  validateEmbeddedDerivedExports,
  validateEventDemandSummary,
  validateHostCatalogContext,
  type CapabilityDemandEntry,
  type CompanionDocumentDescriptor,
  type DerivedPatchActExport,
  type DerivedPatchInputRow,
  type DerivedPatchNodeRow,
  type DerivedPatchOutputRow,
  type DerivedPatchSheetExport,
  type DerivedPowerCircuitRow,
  type EmbedAppKind,
  type EmbedApplyModelSpecsParams,
  type EmbedApplyModelSpecsResult,
  type EmbedDocumentActionMessage,
  type EmbedDocumentActionType,
  type EmbedDocumentsUpdatedMessage,
  type EmbedDomainGroup,
  type EmbedMode,
  type EmbedModelContext,
  type EmbedReadinessStatus,
  type EmbedTheme,
  type EmbeddedCableRunDemand,
  type EmbeddedDerivedExports,
  type EmbeddedPlotSvgExport,
  type EmbeddedPreflightHighlight,
  type EventDemandSummary,
  type HostAssetDescriptor,
  type HostCatalogContext,
  type HostCatalogModel,
  type HostDocumentDescriptor,
  type HostEventContext,
  type HostPackedCatalogItem,
  type LinkedModelDemand,
  type ReadinessCapabilityDefinition,
  type ReadinessCapabilityKind,
  type StaticReadinessCapabilityKind,
  type StoredSummaryMeta,
  type UnlinkedGearAdvisory,
  type WirelessChannelCapabilityKind,
} from 'stagebus/embed/contracts';

/** Full persisted embedded document record (`event_embedded_documents`). */
export interface EmbeddedDocumentRecord {
  readonly id: string;
  readonly eventId: string;
  readonly appKind: EmbedAppKind;
  readonly label: string;
  readonly sortOrder: number;
  readonly revision: number;
  readonly documentJson: string;
  readonly documentSha256: string;
  readonly summary: EventDemandSummary;
  readonly summarySha256: string;
  readonly derivedExports: EmbeddedDerivedExports | null;
  readonly updatedAt: string;
  readonly updatedByUserId: string | null;
}

/** Embedded document summary DTO omitting `documentJson` for lightweight listing. */
export interface EmbeddedDocumentSummaryResponse {
  readonly id: string;
  readonly eventId: string;
  readonly appKind: EmbedAppKind;
  readonly label: string;
  readonly sortOrder: number;
  readonly revision: number;
  readonly documentSha256: string;
  readonly summary: EventDemandSummary;
  readonly summarySha256: string;
  readonly derivedExports: EmbeddedDerivedExports | null;
  readonly updatedAt: string;
  readonly updatedByUserId: string | null;
}

/** Reconciled linked-model quantity demand across embedded stage documents. */
export interface EmbeddedModelDemandStatus {
  readonly modelId: string;
  readonly modelName: string;
  readonly requiredQuantity: number;
  readonly packedQuantity: number;
  readonly shortfall: number;
  readonly domainGroup?: string;
  readonly appKinds: readonly EmbedAppKind[];
}

/** Physical cable run verification status produced from embedded `cableRunDemands`. */
export interface EmbeddedCableRunStatus {
  readonly docId: string;
  readonly docLabel: string;
  readonly appKind: EmbedAppKind;
  readonly runId: string;
  readonly label: string;
  readonly signalType: string;
  readonly requiredLengthFt: number;
  readonly sourceConnectorType: string;
  readonly destinationConnectorType: string;
  readonly readinessKind?: string;
  readonly status: CableRunMatchStatus;
  readonly matchedModelId: string | null;
  readonly matchedModelName: string | null;
  readonly allocatedLengthFt: number | null;
  readonly longestAvailableFt: number | null;
  readonly connectorWarning: boolean;
}

/** Advisory surfaced from embedded unlinked gear or unrecognized capability kinds. */
export interface EmbeddedReadinessAdvisory {
  readonly docId: string;
  readonly docLabel: string;
  readonly appKind: EmbedAppKind;
  readonly kind: 'unlinked_gear' | 'unknown_capability';
  readonly code: string;
  readonly label: string;
  readonly entityKind?: UnlinkedGearAdvisory['entityKind'];
  readonly actName?: string;
  readonly reason?: string;
  readonly quantity?: number;
}

/** Aggregated preflight counts & highlights across embedded documents. */
export interface EmbeddedPreflightSummary {
  readonly documentCount: number;
  readonly errorCount: number;
  readonly warningCount: number;
  readonly infoCount: number;
  readonly highlights: readonly (EmbeddedPreflightHighlight & {
    readonly docId: string;
    readonly docLabel: string;
    readonly appKind: EmbedAppKind;
  })[];
}

/** Event demand summary input with optional StageManifest document attribution. */
export type EmbeddedSummaryInput = EventDemandSummary & {
  readonly docId?: string;
  readonly docLabel?: string;
};

/** Readiness input bundle representing an event's embedded document summaries. */
export interface EmbeddedReadinessContext {
  readonly documents: readonly EmbeddedSummaryInput[];
}

/** Host context payload returned by `GET /api/events/:id/embed-context`. */
export interface EventEmbedContextResponse {
  readonly stageplotAppUrl: string;
  readonly speakersimAppUrl: string;
  readonly eventContext: HostEventContext;
  readonly catalogContext: HostCatalogContext;
  readonly eventAssets: readonly HostAssetDescriptor[];
  readonly companionDocuments: readonly CompanionDocumentDescriptor[];
}

/** Per-stage summary + derived patch sheet returned by `GET /api/events/:id/stage-plot`. */
export interface EventStagePlotDocumentDto {
  readonly id: string;
  readonly label: string;
  readonly sortOrder: number;
  readonly revision: number;
  readonly updatedAt: string;
  readonly summary: EventDemandSummary;
  readonly patchSheet: DerivedPatchSheetExport | null;
  readonly plotSvgs?: readonly EmbeddedPlotSvgExport[];
}

/** Canonical response returned by `GET /api/events/:id/stage-plot`. */
export interface EventStagePlotApiResponse {
  readonly eventId: string;
  readonly documents: readonly EventStagePlotDocumentDto[];
}

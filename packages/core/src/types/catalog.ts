// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Core catalog entities: manufacturers, suppliers, locations, categories, models,
 * serialized units, bulk/consumable stock pools, kits, issues, attachments, and activity logs.
 */

import type {
  InternalProvision,
  ModelCapability,
  ModelPort,
  ModelRequirement,
} from './requirements.js';
import type {
  ModelSpecs,
  SpecSchemaKey,
  UnitSpecOverrides,
  VersionedList,
} from '../specs/types.js';

/** Inventory tracking mode for an `ItemModel`. */
export type TrackingMode = 'serialized' | 'bulk' | 'consumable';

/** Relationship kind between a serialized unit and its permanent `parentUnitId`. */
export type MountKind = 'mounted' | 'stored' | 'attached';

/** Operational status of a serialized unit. */
export type UnitStatus = 'available' | 'needs_repair' | 'missing' | 'retired';

/** Severity level of a hardware issue on a unit. */
export type IssueSeverity = 'info' | 'warning' | 'blocking';

/** Lifecycle status of a unit issue. */
export type IssueStatus = 'open' | 'resolved';

/** Review status of an `ItemModel`'s specs/manuals (pending proposals derived separately). */
export type EnrichmentStatus = 'unreviewed' | 'verified';

/** Supported attachment owner entity types. */
export type AttachmentEntityType = 'model' | 'unit' | 'event' | 'import';

/** Supported attachment kinds. */
export type AttachmentKind =
  | 'photo'
  | 'frequency_response_chart'
  | 'polar_pattern_chart'
  | 'gll_data'
  | 'manual_pdf'
  | 'datasheet_pdf'
  | 'wss_speaker'
  | 'wss_project'
  | 'stage_underlay'
  | 'receipt'
  | 'import_dump'
  | 'other';

/** Raster image attachment kinds (PNG, JPEG, WebP, GIF). */
export const RASTER_IMAGE_ATTACHMENT_KINDS = [
  'photo',
  'frequency_response_chart',
  'polar_pattern_chart',
] as const;

/** Acoustic reference chart attachment kinds rendered inline in Files & Acoustics. */
export const ACOUSTIC_CHART_ATTACHMENT_KINDS = [
  'frequency_response_chart',
  'polar_pattern_chart',
] as const;

/** Returns true when `kind` represents a raster image attachment. */
export function isRasterImageAttachmentKind(kind: AttachmentKind | string): boolean {
  return kind === 'photo' || kind === 'frequency_response_chart' || kind === 'polar_pattern_chart';
}

/** Formats an `AttachmentKind` into a human-readable badge/select label. */
export function formatAttachmentKind(kind: AttachmentKind | string): string {
  switch (kind) {
    case 'photo':
      return 'Photo';
    case 'frequency_response_chart':
      return 'Frequency Response';
    case 'polar_pattern_chart':
      return 'Polar Pattern';
    case 'gll_data':
      return 'GLL Data (.gll)';
    case 'manual_pdf':
      return 'Manual (PDF)';
    case 'datasheet_pdf':
      return 'Datasheet (PDF)';
    case 'receipt':
      return 'Receipt';
    case 'wss_speaker':
      return 'WebSpeakerSim';
    case 'other':
      return 'Other';
    default:
      return kind.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

/** Entity types tracked in `activity_logs`. */
export type ActivityEntityType = 'model' | 'unit' | 'event' | 'kit' | 'bulk_stock' | 'import';

/** Equipment manufacturer record. */
export interface Manufacturer {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly url: string | null;
  readonly notes: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Equipment vendor/supplier record. */
export interface Supplier {
  readonly id: string;
  readonly name: string;
  readonly url: string | null;
  readonly contactInfo: string;
  readonly notes: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Physical storage location (supports hierarchical `parentLocationId`). */
export interface Location {
  readonly id: string;
  readonly name: string;
  readonly parentLocationId: string | null;
  readonly notes: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Catalog category linking to an optional AV spec schema key and default I/O ports. */
export interface Category {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly specSchemaKey: SpecSchemaKey | null;
  readonly defaultTrackingMode: TrackingMode;
  readonly defaultPorts: VersionedList<ModelPort>;
  readonly sortOrder: number;
}

/** Unified catalog model covering serialized gear, reusable bulk stock, and consumables. */
export interface ItemModel {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly modelNumber: string | null;
  readonly manufacturerId: string | null;
  readonly categoryId: string;
  readonly trackingMode: TrackingMode;
  readonly isContainer: boolean;
  readonly isPublic: boolean;
  readonly defaultReplacementCostCents: number | null;
  readonly weightGrams: number | null;
  readonly imageAttachmentId: string | null;
  readonly wssBuiltinSpeakerId: string | null;
  readonly specs: ModelSpecs;
  readonly ports: VersionedList<ModelPort>;
  readonly requirements: VersionedList<ModelRequirement>;
  readonly provides: VersionedList<ModelCapability>;
  readonly providesInternally: VersionedList<InternalProvision>;
  readonly enrichmentStatus: EnrichmentStatus;
  readonly archivedAt: string | null;
  readonly notes: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Individual serialized equipment unit (`trackingMode = 'serialized'`). */
export interface AssetUnit {
  readonly id: string;
  readonly modelId: string;
  readonly assetTag: string;
  readonly name: string | null;
  readonly serial: string | null;
  readonly orderNumber: string | null;
  readonly parentUnitId: string | null;
  readonly mountKind: MountKind | null;
  readonly homeLocationId: string | null;
  readonly purchaseCostCents: number | null;
  readonly purchaseDate: string | null;
  readonly supplierId: string | null;
  readonly warrantyMonths: number | null;
  readonly weightGramsOverride: number | null;
  readonly specOverrides: UnitSpecOverrides;
  readonly status: UnitStatus;
  readonly notes: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Non-serialized stock pool stored at a location, inside a container, or unassigned. */
export interface BulkStock {
  readonly id: string;
  readonly modelId: string;
  readonly locationId: string | null;
  readonly containerUnitId: string | null;
  readonly quantity: number;
  readonly notes: string;
  readonly updatedAt: string;
}

/** Hardware defect, maintenance note, or pre-pack warning attached to a unit. */
export interface UnitIssue {
  readonly id: string;
  readonly unitId: string;
  readonly title: string;
  readonly description: string;
  readonly severity: IssueSeverity;
  readonly status: IssueStatus;
  readonly reportedEventId: string | null;
  readonly createdAt: string;
  readonly resolvedAt: string | null;
  readonly resolutionNotes: string;
}

/** Reusable logical pull-list template (first-class sibling of physical containers). */
export interface Kit {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly description: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Single model or pinned unit entry inside a `Kit`. */
export interface KitItem {
  readonly id: string;
  readonly kitId: string;
  readonly modelId: string;
  readonly pinnedUnitId: string | null;
  readonly quantity: number;
  readonly notes: string;
}

/** Content-addressed file attachment metadata. */
export interface Attachment {
  readonly id: string;
  readonly entityType: AttachmentEntityType;
  readonly entityId: string;
  readonly kind: AttachmentKind;
  readonly filename: string;
  readonly mimeType: string;
  readonly byteSize: number;
  readonly sha256: string;
  readonly storagePath: string;
  readonly sourceUrl: string | null;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
}

/** Audit/history log entry with admin-only `sensitiveDetails` separated at write time. */
export interface ActivityLog {
  readonly id: string;
  readonly entityType: ActivityEntityType;
  readonly entityId: string;
  readonly action: string;
  readonly actorUserId: string | null;
  readonly actorTokenId: string | null;
  readonly summary: string;
  readonly details: Readonly<Record<string, unknown>>;
  readonly sensitiveDetails: Readonly<Record<string, unknown>> | null;
  readonly createdAt: string;
}

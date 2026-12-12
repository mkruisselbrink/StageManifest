// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Typed SQLite row-to-domain mappers for catalog entities with role-aware cost redaction.
 */

import type {
  AssetUnit,
  Attachment,
  AttachmentEntityType,
  AttachmentKind,
  BulkStock,
  Category,
  EnrichmentStatus,
  InternalProvision,
  IssueSeverity,
  IssueStatus,
  ItemModel,
  Kit,
  KitItem,
  Location,
  Manufacturer,
  ModelCapability,
  ModelPort,
  ModelRequirement,
  ModelSpecs,
  MountKind,
  SpecSchemaKey,
  Supplier,
  TrackingMode,
  UnitIssue,
  UnitSpecOverrides,
  UnitStatus,
  VersionedList,
} from '@stagemanifest/core';

/** Parses a JSON string column safely with a fallback. */
export function parseJsonCol<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Raw SQLite row for `categories`. */
export interface CategoryRow {
  id: string;
  slug: string;
  name: string;
  spec_schema_key: SpecSchemaKey | null;
  default_tracking_mode: TrackingMode;
  sort_order: number;
}

/** Maps a `categories` row to a `Category`. */
export function mapCategoryRow(r: CategoryRow): Category {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    specSchemaKey: r.spec_schema_key,
    defaultTrackingMode: r.default_tracking_mode,
    sortOrder: r.sort_order,
  };
}

/** Raw SQLite row for `manufacturers`. */
export interface ManufacturerRow {
  id: string;
  slug: string;
  name: string;
  url: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
}

/** Maps a `manufacturers` row to a `Manufacturer`. */
export function mapManufacturerRow(r: ManufacturerRow): Manufacturer {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    url: r.url,
    notes: r.notes,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** Raw SQLite row for `suppliers`. */
export interface SupplierRow {
  id: string;
  name: string;
  url: string | null;
  contact_info: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

/** Maps a `suppliers` row to a `Supplier`. */
export function mapSupplierRow(r: SupplierRow): Supplier {
  return {
    id: r.id,
    name: r.name,
    url: r.url,
    contactInfo: r.contact_info,
    notes: r.notes,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** Raw SQLite row for `locations`. */
export interface LocationRow {
  id: string;
  name: string;
  parent_location_id: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
}

/** Maps a `locations` row to a `Location`. */
export function mapLocationRow(r: LocationRow): Location {
  return {
    id: r.id,
    name: r.name,
    parentLocationId: r.parent_location_id,
    notes: r.notes,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** Raw SQLite row for `item_models`. */
export interface ItemModelRow {
  id: string;
  slug: string;
  name: string;
  model_number: string | null;
  manufacturer_id: string | null;
  category_id: string;
  tracking_mode: TrackingMode;
  is_container: number;
  is_public: number;
  default_replacement_cost_cents: number | null;
  weight_grams: number | null;
  image_attachment_id: string | null;
  wss_builtin_speaker_id: string | null;
  specs_json: string;
  ports_json: string;
  requirements_json: string;
  provides_json: string;
  provides_internally_json: string;
  enrichment_status: EnrichmentStatus;
  archived_at: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
}

/** Maps an `item_models` row to an `ItemModel`, redacting costs when `includeCosts` is `false`. */
export function mapItemModelRow(r: ItemModelRow, includeCosts: boolean): ItemModel {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    modelNumber: r.model_number,
    manufacturerId: r.manufacturer_id,
    categoryId: r.category_id,
    trackingMode: r.tracking_mode,
    isContainer: r.is_container === 1,
    isPublic: r.is_public === 1,
    defaultReplacementCostCents: includeCosts ? r.default_replacement_cost_cents : null,
    weightGrams: r.weight_grams,
    imageAttachmentId: r.image_attachment_id,
    wssBuiltinSpeakerId: r.wss_builtin_speaker_id,
    specs: parseJsonCol<ModelSpecs>(r.specs_json, { schemaVersion: 1, custom: {} }),
    ports: parseJsonCol<VersionedList<ModelPort>>(r.ports_json, { schemaVersion: 1, items: [] }),
    requirements: parseJsonCol<VersionedList<ModelRequirement>>(r.requirements_json, {
      schemaVersion: 1,
      items: [],
    }),
    provides: parseJsonCol<VersionedList<ModelCapability>>(r.provides_json, {
      schemaVersion: 1,
      items: [],
    }),
    providesInternally: parseJsonCol<VersionedList<InternalProvision>>(r.provides_internally_json, {
      schemaVersion: 1,
      items: [],
    }),
    enrichmentStatus: r.enrichment_status,
    archivedAt: r.archived_at,
    notes: r.notes,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** Raw SQLite row for `asset_units`. */
export interface AssetUnitRow {
  id: string;
  model_id: string;
  asset_tag: string;
  name: string | null;
  serial: string | null;
  order_number: string | null;
  parent_unit_id: string | null;
  mount_kind: MountKind | null;
  home_location_id: string | null;
  purchase_cost_cents: number | null;
  purchase_date: string | null;
  supplier_id: string | null;
  warranty_months: number | null;
  weight_grams_override: number | null;
  spec_overrides_json: string;
  status: UnitStatus;
  notes: string;
  created_at: string;
  updated_at: string;
}

/** Maps an `asset_units` row to an `AssetUnit`, redacting costs when `includeCosts` is `false`. */
export function mapAssetUnitRow(r: AssetUnitRow, includeCosts: boolean): AssetUnit {
  return {
    id: r.id,
    modelId: r.model_id,
    assetTag: r.asset_tag,
    name: r.name,
    serial: r.serial,
    orderNumber: includeCosts ? r.order_number : null,
    parentUnitId: r.parent_unit_id,
    mountKind: r.mount_kind,
    homeLocationId: r.home_location_id,
    purchaseCostCents: includeCosts ? r.purchase_cost_cents : null,
    purchaseDate: includeCosts ? r.purchase_date : null,
    supplierId: r.supplier_id,
    warrantyMonths: r.warranty_months,
    weightGramsOverride: r.weight_grams_override,
    specOverrides: parseJsonCol<UnitSpecOverrides>(r.spec_overrides_json, {
      schemaVersion: 1,
      custom: {},
    }),
    status: r.status,
    notes: r.notes,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** Raw SQLite row for `bulk_stock`. */
export interface BulkStockRow {
  id: string;
  model_id: string;
  location_id: string | null;
  container_unit_id: string | null;
  quantity: number;
  notes: string;
  updated_at: string;
}

/** Maps a `bulk_stock` row to a `BulkStock`. */
export function mapBulkStockRow(r: BulkStockRow): BulkStock {
  return {
    id: r.id,
    modelId: r.model_id,
    locationId: r.location_id,
    containerUnitId: r.container_unit_id,
    quantity: r.quantity,
    notes: r.notes,
    updatedAt: r.updated_at,
  };
}

/** Raw SQLite row for `unit_issues`. */
export interface UnitIssueRow {
  id: string;
  unit_id: string;
  title: string;
  description: string;
  severity: IssueSeverity;
  status: IssueStatus;
  reported_event_id: string | null;
  created_at: string;
  resolved_at: string | null;
  resolution_notes: string;
}

/** Maps a `unit_issues` row to a `UnitIssue`. */
export function mapUnitIssueRow(r: UnitIssueRow): UnitIssue {
  return {
    id: r.id,
    unitId: r.unit_id,
    title: r.title,
    description: r.description,
    severity: r.severity,
    status: r.status,
    reportedEventId: r.reported_event_id,
    createdAt: r.created_at,
    resolvedAt: r.resolved_at,
    resolutionNotes: r.resolution_notes,
  };
}

/** Raw SQLite row for `attachments`. */
export interface AttachmentRow {
  id: string;
  entity_type: AttachmentEntityType;
  entity_id: string;
  kind: AttachmentKind;
  filename: string;
  mime_type: string;
  byte_size: number;
  sha256: string;
  storage_path: string;
  source_url: string | null;
  metadata_json: string;
  created_at: string;
}

/** Maps an `attachments` row to an `Attachment`. */
export function mapAttachmentRow(r: AttachmentRow): Attachment {
  return {
    id: r.id,
    entityType: r.entity_type,
    entityId: r.entity_id,
    kind: r.kind,
    filename: r.filename,
    mimeType: r.mime_type,
    byteSize: r.byte_size,
    sha256: r.sha256,
    storagePath: r.storage_path,
    sourceUrl: r.source_url,
    metadata: parseJsonCol<Record<string, unknown>>(r.metadata_json, {}),
    createdAt: r.created_at,
  };
}

/** Raw SQLite row for `kits`. */
export interface KitRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  created_at: string;
  updated_at: string;
}

/** Raw SQLite row for `kit_items`. */
export interface KitItemRow {
  id: string;
  kit_id: string;
  model_id: string;
  pinned_unit_id: string | null;
  quantity: number;
  notes: string;
}

/** Maps a `kits` row to a `Kit`. */
export function mapKitRow(r: KitRow): Kit {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    description: r.description,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** Maps a `kit_items` row to a `KitItem`. */
export function mapKitItemRow(r: KitItemRow): KitItem {
  return {
    id: r.id,
    kitId: r.kit_id,
    modelId: r.model_id,
    pinnedUnitId: r.pinned_unit_id,
    quantity: r.quantity,
    notes: r.notes,
  };
}

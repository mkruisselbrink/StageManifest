// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Typed SQLite row-to-domain mappers for events, enrichment proposals, activity
 * logs, and the shared catalog graph loader.
 */

import type {
  ActivityEntityType,
  ActivityLog,
  AssetUnit,
  BulkStock,
  Category,
  ContainerOverrideAction,
  EnrichmentProposal,
  EventContainerOverride,
  EventItem,
  EventItemSource,
  EventKind,
  EventRequirementOverride,
  EventStatus,
  EventUnitAssignment,
  InternalProvision,
  ItemModel,
  ModelCapability,
  ModelPort,
  ModelRequirement,
  ModelSpecs,
  ProposalStatus,
  StageEvent,
  UnitBindingMode,
  UnitIssue,
  VersionedList,
} from '@stagemanifest/core';
import type { DatabaseAdapter } from '../db/adapter.js';
import {
  mapAssetUnitRow,
  mapBulkStockRow,
  mapCategoryRow,
  mapItemModelRow,
  mapUnitIssueRow,
  parseJsonCol,
  type AssetUnitRow,
  type BulkStockRow,
  type CategoryRow,
  type ItemModelRow,
  type UnitIssueRow,
} from './mappers-catalog.js';

/** Raw SQLite row for `events`. */
export interface EventRow {
  id: string;
  name: string;
  event_kind: EventKind;
  venue: string;
  address: string;
  client: string;
  contact_name: string;
  contact_phone: string;
  start_at: string;
  end_at: string;
  load_out_at: string | null;
  return_at: string | null;
  status: EventStatus;
  packing_snapshot_at: string | null;
  notes: string;
  crew_notes: string;
  created_at: string;
  updated_at: string;
}

/** Maps an `events` row to a `StageEvent`. */
export function mapEventRow(r: EventRow): StageEvent {
  return {
    id: r.id,
    name: r.name,
    eventKind: r.event_kind,
    venue: r.venue,
    address: r.address,
    client: r.client,
    contactName: r.contact_name,
    contactPhone: r.contact_phone,
    startAt: r.start_at,
    endAt: r.end_at,
    loadOutAt: r.load_out_at,
    returnAt: r.return_at,
    status: r.status,
    packingSnapshotAt: r.packing_snapshot_at,
    notes: r.notes,
    crewNotes: r.crew_notes,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** Raw SQLite row for `event_items`. */
export interface EventItemRow {
  id: string;
  event_id: string;
  model_id: string;
  quantity: number;
  packed_quantity: number;
  returned_quantity: number;
  pack_container_unit_id: string | null;
  source: EventItemSource;
  parent_event_item_id: string | null;
  source_bulk_stock_id: string | null;
  notes: string;
  created_at: string;
}

/** Maps an `event_items` row to an `EventItem`. */
export function mapEventItemRow(r: EventItemRow): EventItem {
  return {
    id: r.id,
    eventId: r.event_id,
    modelId: r.model_id,
    quantity: r.quantity,
    packedQuantity: r.packed_quantity,
    returnedQuantity: r.returned_quantity,
    packContainerUnitId: r.pack_container_unit_id,
    source: r.source,
    parentEventItemId: r.parent_event_item_id,
    sourceBulkStockId: r.source_bulk_stock_id,
    notes: r.notes,
    createdAt: r.created_at,
  };
}

/** Raw SQLite row for `event_unit_assignments`. */
export interface EventUnitAssignmentRow {
  id: string;
  event_id: string;
  event_item_id: string;
  unit_id: string;
  binding_mode: UnitBindingMode;
  pack_container_unit_id: string | null;
  override_blocking_issue: number;
  packed_at: string | null;
  returned_at: string | null;
}

/** Maps an `event_unit_assignments` row to an `EventUnitAssignment`. */
export function mapEventUnitAssignmentRow(r: EventUnitAssignmentRow): EventUnitAssignment {
  return {
    id: r.id,
    eventId: r.event_id,
    eventItemId: r.event_item_id,
    unitId: r.unit_id,
    bindingMode: r.binding_mode,
    packContainerUnitId: r.pack_container_unit_id,
    overrideBlockingIssue: r.override_blocking_issue === 1,
    packedAt: r.packed_at,
    returnedAt: r.returned_at,
  };
}

/** Raw SQLite row for `event_container_overrides`. */
export interface EventContainerOverrideRow {
  id: string;
  event_id: string;
  target_unit_id: string | null;
  target_bulk_stock_id: string | null;
  action: ContainerOverrideAction;
  replacement_unit_id: string | null;
  reason: string;
  created_at: string;
}

/** Maps an `event_container_overrides` row to an `EventContainerOverride`. */
export function mapEventContainerOverrideRow(r: EventContainerOverrideRow): EventContainerOverride {
  return {
    id: r.id,
    eventId: r.event_id,
    targetUnitId: r.target_unit_id,
    targetBulkStockId: r.target_bulk_stock_id,
    action: r.action,
    replacementUnitId: r.replacement_unit_id,
    reason: r.reason,
    createdAt: r.created_at,
  };
}

/** Raw SQLite row for `event_requirement_overrides`. */
export interface EventRequirementOverrideRow {
  id: string;
  event_id: string;
  requirement_kind: string;
  waived_quantity: number;
  reason: string;
}

/** Maps an `event_requirement_overrides` row to an `EventRequirementOverride`. */
export function mapEventRequirementOverrideRow(
  r: EventRequirementOverrideRow,
): EventRequirementOverride {
  return {
    id: r.id,
    eventId: r.event_id,
    requirementKind: r.requirement_kind,
    waivedQuantity: r.waived_quantity,
    reason: r.reason,
  };
}

/** Raw SQLite row for `enrichment_proposals`. */
export interface EnrichmentProposalRow {
  id: string;
  model_id: string;
  base_updated_at: string;
  proposed_specs_json: string | null;
  proposed_ports_json: string | null;
  proposed_requirements_json: string | null;
  proposed_provides_json: string | null;
  proposed_provides_internally_json: string | null;
  proposed_weight_grams: number | null;
  proposed_notes: string | null;
  source_summary: string;
  created_by_token_id: string | null;
  status: ProposalStatus;
  created_at: string;
  reviewed_at: string | null;
}

function parseVersionedListCol<T>(raw: string | null): VersionedList<T> | null {
  if (!raw) return null;
  const parsed = parseJsonCol<unknown>(raw, null);
  if (Array.isArray(parsed)) return { schemaVersion: 1, items: parsed as T[] };
  if (
    parsed &&
    typeof parsed === 'object' &&
    Array.isArray((parsed as { items?: unknown }).items)
  ) {
    return { schemaVersion: 1, items: (parsed as { items: T[] }).items };
  }
  return { schemaVersion: 1, items: [] };
}

/** Maps an `enrichment_proposals` row to an `EnrichmentProposal`. */
export function mapEnrichmentProposalRow(r: EnrichmentProposalRow): EnrichmentProposal {
  const rawSpecs = r.proposed_specs_json
    ? parseJsonCol<ModelSpecs>(r.proposed_specs_json, { schemaVersion: 1, custom: {} })
    : null;
  const proposedSpecs: ModelSpecs | null = rawSpecs
    ? {
        ...rawSpecs,
        schemaVersion: 1,
        custom:
          rawSpecs.custom && typeof rawSpecs.custom === 'object' && !Array.isArray(rawSpecs.custom)
            ? rawSpecs.custom
            : {},
      }
    : null;
  return {
    id: r.id,
    modelId: r.model_id,
    baseUpdatedAt: r.base_updated_at,
    proposedSpecs,
    proposedPorts: parseVersionedListCol<ModelPort>(r.proposed_ports_json),
    proposedRequirements: parseVersionedListCol<ModelRequirement>(r.proposed_requirements_json),
    proposedProvides: parseVersionedListCol<ModelCapability>(r.proposed_provides_json),
    proposedProvidesInternally: parseVersionedListCol<InternalProvision>(
      r.proposed_provides_internally_json,
    ),
    proposedWeightGrams: r.proposed_weight_grams,
    proposedNotes: r.proposed_notes,
    sourceSummary: r.source_summary,
    createdByTokenId: r.created_by_token_id,
    status: r.status,
    createdAt: r.created_at,
    reviewedAt: r.reviewed_at,
  };
}

/** Raw SQLite row for `activity_logs`. */
export interface ActivityLogRow {
  id: string;
  entity_type: ActivityEntityType;
  entity_id: string;
  action: string;
  actor_user_id: string | null;
  actor_token_id: string | null;
  summary: string;
  details_json: string;
  sensitive_details_json: string | null;
  created_at: string;
}

/** Maps an `activity_logs` row to an `ActivityLog`, omitting `sensitiveDetails` for non-admins. */
export function mapActivityLogRow(r: ActivityLogRow, includeCosts: boolean): ActivityLog {
  return {
    id: r.id,
    entityType: r.entity_type,
    entityId: r.entity_id,
    action: r.action,
    actorUserId: r.actor_user_id,
    actorTokenId: r.actor_token_id,
    summary: r.summary,
    details: parseJsonCol<Record<string, unknown>>(r.details_json, {}),
    sensitiveDetails:
      includeCosts && r.sensitive_details_json
        ? parseJsonCol<Record<string, unknown>>(r.sensitive_details_json, {})
        : null,
    createdAt: r.created_at,
  };
}

/** Loads the core catalog graph for domain solvers (readiness, conflicts, RF, valuation). */
export function loadCatalogGraph(
  db: DatabaseAdapter,
  includeCosts: boolean,
): {
  readonly categories: Category[];
  readonly models: ItemModel[];
  readonly units: AssetUnit[];
  readonly bulkStock: BulkStock[];
  readonly openIssues: UnitIssue[];
} {
  const categories = db
    .all<CategoryRow>('SELECT * FROM categories ORDER BY sort_order ASC, name ASC')
    .map(mapCategoryRow);
  const models = db
    .all<ItemModelRow>('SELECT * FROM item_models ORDER BY name ASC')
    .map((r) => mapItemModelRow(r, includeCosts));
  const units = db
    .all<AssetUnitRow>('SELECT * FROM asset_units ORDER BY asset_tag ASC')
    .map((r) => mapAssetUnitRow(r, includeCosts));
  const bulkStock = db.all<BulkStockRow>('SELECT * FROM bulk_stock').map(mapBulkStockRow);
  const openIssues = db
    .all<UnitIssueRow>("SELECT * FROM unit_issues WHERE status = 'open'")
    .map(mapUnitIssueRow);
  return { categories, models, units, bulkStock, openIssues };
}

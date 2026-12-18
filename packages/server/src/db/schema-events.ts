// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Drizzle ORM SQLite schema for events, packing assignments & overrides,
 * maintenance issues, reusable kits, enrichment proposals, imports, and audit logs.
 */

import type {
  ActivityEntityType,
  AttachmentReclassificationProposal,
  ContainerOverrideAction,
  EventItemSource,
  EventKind,
  EventStatus,
  InternalProvision,
  IssueSeverity,
  IssueStatus,
  ModelCapability,
  ModelPort,
  ModelRequirement,
  ModelSpecs,
  MountKind,
  ProposalStatus,
  StagedProposalAttachmentKind,
  StagedUnitProposalAttachmentKind,
  UnitBindingMode,
  UnitSpecOverrides,
  VersionedList,
} from '@stagemanifest/core';
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  unique,
  uniqueIndex,
  type AnySQLiteColumn,
} from 'drizzle-orm/sqlite-core';
import {
  apiTokens,
  assetUnits,
  attachments,
  bulkStock,
  categories,
  itemModels,
  manufacturers,
  suppliers,
  users,
} from './schema-catalog.js';

/** Date-ranged production gigs, equipment loans, and repair send-outs. */
export const events = sqliteTable(
  'events',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    eventKind: text('event_kind').$type<EventKind>().notNull().default('gig'),
    venue: text('venue').notNull().default(''),
    address: text('address').notNull().default(''),
    client: text('client').notNull().default(''),
    contactName: text('contact_name').notNull().default(''),
    contactPhone: text('contact_phone').notNull().default(''),
    startAt: text('start_at').notNull(),
    endAt: text('end_at').notNull(),
    loadOutAt: text('load_out_at'),
    returnAt: text('return_at'),
    status: text('status').$type<EventStatus>().notNull().default('planned'),
    packingSnapshotAt: text('packing_snapshot_at'),
    notes: text('notes').notNull().default(''),
    crewNotes: text('crew_notes').notNull().default(''),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    check('chk_events_kind', sql`event_kind IN ('gig', 'loan', 'repair')`),
    check(
      'chk_events_status',
      sql`status IN ('planned', 'packing', 'packed', 'on_site', 'returned', 'cancelled')`,
    ),
    check('chk_events_end_after_start', sql`end_at >= start_at`),
    check('chk_events_load_out_before_start', sql`load_out_at IS NULL OR load_out_at <= start_at`),
    check('chk_events_return_after_end', sql`return_at IS NULL OR return_at >= end_at`),
    index('idx_events_status').on(t.status),
  ],
);

/** Hardware defects, warnings, and maintenance issues attached to serialized units. */
export const unitIssues = sqliteTable(
  'unit_issues',
  {
    id: text('id').primaryKey(),
    unitId: text('unit_id')
      .notNull()
      .references(() => assetUnits.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    severity: text('severity').$type<IssueSeverity>().notNull(),
    status: text('status').$type<IssueStatus>().notNull().default('open'),
    reportedEventId: text('reported_event_id').references(() => events.id, {
      onDelete: 'set null',
    }),
    createdAt: text('created_at').notNull(),
    resolvedAt: text('resolved_at'),
    resolutionNotes: text('resolution_notes').notNull().default(''),
  },
  (t) => [
    check('chk_unit_issues_severity', sql`severity IN ('info', 'warning', 'blocking')`),
    check('chk_unit_issues_status', sql`status IN ('open', 'resolved')`),
    index('idx_issues_unit_status').on(t.unitId, t.status),
  ],
);

/** Reusable logical pull-list templates. */
export const kits = sqliteTable('kits', {
  id: text('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

/** Model or pinned-unit line items belonging to a reusable `Kit`. */
export const kitItems = sqliteTable(
  'kit_items',
  {
    id: text('id').primaryKey(),
    kitId: text('kit_id')
      .notNull()
      .references(() => kits.id, { onDelete: 'cascade' }),
    modelId: text('model_id')
      .notNull()
      .references(() => itemModels.id, { onDelete: 'restrict' }),
    pinnedUnitId: text('pinned_unit_id').references(() => assetUnits.id, {
      onDelete: 'restrict',
    }),
    quantity: integer('quantity').notNull(),
    notes: text('notes').notNull().default(''),
  },
  (t) => [
    check('chk_kit_items_qty', sql`quantity >= 1`),
    check('chk_kit_items_pinned_qty', sql`pinned_unit_id IS NULL OR quantity = 1`),
    index('idx_kit_items_kit').on(t.kitId),
  ],
);

/** Model-level demand line items and bulk/consumable pack/return counts on an event. */
export const eventItems = sqliteTable(
  'event_items',
  {
    id: text('id').primaryKey(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    modelId: text('model_id')
      .notNull()
      .references(() => itemModels.id, { onDelete: 'restrict' }),
    quantity: integer('quantity').notNull(),
    packedQuantity: integer('packed_quantity').notNull().default(0),
    returnedQuantity: integer('returned_quantity').notNull().default(0),
    packContainerUnitId: text('pack_container_unit_id').references(() => assetUnits.id, {
      onDelete: 'set null',
    }),
    source: text('source').$type<EventItemSource>().notNull().default('manual'),
    parentEventItemId: text('parent_event_item_id').references(
      (): AnySQLiteColumn => eventItems.id,
      { onDelete: 'cascade' },
    ),
    sourceBulkStockId: text('source_bulk_stock_id').references(() => bulkStock.id, {
      onDelete: 'restrict',
    }),
    notes: text('notes').notNull().default(''),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    check('chk_event_items_qty', sql`quantity >= 1`),
    check('chk_event_items_packed_qty', sql`packed_quantity >= 0`),
    check('chk_event_items_returned_qty', sql`returned_quantity >= 0`),
    check(
      'chk_event_items_source',
      sql`source IN ('manual', 'requirement', 'wss_import', 'kit', 'container_child')`,
    ),
    index('idx_event_items_event').on(t.eventId),
  ],
);

/** Concrete serialized asset unit bindings and pack/return timestamps on an event. */
export const eventUnitAssignments = sqliteTable(
  'event_unit_assignments',
  {
    id: text('id').primaryKey(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    eventItemId: text('event_item_id')
      .notNull()
      .references(() => eventItems.id, { onDelete: 'cascade' }),
    unitId: text('unit_id')
      .notNull()
      .references(() => assetUnits.id, { onDelete: 'restrict' }),
    bindingMode: text('binding_mode').$type<UnitBindingMode>().notNull().default('assigned'),
    packContainerUnitId: text('pack_container_unit_id').references(() => assetUnits.id, {
      onDelete: 'set null',
    }),
    overrideBlockingIssue: integer('override_blocking_issue', { mode: 'boolean' })
      .notNull()
      .default(false),
    packedAt: text('packed_at'),
    returnedAt: text('returned_at'),
  },
  (t) => [
    check('chk_eua_binding_mode', sql`binding_mode IN ('pinned', 'assigned', 'container_child')`),
    check('chk_eua_override_flag', sql`override_blocking_issue IN (0, 1)`),
    unique('uq_eua_event_unit').on(t.eventId, t.unitId),
    index('idx_eua_unit_event').on(t.unitId, t.eventId),
  ],
);

/** Container child exclusions and swaps scoped to an individual event. */
export const eventContainerOverrides = sqliteTable(
  'event_container_overrides',
  {
    id: text('id').primaryKey(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    targetUnitId: text('target_unit_id').references(() => assetUnits.id, {
      onDelete: 'restrict',
    }),
    targetBulkStockId: text('target_bulk_stock_id').references(() => bulkStock.id, {
      onDelete: 'restrict',
    }),
    action: text('action').$type<ContainerOverrideAction>().notNull(),
    replacementUnitId: text('replacement_unit_id').references(() => assetUnits.id, {
      onDelete: 'restrict',
    }),
    reason: text('reason').notNull().default(''),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    check('chk_eco_action', sql`action IN ('exclude', 'swap')`),
    check(
      'chk_eco_target_xor',
      sql`(target_unit_id IS NOT NULL) != (target_bulk_stock_id IS NOT NULL)`,
    ),
    check(
      'chk_eco_swap_requires_unit',
      sql`action != 'swap' OR (target_unit_id IS NOT NULL AND replacement_unit_id IS NOT NULL)`,
    ),
    uniqueIndex('idx_eco_event_unit')
      .on(t.eventId, t.targetUnitId)
      .where(sql`target_unit_id IS NOT NULL`),
    uniqueIndex('idx_eco_event_bulk')
      .on(t.eventId, t.targetBulkStockId)
      .where(sql`target_bulk_stock_id IS NOT NULL`),
  ],
);

/** Per-event readiness requirement waivers (e.g., venue-provided stands or cables). */
export const eventRequirementOverrides = sqliteTable(
  'event_requirement_overrides',
  {
    id: text('id').primaryKey(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    requirementKind: text('requirement_kind').notNull(),
    waivedQuantity: integer('waived_quantity').notNull(),
    reason: text('reason').notNull().default(''),
  },
  (t) => [
    check('chk_ero_waived_qty', sql`waived_quantity >= 0`),
    unique('uq_ero_event_kind').on(t.eventId, t.requirementKind),
  ],
);

/** AI-authored model enrichment proposals queued for human 3-way review. */
export const enrichmentProposals = sqliteTable(
  'enrichment_proposals',
  {
    id: text('id').primaryKey(),
    modelId: text('model_id')
      .notNull()
      .references(() => itemModels.id, { onDelete: 'cascade' }),
    baseUpdatedAt: text('base_updated_at').notNull(),
    proposedName: text('proposed_name'),
    proposedModelNumber: text('proposed_model_number'),
    proposedManufacturerId: text('proposed_manufacturer_id').references(() => manufacturers.id, {
      onDelete: 'set null',
    }),
    proposedCategoryId: text('proposed_category_id').references(() => categories.id, {
      onDelete: 'set null',
    }),
    proposedSpecs: text('proposed_specs_json', { mode: 'json' }).$type<ModelSpecs | null>(),
    proposedPorts: text('proposed_ports_json', {
      mode: 'json',
    }).$type<VersionedList<ModelPort> | null>(),
    proposedRequirements: text('proposed_requirements_json', {
      mode: 'json',
    }).$type<VersionedList<ModelRequirement> | null>(),
    proposedProvides: text('proposed_provides_json', {
      mode: 'json',
    }).$type<VersionedList<ModelCapability> | null>(),
    proposedProvidesInternally: text('proposed_provides_internally_json', {
      mode: 'json',
    }).$type<VersionedList<InternalProvision> | null>(),
    proposedWeightGrams: integer('proposed_weight_grams'),
    proposedNotes: text('proposed_notes'),
    proposedAttachmentReclassifications: text('proposed_attachment_reclassifications_json', {
      mode: 'json',
    }).$type<AttachmentReclassificationProposal[] | null>(),
    sourceSummary: text('source_summary').notNull().default(''),
    createdByTokenId: text('created_by_token_id').references(() => apiTokens.id, {
      onDelete: 'set null',
    }),
    status: text('status').$type<ProposalStatus>().notNull().default('pending'),
    createdAt: text('created_at').notNull(),
    reviewedAt: text('reviewed_at'),
  },
  (t) => [
    check('chk_proposals_status', sql`status IN ('pending', 'approved', 'rejected', 'superseded')`),
    index('idx_proposals_model_status').on(t.modelId, t.status),
  ],
);

/** Staged model attachments proposed via enrichment pending admin approval. */
export const enrichmentProposalAttachments = sqliteTable(
  'enrichment_proposal_attachments',
  {
    id: text('id').primaryKey(),
    proposalId: text('proposal_id')
      .notNull()
      .references(() => enrichmentProposals.id, { onDelete: 'cascade' }),
    modelId: text('model_id')
      .notNull()
      .references(() => itemModels.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<StagedProposalAttachmentKind>().notNull(),
    filename: text('filename').notNull(),
    mimeType: text('mime_type').notNull(),
    byteSize: integer('byte_size').notNull(),
    sha256: text('sha256').notNull(),
    storagePath: text('storage_path').notNull(),
    sourceUrl: text('source_url'),
    metadata: text('metadata_json', { mode: 'json' })
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    check(
      'chk_epa_kind',
      sql`kind IN ('manual_pdf', 'datasheet_pdf', 'photo', 'frequency_response_chart', 'polar_pattern_chart', 'gll_data', 'wss_speaker', 'other')`,
    ),
    check('chk_epa_byte_size', sql`byte_size >= 0`),
    index('idx_epa_proposal').on(t.proposalId),
    index('idx_epa_sha256').on(t.sha256),
  ],
);

/** Non-destructive unit-level AI enrichment proposals awaiting human approval. */
export const unitEnrichmentProposals = sqliteTable(
  'unit_enrichment_proposals',
  {
    id: text('id').primaryKey(),
    unitId: text('unit_id')
      .notNull()
      .references(() => assetUnits.id, { onDelete: 'cascade' }),
    baseUpdatedAt: text('base_updated_at').notNull(),
    proposedSpecOverrides: text('proposed_spec_overrides_json', {
      mode: 'json',
    }).$type<UnitSpecOverrides | null>(),
    proposedAssetTag: text('proposed_asset_tag'),
    proposedSerialNumber: text('proposed_serial_number'),
    proposedWeightGramsOverride: integer('proposed_weight_grams_override'),
    proposedNotes: text('proposed_notes'),
    proposedPurchaseDate: text('proposed_purchase_date'),
    proposedPurchaseCostCents: integer('proposed_purchase_cost_cents'),
    proposedSupplierId: text('proposed_supplier_id').references(() => suppliers.id, {
      onDelete: 'set null',
    }),
    proposedSupplierName: text('proposed_supplier_name'),
    proposedOrderNumber: text('proposed_order_number'),
    proposedWarrantyMonths: integer('proposed_warranty_months'),
    proposedParentUnitId: text('proposed_parent_unit_id'),
    proposedMountKind: text('proposed_mount_kind').$type<MountKind | null>(),
    sourceSummary: text('source_summary').notNull().default(''),
    createdByTokenId: text('created_by_token_id').references(() => apiTokens.id, {
      onDelete: 'set null',
    }),
    status: text('status').$type<ProposalStatus>().notNull().default('pending'),
    createdAt: text('created_at').notNull(),
    reviewedAt: text('reviewed_at'),
  },
  (t) => [
    check(
      'chk_unit_proposals_status',
      sql`status IN ('pending', 'approved', 'rejected', 'superseded')`,
    ),
    index('idx_unit_proposals_unit_status').on(t.unitId, t.status),
  ],
);

/** Staged unit attachments proposed via unit enrichment pending admin approval. */
export const unitEnrichmentProposalAttachments = sqliteTable(
  'unit_enrichment_proposal_attachments',
  {
    id: text('id').primaryKey(),
    proposalId: text('proposal_id')
      .notNull()
      .references(() => unitEnrichmentProposals.id, { onDelete: 'cascade' }),
    unitId: text('unit_id')
      .notNull()
      .references(() => assetUnits.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<StagedUnitProposalAttachmentKind>().notNull(),
    filename: text('filename').notNull(),
    mimeType: text('mime_type').notNull(),
    byteSize: integer('byte_size').notNull(),
    sha256: text('sha256').notNull(),
    storagePath: text('storage_path').notNull(),
    sourceUrl: text('source_url'),
    metadata: text('metadata_json', { mode: 'json' })
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    check(
      'chk_uepa_kind',
      sql`kind IN ('manual_pdf', 'datasheet_pdf', 'photo', 'frequency_response_chart', 'polar_pattern_chart', 'gll_data', 'wss_speaker', 'receipt', 'other')`,
    ),
    check('chk_uepa_byte_size', sql`byte_size >= 0`),
    index('idx_uepa_proposal').on(t.proposalId),
    index('idx_uepa_sha256').on(t.sha256),
  ],
);

/** Idempotent external-system identity mappings (e.g., Snipe-IT QR redirects). */
export const externalRefs = sqliteTable(
  'external_refs',
  {
    source: text('source').notNull(),
    externalEntity: text('external_entity').notNull(),
    externalId: text('external_id').notNull(),
    internalEntity: text('internal_entity').notNull(),
    internalId: text('internal_id').notNull(),
    metadata: text('metadata_json', { mode: 'json' })
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
  },
  (t) => [primaryKey({ columns: [t.source, t.externalEntity, t.externalId] })],
);

/** Recorded external import runs with summary JSON and optional raw backup attachment. */
export const importRuns = sqliteTable('import_runs', {
  id: text('id').primaryKey(),
  source: text('source').notNull(),
  filename: text('filename').notNull(),
  summary: text('summary_json', { mode: 'json' }).$type<Record<string, unknown>>().notNull(),
  rawDumpAttachmentId: text('raw_dump_attachment_id').references(() => attachments.id, {
    onDelete: 'set null',
  }),
  createdAt: text('created_at').notNull(),
});

/** Entity audit trail with admin-only `sensitiveDetails` stored in a separate JSON column. */
export const activityLogs = sqliteTable(
  'activity_logs',
  {
    id: text('id').primaryKey(),
    entityType: text('entity_type').$type<ActivityEntityType>().notNull(),
    entityId: text('entity_id').notNull(),
    action: text('action').notNull(),
    actorUserId: text('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorTokenId: text('actor_token_id').references(() => apiTokens.id, { onDelete: 'set null' }),
    summary: text('summary').notNull(),
    details: text('details_json', { mode: 'json' })
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    sensitiveDetails: text('sensitive_details_json', { mode: 'json' }).$type<Record<
      string,
      unknown
    > | null>(),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    check(
      'chk_activity_entity_type',
      sql`entity_type IN ('model', 'unit', 'event', 'kit', 'bulk_stock', 'import')`,
    ),
    index('idx_activity_entity').on(t.entityType, t.entityId, t.createdAt),
  ],
);

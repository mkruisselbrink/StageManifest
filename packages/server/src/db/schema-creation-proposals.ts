// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Drizzle SQLite schema for AI/MCP Creation Proposals (`model_creation_proposals`,
 * `model_creation_proposal_attachments`, `unit_creation_proposals`,
 * `unit_creation_proposal_attachments`, and `bulk_stock_proposals`).
 */

import type {
  BulkStockProposalMode,
  CreationProposalStatus,
  ItemModel,
  ModelSpecs,
  MountKind,
  ProposedKitItem,
  StagedProposalAttachmentKind,
  StagedUnitProposalAttachmentKind,
  TrackingMode,
  UnitSpecOverrides,
  UnitStatus,
  VersionedList,
} from '@stagemanifest/core';
import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import {
  apiTokens,
  assetUnits,
  bulkStock,
  categories,
  itemModels,
  locations,
  manufacturers,
  suppliers,
} from './schema-catalog.js';
import { kits } from './schema-events.js';

/** Proposed new catalog models awaiting admin approval in `/enrichment`. */
export const modelCreationProposals = sqliteTable(
  'model_creation_proposals',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    modelNumber: text('model_number'),
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'restrict' }),
    manufacturerId: text('manufacturer_id').references(() => manufacturers.id, {
      onDelete: 'set null',
    }),
    manufacturerName: text('manufacturer_name'),
    trackingMode: text('tracking_mode').$type<TrackingMode>().notNull().default('serialized'),
    isContainer: integer('is_container', { mode: 'boolean' }).notNull().default(false),
    weightGrams: integer('weight_grams'),
    defaultReplacementCostCents: integer('default_replacement_cost_cents'),
    specs: text('specs_json', { mode: 'json' })
      .$type<ModelSpecs>()
      .notNull()
      .default({ schemaVersion: 1, custom: {} }),
    ports: text('ports_json', { mode: 'json' })
      .$type<ItemModel['ports']>()
      .notNull()
      .default({ schemaVersion: 1, items: [] }),
    requirements: text('requirements_json', { mode: 'json' })
      .$type<ItemModel['requirements']>()
      .notNull()
      .default({ schemaVersion: 1, items: [] }),
    provides: text('provides_json', { mode: 'json' })
      .$type<ItemModel['provides']>()
      .notNull()
      .default({ schemaVersion: 1, items: [] }),
    providesInternally: text('provides_internally_json', { mode: 'json' })
      .$type<ItemModel['providesInternally']>()
      .notNull()
      .default({ schemaVersion: 1, items: [] }),
    notes: text('notes').notNull().default(''),
    sourceSummary: text('source_summary').notNull().default(''),
    createdByTokenId: text('created_by_token_id').references(() => apiTokens.id, {
      onDelete: 'set null',
    }),
    status: text('status').$type<CreationProposalStatus>().notNull().default('pending'),
    createdModelId: text('created_model_id').references(() => itemModels.id, {
      onDelete: 'set null',
    }),
    createdAt: text('created_at').notNull(),
    reviewedAt: text('reviewed_at'),
  },
  (t) => [
    check('chk_mcp_tracking', sql`tracking_mode IN ('serialized', 'bulk', 'consumable')`),
    check('chk_mcp_container', sql`is_container IN (0, 1)`),
    check('chk_mcp_weight', sql`weight_grams IS NULL OR weight_grams >= 0`),
    check(
      'chk_mcp_cost',
      sql`default_replacement_cost_cents IS NULL OR default_replacement_cost_cents >= 0`,
    ),
    check('chk_mcp_status', sql`status IN ('pending', 'approved', 'rejected')`),
    index('idx_mcp_status').on(t.status),
  ],
);

/** Staged attachments on a pending `model_creation_proposals` row. */
export const modelCreationProposalAttachments = sqliteTable(
  'model_creation_proposal_attachments',
  {
    id: text('id').primaryKey(),
    proposalId: text('proposal_id')
      .notNull()
      .references(() => modelCreationProposals.id, { onDelete: 'cascade' }),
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
      'chk_mcpa_kind',
      sql`kind IN ('manual_pdf', 'datasheet_pdf', 'photo', 'frequency_response_chart', 'polar_pattern_chart', 'gll_data', 'wss_speaker', 'other')`,
    ),
    check('chk_mcpa_byte_size', sql`byte_size >= 0`),
    index('idx_mcpa_proposal').on(t.proposalId),
    index('idx_mcpa_sha256').on(t.sha256),
  ],
);

/** Proposed new serialized asset unit(s) awaiting admin approval in `/enrichment`. */
export const unitCreationProposals = sqliteTable(
  'unit_creation_proposals',
  {
    id: text('id').primaryKey(),
    modelId: text('model_id').references(() => itemModels.id, { onDelete: 'cascade' }),
    modelCreationProposalId: text('model_creation_proposal_id').references(
      () => modelCreationProposals.id,
      { onDelete: 'cascade' },
    ),
    quantity: integer('quantity').notNull().default(1),
    assetTag: text('asset_tag'),
    name: text('name'),
    serial: text('serial'),
    status: text('status').$type<UnitStatus>().notNull().default('available'),
    homeLocationId: text('home_location_id').references(() => locations.id, {
      onDelete: 'set null',
    }),
    parentUnitId: text('parent_unit_id').references(() => assetUnits.id, {
      onDelete: 'set null',
    }),
    mountKind: text('mount_kind').$type<MountKind>(),
    weightGramsOverride: integer('weight_grams_override'),
    specOverrides: text('spec_overrides_json', { mode: 'json' })
      .$type<UnitSpecOverrides>()
      .notNull()
      .default({ schemaVersion: 1, custom: {} }),
    purchaseDate: text('purchase_date'),
    purchaseCostCents: integer('purchase_cost_cents'),
    supplierId: text('supplier_id').references(() => suppliers.id, { onDelete: 'set null' }),
    supplierName: text('supplier_name'),
    orderNumber: text('order_number'),
    warrantyMonths: integer('warranty_months'),
    notes: text('notes').notNull().default(''),
    sourceSummary: text('source_summary').notNull().default(''),
    createdByTokenId: text('created_by_token_id').references(() => apiTokens.id, {
      onDelete: 'set null',
    }),
    proposalStatus: text('proposal_status')
      .$type<CreationProposalStatus>()
      .notNull()
      .default('pending'),
    createdUnitIds: text('created_unit_ids_json', { mode: 'json' })
      .$type<string[]>()
      .notNull()
      .default([]),
    createdAt: text('created_at').notNull(),
    reviewedAt: text('reviewed_at'),
  },
  (t) => [
    check(
      'chk_ucp_model_xor',
      sql`(model_id IS NOT NULL) != (model_creation_proposal_id IS NOT NULL)`,
    ),
    check('chk_ucp_qty', sql`quantity >= 1`),
    check(
      'chk_ucp_unit_status',
      sql`status IN ('available', 'needs_repair', 'missing', 'retired')`,
    ),
    check(
      'chk_ucp_mount',
      sql`mount_kind IS NULL OR mount_kind IN ('mounted', 'stored', 'attached')`,
    ),
    check('chk_ucp_parent_mount_pair', sql`(parent_unit_id IS NULL) = (mount_kind IS NULL)`),
    check('chk_ucp_cost', sql`purchase_cost_cents IS NULL OR purchase_cost_cents >= 0`),
    check('chk_ucp_warranty', sql`warranty_months IS NULL OR warranty_months >= 0`),
    check('chk_ucp_status', sql`proposal_status IN ('pending', 'approved', 'rejected')`),
    index('idx_ucp_status').on(t.proposalStatus),
    index('idx_ucp_model_prop').on(t.modelCreationProposalId),
  ],
);

/** Staged attachments (including `'receipt'`) on a pending `unit_creation_proposals` row. */
export const unitCreationProposalAttachments = sqliteTable(
  'unit_creation_proposal_attachments',
  {
    id: text('id').primaryKey(),
    proposalId: text('proposal_id')
      .notNull()
      .references(() => unitCreationProposals.id, { onDelete: 'cascade' }),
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
      'chk_ucpa_kind',
      sql`kind IN ('manual_pdf', 'datasheet_pdf', 'photo', 'frequency_response_chart', 'polar_pattern_chart', 'gll_data', 'wss_speaker', 'receipt', 'other')`,
    ),
    check('chk_ucpa_byte_size', sql`byte_size >= 0`),
    index('idx_ucpa_proposal').on(t.proposalId),
    index('idx_ucpa_sha256').on(t.sha256),
  ],
);

/** Proposed bulk/consumable stock additions awaiting admin approval in `/enrichment`. */
export const bulkStockProposals = sqliteTable(
  'bulk_stock_proposals',
  {
    id: text('id').primaryKey(),
    modelId: text('model_id').references(() => itemModels.id, { onDelete: 'cascade' }),
    modelCreationProposalId: text('model_creation_proposal_id').references(
      () => modelCreationProposals.id,
      { onDelete: 'cascade' },
    ),
    mode: text('mode').$type<BulkStockProposalMode>().notNull().default('add'),
    quantity: integer('quantity').notNull(),
    locationId: text('location_id').references(() => locations.id, { onDelete: 'set null' }),
    containerUnitId: text('container_unit_id').references(() => assetUnits.id, {
      onDelete: 'set null',
    }),
    notes: text('notes').notNull().default(''),
    sourceSummary: text('source_summary').notNull().default(''),
    createdByTokenId: text('created_by_token_id').references(() => apiTokens.id, {
      onDelete: 'set null',
    }),
    status: text('status').$type<CreationProposalStatus>().notNull().default('pending'),
    createdBulkStockId: text('created_bulk_stock_id').references(() => bulkStock.id, {
      onDelete: 'set null',
    }),
    createdAt: text('created_at').notNull(),
    reviewedAt: text('reviewed_at'),
  },
  (t) => [
    check(
      'chk_bsp_model_xor',
      sql`(model_id IS NOT NULL) != (model_creation_proposal_id IS NOT NULL)`,
    ),
    check('chk_bsp_mode', sql`mode IN ('add', 'set')`),
    check('chk_bsp_qty', sql`quantity >= 0`),
    check('chk_bsp_loc_xor', sql`NOT (location_id IS NOT NULL AND container_unit_id IS NOT NULL)`),
    check('chk_bsp_status', sql`status IN ('pending', 'approved', 'rejected')`),
    index('idx_bsp_status').on(t.status),
    index('idx_bsp_model_prop').on(t.modelCreationProposalId),
  ],
);

/** Proposed reusable kit creations or updates awaiting admin approval in `/enrichment`. */
export const kitProposals = sqliteTable(
  'kit_proposals',
  {
    id: text('id').primaryKey(),
    kitId: text('kit_id').references(() => kits.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    slug: text('slug'),
    description: text('description'),
    items: text('items_json', { mode: 'json' }).$type<VersionedList<ProposedKitItem>>().notNull(),
    sourceSummary: text('source_summary').notNull().default(''),
    createdByTokenId: text('created_by_token_id').references(() => apiTokens.id, {
      onDelete: 'set null',
    }),
    status: text('status').$type<CreationProposalStatus>().notNull().default('pending'),
    resultKitId: text('result_kit_id').references(() => kits.id, { onDelete: 'set null' }),
    createdAt: text('created_at').notNull(),
    reviewedAt: text('reviewed_at'),
  },
  (t) => [
    check('chk_kp_status', sql`status IN ('pending', 'approved', 'rejected')`),
    index('idx_kp_status').on(t.status),
    index('idx_kp_kit_id').on(t.kitId),
  ],
);

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Drizzle ORM SQLite schema for auth, taxonomy, interconnect registries,
 * attachments, catalog models, serialized asset units, and bulk stock pools.
 */

import type {
  AttachmentEntityType,
  AttachmentKind,
  ConnectorGender,
  EnrichmentStatus,
  InternalProvision,
  ModelCapability,
  ModelPort,
  ModelRequirement,
  ModelSpecs,
  MountKind,
  SpecSchemaKey,
  TokenScope,
  TrackingMode,
  UnitSpecOverrides,
  UnitStatus,
  UserRole,
  VersionedList,
} from '@stagemanifest/core';
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
  type AnySQLiteColumn,
} from 'drizzle-orm/sqlite-core';

/** Application user accounts with fail-safe `'crew'` default role. */
export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey(),
    email: text('email').notNull().unique(),
    name: text('name').notNull(),
    passwordHash: text('password_hash').notNull(),
    role: text('role').$type<UserRole>().notNull().default('crew'),
    disabledAt: text('disabled_at'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  () => [check('chk_users_role', sql`role IN ('admin', 'crew')`)],
);

/** Sliding browser sessions backed by hashed opaque session cookies. */
export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    userAgent: text('user_agent').notNull().default(''),
    expiresAt: text('expires_at').notNull(),
    lastSeenAt: text('last_seen_at').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (t) => [index('idx_sessions_user').on(t.userId)],
);

/** Scoped Bearer API tokens for CLI, scripts, and MCP enrichment clients. */
export const apiTokens = sqliteTable(
  'api_tokens',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    tokenPrefix: text('token_prefix').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    scopes: text('scopes_json', { mode: 'json' }).$type<TokenScope[]>().notNull(),
    lastUsedAt: text('last_used_at'),
    expiresAt: text('expires_at'),
    revokedAt: text('revoked_at'),
    createdAt: text('created_at').notNull(),
  },
  (t) => [index('idx_api_tokens_user').on(t.userId)],
);

/** Equipment manufacturers. */
export const manufacturers = sqliteTable('manufacturers', {
  id: text('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  url: text('url'),
  notes: text('notes').notNull().default(''),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

/** Equipment vendors and suppliers. */
export const suppliers = sqliteTable('suppliers', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  url: text('url'),
  contactInfo: text('contact_info').notNull().default(''),
  notes: text('notes').notNull().default(''),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

/** Hierarchical physical storage locations. */
export const locations = sqliteTable('locations', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  parentLocationId: text('parent_location_id').references((): AnySQLiteColumn => locations.id, {
    onDelete: 'restrict',
  }),
  notes: text('notes').notNull().default(''),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

/** Catalog equipment categories mapped to optional AV spec schema keys. */
export const categories = sqliteTable(
  'categories',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    specSchemaKey: text('spec_schema_key').$type<SpecSchemaKey | null>(),
    defaultTrackingMode: text('default_tracking_mode')
      .$type<TrackingMode>()
      .notNull()
      .default('serialized'),
    defaultPorts: text('default_ports_json', { mode: 'json' })
      .$type<VersionedList<ModelPort>>()
      .notNull()
      .default({ schemaVersion: 1, items: [] }),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  () => [
    check(
      'chk_categories_tracking',
      sql`default_tracking_mode IN ('serialized', 'bulk', 'consumable')`,
    ),
  ],
);

/** User-extensible signal type taxonomy (built-ins seeded idempotently on startup). */
export const signalTypes = sqliteTable(
  'signal_types',
  {
    id: text('id').primaryKey(),
    label: text('label').notNull(),
    groupName: text('group_name').notNull().default('Other'),
    notes: text('notes').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(0),
    isBuiltin: integer('is_builtin', { mode: 'boolean' }).notNull().default(false),
  },
  () => [check('chk_signal_types_builtin', sql`is_builtin IN (0, 1)`)],
);

/** User-extensible physical connector registry with mating compatibility rules. */
export const connectorTypes = sqliteTable(
  'connector_types',
  {
    id: text('id').primaryKey(),
    label: text('label').notNull(),
    family: text('family').notNull().default('Other'),
    gender: text('gender').$type<ConnectorGender>().notNull(),
    matesWith: text('mates_with_json', { mode: 'json' }).$type<string[]>().notNull().default([]),
    warnMatesWith: text('warn_mates_with_json', { mode: 'json' })
      .$type<string[]>()
      .notNull()
      .default([]),
    sortOrder: integer('sort_order').notNull().default(0),
    isBuiltin: integer('is_builtin', { mode: 'boolean' }).notNull().default(false),
  },
  () => [
    check('chk_connector_types_gender', sql`gender IN ('male', 'female')`),
    check('chk_connector_types_builtin', sql`is_builtin IN (0, 1)`),
  ],
);

/** User-extensible stand & mount hardware taxonomy shared across Stands models, Patch Lists, and Stage Plots. */
export const standTypes = sqliteTable(
  'stand_types',
  {
    id: text('id').primaryKey(),
    label: text('label').notNull(),
    defaultElevationFt: real('default_elevation_ft').notNull().default(0),
    showInMicPatch: integer('show_in_mic_patch', { mode: 'boolean' }).notNull().default(true),
    notes: text('notes').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(0),
    isBuiltin: integer('is_builtin', { mode: 'boolean' }).notNull().default(false),
  },
  () => [
    check('chk_stand_types_elev', sql`default_elevation_ft >= 0`),
    check('chk_stand_types_mic', sql`show_in_mic_patch IN (0, 1)`),
    check('chk_stand_types_builtin', sql`is_builtin IN (0, 1)`),
  ],
);

/** User-extensible wireless system families registry with bidirectional cross-compatibility links. */
export const wirelessFamilies = sqliteTable(
  'wireless_families',
  {
    id: text('id').primaryKey(),
    label: text('label').notNull(),
    compatibleWith: text('compatible_with_json', { mode: 'json' })
      .$type<string[]>()
      .notNull()
      .default([]),
    notes: text('notes').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(0),
    isBuiltin: integer('is_builtin', { mode: 'boolean' }).notNull().default(false),
  },
  () => [check('chk_wireless_families_builtin', sql`is_builtin IN (0, 1)`)],
);

/** Content-addressed file attachments linked to models, units, events, or imports. */
export const attachments = sqliteTable(
  'attachments',
  {
    id: text('id').primaryKey(),
    entityType: text('entity_type').$type<AttachmentEntityType>().notNull(),
    entityId: text('entity_id').notNull(),
    kind: text('kind').$type<AttachmentKind>().notNull(),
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
    check('chk_attachments_entity_type', sql`entity_type IN ('model', 'unit', 'event', 'import')`),
    check(
      'chk_attachments_kind',
      sql`kind IN ('photo', 'frequency_response_chart', 'polar_pattern_chart', 'gll_data', 'manual_pdf', 'datasheet_pdf', 'wss_speaker', 'wss_project', 'stage_underlay', 'receipt', 'import_dump', 'other')`,
    ),
    check('chk_attachments_byte_size', sql`byte_size >= 0`),
    index('idx_attachments_entity').on(t.entityType, t.entityId, t.kind),
    index('idx_attachments_sha256').on(t.sha256),
  ],
);

/** Unified catalog item models for serialized gear, bulk stock, and consumables. */
export const itemModels = sqliteTable(
  'item_models',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    modelNumber: text('model_number'),
    manufacturerId: text('manufacturer_id').references(() => manufacturers.id, {
      onDelete: 'restrict',
    }),
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'restrict' }),
    trackingMode: text('tracking_mode').$type<TrackingMode>().notNull(),
    isContainer: integer('is_container', { mode: 'boolean' }).notNull().default(false),
    isPublic: integer('is_public', { mode: 'boolean' }).notNull().default(false),
    defaultReplacementCostCents: integer('default_replacement_cost_cents'),
    weightGrams: integer('weight_grams'),
    imageAttachmentId: text('image_attachment_id').references(() => attachments.id, {
      onDelete: 'set null',
    }),
    wssBuiltinSpeakerId: text('wss_builtin_speaker_id'),
    specs: text('specs_json', { mode: 'json' })
      .$type<ModelSpecs>()
      .notNull()
      .default({ schemaVersion: 1, custom: {} }),
    ports: text('ports_json', { mode: 'json' })
      .$type<VersionedList<ModelPort>>()
      .notNull()
      .default({ schemaVersion: 1, items: [] }),
    requirements: text('requirements_json', { mode: 'json' })
      .$type<VersionedList<ModelRequirement>>()
      .notNull()
      .default({ schemaVersion: 1, items: [] }),
    provides: text('provides_json', { mode: 'json' })
      .$type<VersionedList<ModelCapability>>()
      .notNull()
      .default({ schemaVersion: 1, items: [] }),
    providesInternally: text('provides_internally_json', { mode: 'json' })
      .$type<VersionedList<InternalProvision>>()
      .notNull()
      .default({ schemaVersion: 1, items: [] }),
    enrichmentStatus: text('enrichment_status')
      .$type<EnrichmentStatus>()
      .notNull()
      .default('unreviewed'),
    archivedAt: text('archived_at'),
    notes: text('notes').notNull().default(''),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    check('chk_item_models_tracking', sql`tracking_mode IN ('serialized', 'bulk', 'consumable')`),
    check('chk_item_models_is_container', sql`is_container IN (0, 1)`),
    check('chk_item_models_is_public', sql`is_public IN (0, 1)`),
    check(
      'chk_item_models_cost',
      sql`default_replacement_cost_cents IS NULL OR default_replacement_cost_cents >= 0`,
    ),
    check('chk_item_models_weight', sql`weight_grams IS NULL OR weight_grams >= 0`),
    check('chk_item_models_enrichment', sql`enrichment_status IN ('unreviewed', 'verified')`),
    index('idx_models_category').on(t.categoryId),
    index('idx_models_manufacturer').on(t.manufacturerId),
    index('idx_models_tracking').on(t.trackingMode),
    index('idx_models_enrichment').on(t.enrichmentStatus),
    index('idx_models_archived').on(t.archivedAt),
  ],
);

/** Individual serialized physical asset units with optional container parent hierarchy. */
export const assetUnits = sqliteTable(
  'asset_units',
  {
    id: text('id').primaryKey(),
    modelId: text('model_id')
      .notNull()
      .references(() => itemModels.id, { onDelete: 'restrict' }),
    assetTag: text('asset_tag').notNull().unique(),
    name: text('name'),
    serial: text('serial'),
    orderNumber: text('order_number'),
    parentUnitId: text('parent_unit_id').references((): AnySQLiteColumn => assetUnits.id, {
      onDelete: 'restrict',
    }),
    mountKind: text('mount_kind').$type<MountKind | null>(),
    homeLocationId: text('home_location_id').references(() => locations.id, {
      onDelete: 'restrict',
    }),
    purchaseCostCents: integer('purchase_cost_cents'),
    purchaseDate: text('purchase_date'),
    supplierId: text('supplier_id').references(() => suppliers.id, { onDelete: 'restrict' }),
    warrantyMonths: integer('warranty_months'),
    weightGramsOverride: integer('weight_grams_override'),
    specOverrides: text('spec_overrides_json', { mode: 'json' })
      .$type<UnitSpecOverrides>()
      .notNull()
      .default({ schemaVersion: 1, custom: {} }),
    status: text('status').$type<UnitStatus>().notNull().default('available'),
    notes: text('notes').notNull().default(''),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    check(
      'chk_units_mount_kind',
      sql`mount_kind IS NULL OR mount_kind IN ('mounted', 'stored', 'attached')`,
    ),
    check('chk_units_purchase_cost', sql`purchase_cost_cents IS NULL OR purchase_cost_cents >= 0`),
    check('chk_units_warranty', sql`warranty_months IS NULL OR warranty_months >= 0`),
    check(
      'chk_units_weight_override',
      sql`weight_grams_override IS NULL OR weight_grams_override >= 0`,
    ),
    check('chk_units_status', sql`status IN ('available', 'needs_repair', 'missing', 'retired')`),
    check('chk_units_parent_mount_pair', sql`(parent_unit_id IS NULL) = (mount_kind IS NULL)`),
    index('idx_units_model').on(t.modelId),
    index('idx_units_parent').on(t.parentUnitId),
    index('idx_units_location').on(t.homeLocationId),
    index('idx_units_status').on(t.status),
  ],
);

/** Non-serialized bulk and consumable stock pools with XOR location/container invariants. */
export const bulkStock = sqliteTable(
  'bulk_stock',
  {
    id: text('id').primaryKey(),
    modelId: text('model_id')
      .notNull()
      .references(() => itemModels.id, { onDelete: 'restrict' }),
    locationId: text('location_id').references(() => locations.id, { onDelete: 'restrict' }),
    containerUnitId: text('container_unit_id').references(() => assetUnits.id, {
      onDelete: 'restrict',
    }),
    quantity: integer('quantity').notNull(),
    notes: text('notes').notNull().default(''),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    check('chk_bulk_stock_qty', sql`quantity >= 0`),
    check(
      'chk_bulk_stock_xor',
      sql`NOT (location_id IS NOT NULL AND container_unit_id IS NOT NULL)`,
    ),
    uniqueIndex('idx_bulk_model_loc')
      .on(t.modelId, t.locationId)
      .where(sql`location_id IS NOT NULL`),
    uniqueIndex('idx_bulk_model_container')
      .on(t.modelId, t.containerUnitId)
      .where(sql`container_unit_id IS NOT NULL`),
    uniqueIndex('idx_bulk_model_unassigned')
      .on(t.modelId)
      .where(sql`location_id IS NULL AND container_unit_id IS NULL`),
  ],
);

/** Key-value instance-wide settings (e.g. `company_name` for print footers). */
export const instanceSettings = sqliteTable('instance_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: text('updated_at').notNull(),
});

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Drizzle ORM SQLite schema for Event Patch Lists: acts / festival base,
 * multi-hop named patch devices, input patch channels, and output mix buses.
 */

import type {
  EventActKind,
  EventPatchDeviceRole,
  PatchChangeoverMode,
  PatchGearOwner,
  PatchOverrideAction,
  PatchRoutingHop,
  PatchStandType,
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
import { assetUnits, itemModels } from './schema-catalog.js';
import { events } from './schema-events.js';

/** Ordered act or shared `festival_base` house-patch layer belonging to an event. */
export const eventActs = sqliteTable(
  'event_acts',
  {
    id: text('id').primaryKey(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    actKind: text('act_kind').$type<EventActKind>().notNull().default('act'),
    sortOrder: integer('sort_order').notNull().default(0),
    setStartAt: text('set_start_at'),
    setEndAt: text('set_end_at'),
    notes: text('notes').notNull().default(''),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    check('chk_event_acts_kind', sql`act_kind IN ('festival_base', 'act')`),
    uniqueIndex('uq_event_acts_festival_base')
      .on(t.eventId)
      .where(sql`act_kind = 'festival_base'`),
    index('idx_event_acts_event').on(t.eventId, t.sortOrder),
  ],
);

/** Named mixer, stagebox, subsnake, or CAT-box/tails instance placed on an event. */
export const eventPatchDevices = sqliteTable(
  'event_patch_devices',
  {
    id: text('id').primaryKey(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    role: text('role').$type<EventPatchDeviceRole>().notNull(),
    label: text('label').notNull(),
    modelId: text('model_id')
      .notNull()
      .references(() => itemModels.id, { onDelete: 'restrict' }),
    assignedUnitId: text('assigned_unit_id').references(() => assetUnits.id, {
      onDelete: 'set null',
    }),
    upstreamDeviceId: text('upstream_device_id').references(
      (): AnySQLiteColumn => eventPatchDevices.id,
      { onDelete: 'set null' },
    ),
    upstreamStartChannel: integer('upstream_start_channel'),
    upstreamReturnStartChannel: integer('upstream_return_start_channel'),
    trunkLengthFt: real('trunk_length_ft'),
    sortOrder: integer('sort_order').notNull().default(0),
    notes: text('notes').notNull().default(''),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    check('chk_patch_dev_role', sql`role IN ('mixer', 'subsnake', 'stagebox')`),
    check(
      'chk_patch_dev_upstream_ch',
      sql`upstream_start_channel IS NULL OR upstream_start_channel >= 1`,
    ),
    check(
      'chk_patch_dev_return_ch',
      sql`upstream_return_start_channel IS NULL OR upstream_return_start_channel >= 1`,
    ),
    check('chk_patch_dev_trunk_len', sql`trunk_length_ft IS NULL OR trunk_length_ft >= 0`),
    index('idx_patch_dev_event').on(t.eventId, t.sortOrder),
  ],
);

/** Stage input channel row belonging to an `EventAct`. */
export const eventInputPatches = sqliteTable(
  'event_input_patches',
  {
    id: text('id').primaryKey(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    actId: text('act_id')
      .notNull()
      .references(() => eventActs.id, { onDelete: 'cascade' }),
    channelNumber: integer('channel_number').notNull(),
    sourceName: text('source_name').notNull().default(''),
    gearModelId: text('gear_model_id').references(() => itemModels.id, { onDelete: 'set null' }),
    gearOwner: text('gear_owner').$type<PatchGearOwner>().notNull().default('ours'),
    phantom48v: integer('phantom_48v', { mode: 'boolean' }).notNull().default(false),
    standType: text('stand_type').$type<PatchStandType>().notNull().default('tall_boom'),
    standNote: text('stand_note').notNull().default(''),
    sharedStandWithPatchId: text('shared_stand_with_patch_id').references(
      (): AnySQLiteColumn => eventInputPatches.id,
      { onDelete: 'set null' },
    ),
    standOwner: text('stand_owner').$type<PatchGearOwner>().notNull().default('ours'),
    entryDeviceId: text('entry_device_id').references(() => eventPatchDevices.id, {
      onDelete: 'set null',
    }),
    entryChannel: integer('entry_channel'),
    routingHops: text('routing_hops_json', { mode: 'json' })
      .$type<VersionedList<PatchRoutingHop>>()
      .notNull()
      .default({ schemaVersion: 1, items: [] }),
    mixerDeviceId: text('mixer_device_id').references(() => eventPatchDevices.id, {
      onDelete: 'set null',
    }),
    mixerChannel: integer('mixer_channel'),
    signalType: text('signal_type').notNull().default('audio-analog-mic-line'),
    cableModelId: text('cable_model_id').references(() => itemModels.id, { onDelete: 'set null' }),
    cableLengthFt: real('cable_length_ft'),
    changeoverMode: text('changeover_mode')
      .$type<PatchChangeoverMode>()
      .notNull()
      .default('reusable'),
    basePatchId: text('base_patch_id').references((): AnySQLiteColumn => eventInputPatches.id, {
      onDelete: 'cascade',
    }),
    overrideAction: text('override_action').$type<PatchOverrideAction | null>(),
    notes: text('notes').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [
    check('chk_in_patch_ch', sql`channel_number >= 1`),
    check('chk_in_patch_gear_owner', sql`gear_owner IN ('ours', 'artist', 'venue')`),
    check('chk_in_patch_stand_owner', sql`stand_owner IN ('ours', 'artist', 'venue')`),
    check('chk_in_patch_phantom', sql`phantom_48v IN (0, 1)`),
    check(
      'chk_in_patch_changeover',
      sql`changeover_mode IN ('reusable', 'shared_house', 'dedicated_prewired')`,
    ),
    check(
      'chk_in_patch_override',
      sql`override_action IS NULL OR override_action IN ('replace', 'unused')`,
    ),
    check('chk_in_patch_cable_len', sql`cable_length_ft IS NULL OR cable_length_ft >= 0`),
    uniqueIndex('uq_in_patch_act_base')
      .on(t.actId, t.basePatchId)
      .where(sql`base_patch_id IS NOT NULL`),
    index('idx_input_patches_act').on(t.actId, t.channelNumber),
    index('idx_input_patches_event').on(t.eventId),
  ],
);

/** Mix / output bus row belonging to an `EventAct`. */
export const eventOutputPatches = sqliteTable(
  'event_output_patches',
  {
    id: text('id').primaryKey(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    actId: text('act_id')
      .notNull()
      .references(() => eventActs.id, { onDelete: 'cascade' }),
    outputNumber: integer('output_number').notNull(),
    busName: text('bus_name').notNull().default(''),
    mixerDeviceId: text('mixer_device_id').references(() => eventPatchDevices.id, {
      onDelete: 'set null',
    }),
    mixerOutputLabel: text('mixer_output_label').notNull().default(''),
    routingHops: text('routing_hops_json', { mode: 'json' })
      .$type<VersionedList<PatchRoutingHop>>()
      .notNull()
      .default({ schemaVersion: 1, items: [] }),
    returnDeviceId: text('return_device_id').references(() => eventPatchDevices.id, {
      onDelete: 'set null',
    }),
    returnChannel: integer('return_channel'),
    destinationLabel: text('destination_label').notNull().default(''),
    destinationModelId: text('destination_model_id').references(() => itemModels.id, {
      onDelete: 'set null',
    }),
    destinationOwner: text('destination_owner').$type<PatchGearOwner>().notNull().default('ours'),
    signalType: text('signal_type').notNull().default('audio-analog-mic-line'),
    cableModelId: text('cable_model_id').references(() => itemModels.id, { onDelete: 'set null' }),
    cableLengthFt: real('cable_length_ft'),
    changeoverMode: text('changeover_mode')
      .$type<PatchChangeoverMode>()
      .notNull()
      .default('reusable'),
    basePatchId: text('base_patch_id').references((): AnySQLiteColumn => eventOutputPatches.id, {
      onDelete: 'cascade',
    }),
    overrideAction: text('override_action').$type<PatchOverrideAction | null>(),
    notes: text('notes').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [
    check('chk_out_patch_num', sql`output_number >= 1`),
    check('chk_out_patch_dest_owner', sql`destination_owner IN ('ours', 'artist', 'venue')`),
    check(
      'chk_out_patch_changeover',
      sql`changeover_mode IN ('reusable', 'shared_house', 'dedicated_prewired')`,
    ),
    check(
      'chk_out_patch_override',
      sql`override_action IS NULL OR override_action IN ('replace', 'unused')`,
    ),
    check('chk_out_patch_cable_len', sql`cable_length_ft IS NULL OR cable_length_ft >= 0`),
    uniqueIndex('uq_out_patch_act_base')
      .on(t.actId, t.basePatchId)
      .where(sql`base_patch_id IS NOT NULL`),
    index('idx_output_patches_act').on(t.actId, t.outputNumber),
    index('idx_output_patches_event').on(t.eventId),
  ],
);

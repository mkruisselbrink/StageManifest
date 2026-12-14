// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Drizzle ORM SQLite schema for Event Stage Plots (1:1 optional per `event_acts`,
 * including `festival_base` inheritance, floorplan underlays, nodes, venue power
 * drops, and routed signal/power cable polylines).
 */

import type {
  StageCableRun,
  StagePlotDisplayUnit,
  StagePlotNode,
  StagePowerDrop,
  StageUnderlayConfig,
  VersionedList,
} from '@stagemanifest/core';
import { sql } from 'drizzle-orm';
import { check, index, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { attachments } from './schema-catalog.js';
import { events } from './schema-events.js';
import { eventActs } from './schema-patch.js';

/** Persisted 2D Stage Plot belonging 1:1 to an `event_acts` row. */
export const eventStagePlots = sqliteTable(
  'event_stage_plots',
  {
    id: text('id').primaryKey(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    actId: text('act_id')
      .notNull()
      .references(() => eventActs.id, { onDelete: 'cascade' }),
    widthFt: real('width_ft').notNull().default(32),
    depthFt: real('depth_ft').notNull().default(20),
    fohDepthFt: real('foh_depth_ft').notNull().default(16),
    leftWingFt: real('left_wing_ft').notNull().default(0),
    rightWingFt: real('right_wing_ft').notNull().default(0),
    backstageDepthFt: real('backstage_depth_ft').notNull().default(0),
    displayUnit: text('display_unit').$type<StagePlotDisplayUnit>().notNull().default('ft'),
    gridSizeFt: real('grid_size_ft').notNull().default(2),
    underlayAttachmentId: text('underlay_attachment_id').references(() => attachments.id, {
      onDelete: 'set null',
    }),
    underlayConfig: text('underlay_config_json', {
      mode: 'json',
    }).$type<StageUnderlayConfig | null>(),
    nodes: text('nodes_json', { mode: 'json' }).$type<VersionedList<StagePlotNode>>().notNull(),
    powerDrops: text('power_drops_json', { mode: 'json' })
      .$type<VersionedList<StagePowerDrop>>()
      .notNull(),
    cableRuns: text('cable_runs_json', { mode: 'json' })
      .$type<VersionedList<StageCableRun>>()
      .notNull(),
    suppressedBaseIds: text('suppressed_base_ids_json', { mode: 'json' })
      .$type<readonly string[]>()
      .notNull(),
    notes: text('notes').notNull().default(''),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    check('chk_stage_plot_unit', sql`display_unit IN ('ft', 'm')`),
    check('chk_stage_plot_dims', sql`width_ft > 0 AND depth_ft > 0 AND foh_depth_ft >= 0`),
    check('chk_stage_plot_grid', sql`grid_size_ft > 0`),
    uniqueIndex('uq_stage_plot_event_act').on(t.eventId, t.actId),
    index('idx_stage_plot_event').on(t.eventId),
  ],
);

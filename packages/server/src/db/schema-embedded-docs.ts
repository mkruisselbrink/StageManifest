// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Drizzle ORM SQLite schema for opaque embedded app documents (`event_embedded_documents`)
 * storing `stageplot` / `speakersim` JSON payloads, validated `EventDemandSummary`,
 * and `EmbeddedDerivedExports` per event.
 */

import type { EmbedAppKind, EmbeddedDerivedExports, EventDemandSummary } from '@stagemanifest/core';
import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { users } from './schema-catalog.js';
import { events } from './schema-events.js';

/** Persisted embedded application document (`stageplot` or `speakersim`) scoped to an event. */
export const eventEmbeddedDocuments = sqliteTable(
  'event_embedded_documents',
  {
    id: text('id').primaryKey(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    appKind: text('app_kind').$type<EmbedAppKind>().notNull(),
    label: text('label').notNull().default('Main Stage'),
    sortOrder: integer('sort_order').notNull().default(0),
    revision: integer('revision').notNull().default(1),
    documentJson: text('document_json').notNull(),
    documentSha256: text('document_sha256').notNull(),
    summary: text('summary_json', { mode: 'json' }).$type<EventDemandSummary>().notNull(),
    summarySha256: text('summary_sha256').notNull().default(''),
    derivedExports: text('derived_exports_json', {
      mode: 'json',
    }).$type<EmbeddedDerivedExports | null>(),
    updatedAt: text('updated_at').notNull(),
    updatedByUserId: text('updated_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
  },
  (t) => [
    check('chk_embedded_docs_app_kind', sql`app_kind IN ('stageplot', 'speakersim')`),
    check('chk_embedded_docs_revision', sql`revision >= 1`),
    index('idx_event_embedded_docs_event_kind').on(t.eventId, t.appKind, t.sortOrder),
  ],
);

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Drizzle ORM SQLite schema for Shareable & Revocable Read-Only Links
 * (`share_links` and `share_link_access_logs`).
 */

import type { ShareLinkScope, ShareLinkTargetKind } from '@stagemanifest/core';
import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { users } from './schema-catalog.js';
import { events } from './schema-events.js';
import { eventActs } from './schema-patch.js';

/** Live, revocable, unauthenticated read-only share links. */
export const shareLinks = sqliteTable(
  'share_links',
  {
    id: text('id').primaryKey(),
    token: text('token').notNull().unique(),
    label: text('label').notNull(),
    targetKind: text('target_kind').$type<ShareLinkTargetKind>().notNull(),
    eventId: text('event_id').references(() => events.id, { onDelete: 'cascade' }),
    actId: text('act_id').references(() => eventActs.id, { onDelete: 'cascade' }),
    scope: text('scope_json', { mode: 'json' }).$type<ShareLinkScope>().notNull().default({}),
    expiresAt: text('expires_at'),
    revokedAt: text('revoked_at'),
    accessCount: integer('access_count').notNull().default(0),
    lastAccessedAt: text('last_accessed_at'),
    createdByUserId: text('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    check(
      'chk_share_links_kind',
      sql`target_kind IN ('filtered_catalog', 'filtered_assets', 'event_advancing')`,
    ),
    check('chk_share_links_count', sql`access_count >= 0`),
    index('idx_share_links_event').on(t.eventId),
  ],
);

/** Usage access logs for share links (pruned to most recent 200 per link). */
export const shareLinkAccessLogs = sqliteTable(
  'share_link_access_logs',
  {
    id: text('id').primaryKey(),
    shareLinkId: text('share_link_id')
      .notNull()
      .references(() => shareLinks.id, { onDelete: 'cascade' }),
    accessedAt: text('accessed_at').notNull(),
    userAgent: text('user_agent').notNull().default(''),
    isBot: integer('is_bot', { mode: 'boolean' }).notNull().default(false),
    section: text('section').notNull().default(''),
  },
  (t) => [
    check('chk_share_logs_bot', sql`is_bot IN (0, 1)`),
    index('idx_share_logs_link_at').on(t.shareLinkId, t.accessedAt),
  ],
);

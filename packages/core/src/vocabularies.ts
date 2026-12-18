// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Single-source-of-truth domain vocabulary tuples (`as const`) shared across
 * TypeScript types, UI pickers, and server Zod validation schemas (`z.enum(...)`).
 */

/** Valid inventory tracking modes. */
export const TRACKING_MODES = ['serialized', 'bulk', 'consumable'] as const;

/** Valid serialized unit lifecycle statuses. */
export const UNIT_STATUSES = ['available', 'needs_repair', 'missing', 'retired'] as const;

/** Valid container attachment/mount modes. */
export const MOUNT_KINDS = ['mounted', 'stored', 'attached'] as const;

/** Valid AI enrichment statuses. */
export const ENRICHMENT_STATUSES = ['unreviewed', 'verified'] as const;

/** Valid category spec schema keys. */
export const SPEC_SCHEMA_KEYS = [
  'microphone',
  'speaker',
  'wireless',
  'mixer_interface',
  'camera',
  'lens',
  'headphone_amp',
  'cable',
  'stand',
  'di_signal_processor',
  'headphone',
  'case_rack',
  'power_battery',
] as const;

/** Valid API token scopes. */
export const TOKEN_SCOPES = [
  'catalog:read',
  'catalog:enrich',
  'catalog:write',
  'attachments:write',
  'events:read',
  'events:write',
  'admin',
] as const;

/** Valid physical connector genders. */
export const CONNECTOR_GENDERS = ['male', 'female'] as const;

/** Valid maintenance issue severities. */
export const ISSUE_SEVERITIES = ['info', 'warning', 'blocking'] as const;

/** Valid maintenance issue lifecycle statuses. */
export const ISSUE_STATUSES = ['open', 'resolved'] as const;

/** Valid stage event kinds. */
export const EVENT_KINDS = ['gig', 'loan', 'repair'] as const;

/** Valid stage event lifecycle statuses. */
export const EVENT_STATUSES = [
  'planned',
  'packing',
  'packed',
  'on_site',
  'returned',
  'cancelled',
] as const;

/** Valid event item sources. */
export const EVENT_ITEM_SOURCES = [
  'manual',
  'kit',
  'requirement',
  'wss_import',
  'container_child',
] as const;

/** Valid container override actions. */
export const CONTAINER_OVERRIDE_ACTIONS = ['exclude', 'swap'] as const;

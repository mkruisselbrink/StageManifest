// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared helpers for reading/writing instance auto-tag allocation settings
 * (`auto_tag_prefix`, `auto_tag_start`, `auto_tag_width`) and checking
 * `asset_units.asset_tag` uniqueness.
 */

import {
  DEFAULT_AUTO_TAG_FORMAT,
  validateParentAssignment,
  type AutoTagFormat,
} from '@stagemanifest/core';
import { eq, inArray } from 'drizzle-orm';
import type { DatabaseAdapter } from '../db/adapter.js';
import { assetUnits, instanceSettings } from '../db/schema.js';
import { HttpError } from '../http/errors.js';

type Orm = Pick<DatabaseAdapter['orm'], 'select' | 'insert'>;

const AUTO_TAG_KEYS = ['auto_tag_prefix', 'auto_tag_start', 'auto_tag_width'] as const;

/** Loads the configured `AutoTagFormat` from `instance_settings`, falling back to `DEFAULT_AUTO_TAG_FORMAT`. */
export function loadAutoTagFormat(orm: Pick<DatabaseAdapter['orm'], 'select'>): AutoTagFormat {
  const rows = orm
    .select({ key: instanceSettings.key, value: instanceSettings.value })
    .from(instanceSettings)
    .where(inArray(instanceSettings.key, [...AUTO_TAG_KEYS]))
    .all();
  const byKey = new Map(rows.map((r) => [r.key, r.value]));
  const rawPrefix = byKey.get('auto_tag_prefix');
  const rawStart = byKey.get('auto_tag_start');
  const rawWidth = byKey.get('auto_tag_width');

  const prefix = rawPrefix !== undefined ? rawPrefix.trim() : DEFAULT_AUTO_TAG_FORMAT.prefix;
  const parsedStart = rawStart !== undefined ? Number.parseInt(rawStart, 10) : NaN;
  const start =
    Number.isSafeInteger(parsedStart) && parsedStart >= 1
      ? parsedStart
      : DEFAULT_AUTO_TAG_FORMAT.start;
  const parsedWidth = rawWidth !== undefined ? Number.parseInt(rawWidth, 10) : NaN;
  const width =
    Number.isSafeInteger(parsedWidth) && parsedWidth >= 1 && parsedWidth <= 10
      ? parsedWidth
      : DEFAULT_AUTO_TAG_FORMAT.width;

  return { prefix, start, width };
}

/** Persists a normalized `AutoTagFormat` into `instance_settings`. */
export function saveAutoTagFormat(
  orm: Orm,
  next: Partial<AutoTagFormat>,
  nowIso: string,
): AutoTagFormat {
  const current = loadAutoTagFormat(orm);
  const merged: AutoTagFormat = {
    prefix: (next.prefix !== undefined ? next.prefix : current.prefix).trim().slice(0, 24),
    start: next.start !== undefined ? Math.max(1, Math.floor(next.start)) : current.start,
    width:
      next.width !== undefined ? Math.max(1, Math.min(10, Math.floor(next.width))) : current.width,
  };
  const entries: readonly [string, string][] = [
    ['auto_tag_prefix', merged.prefix],
    ['auto_tag_start', String(merged.start)],
    ['auto_tag_width', String(merged.width)],
  ];
  for (const [key, value] of entries) {
    orm
      .insert(instanceSettings)
      .values({ key, value, updatedAt: nowIso })
      .onConflictDoUpdate({
        target: instanceSettings.key,
        set: { value, updatedAt: nowIso },
      })
      .run();
  }
  return merged;
}

/**
 * Throws `409 duplicate_asset_tag` if `proposedTag` is already assigned to another unit
 * (excluding `excludeUnitId`).
 */
export function assertAssetTagAvailable(
  orm: Pick<DatabaseAdapter['orm'], 'select'>,
  proposedTag: string,
  excludeUnitId: string,
): void {
  const existing = orm
    .select({ id: assetUnits.id })
    .from(assetUnits)
    .where(eq(assetUnits.assetTag, proposedTag))
    .get();
  if (existing && existing.id !== excludeUnitId) {
    throw new HttpError(
      409,
      'duplicate_asset_tag',
      `Asset tag "${proposedTag}" is already assigned to another unit.`,
    );
  }
}

/**
 * Validates that assigning `unitId` under `proposedParentUnitId` (when non-empty)
 * references an existing unit and does not create a cycle or exceed max nesting depth.
 */
export function assertValidProposedParent(
  orm: Pick<DatabaseAdapter['orm'], 'select'>,
  unitId: string,
  proposedParentUnitId: string,
): void {
  const allUnits = orm.select().from(assetUnits).all();
  const unitMap = new Map(allUnits.map((u) => [u.id, u]));
  const check = validateParentAssignment(unitId, proposedParentUnitId, unitMap);
  if (!check.ok) {
    throw new HttpError(
      400,
      check.reason ?? 'invalid_parent',
      check.message ?? 'Invalid parent unit.',
    );
  }
}

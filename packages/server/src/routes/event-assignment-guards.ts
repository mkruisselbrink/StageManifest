// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Server-side event assignment integrity guards: blocks assigning or
 * packing retired units, enforces explicit override flags for units with
 * `needs_repair` / `missing` status, open blocking issues, or overlapping active
 * events, and requires explicit confirmation before stray scans auto-grow plans.
 */

import type { StageEvent, UnitStatus } from '@stagemanifest/core';
import { and, eq, gt, inArray, lt, ne } from 'drizzle-orm';
import type { DatabaseAdapter } from '../db/adapter.js';
import { assetUnits, events, eventUnitAssignments, unitIssues } from '../db/schema.js';
import { HttpError } from '../http/router.js';

/** Minimal projected unit record returned by `assertUnitAssignableOrPackable`. */
export interface UnitGuardRow {
  readonly id: string;
  readonly modelId: string;
  readonly assetTag: string;
  readonly name: string | null;
  readonly status: UnitStatus;
}

/**
 * Validates that `unitId` can safely be assigned to or packed onto `ev`, throwing
 * structured `409` errors when an explicit override flag is required.
 */
export function assertUnitAssignableOrPackable(
  db: DatabaseAdapter,
  ev: StageEvent,
  unitId: string,
  options: {
    readonly overrideBlockingIssue?: boolean;
    readonly overrideConflict?: boolean;
  },
): UnitGuardRow {
  const unit = db.orm
    .select({
      id: assetUnits.id,
      modelId: assetUnits.modelId,
      assetTag: assetUnits.assetTag,
      name: assetUnits.name,
      status: assetUnits.status,
    })
    .from(assetUnits)
    .where(eq(assetUnits.id, unitId))
    .get();
  if (!unit) throw new HttpError(404, 'not_found', 'Unit not found.');

  if (unit.status === 'retired') {
    throw new HttpError(
      409,
      'unit_retired',
      `Unit ${unit.assetTag} is retired and cannot be packed onto an event.`,
      { unitId: unit.id, assetTag: unit.assetTag, unitStatus: unit.status },
    );
  }

  const isRepairEvent = ev.eventKind === 'repair';
  const blockingIssues = isRepairEvent
    ? []
    : db.orm
        .select({ id: unitIssues.id, title: unitIssues.title })
        .from(unitIssues)
        .where(
          and(
            eq(unitIssues.unitId, unit.id),
            eq(unitIssues.status, 'open'),
            eq(unitIssues.severity, 'blocking'),
          ),
        )
        .all();
  const badStatus = unit.status === 'missing' || (!isRepairEvent && unit.status === 'needs_repair');
  if ((badStatus || blockingIssues.length > 0) && !options.overrideBlockingIssue) {
    const reasons: string[] = [];
    if (unit.status === 'needs_repair') reasons.push('status is Needs Repair');
    if (unit.status === 'missing') reasons.push('status is Missing');
    if (blockingIssues.length > 0) {
      reasons.push(`open blocking issue: ${blockingIssues.map((i) => i.title).join('; ')}`);
    }
    throw new HttpError(
      409,
      'blocking_issue_override_required',
      `Unit ${unit.assetTag} requires override (${reasons.join('; ')}).`,
      {
        unitId: unit.id,
        assetTag: unit.assetTag,
        unitName: unit.name,
        unitStatus: unit.status,
        blockingIssues: blockingIssues.map((i) => i.title),
      },
    );
  }

  const overlapping = db.orm
    .selectDistinct({ id: events.id, name: events.name, status: events.status })
    .from(eventUnitAssignments)
    .innerJoin(events, eq(events.id, eventUnitAssignments.eventId))
    .where(
      and(
        eq(eventUnitAssignments.unitId, unit.id),
        ne(events.id, ev.id),
        inArray(events.status, ['planned', 'packing', 'packed', 'on_site']),
        lt(events.startAt, ev.endAt),
        gt(events.endAt, ev.startAt),
      ),
    )
    .all();
  if (overlapping.length > 0 && !options.overrideConflict) {
    const names = overlapping.map((o) => o.name).join(', ');
    throw new HttpError(
      409,
      'conflict_override_required',
      `Unit ${unit.assetTag} is already assigned to overlapping event(s): ${names}.`,
      {
        unitId: unit.id,
        assetTag: unit.assetTag,
        unitName: unit.name,
        overlappingEvents: overlapping.map((o) => ({ id: o.id, name: o.name, status: o.status })),
      },
    );
  }

  return unit;
}

/** Rejects plan/gear mutations once an event is packed, on site, or closed. */
export function assertEventPlanMutable(ev: Pick<StageEvent, 'status'>): void {
  if (ev.status === 'returned' || ev.status === 'cancelled') {
    throw new HttpError(
      409,
      'event_closed',
      `Event is ${ev.status} and its gear plan can no longer be modified.`,
    );
  }
  if (ev.status !== 'planned' && ev.status !== 'packing') {
    throw new HttpError(
      409,
      'plan_locked',
      'Event gear plan is locked while packed or on site. Reopen packing to modify it.',
    );
  }
}

/**
 * Rejects Patch List mutations only once an event is closed (`returned` or `cancelled`),
 * allowing soundcheck adjustments through `packed` and `on_site`.
 */
export function assertEventPatchMutable(ev: Pick<StageEvent, 'status'>): void {
  if (ev.status === 'returned' || ev.status === 'cancelled') {
    throw new HttpError(
      409,
      'event_closed',
      `Event is ${ev.status} and its patch list can no longer be modified.`,
    );
  }
}

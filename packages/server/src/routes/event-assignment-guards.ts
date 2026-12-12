// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Server-side event assignment integrity guards (N2, N4): blocks assigning or
 * packing retired units, enforces explicit override flags for units with
 * `needs_repair` / `missing` status, open blocking issues, or overlapping active
 * events, and requires explicit confirmation before stray scans auto-grow plans.
 */

import type { DatabaseAdapter } from '../db/adapter.js';
import type { EventRow } from '../http/mappers.js';
import { HttpError } from '../http/router.js';

interface UnitGuardRow {
  readonly id: string;
  readonly model_id: string;
  readonly asset_tag: string;
  readonly name: string | null;
  readonly status: string;
}

interface BlockingIssueRow {
  readonly id: string;
  readonly title: string;
}

interface OverlapEventRow {
  readonly id: string;
  readonly name: string;
  readonly status: string;
}

/**
 * Validates that `unitId` can safely be assigned to or packed onto `ev`, throwing
 * structured `409` errors when an explicit override flag is required.
 */
export function assertUnitAssignableOrPackable(
  db: DatabaseAdapter,
  ev: EventRow,
  unitId: string,
  options: {
    readonly overrideBlockingIssue?: boolean;
    readonly overrideConflict?: boolean;
  },
): UnitGuardRow {
  const unit = db.get<UnitGuardRow>(
    'SELECT id, model_id, asset_tag, name, status FROM asset_units WHERE id = ?',
    unitId,
  );
  if (!unit) throw new HttpError(404, 'not_found', 'Unit not found.');

  if (unit.status === 'retired') {
    throw new HttpError(
      409,
      'unit_retired',
      `Unit ${unit.asset_tag} is retired and cannot be packed onto an event.`,
      { unitId: unit.id, assetTag: unit.asset_tag, unitStatus: unit.status },
    );
  }

  const isRepairEvent = ev.event_kind === 'repair';
  const blockingIssues = isRepairEvent
    ? []
    : db.all<BlockingIssueRow>(
        "SELECT id, title FROM unit_issues WHERE unit_id = ? AND status = 'open' AND severity = 'blocking'",
        unit.id,
      );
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
      `Unit ${unit.asset_tag} requires override (${reasons.join('; ')}).`,
      {
        unitId: unit.id,
        assetTag: unit.asset_tag,
        unitName: unit.name,
        unitStatus: unit.status,
        blockingIssues: blockingIssues.map((i) => i.title),
      },
    );
  }

  const overlapping = db.all<OverlapEventRow>(
    `SELECT DISTINCT e.id, e.name, e.status
     FROM event_unit_assignments a
     JOIN events e ON e.id = a.event_id
     WHERE a.unit_id = ?
       AND e.id != ?
       AND e.status IN ('planned', 'packing', 'packed', 'on_site')
       AND e.start_at < ?
       AND e.end_at > ?`,
    unit.id,
    ev.id,
    ev.end_at,
    ev.start_at,
  );
  if (overlapping.length > 0 && !options.overrideConflict) {
    const names = overlapping.map((o) => o.name).join(', ');
    throw new HttpError(
      409,
      'conflict_override_required',
      `Unit ${unit.asset_tag} is already assigned to overlapping event(s): ${names}.`,
      {
        unitId: unit.id,
        assetTag: unit.asset_tag,
        unitName: unit.name,
        overlappingEvents: overlapping.map((o) => ({ id: o.id, name: o.name, status: o.status })),
      },
    );
  }

  return unit;
}

/** Rejects plan/gear mutations once an event is packed, on site, or closed. */
export function assertEventPlanMutable(ev: Pick<EventRow, 'status'>): void {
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

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Network and override-parsing actions for `<sm-event-pack-tab>`. */

import type { EventItem, EventUnitAssignment } from '@stagemanifest/core';
import type { AppStateStore } from '@stagemanifest/state';
import type { PendingPackOverride } from './sm-event-pack-modals.js';

/** Returns container assignments and container-child bulk items in one batch pass. */
export async function executeReturnBatch(opts: {
  readonly store: AppStateStore;
  readonly eventId: string;
  readonly items: readonly EventItem[];
  readonly assignments: readonly EventUnitAssignment[];
  readonly containerUnitId?: string;
  readonly onError: (msg: string) => void;
}): Promise<number> {
  let count = 0;
  for (const a of opts.assignments) {
    try {
      await opts.store.client.events.updateEventAssignment(opts.eventId, a.id, { returned: true });
      count += 1;
    } catch (err) {
      opts.onError(err instanceof Error ? err.message : 'Return check-off failed');
      break;
    }
  }
  if (opts.containerUnitId) {
    for (const it of opts.items) {
      if (
        it.packContainerUnitId === opts.containerUnitId &&
        it.packedQuantity > 0 &&
        it.returnedQuantity < it.packedQuantity
      ) {
        try {
          await opts.store.client.events.updateEventItem(opts.eventId, it.id, {
            returnedQuantity: it.packedQuantity,
          });
          count += 1;
        } catch {
          // Continue returning remaining items
        }
      }
    }
  }
  return count;
}

/** Submits a quick unit issue from Pack & Return without leaving the tab. */
export async function submitQuickPackIssue(opts: {
  readonly store: AppStateStore;
  readonly unitId: string;
  readonly title: string;
  readonly severity: 'warning' | 'blocking';
  readonly description: string;
}): Promise<void> {
  await opts.store.client.units.createIssue({
    unitId: opts.unitId,
    title: opts.title.trim(),
    severity: opts.severity,
    description: opts.description.trim(),
    markNeedsRepair: opts.severity === 'blocking',
  });
  await opts.store.refresh('issues', 'units');
}

/** Marks container-child bulk items packed as part of a `Pack + Contents` batch. */
export async function packBatchBulkItems(opts: {
  readonly store: AppStateStore;
  readonly eventId: string;
  readonly items: readonly EventItem[];
  readonly bulkItemIds: readonly string[];
}): Promise<number> {
  let bulkPacked = 0;
  for (const itemId of opts.bulkItemIds) {
    const item = opts.items.find((it) => it.id === itemId);
    if (!item || item.packedQuantity >= item.quantity) continue;
    try {
      await opts.store.client.events.updateEventItem(opts.eventId, item.id, {
        packedQuantity: item.quantity,
      });
      bulkPacked += 1;
    } catch {
      // Continue packing remaining items
    }
  }
  return bulkPacked;
}

/** Calls the REST API to pack/unpack or add a unit assignment on an event. */
export async function sendPackAssignment(
  store: AppStateStore,
  eventId: string,
  opts: {
    readonly unitId: string;
    readonly assignmentId?: string;
    readonly eventItemId?: string;
    readonly packed: boolean;
    readonly overrideBlockingIssue?: boolean;
    readonly overrideConflict?: boolean;
    readonly allowAutoGrow?: boolean;
  },
): Promise<void> {
  if (opts.assignmentId) {
    await store.client.events.updateEventAssignment(eventId, opts.assignmentId, {
      packed: opts.packed,
      overrideBlockingIssue: opts.overrideBlockingIssue,
      overrideConflict: opts.overrideConflict,
    });
  } else {
    await store.client.events.addEventAssignment(eventId, {
      unitId: opts.unitId,
      eventItemId: opts.eventItemId,
      packed: opts.packed,
      overrideBlockingIssue: opts.overrideBlockingIssue,
      overrideConflict: opts.overrideConflict,
      allowAutoGrow: opts.allowAutoGrow,
    });
  }
}

/** Resolves a legacy Snipe-IT `/hardware/:id` redirect to its StageManifest asset tag. */
export async function resolveSnipeitHardwareTag(snipeitId: string): Promise<string | null> {
  try {
    const res = await fetch(`/hardware/${encodeURIComponent(snipeitId)}`, {
      credentials: 'include',
    });
    const match = /\/u\/([^/?#]+)/.exec(res.url);
    return match ? decodeURIComponent(match[1]!) : null;
  } catch {
    return null;
  }
}

/** Parses a `409` override error from a pack assignment into `PendingPackOverride`. */
export function parsePackOverrideError(
  err: unknown,
  opts: {
    readonly unitId: string;
    readonly assignmentId?: string;
    readonly eventItemId?: string;
    readonly overrideBlockingIssue?: boolean;
    readonly overrideConflict?: boolean;
    readonly allowAutoGrow?: boolean;
  },
): PendingPackOverride | null {
  if (
    typeof err === 'object' &&
    err !== null &&
    'status' in err &&
    (err as { status: unknown }).status === 409 &&
    'code' in err
  ) {
    const code = (err as { code: string }).code;
    if (
      code === 'blocking_issue_override_required' ||
      code === 'conflict_override_required' ||
      code === 'unplanned_unit_scan'
    ) {
      return {
        code,
        message: err instanceof Error ? err.message : 'Override required',
        unitId: opts.unitId,
        assignmentId: opts.assignmentId,
        eventItemId: opts.eventItemId,
        overrideBlockingIssue:
          opts.overrideBlockingIssue || code === 'blocking_issue_override_required',
        overrideConflict: opts.overrideConflict || code === 'conflict_override_required',
        allowAutoGrow: opts.allowAutoGrow || code === 'unplanned_unit_scan',
      };
    }
  }
  return null;
}

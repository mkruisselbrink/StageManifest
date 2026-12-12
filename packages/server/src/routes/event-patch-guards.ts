// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared ownership, invariant, timestamp, stereo-helper, and cascade-cleanup helpers
 * for Event Patch List REST routes.
 */

import {
  normalizeInstant,
  type EventAct,
  type EventInputPatch,
  type EventOutputPatch,
  type PatchOverrideAction,
  type PatchRoutingHop,
  type VersionedList,
} from '@stagemanifest/core';
import { and, eq, inArray } from 'drizzle-orm';
import type { DatabaseAdapter } from '../db/adapter.js';
import {
  assetUnits,
  eventActs,
  eventInputPatches,
  eventOutputPatches,
  eventPatchDevices,
} from '../db/schema.js';
import { HttpError } from '../http/router.js';

/** Parses an optional ISO-8601 instant string, throwing HTTP 400 on malformed input. */
export function parseOptionalPatchInstant(
  raw: string | null | undefined,
  fieldLabel: string,
): string | null {
  if (!raw) return null;
  try {
    return normalizeInstant(raw);
  } catch {
    throw new HttpError(400, 'invalid_input', `Invalid ISO-8601 timestamp for ${fieldLabel}.`);
  }
}

/** Validates that `setEndAt` is not earlier than `setStartAt` when both are provided. */
export function assertValidActWindow(startAt: string | null, endAt: string | null): void {
  if (startAt && endAt && endAt < startAt) {
    throw new HttpError(400, 'invalid_input', 'Act end time cannot be earlier than start time.');
  }
}

/** Validates that every referenced patch device ID belongs to `eventId` (and is not `selfId`). */
export function assertEventDevicesOwned(
  db: DatabaseAdapter,
  eventId: string,
  deviceIds: readonly (string | null | undefined)[],
  selfId?: string,
): void {
  const unique = [...new Set(deviceIds.filter((id): id is string => Boolean(id)))];
  if (unique.length === 0) return;
  if (selfId && unique.includes(selfId)) {
    throw new HttpError(400, 'invalid_input', 'A device cannot reference itself.');
  }
  const found = db.orm
    .select({ id: eventPatchDevices.id })
    .from(eventPatchDevices)
    .where(and(eq(eventPatchDevices.eventId, eventId), inArray(eventPatchDevices.id, unique)))
    .all();
  if (found.length !== unique.length) {
    throw new HttpError(
      400,
      'invalid_input',
      'One or more referenced patch devices do not belong to this event.',
    );
  }
}

/** Validates that an optional `assignedUnitId` exists and matches `modelId`. */
export function assertAssignedUnitMatchesModel(
  db: DatabaseAdapter,
  unitId: string | null | undefined,
  modelId: string,
): void {
  if (!unitId) return;
  const unit = db.orm
    .select({ id: assetUnits.id, modelId: assetUnits.modelId })
    .from(assetUnits)
    .where(eq(assetUnits.id, unitId))
    .get();
  if (!unit) {
    throw new HttpError(400, 'invalid_input', 'Assigned serialized unit not found.');
  }
  if (unit.modelId !== modelId) {
    throw new HttpError(
      400,
      'invalid_input',
      'Assigned serialized unit does not match the selected catalog model.',
    );
  }
}

function assertOverrideCoupling(
  act: EventAct,
  basePatchId: string | null,
  overrideAction: PatchOverrideAction | null,
  selfId?: string,
): void {
  if ((basePatchId === null) !== (overrideAction === null)) {
    throw new HttpError(
      400,
      'invalid_input',
      'basePatchId and overrideAction must either both be set or both be null.',
    );
  }
  if (basePatchId) {
    if (act.actKind === 'festival_base') {
      throw new HttpError(
        400,
        'invalid_input',
        'A Festival Base row cannot override another base row.',
      );
    }
    if (selfId && basePatchId === selfId) {
      throw new HttpError(400, 'invalid_input', 'A patch row cannot override itself.');
    }
  }
}

/** Validates cross-event device, base-override, and shared-stand references on an input patch row. */
export function validateInputPatchRefs(
  db: DatabaseAdapter,
  eventId: string,
  act: EventAct,
  refs: {
    readonly entryDeviceId: string | null;
    readonly mixerDeviceId: string | null;
    readonly routingHops: VersionedList<PatchRoutingHop>;
    readonly sharedStandWithPatchId: string | null;
    readonly basePatchId: string | null;
    readonly overrideAction: PatchOverrideAction | null;
  },
  selfId?: string,
): EventInputPatch | null {
  assertDeviceRefsOwnedByEvent(db, eventId, refs);
  assertOverrideCoupling(act, refs.basePatchId, refs.overrideAction, selfId);

  const baseAct = db.orm
    .select()
    .from(eventActs)
    .where(and(eq(eventActs.eventId, eventId), eq(eventActs.actKind, 'festival_base')))
    .get();

  let baseRow: EventInputPatch | null = null;
  if (refs.basePatchId) {
    if (!baseAct) {
      throw new HttpError(400, 'invalid_input', 'Event does not have a Festival Base act.');
    }
    const found = db.orm
      .select()
      .from(eventInputPatches)
      .where(
        and(
          eq(eventInputPatches.id, refs.basePatchId),
          eq(eventInputPatches.eventId, eventId),
          eq(eventInputPatches.actId, baseAct.id),
        ),
      )
      .get();
    if (!found) {
      throw new HttpError(
        400,
        'invalid_input',
        'Referenced basePatchId does not belong to this event Festival Base.',
      );
    }
    const dup = db.orm
      .select({ id: eventInputPatches.id })
      .from(eventInputPatches)
      .where(
        and(
          eq(eventInputPatches.actId, act.id),
          eq(eventInputPatches.basePatchId, refs.basePatchId),
        ),
      )
      .get();
    if (dup && dup.id !== selfId) {
      throw new HttpError(
        409,
        'duplicate_override',
        'This act already has an override for that Festival Base channel.',
      );
    }
    baseRow = found;
  }

  if (refs.sharedStandWithPatchId) {
    if (selfId && refs.sharedStandWithPatchId === selfId) {
      throw new HttpError(400, 'invalid_input', 'A channel cannot share a stand with itself.');
    }
    const allowedActIds = baseAct ? [act.id, baseAct.id] : [act.id];
    const target = db.orm
      .select({ id: eventInputPatches.id })
      .from(eventInputPatches)
      .where(
        and(
          eq(eventInputPatches.id, refs.sharedStandWithPatchId),
          eq(eventInputPatches.eventId, eventId),
          inArray(eventInputPatches.actId, allowedActIds),
        ),
      )
      .get();
    if (!target) {
      throw new HttpError(
        400,
        'invalid_input',
        'Referenced sharedStandWithPatchId does not belong to this act or Festival Base.',
      );
    }
  }

  return baseRow;
}

function assertDeviceRefsOwnedByEvent(
  db: DatabaseAdapter,
  eventId: string,
  refs: {
    readonly entryDeviceId?: string | null;
    readonly mixerDeviceId?: string | null;
    readonly returnDeviceId?: string | null;
    readonly routingHops: VersionedList<PatchRoutingHop>;
  },
): void {
  assertEventDevicesOwned(db, eventId, [
    refs.entryDeviceId,
    refs.mixerDeviceId,
    refs.returnDeviceId,
    ...refs.routingHops.items.map((h) => h.deviceId),
  ]);
}

/** Validates cross-event device and base-override references on an output patch row. */
export function validateOutputPatchRefs(
  db: DatabaseAdapter,
  eventId: string,
  act: EventAct,
  refs: {
    readonly mixerDeviceId: string | null;
    readonly returnDeviceId: string | null;
    readonly routingHops: VersionedList<PatchRoutingHop>;
    readonly basePatchId: string | null;
    readonly overrideAction: PatchOverrideAction | null;
  },
  selfId?: string,
): EventOutputPatch | null {
  assertDeviceRefsOwnedByEvent(db, eventId, refs);
  assertOverrideCoupling(act, refs.basePatchId, refs.overrideAction, selfId);

  if (!refs.basePatchId) return null;
  const baseAct = db.orm
    .select()
    .from(eventActs)
    .where(and(eq(eventActs.eventId, eventId), eq(eventActs.actKind, 'festival_base')))
    .get();
  if (!baseAct) {
    throw new HttpError(400, 'invalid_input', 'Event does not have a Festival Base act.');
  }
  const found = db.orm
    .select()
    .from(eventOutputPatches)
    .where(
      and(
        eq(eventOutputPatches.id, refs.basePatchId),
        eq(eventOutputPatches.eventId, eventId),
        eq(eventOutputPatches.actId, baseAct.id),
      ),
    )
    .get();
  if (!found) {
    throw new HttpError(
      400,
      'invalid_input',
      'Referenced basePatchId does not belong to this event Festival Base.',
    );
  }
  const dup = db.orm
    .select({ id: eventOutputPatches.id })
    .from(eventOutputPatches)
    .where(
      and(
        eq(eventOutputPatches.actId, act.id),
        eq(eventOutputPatches.basePatchId, refs.basePatchId),
      ),
    )
    .get();
  if (dup && dup.id !== selfId) {
    throw new HttpError(
      409,
      'duplicate_override',
      'This act already has an override for that Festival Base output.',
    );
  }
  return found;
}

/** Increments a trailing integer in a port label (`"Aux 3"` → `"Aux 4"`) by `delta`, or returns `fallback`. */
export function incrementOutputPortLabel(label: string, fallback: string, delta = 1): string {
  const trimmed = label.trim();
  if (!trimmed) return fallback;
  const match = /^(.*?)(\d+)$/.exec(trimmed);
  if (!match) return fallback;
  return `${match[1]}${Math.max(1, Number(match[2]) + delta)}`;
}

/** Offsets every hop's channel number (and numbered `portLabel`) by `delta` for stereo/batch creation. */
export function offsetRoutingHops(
  hops: VersionedList<PatchRoutingHop>,
  delta: number,
): VersionedList<PatchRoutingHop> {
  if (!hops.items.length) return { schemaVersion: 1, items: [] };
  if (delta === 0) return { schemaVersion: 1, items: hops.items.map((h) => ({ ...h })) };
  return {
    schemaVersion: 1,
    items: hops.items.map((h) => ({
      ...h,
      channel: Math.max(1, h.channel + delta),
      ...(h.portLabel
        ? { portLabel: incrementOutputPortLabel(h.portLabel, h.portLabel, delta) }
        : {}),
    })),
  };
}

/** Strips a deleted `deviceId` from `routing_hops_json` on all input and output patches of `eventId`. */
export function scrubDeletedDeviceFromHops(
  tx: Parameters<Parameters<DatabaseAdapter['orm']['transaction']>[0]>[0],
  eventId: string,
  deletedDeviceId: string,
): void {
  const inputs = tx
    .select({ id: eventInputPatches.id, routingHops: eventInputPatches.routingHops })
    .from(eventInputPatches)
    .where(eq(eventInputPatches.eventId, eventId))
    .all();
  for (const row of inputs) {
    if (!row.routingHops.items.some((h) => h.deviceId === deletedDeviceId)) continue;
    tx.update(eventInputPatches)
      .set({
        routingHops: {
          schemaVersion: 1,
          items: row.routingHops.items.filter((h) => h.deviceId !== deletedDeviceId),
        },
      })
      .where(eq(eventInputPatches.id, row.id))
      .run();
  }

  const outputs = tx
    .select({ id: eventOutputPatches.id, routingHops: eventOutputPatches.routingHops })
    .from(eventOutputPatches)
    .where(eq(eventOutputPatches.eventId, eventId))
    .all();
  for (const row of outputs) {
    if (!row.routingHops.items.some((h) => h.deviceId === deletedDeviceId)) continue;
    tx.update(eventOutputPatches)
      .set({
        routingHops: {
          schemaVersion: 1,
          items: row.routingHops.items.filter((h) => h.deviceId !== deletedDeviceId),
        },
      })
      .where(eq(eventOutputPatches.id, row.id))
      .run();
  }
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared Event Patch List loader (computes acts, devices, input/output rows,
 * cross-act peak rollup, and live validation) and transactional event-duplication cloner.
 */

import {
  computeEventPatchRollup,
  createId,
  validateEventPatches,
  type AssetUnit,
  type BulkStock,
  type Category,
  type ConnectorTypeRecord,
  type EventAct,
  type EventContainerOverride,
  type EventInputPatch,
  type EventItem,
  type EventOutputPatch,
  type EventPatchDevice,
  type EventPatchSheetPayload,
  type EventUnitAssignment,
  type ItemModel,
  type PatchRoutingHop,
  type SignalTypeRecord,
  type StageEvent,
  type StandTypeRecord,
  type VersionedList,
} from '@stagemanifest/core';
import { asc, eq } from 'drizzle-orm';
import type { DatabaseAdapter } from '../db/adapter.js';
import {
  connectorTypes,
  eventActs,
  eventContainerOverrides,
  eventInputPatches,
  eventItems,
  eventOutputPatches,
  eventPatchDevices,
  eventUnitAssignments,
  signalTypes,
  standTypes,
} from '../db/schema.js';
import { loadCatalogGraph } from '../http/mappers.js';

/** Loads the raw ordered patch rows (`acts`, `devices`, `inputPatches`, `outputPatches`) for an event. */
export function loadEventPatchRows(
  db: DatabaseAdapter,
  eventId: string,
): {
  readonly acts: readonly EventAct[];
  readonly devices: readonly EventPatchDevice[];
  readonly inputPatches: readonly EventInputPatch[];
  readonly outputPatches: readonly EventOutputPatch[];
} {
  const acts = db.orm
    .select()
    .from(eventActs)
    .where(eq(eventActs.eventId, eventId))
    .orderBy(asc(eventActs.sortOrder), asc(eventActs.createdAt))
    .all();
  const devices = db.orm
    .select()
    .from(eventPatchDevices)
    .where(eq(eventPatchDevices.eventId, eventId))
    .orderBy(asc(eventPatchDevices.sortOrder), asc(eventPatchDevices.createdAt))
    .all();
  const inputPatches = db.orm
    .select()
    .from(eventInputPatches)
    .where(eq(eventInputPatches.eventId, eventId))
    .orderBy(asc(eventInputPatches.channelNumber), asc(eventInputPatches.sortOrder))
    .all();
  const outputPatches = db.orm
    .select()
    .from(eventOutputPatches)
    .where(eq(eventOutputPatches.eventId, eventId))
    .orderBy(asc(eventOutputPatches.outputNumber), asc(eventOutputPatches.sortOrder))
    .all();
  return { acts, devices, inputPatches, outputPatches };
}

/** Computes `EventPatchSheetPayload` from already-loaded DB rows (avoids double-querying in readiness). */
export function computeEventPatchSheetFromData(params: {
  readonly event: StageEvent;
  readonly acts: readonly EventAct[];
  readonly devices: readonly EventPatchDevice[];
  readonly inputPatches: readonly EventInputPatch[];
  readonly outputPatches: readonly EventOutputPatch[];
  readonly eventItems: readonly EventItem[];
  readonly assignments: readonly EventUnitAssignment[];
  readonly containerOverrides: readonly EventContainerOverride[];
  readonly categories: readonly Category[];
  readonly models: readonly ItemModel[];
  readonly units: readonly AssetUnit[];
  readonly bulkStock: readonly BulkStock[];
  readonly connectorTypes: readonly ConnectorTypeRecord[];
  readonly signalTypes?: readonly SignalTypeRecord[];
  readonly standTypes?: readonly StandTypeRecord[];
}): EventPatchSheetPayload {
  const rollup = computeEventPatchRollup({
    event: params.event,
    acts: params.acts,
    devices: params.devices,
    inputPatches: params.inputPatches,
    outputPatches: params.outputPatches,
    eventItems: params.eventItems,
    assignments: params.assignments,
    containerOverrides: params.containerOverrides,
    categories: params.categories,
    models: params.models,
    units: params.units,
    bulkStock: params.bulkStock,
    connectorTypes: params.connectorTypes,
    standTypes: params.standTypes,
  });

  const validation = validateEventPatches({
    acts: params.acts,
    devices: params.devices,
    inputPatches: params.inputPatches,
    outputPatches: params.outputPatches,
    models: params.models,
    rollup,
    connectorTypes: params.connectorTypes,
    signalTypes: params.signalTypes,
  });

  return {
    acts: params.acts,
    devices: params.devices,
    inputPatches: params.inputPatches,
    outputPatches: params.outputPatches,
    rollup,
    validation,
  };
}

/** Loads and computes the complete `EventPatchSheetPayload` (rows + rollup + validation) for an event. */
export function loadEventPatchSheet(
  db: DatabaseAdapter,
  event: StageEvent,
): EventPatchSheetPayload {
  const { acts, devices, inputPatches, outputPatches } = loadEventPatchRows(db, event.id);
  const graph = loadCatalogGraph(db, false);
  const items = db.orm.select().from(eventItems).where(eq(eventItems.eventId, event.id)).all();
  const assignments = db.orm
    .select()
    .from(eventUnitAssignments)
    .where(eq(eventUnitAssignments.eventId, event.id))
    .all();
  const containerOverrides = db.orm
    .select()
    .from(eventContainerOverrides)
    .where(eq(eventContainerOverrides.eventId, event.id))
    .all();
  const connectors = db.orm.select().from(connectorTypes).all();
  const signals = db.orm.select().from(signalTypes).all();
  const stands = db.orm.select().from(standTypes).all();

  return computeEventPatchSheetFromData({
    event,
    acts,
    devices,
    inputPatches,
    outputPatches,
    eventItems: items,
    assignments,
    containerOverrides,
    categories: graph.categories,
    models: graph.models,
    units: graph.units,
    bulkStock: graph.bulkStock,
    connectorTypes: connectors,
    signalTypes: signals,
    standTypes: stands,
  });
}

function remapRoutingHops(
  hops: VersionedList<PatchRoutingHop>,
  deviceMap: ReadonlyMap<string, string>,
): VersionedList<PatchRoutingHop> {
  if (!hops.items.length) return { schemaVersion: 1, items: [] };
  return {
    schemaVersion: 1,
    items: hops.items
      .filter((h) => deviceMap.has(h.deviceId))
      .map((h) => ({
        ...h,
        deviceId: deviceMap.get(h.deviceId)!,
      })),
  };
}

/**
 * Clones all acts, multi-hop patch devices, and input/output patch rows from `srcEventId`
 * into `dstEventId` inside an active Drizzle transaction, preserving all internal references.
 */
export function cloneEventPatchData(
  tx: Parameters<Parameters<DatabaseAdapter['orm']['transaction']>[0]>[0],
  srcEventId: string,
  dstEventId: string,
  now: string,
  clearActSetTimes = false,
): void {
  const srcActs = tx
    .select()
    .from(eventActs)
    .where(eq(eventActs.eventId, srcEventId))
    .orderBy(asc(eventActs.sortOrder))
    .all();
  if (srcActs.length === 0) {
    // Still check devices in case an event had devices configured before creating acts
    const srcDevsOnly = tx
      .select()
      .from(eventPatchDevices)
      .where(eq(eventPatchDevices.eventId, srcEventId))
      .all();
    if (srcDevsOnly.length === 0) return;
  }

  const actMap = new Map<string, string>();
  for (const act of srcActs) {
    const nextId = createId();
    actMap.set(act.id, nextId);
    tx.insert(eventActs)
      .values({
        id: nextId,
        eventId: dstEventId,
        name: act.name,
        actKind: act.actKind,
        sortOrder: act.sortOrder,
        setStartAt: clearActSetTimes ? null : act.setStartAt,
        setEndAt: clearActSetTimes ? null : act.setEndAt,
        notes: act.notes,
        createdAt: now,
      })
      .run();
  }

  // Clone devices in two passes so self-referential upstreamDeviceId FKs are satisfied in any order
  const srcDevices = tx
    .select()
    .from(eventPatchDevices)
    .where(eq(eventPatchDevices.eventId, srcEventId))
    .orderBy(asc(eventPatchDevices.sortOrder))
    .all();
  const deviceMap = new Map<string, string>();
  for (const dev of srcDevices) {
    const nextId = createId();
    deviceMap.set(dev.id, nextId);
    tx.insert(eventPatchDevices)
      .values({
        id: nextId,
        eventId: dstEventId,
        role: dev.role,
        label: dev.label,
        modelId: dev.modelId,
        assignedUnitId: dev.assignedUnitId,
        upstreamDeviceId: null,
        upstreamStartChannel: dev.upstreamStartChannel,
        upstreamReturnStartChannel: dev.upstreamReturnStartChannel,
        trunkLengthFt: dev.trunkLengthFt,
        sortOrder: dev.sortOrder,
        notes: dev.notes,
        createdAt: now,
      })
      .run();
  }
  for (const dev of srcDevices) {
    if (!dev.upstreamDeviceId) continue;
    const mappedId = deviceMap.get(dev.id);
    const mappedUpstream = deviceMap.get(dev.upstreamDeviceId) ?? null;
    if (mappedId && mappedUpstream) {
      tx.update(eventPatchDevices)
        .set({ upstreamDeviceId: mappedUpstream })
        .where(eq(eventPatchDevices.id, mappedId))
        .run();
    }
  }

  // Clone input patches (two-pass for basePatchId and sharedStandWithPatchId self-FKs)
  const srcInputs = tx
    .select()
    .from(eventInputPatches)
    .where(eq(eventInputPatches.eventId, srcEventId))
    .orderBy(asc(eventInputPatches.channelNumber), asc(eventInputPatches.sortOrder))
    .all();
  const inputMap = new Map<string, string>();
  for (const inp of srcInputs) {
    const mappedAct = actMap.get(inp.actId);
    if (!mappedAct) continue;
    const nextId = createId();
    inputMap.set(inp.id, nextId);
    tx.insert(eventInputPatches)
      .values({
        id: nextId,
        eventId: dstEventId,
        actId: mappedAct,
        channelNumber: inp.channelNumber,
        sourceName: inp.sourceName,
        gearModelId: inp.gearModelId,
        gearOwner: inp.gearOwner,
        phantom48v: inp.phantom48v,
        standType: inp.standType,
        standNote: inp.standNote,
        sharedStandWithPatchId: null,
        standOwner: inp.standOwner,
        entryDeviceId: inp.entryDeviceId ? (deviceMap.get(inp.entryDeviceId) ?? null) : null,
        entryChannel: inp.entryChannel,
        routingHops: remapRoutingHops(inp.routingHops, deviceMap),
        mixerDeviceId: inp.mixerDeviceId ? (deviceMap.get(inp.mixerDeviceId) ?? null) : null,
        mixerChannel: inp.mixerChannel,
        signalType: inp.signalType,
        cableModelId: inp.cableModelId,
        cableLengthFt: inp.cableLengthFt,
        changeoverMode: inp.changeoverMode,
        basePatchId: null,
        overrideAction: inp.overrideAction,
        notes: inp.notes,
        sortOrder: inp.sortOrder,
      })
      .run();
  }
  for (const inp of srcInputs) {
    const mappedId = inputMap.get(inp.id);
    if (!mappedId) continue;
    const mappedBase = inp.basePatchId ? (inputMap.get(inp.basePatchId) ?? null) : null;
    const mappedShared = inp.sharedStandWithPatchId
      ? (inputMap.get(inp.sharedStandWithPatchId) ?? null)
      : null;
    if (mappedBase || mappedShared) {
      tx.update(eventInputPatches)
        .set({ basePatchId: mappedBase, sharedStandWithPatchId: mappedShared })
        .where(eq(eventInputPatches.id, mappedId))
        .run();
    }
  }

  // Clone output patches (two-pass for basePatchId self-FK)
  const srcOutputs = tx
    .select()
    .from(eventOutputPatches)
    .where(eq(eventOutputPatches.eventId, srcEventId))
    .orderBy(asc(eventOutputPatches.outputNumber), asc(eventOutputPatches.sortOrder))
    .all();
  const outputMap = new Map<string, string>();
  for (const out of srcOutputs) {
    const mappedAct = actMap.get(out.actId);
    if (!mappedAct) continue;
    const nextId = createId();
    outputMap.set(out.id, nextId);
    tx.insert(eventOutputPatches)
      .values({
        id: nextId,
        eventId: dstEventId,
        actId: mappedAct,
        outputNumber: out.outputNumber,
        busName: out.busName,
        mixerDeviceId: out.mixerDeviceId ? (deviceMap.get(out.mixerDeviceId) ?? null) : null,
        mixerOutputLabel: out.mixerOutputLabel,
        routingHops: remapRoutingHops(out.routingHops, deviceMap),
        returnDeviceId: out.returnDeviceId ? (deviceMap.get(out.returnDeviceId) ?? null) : null,
        returnChannel: out.returnChannel,
        destinationLabel: out.destinationLabel,
        destinationModelId: out.destinationModelId,
        destinationOwner: out.destinationOwner,
        signalType: out.signalType,
        cableModelId: out.cableModelId,
        cableLengthFt: out.cableLengthFt,
        changeoverMode: out.changeoverMode,
        basePatchId: null,
        overrideAction: out.overrideAction,
        notes: out.notes,
        sortOrder: out.sortOrder,
      })
      .run();
  }
  for (const out of srcOutputs) {
    if (!out.basePatchId) continue;
    const mappedId = outputMap.get(out.id);
    const mappedBase = outputMap.get(out.basePatchId) ?? null;
    if (mappedId && mappedBase) {
      tx.update(eventOutputPatches)
        .set({ basePatchId: mappedBase })
        .where(eq(eventOutputPatches.id, mappedId))
        .run();
    }
  }
}

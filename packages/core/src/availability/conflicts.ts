// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event availability & conflict evaluator combining sweep-line concurrency (`C1`),
 * raw-end overdue checks (`P9`), container exclusions (`A4`), blocking issues, and
 * non-blocking loose-bulk trunk warnings (`N6`).
 */

import { expandPlannedEventContainers } from '../containers/expand-event.js';
import { effectiveEventWindow, windowsOverlap } from '../dates.js';
import type { AssetUnit, BulkStock, ItemModel, UnitIssue } from '../types/catalog.js';
import type {
  EventContainerOverride,
  EventItem,
  EventUnitAssignment,
  StageEvent,
} from '../types/events.js';
import { maxConcurrentDemand, type DemandInterval } from './sweep-line.js';

/** Severity of an event availability finding. */
export type ConflictSeverity = 'error' | 'warning';

/** Structured availability or health conflict on an event. */
export interface EventConflict {
  readonly kind:
    | 'unit_double_booked'
    | 'model_stock_shortfall'
    | 'unit_unavailable_status'
    | 'unit_open_issue'
    | 'event_overdue'
    | 'loose_bulk_requires_trunk';
  readonly severity: ConflictSeverity;
  readonly message: string;
  readonly modelId?: string;
  readonly unitId?: string;
  readonly conflictingEventIds?: readonly string[];
  readonly peakDemand?: number;
  readonly availableSupply?: number;
  readonly overdueSince?: string;
}

/** Inputs required by `evaluateEventConflicts`. */
export interface EvaluateEventConflictsInput {
  readonly targetEventId: string;
  readonly nowIso: string;
  readonly turnaroundBufferHours?: number;
  readonly events: readonly StageEvent[];
  readonly eventItems: readonly EventItem[];
  readonly assignments: readonly EventUnitAssignment[];
  readonly containerOverrides: readonly EventContainerOverride[];
  readonly models: readonly ItemModel[];
  readonly units: readonly AssetUnit[];
  readonly bulkStock: readonly BulkStock[];
  readonly issues: readonly UnitIssue[];
}

function isReservingStatus(status: StageEvent['status']): boolean {
  return (
    status === 'planned' || status === 'packing' || status === 'packed' || status === 'on_site'
  );
}

function formatStatusWords(status: string): string {
  return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Evaluates all unit-level, model-level (sweep-line), health, overdue, and loose-bulk
 * conflicts for `targetEventId` at injected `nowIso`.
 */
export function evaluateEventConflicts(input: EvaluateEventConflictsInput): EventConflict[] {
  const targetEvent = input.events.find((e) => e.id === input.targetEventId);
  if (!targetEvent || !isReservingStatus(targetEvent.status)) {
    return [];
  }

  const bufferHours = input.turnaroundBufferHours ?? 0;
  const targetWin = effectiveEventWindow(targetEvent, input.nowIso, bufferHours);
  const conflicts: EventConflict[] = [];

  if (targetWin.isOverdue) {
    conflicts.push({
      kind: 'event_overdue',
      severity: 'warning',
      overdueSince: targetWin.rawEnd,
      message: `Event "${targetEvent.name}" is past its scheduled return time.`,
    });
  }

  const modelsById = new Map<string, ItemModel>(input.models.map((m) => [m.id, m]));
  const unitsById = new Map<string, AssetUnit>(input.units.map((u) => [u.id, u]));

  const openIssuesByUnit = new Map<string, UnitIssue[]>();
  for (const iss of input.issues) {
    if (iss.status !== 'open') continue;
    const list = openIssuesByUnit.get(iss.unitId) ?? [];
    list.push(iss);
    openIssuesByUnit.set(iss.unitId, list);
  }

  const isUnitHealthy = (u: AssetUnit): boolean => {
    if (u.status !== 'available') return false;
    return !(openIssuesByUnit.get(u.id) ?? []).some((iss) => iss.severity === 'blocking');
  };
  const isTargetRepair = targetEvent.eventKind === 'repair';
  const activeEvents = input.events.filter((e) => isReservingStatus(e.status));
  const eventWindowById = new Map<string, ReturnType<typeof effectiveEventWindow>>();
  const overlappingEvents: StageEvent[] = [];

  for (const ev of activeEvents) {
    const win = effectiveEventWindow(ev, input.nowIso, bufferHours);
    eventWindowById.set(ev.id, win);
    if (
      ev.id === targetEvent.id ||
      windowsOverlap(targetWin.start, targetWin.effectiveEnd, win.start, win.effectiveEnd)
    ) {
      overlappingEvents.push(ev);
    }
  }

  // Per event, collect effective unitIds and model demand quantities (including planned container children).
  const unitEventWindows = new Map<
    string,
    Array<{ eventId: string; start: string; end: string }>
  >();
  const modelIntervals = new Map<string, DemandInterval[]>();
  const targetLooseBulkDemand = new Map<string, number>();
  const targetBoundUnits = new Map<string, EventUnitAssignment | null>();
  const consumedRepairUnitIds = new Set<string>();

  for (const ev of overlappingEvents) {
    const win = eventWindowById.get(ev.id)!;
    const evItems = input.eventItems.filter((i) => i.eventId === ev.id);
    const evAssignments = input.assignments.filter((a) => a.eventId === ev.id);
    const evOverrides = input.containerOverrides.filter((o) => o.eventId === ev.id);

    const demandByModel = new Map<string, number>();
    const unitIds = new Set<string>();

    const assignedByItemId = new Map<string, number>();
    for (const a of evAssignments) {
      unitIds.add(a.unitId);
      assignedByItemId.set(a.eventItemId, (assignedByItemId.get(a.eventItemId) ?? 0) + 1);
      if (ev.id === targetEvent.id) {
        targetBoundUnits.set(a.unitId, a);
      }
    }

    for (const item of evItems) {
      const effectiveQty = Math.max(item.quantity, assignedByItemId.get(item.id) ?? 0);
      demandByModel.set(item.modelId, (demandByModel.get(item.modelId) ?? 0) + effectiveQty);
      const model = modelsById.get(item.modelId);
      if (
        ev.id === targetEvent.id &&
        model &&
        model.trackingMode !== 'serialized' &&
        item.source !== 'container_child'
      ) {
        targetLooseBulkDemand.set(
          item.modelId,
          (targetLooseBulkDemand.get(item.modelId) ?? 0) + item.quantity,
        );
      }
    }

    if (ev.status === 'planned') {
      const expanded = expandPlannedEventContainers({
        eventId: ev.id,
        eventItems: evItems,
        assignments: evAssignments,
        overrides: evOverrides,
        units: input.units,
        bulkStock: input.bulkStock,
      });
      for (const cu of expanded.childUnits) {
        unitIds.add(cu.unit.id);
        demandByModel.set(cu.unit.modelId, (demandByModel.get(cu.unit.modelId) ?? 0) + 1);
        if (ev.id === targetEvent.id && !targetBoundUnits.has(cu.unit.id)) {
          targetBoundUnits.set(cu.unit.id, null);
        }
      }
      for (const cb of expanded.childBulk) {
        demandByModel.set(
          cb.bulkStock.modelId,
          (demandByModel.get(cb.bulkStock.modelId) ?? 0) + cb.bulkStock.quantity,
        );
      }
    }

    // Repair events taking needs_repair / blocking-issue units do not consume healthy stock supply.
    if (ev.eventKind === 'repair') {
      const overlapsTarget = windowsOverlap(
        targetWin.start,
        targetWin.effectiveEnd,
        win.start,
        win.effectiveEnd,
      );
      for (const uid of unitIds) {
        const u = unitsById.get(uid);
        if (u && !isUnitHealthy(u) && u.status !== 'missing' && u.status !== 'retired') {
          const cur = demandByModel.get(u.modelId) ?? 0;
          if (cur > 0) {
            demandByModel.set(u.modelId, cur - 1);
            if (overlapsTarget) consumedRepairUnitIds.add(uid);
          }
        }
      }
    }

    for (const uid of unitIds) {
      const list = unitEventWindows.get(uid) ?? [];
      list.push({ eventId: ev.id, start: win.start, end: win.effectiveEnd });
      unitEventWindows.set(uid, list);
    }

    for (const [modelId, quantity] of demandByModel.entries()) {
      if (quantity <= 0) continue;
      const list = modelIntervals.get(modelId) ?? [];
      list.push({ eventId: ev.id, start: win.start, end: win.effectiveEnd, quantity });
      modelIntervals.set(modelId, list);
    }
  }

  // 1. Unit double-booking, health status, and open issue checks for target event's bound units.
  for (const [unitId, assignment] of targetBoundUnits.entries()) {
    const unit = unitsById.get(unitId);
    const occurrences = unitEventWindows.get(unitId) ?? [];
    const conflictingIds = occurrences
      .filter(
        (o) =>
          o.eventId !== targetEvent.id &&
          windowsOverlap(targetWin.start, targetWin.effectiveEnd, o.start, o.end),
      )
      .map((o) => o.eventId);

    if (conflictingIds.length > 0) {
      conflicts.push({
        kind: 'unit_double_booked',
        severity: 'error',
        unitId,
        modelId: unit?.modelId,
        conflictingEventIds: conflictingIds,
        message: `Unit ${unit?.assetTag ?? unitId} is already reserved on overlapping event(s).`,
      });
    }

    if (
      unit &&
      unit.status !== 'available' &&
      !(isTargetRepair && unit.status === 'needs_repair')
    ) {
      conflicts.push({
        kind: 'unit_unavailable_status',
        severity: 'error',
        unitId,
        modelId: unit.modelId,
        message: `Unit ${unit.assetTag} has status "${formatStatusWords(unit.status)}".`,
      });
    }

    const unitIssues = openIssuesByUnit.get(unitId) ?? [];
    for (const iss of unitIssues) {
      if (isTargetRepair && iss.severity === 'blocking') continue;
      const isBlocking =
        iss.severity === 'blocking' && !(assignment?.overrideBlockingIssue ?? false);
      conflicts.push({
        kind: 'unit_open_issue',
        severity: isBlocking ? 'error' : 'warning',
        unitId,
        modelId: unit?.modelId,
        message: `Unit ${unit?.assetTag ?? unitId} has open ${iss.severity} issue: ${iss.title}`,
      });
    }
  }

  // 2. Model-level exact sweep-line stock shortfall checks (C1).
  const targetModelIds = new Set<string>();
  for (const [modelId, ivs] of modelIntervals.entries()) {
    if (ivs.some((iv) => iv.eventId === targetEvent.id)) {
      targetModelIds.add(modelId);
    }
  }

  for (const modelId of targetModelIds) {
    const model = modelsById.get(modelId);
    if (!model) continue;

    let supply = 0;
    if (model.trackingMode === 'serialized') {
      for (const u of input.units) {
        if (u.modelId !== modelId) continue;
        if (isTargetRepair) {
          if (
            !consumedRepairUnitIds.has(u.id) &&
            (u.status === 'available' || u.status === 'needs_repair')
          ) {
            supply++;
          }
        } else if (isUnitHealthy(u)) {
          supply++;
        }
      }
    } else {
      for (const pool of input.bulkStock) {
        if (pool.modelId === modelId) supply += pool.quantity;
      }
    }

    const sweep = maxConcurrentDemand(
      modelIntervals.get(modelId) ?? [],
      targetWin.start,
      targetWin.effectiveEnd,
    );

    if (sweep.peakDemand > supply) {
      const otherEventIds = sweep.peakEventIds.filter((id) => id !== targetEvent.id);
      let message = `${model.name}: peak concurrent demand (${sweep.peakDemand}) exceeds available stock (${supply}).`;
      if (otherEventIds.length === 0 && model.trackingMode === 'serialized') {
        const unavailable = input.units.filter((u) => {
          if (u.modelId !== modelId || u.status === 'retired') return false;
          if (isTargetRepair) return u.status === 'missing';
          const hasBlocking = (openIssuesByUnit.get(u.id) ?? []).some(
            (iss) => iss.severity === 'blocking',
          );
          return u.status !== 'available' || hasBlocking;
        });
        if (unavailable.length > 0) {
          const totalActive = supply + unavailable.length;
          const reasons = unavailable
            .map((u) => {
              const label =
                u.status !== 'available' ? formatStatusWords(u.status) : 'Blocking Issue';
              return `${label}: ${u.assetTag}`;
            })
            .join(', ');
          message = `${model.name}: ${unavailable.length} of ${totalActive} unit${totalActive === 1 ? '' : 's'} unavailable (${reasons}).`;
        } else {
          message = `${model.name}: need ${sweep.peakDemand}, only ${supply} in stock.`;
        }
      }
      conflicts.push({
        kind: 'model_stock_shortfall',
        severity: 'error',
        modelId,
        peakDemand: sweep.peakDemand,
        availableSupply: supply,
        conflictingEventIds: otherEventIds,
        message,
      });
    }

    // Non-blocking warning if loose bulk demand exceeds non-container stock (N6).
    const looseDemand = targetLooseBulkDemand.get(modelId) ?? 0;
    if (looseDemand > 0 && model.trackingMode !== 'serialized') {
      const looseSupply = input.bulkStock
        .filter((b) => b.modelId === modelId && b.containerUnitId === null)
        .reduce((sum, b) => sum + b.quantity, 0);
      if (looseDemand > looseSupply && looseDemand <= supply) {
        conflicts.push({
          kind: 'loose_bulk_requires_trunk',
          severity: 'warning',
          modelId,
          peakDemand: looseDemand,
          availableSupply: looseSupply,
          message: `${model.name}: loose demand (${looseDemand}) exceeds loose stock (${looseSupply}); requires pulling from a container/trunk.`,
        });
      }
    }
  }

  return conflicts;
}

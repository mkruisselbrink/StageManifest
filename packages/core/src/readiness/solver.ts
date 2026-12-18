// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event cable, accessory, power, and wireless RF readiness solver powered by
 * exact Edmonds-Karp bipartite b-matching.
 */

import { expandPlannedEventContainers } from '../containers/expand-event.js';
import { deriveInterconnectCapabilities } from '../interconnect/capabilities.js';
import {
  buildWirelessCompatibilityMap,
  type WirelessFamilyRecord,
} from '../rf/wireless-families.js';
import { getEffectiveUnitSpecs } from '../specs/effective-specs.js';
import type { AssetUnit, BulkStock, ItemModel } from '../types/catalog.js';
import type {
  EventContainerOverride,
  EventItem,
  EventRequirementOverride,
  EventUnitAssignment,
  StageEvent,
} from '../types/events.js';
import {
  solveBipartiteAllocation,
  type FlowAllocation,
  type FlowDemandNode,
  type FlowSupplyNode,
} from './max-flow.js';
import { getRequirementLabel, wirelessIemTxKind, wirelessMicRxKind } from './vocabulary.js';

/** Candidate inventory model suggested to cover a readiness shortfall. */
export interface ReadinessCandidateModel {
  readonly modelId: string;
  readonly modelName: string;
  readonly capacityPerUnit: number;
  readonly availableQuantity: number;
  /** Additional requirements introduced per 1 unit if this candidate is added. */
  readonly introducesRequirements: readonly {
    readonly kind: string;
    readonly label: string;
    readonly quantity: number;
  }[];
}

/** Readiness status for a single requirement kind on an event. */
export interface RequirementReadinessItem {
  readonly kind: string;
  readonly label: string;
  readonly rawNeeded: number;
  readonly internallySatisfied: number;
  readonly waived: number;
  readonly netNeeded: number;
  readonly covered: number;
  readonly shortfall: number;
  readonly allocations: readonly FlowAllocation[];
  readonly candidateModels: readonly ReadinessCandidateModel[];
  readonly totalCandidateCapacityAvailable: number;
}

/** Complete readiness report for an event. */
export interface EventReadinessReport {
  readonly eventId: string;
  readonly isReady: boolean;
  readonly items: readonly RequirementReadinessItem[];
  /** Legacy cable requirement kinds superseded by exact Patch List cable runs (Two-Tier Readiness). */
  readonly supersededKinds?: readonly string[];
}

/** Inputs required by `solveEventReadiness`. */
export interface SolveEventReadinessInput {
  readonly event: StageEvent;
  readonly eventItems: readonly EventItem[];
  readonly assignments: readonly EventUnitAssignment[];
  readonly containerOverrides: readonly EventContainerOverride[];
  readonly waivers: readonly EventRequirementOverride[];
  readonly models: readonly ItemModel[];
  readonly units: readonly AssetUnit[];
  readonly bulkStock: readonly BulkStock[];
  /** Optional pre-computed available inventory counts by `modelId` during this event window. */
  readonly availableQuantityByModelId?: ReadonlyMap<string, number>;
  /** Optional cable requirement kinds superseded by explicit Patch List runs (Two-Tier Readiness). */
  readonly supersededRequirementKinds?: ReadonlySet<string>;
  /** Cable requirement kinds (or raw signal types for non-legacy signals) with missing/too-short Patch List runs. */
  readonly supersededShortfalls?: ReadonlySet<string>;
  /** Optional wireless family taxonomy records for cross-compatible family matching (e.g. EW-D + EW-DX). */
  readonly wirelessFamilies?: readonly WirelessFamilyRecord[];
}

interface EffectiveGearEntry {
  readonly key: string;
  readonly model: ItemModel;
  readonly unit: AssetUnit | null;
  readonly quantity: number;
  readonly parentContainerUnitId: string | null;
}

function collectEffectiveGear(
  input: SolveEventReadinessInput,
  modelsById: ReadonlyMap<string, ItemModel>,
  unitsById: ReadonlyMap<string, AssetUnit>,
): EffectiveGearEntry[] {
  const entries: EffectiveGearEntry[] = [];
  const assignmentsByItemId = new Map<string, EventUnitAssignment[]>();
  for (const a of input.assignments) {
    if (a.eventId !== input.event.id) continue;
    const list = assignmentsByItemId.get(a.eventItemId) ?? [];
    list.push(a);
    assignmentsByItemId.set(a.eventItemId, list);
  }

  for (const item of input.eventItems) {
    if (item.eventId !== input.event.id) continue;
    const model = modelsById.get(item.modelId);
    if (!model) continue;

    if (model.trackingMode === 'serialized') {
      const assigned = assignmentsByItemId.get(item.id) ?? [];
      for (const a of assigned) {
        const u = unitsById.get(a.unitId) ?? null;
        entries.push({
          key: `unit:${a.unitId}`,
          model,
          unit: u,
          quantity: 1,
          parentContainerUnitId: a.packContainerUnitId ?? u?.parentUnitId ?? null,
        });
      }
      const unassignedCount = Math.max(0, item.quantity - assigned.length);
      if (unassignedCount > 0) {
        entries.push({
          key: `item:${item.id}:unassigned`,
          model,
          unit: null,
          quantity: unassignedCount,
          parentContainerUnitId: item.packContainerUnitId,
        });
      }
    } else {
      entries.push({
        key: `item:${item.id}`,
        model,
        unit: null,
        quantity: item.quantity,
        parentContainerUnitId: item.packContainerUnitId,
      });
    }
  }

  // While `planned`, dynamically expand container children not yet materialized.
  if (input.event.status === 'planned') {
    const expanded = expandPlannedEventContainers({
      eventId: input.event.id,
      eventItems: input.eventItems,
      assignments: input.assignments,
      overrides: input.containerOverrides,
      units: input.units,
      bulkStock: input.bulkStock,
    });

    for (const cu of expanded.childUnits) {
      const model = modelsById.get(cu.unit.modelId);
      if (!model) continue;
      entries.push({
        key: `expanded-unit:${cu.unit.id}`,
        model,
        unit: cu.unit,
        quantity: 1,
        parentContainerUnitId: cu.packContainerUnitId,
      });
    }
    for (const cb of expanded.childBulk) {
      const model = modelsById.get(cb.bulkStock.modelId);
      if (!model) continue;
      entries.push({
        key: `expanded-bulk:${cb.bulkStock.id}`,
        model,
        unit: null,
        quantity: cb.bulkStock.quantity,
        parentContainerUnitId: cb.packContainerUnitId,
      });
    }
  }

  return entries;
}

/**
 * Solves event cable, accessory, power, and wireless RF readiness with zero double-counting.
 */
export function solveEventReadiness(input: SolveEventReadinessInput): EventReadinessReport {
  const modelsById = new Map<string, ItemModel>(input.models.map((m) => [m.id, m]));
  const unitsById = new Map<string, AssetUnit>(input.units.map((u) => [u.id, u]));

  const gear = collectEffectiveGear(input, modelsById, unitsById);

  // Build remaining internal provision budgets per packed container unit (R4).
  const internalBudgetByContainer = new Map<string, Map<string, number>>();
  const compatMap =
    input.wirelessFamilies && input.wirelessFamilies.length > 0
      ? buildWirelessCompatibilityMap(input.wirelessFamilies)
      : undefined;

  for (const entry of gear) {
    if (!entry.unit || entry.model.providesInternally.items.length === 0) continue;
    const budget = new Map<string, number>();
    for (const prov of entry.model.providesInternally.items) {
      const cap = prov.capacity ?? Number.POSITIVE_INFINITY;
      budget.set(prov.kind, (budget.get(prov.kind) ?? 0) + cap);
    }
    internalBudgetByContainer.set(entry.unit.id, budget);
  }

  const consumeInternalProvision = (
    startContainerId: string | null,
    kind: string,
    needed: number,
  ): number => {
    let remaining = needed;
    let cursor = startContainerId;
    const seen = new Set<string>();
    while (cursor && remaining > 0 && !seen.has(cursor)) {
      seen.add(cursor);
      const budget = internalBudgetByContainer.get(cursor);
      const avail = budget?.get(kind) ?? 0;
      if (avail > 0) {
        const used = Math.min(avail, remaining);
        budget!.set(kind, avail - used);
        remaining -= used;
      }
      cursor = unitsById.get(cursor)?.parentUnitId ?? null;
    }
    return needed - remaining;
  };

  const rawNeededByKind = new Map<string, number>();
  const internalByKind = new Map<string, number>();
  const labelByKind = new Map<string, string>();
  const supplies: FlowSupplyNode[] = [];

  const addDemand = (
    kind: string,
    qty: number,
    satisfiableInternally: boolean,
    parentContainerUnitId: string | null,
    label?: string,
  ): void => {
    if (qty <= 0) return;
    rawNeededByKind.set(kind, (rawNeededByKind.get(kind) ?? 0) + qty);
    if (label && !labelByKind.has(kind)) {
      labelByKind.set(kind, label);
    }
    if (satisfiableInternally && parentContainerUnitId) {
      const satisfied = consumeInternalProvision(parentContainerUnitId, kind, qty);
      if (satisfied > 0) {
        internalByKind.set(kind, (internalByKind.get(kind) ?? 0) + satisfied);
      }
    }
  };

  for (const entry of gear) {
    // 1. Explicit model requirements
    for (const req of entry.model.requirements.items) {
      addDemand(
        req.kind,
        req.quantity * entry.quantity,
        Boolean(req.satisfiableInternally),
        entry.parentContainerUnitId,
        req.label,
      );
    }

    // 2. Explicit model capabilities
    const explicitSupplyKinds = new Set<string>();
    entry.model.provides.items.forEach((cap, idx) => {
      const satisfiesKinds = [cap.kind, ...(cap.satisfiesKinds ?? [])];
      for (const k of satisfiesKinds) explicitSupplyKinds.add(k);
      supplies.push({
        id: `${entry.key}:cap:${idx}`,
        capacity: cap.capacity * entry.quantity,
        satisfiesKinds,
      });
    });

    // 3. Derived capabilities from structured InterconnectSpec (deduped against explicit provides)
    const specs = getEffectiveUnitSpecs(entry.model, entry.unit);
    for (const cap of deriveInterconnectCapabilities(specs.interconnect)) {
      if (explicitSupplyKinds.has(cap.kind)) continue;
      supplies.push({
        id: `${entry.key}:interconnect:${cap.kind}`,
        capacity: cap.capacity * entry.quantity,
        satisfiesKinds: [cap.kind],
      });
    }

    // 4. Derived role- & family-aware wireless mic/IEM pairing
    if (specs.wirelessType === 'mic-tx') {
      const kind = wirelessMicRxKind(specs.systemFamily, specs.band, compatMap);
      if (kind) addDemand(kind, entry.quantity, false, null);
    } else if (specs.wirelessType === 'mic-rx') {
      const kind = wirelessMicRxKind(specs.systemFamily, specs.band, compatMap);
      if (kind) {
        const ch = Math.max(1, specs.rfChannelCount ?? 1);
        supplies.push({
          id: `${entry.key}:wireless-mic-rx`,
          capacity: ch * entry.quantity,
          satisfiesKinds: [kind],
        });
      }
    } else if (specs.wirelessType === 'iem-rx') {
      const kind = wirelessIemTxKind(specs.systemFamily, specs.band, compatMap);
      if (kind) addDemand(kind, entry.quantity, false, null);
    } else if (specs.wirelessType === 'iem-tx') {
      const kind = wirelessIemTxKind(specs.systemFamily, specs.band, compatMap);
      if (kind) {
        const ch = Math.max(1, specs.rfChannelCount ?? 1);
        supplies.push({
          id: `${entry.key}:wireless-iem-tx`,
          capacity: ch * entry.quantity,
          satisfiesKinds: [kind],
        });
      }
    }
  }

  const waiverByKind = new Map<string, number>();
  for (const w of input.waivers) {
    if (w.eventId !== input.event.id) continue;
    waiverByKind.set(
      w.requirementKind,
      (waiverByKind.get(w.requirementKind) ?? 0) + w.waivedQuantity,
    );
  }

  const superseded = input.supersededRequirementKinds ?? new Set<string>();
  const allKinds = Array.from(rawNeededByKind.keys())
    .filter((k) => !superseded.has(k))
    .sort();
  const appliedSupersededKinds = Array.from(rawNeededByKind.keys())
    .filter((k) => superseded.has(k))
    .sort();
  const demandNodes: FlowDemandNode[] = allKinds.map((kind) => {
    const raw = rawNeededByKind.get(kind) ?? 0;
    const internal = internalByKind.get(kind) ?? 0;
    const waived = waiverByKind.get(kind) ?? 0;
    return { kind, needed: Math.max(0, raw - internal - waived) };
  });

  const flowResult = solveBipartiteAllocation(supplies, demandNodes);

  // Default inventory counts if caller didn't supply window-aware availability.
  const defaultAvailByModel = new Map<string, number>();
  if (!input.availableQuantityByModelId) {
    for (const u of input.units) {
      if (u.status === 'available') {
        defaultAvailByModel.set(u.modelId, (defaultAvailByModel.get(u.modelId) ?? 0) + 1);
      }
    }
    for (const b of input.bulkStock) {
      defaultAvailByModel.set(b.modelId, (defaultAvailByModel.get(b.modelId) ?? 0) + b.quantity);
    }
  }
  const availMap = input.availableQuantityByModelId ?? defaultAvailByModel;

  const items: RequirementReadinessItem[] = demandNodes.map((dn) => {
    const rawNeeded = rawNeededByKind.get(dn.kind) ?? 0;
    const internallySatisfied = internalByKind.get(dn.kind) ?? 0;
    const waived = waiverByKind.get(dn.kind) ?? 0;
    const covered = flowResult.coveredByKind.get(dn.kind) ?? 0;
    const shortfall = Math.max(0, dn.needed - covered);
    const allocations = flowResult.allocations.filter((a) => a.demandKind === dn.kind);

    const candidateModels: ReadinessCandidateModel[] = [];
    for (const model of input.models) {
      if (model.archivedAt !== null) continue;
      const capEntry = model.provides.items.find(
        (c) => c.kind === dn.kind || (c.satisfiesKinds?.includes(dn.kind) ?? false),
      );
      let capacityPerUnit = capEntry?.capacity ?? 0;
      if (capacityPerUnit === 0) {
        const derivedCap = deriveInterconnectCapabilities(model.specs.interconnect).find(
          (c) => c.kind === dn.kind,
        );
        if (derivedCap) {
          capacityPerUnit = derivedCap.capacity;
        }
      }
      if (capacityPerUnit === 0) {
        // Also match wireless receivers/IEM transmitters by model specs
        if (
          model.specs.wirelessType === 'mic-rx' &&
          wirelessMicRxKind(model.specs.systemFamily, model.specs.band, compatMap) === dn.kind
        ) {
          capacityPerUnit = Math.max(1, model.specs.rfChannelCount ?? 1);
        } else if (
          model.specs.wirelessType === 'iem-tx' &&
          wirelessIemTxKind(model.specs.systemFamily, model.specs.band, compatMap) === dn.kind
        ) {
          capacityPerUnit = Math.max(1, model.specs.rfChannelCount ?? 1);
        }
      }
      if (capacityPerUnit <= 0) continue;

      const availableQuantity = availMap.get(model.id) ?? 0;
      candidateModels.push({
        modelId: model.id,
        modelName: model.name,
        capacityPerUnit,
        availableQuantity,
        introducesRequirements: model.requirements.items.map((r) => ({
          kind: r.kind,
          label: getRequirementLabel(r.kind, r.label),
          quantity: r.quantity,
        })),
      });
    }

    candidateModels.sort(
      (a, b) =>
        b.availableQuantity * b.capacityPerUnit - a.availableQuantity * a.capacityPerUnit ||
        a.modelName.localeCompare(b.modelName),
    );

    const totalCandidateCapacityAvailable = candidateModels.reduce(
      (sum, c) => sum + c.availableQuantity * c.capacityPerUnit,
      0,
    );

    return {
      kind: dn.kind,
      label: getRequirementLabel(dn.kind, labelByKind.get(dn.kind)),
      rawNeeded,
      internallySatisfied,
      waived,
      netNeeded: dn.needed,
      covered,
      shortfall,
      allocations,
      candidateModels,
      totalCandidateCapacityAvailable,
    };
  });

  const hasSupersededShortfalls = (input.supersededShortfalls?.size ?? 0) > 0;

  return {
    eventId: input.event.id,
    isReady: items.every((i) => i.shortfall === 0) && !hasSupersededShortfalls,
    items,
    ...(appliedSupersededKinds.length > 0 ? { supersededKinds: appliedSupersededKinds } : {}),
  };
}

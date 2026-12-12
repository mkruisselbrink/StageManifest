// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Cross-act peak inventory, event-level stand, and length-aware cable run rollup solver
 * (`computeEventPatchRollup`), including Two-Tier Cable Readiness suppression derivation.
 */

import { expandPlannedEventContainers } from '../containers/expand-event.js';
import { DEFAULT_CONNECTOR_TYPES } from '../interconnect/defaults.js';
import type { ConnectorTypeRecord } from '../interconnect/types.js';
import { formatStandTypeLabel } from '../specs/schema-registry.js';
import type { AssetUnit, BulkStock, Category, ItemModel } from '../types/catalog.js';
import type {
  EventContainerOverride,
  EventItem,
  EventUnitAssignment,
  StageEvent,
} from '../types/events.js';
import type { StandType } from '../types/specs.js';
import { resolveEffectiveActPatches } from './effective-patch.js';
import { evaluatePatchCableRuns } from './rollup-cables.js';
import type {
  EventAct,
  EventInputPatch,
  EventOutputPatch,
  EventPatchDevice,
  EventPatchRollup,
  PatchGearDemandItem,
  PatchStandDemandItem,
} from './types.js';

/** Inputs required by `computeEventPatchRollup`. */
export interface ComputeEventPatchRollupInput {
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
  readonly connectorTypes?: readonly ConnectorTypeRecord[];
}

function collectPackedQtyByModel(input: ComputeEventPatchRollupInput): Map<string, number> {
  const byModel = new Map<string, number>();
  for (const item of input.eventItems) {
    if (item.eventId !== input.event.id) continue;
    byModel.set(item.modelId, (byModel.get(item.modelId) ?? 0) + item.quantity);
  }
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
      byModel.set(cu.unit.modelId, (byModel.get(cu.unit.modelId) ?? 0) + 1);
    }
    for (const cb of expanded.childBulk) {
      byModel.set(
        cb.bulkStock.modelId,
        (byModel.get(cb.bulkStock.modelId) ?? 0) + cb.bulkStock.quantity,
      );
    }
  }
  return byModel;
}

function collectWarehouseAvailByModel(
  units: readonly AssetUnit[],
  bulkStock: readonly BulkStock[],
): Map<string, number> {
  const byModel = new Map<string, number>();
  for (const u of units) {
    if (u.status === 'available') {
      byModel.set(u.modelId, (byModel.get(u.modelId) ?? 0) + 1);
    }
  }
  for (const b of bulkStock) {
    byModel.set(b.modelId, (byModel.get(b.modelId) ?? 0) + b.quantity);
  }
  return byModel;
}

/**
 * Aggregates cross-act peak gear demand (`devices + shared_house + sum(dedicated) + max(reusable)`),
 * event-level stand demand (skipping handheld & `sharedStandWithPatchId` rows), and length-aware
 * multi-hop cable & trunk run verification for an event.
 */
export function computeEventPatchRollup(input: ComputeEventPatchRollupInput): EventPatchRollup {
  const connectorTypes = input.connectorTypes ?? DEFAULT_CONNECTOR_TYPES;
  const modelsById = new Map(input.models.map((m) => [m.id, m]));
  const categoriesById = new Map(input.categories.map((c) => [c.id, c]));
  const devicesById = new Map(input.devices.map((d) => [d.id, d]));
  const packedByModel = collectPackedQtyByModel(input);
  const warehouseByModel = collectWarehouseAvailByModel(input.units, input.bulkStock);

  const resolvedAll = resolveEffectiveActPatches(
    input.acts,
    input.devices,
    input.inputPatches,
    input.outputPatches,
  );
  const regularActs = resolvedAll.filter((r) => r.act.actKind === 'act');
  const evaluatedActs = regularActs.length > 0 ? regularActs : resolvedAll;

  let totalActiveInputsPeak = 0;
  let totalActiveOutputsPeak = 0;

  // --- 1. Peak Gear Demand ---
  const deviceCountByModel = new Map<string, number>();
  for (const d of input.devices) {
    deviceCountByModel.set(d.modelId, (deviceCountByModel.get(d.modelId) ?? 0) + 1);
  }

  const sharedGearKeysByModel = new Map<string, Set<string>>();
  const dedicatedGearByModel = new Map<string, number>();
  const dedicatedBaseGearSeen = new Set<string>();
  const reusablePeakByModel = new Map<string, number>();
  const gearBreakdownByModel = new Map<string, Array<{ actName: string; qty: number }>>();

  // --- 2. Peak Stand Demand ---
  type StandBucket = StandType | 'custom';
  const sharedStandKeys = new Map<StandBucket, Set<string>>();
  const dedicatedStand = new Map<StandBucket, number>();
  const dedicatedBaseStandSeen = new Set<string>();
  const reusableStandPeak = new Map<StandBucket, number>();
  const standNotes = new Map<StandBucket, Set<string>>();
  const standBreakdown = new Map<StandBucket, Array<{ actName: string; qty: number }>>();

  for (const actEntry of evaluatedActs) {
    const activeInputs = actEntry.inputs.filter((e) => e.isActive);
    const activeOutputs = actEntry.outputs.filter((e) => e.isActive);
    totalActiveInputsPeak = Math.max(totalActiveInputsPeak, activeInputs.length);
    totalActiveOutputsPeak = Math.max(totalActiveOutputsPeak, activeOutputs.length);

    const actReusableGear = new Map<string, number>();
    const actTotalGear = new Map<string, number>();
    const actReusableStand = new Map<StandBucket, number>();
    const actTotalStand = new Map<StandBucket, number>();

    const recordGear = (
      modelId: string,
      mode: 'reusable' | 'shared_house' | 'dedicated_prewired',
      sharedIdentityKey: string,
      inheritedBaseKey: string | null,
    ) => {
      actTotalGear.set(modelId, (actTotalGear.get(modelId) ?? 0) + 1);
      if (mode === 'shared_house') {
        const set = sharedGearKeysByModel.get(modelId) ?? new Set<string>();
        set.add(sharedIdentityKey);
        sharedGearKeysByModel.set(modelId, set);
      } else if (mode === 'dedicated_prewired') {
        if (inheritedBaseKey) {
          if (dedicatedBaseGearSeen.has(inheritedBaseKey)) return;
          dedicatedBaseGearSeen.add(inheritedBaseKey);
        }
        dedicatedGearByModel.set(modelId, (dedicatedGearByModel.get(modelId) ?? 0) + 1);
      } else {
        actReusableGear.set(modelId, (actReusableGear.get(modelId) ?? 0) + 1);
      }
    };

    for (const eff of activeInputs) {
      const p = eff.patch;
      const sharedGearKey = eff.basePatch
        ? `base:${eff.basePatch.id}`
        : `slot:${p.channelNumber}:${p.gearModelId ?? ''}`;
      const inheritedBaseKey =
        eff.origin === 'inherited_base' && eff.basePatch ? `in:${eff.basePatch.id}` : null;
      if (p.gearModelId && p.gearOwner === 'ours') {
        recordGear(p.gearModelId, p.changeoverMode, `in:${sharedGearKey}`, inheritedBaseKey);
      }

      if (p.standOwner === 'ours' && p.standType !== 'none' && !p.sharedStandWithPatchId) {
        const bucket = p.standType as StandBucket;
        const sharedStandKey = eff.basePatch
          ? `base:${eff.basePatch.id}`
          : `slot:${p.channelNumber}:${bucket}`;
        actTotalStand.set(bucket, (actTotalStand.get(bucket) ?? 0) + 1);
        if (p.standNote.trim()) {
          const nSet = standNotes.get(bucket) ?? new Set<string>();
          nSet.add(p.standNote.trim());
          standNotes.set(bucket, nSet);
        }
        if (p.changeoverMode === 'shared_house') {
          const sSet = sharedStandKeys.get(bucket) ?? new Set<string>();
          sSet.add(`stand:${sharedStandKey}`);
          sharedStandKeys.set(bucket, sSet);
        } else if (p.changeoverMode === 'dedicated_prewired') {
          if (inheritedBaseKey) {
            if (!dedicatedBaseStandSeen.has(inheritedBaseKey)) {
              dedicatedBaseStandSeen.add(inheritedBaseKey);
              dedicatedStand.set(bucket, (dedicatedStand.get(bucket) ?? 0) + 1);
            }
          } else {
            dedicatedStand.set(bucket, (dedicatedStand.get(bucket) ?? 0) + 1);
          }
        } else {
          actReusableStand.set(bucket, (actReusableStand.get(bucket) ?? 0) + 1);
        }
      }
    }

    for (const eff of activeOutputs) {
      const p = eff.patch;
      const sharedOutKey = eff.basePatch
        ? `base:${eff.basePatch.id}`
        : `slot:${p.outputNumber}:${p.destinationModelId ?? ''}`;
      const inheritedBaseKey =
        eff.origin === 'inherited_base' && eff.basePatch ? `out:${eff.basePatch.id}` : null;
      if (p.destinationModelId && p.destinationOwner === 'ours') {
        recordGear(p.destinationModelId, p.changeoverMode, `out:${sharedOutKey}`, inheritedBaseKey);
      }
    }

    for (const [mid, qty] of actReusableGear) {
      reusablePeakByModel.set(mid, Math.max(reusablePeakByModel.get(mid) ?? 0, qty));
    }
    for (const [mid, qty] of actTotalGear) {
      const list = gearBreakdownByModel.get(mid) ?? [];
      list.push({ actName: actEntry.act.name, qty });
      gearBreakdownByModel.set(mid, list);
    }
    for (const [st, qty] of actReusableStand) {
      reusableStandPeak.set(st, Math.max(reusableStandPeak.get(st) ?? 0, qty));
    }
    for (const [st, qty] of actTotalStand) {
      const list = standBreakdown.get(st) ?? [];
      list.push({ actName: actEntry.act.name, qty });
      standBreakdown.set(st, list);
    }
  }

  // Finalize Gear Demand list
  const allGearModelIds = new Set<string>([
    ...deviceCountByModel.keys(),
    ...sharedGearKeysByModel.keys(),
    ...dedicatedGearByModel.keys(),
    ...reusablePeakByModel.keys(),
  ]);
  const gearDemand: PatchGearDemandItem[] = [];
  for (const modelId of allGearModelIds) {
    const model = modelsById.get(modelId);
    const devQty = deviceCountByModel.get(modelId) ?? 0;
    const sharedQty = sharedGearKeysByModel.get(modelId)?.size ?? 0;
    const dedicatedQty = dedicatedGearByModel.get(modelId) ?? 0;
    const reusableQty = reusablePeakByModel.get(modelId) ?? 0;
    const peakNeededQty = devQty + sharedQty + dedicatedQty + reusableQty;
    if (peakNeededQty <= 0) continue;
    const packedQty = packedByModel.get(modelId) ?? 0;
    const parts: string[] = [];
    if (devQty > 0) parts.push(`${devQty} patch device${devQty === 1 ? '' : 's'}`);
    if (sharedQty > 0) parts.push(`${sharedQty} shared house`);
    if (dedicatedQty > 0) parts.push(`${dedicatedQty} dedicated pre-wired`);
    if (reusableQty > 0) parts.push(`${reusableQty} peak reusable`);
    gearDemand.push({
      modelId,
      modelName: model?.name ?? modelId,
      categoryName: model ? (categoriesById.get(model.categoryId)?.name ?? null) : null,
      peakNeededQty,
      packedQty,
      deltaToAdd: Math.max(0, peakNeededQty - packedQty),
      breakdown: gearBreakdownByModel.get(modelId) ?? [],
      reason: parts.join(' + '),
    });
  }
  gearDemand.sort((a, b) => b.deltaToAdd - a.deltaToAdd || a.modelName.localeCompare(b.modelName));

  // Finalize Stand Demand list
  const standCatIds = new Set(
    input.categories.filter((c) => c.specSchemaKey === 'stand').map((c) => c.id),
  );
  const allStandModels = input.models.filter((m) => standCatIds.has(m.categoryId));
  const activeStandModels = allStandModels.filter((m) => m.archivedAt === null);
  const allStandTypes = new Set<StandBucket>([
    ...sharedStandKeys.keys(),
    ...dedicatedStand.keys(),
    ...reusableStandPeak.keys(),
  ]);
  const standDemand: PatchStandDemandItem[] = [];
  for (const st of allStandTypes) {
    const peakNeededQty =
      (sharedStandKeys.get(st)?.size ?? 0) +
      (dedicatedStand.get(st) ?? 0) +
      (reusableStandPeak.get(st) ?? 0);
    if (peakNeededQty <= 0) continue;
    const candidates = activeStandModels
      .map((m) => ({
        modelId: m.id,
        modelName: m.name,
        availableQty: warehouseByModel.get(m.id) ?? 0,
        packedQty: packedByModel.get(m.id) ?? 0,
        exactMatch: st !== 'custom' && m.specs.standType === st,
      }))
      .sort(
        (a, b) =>
          (a.exactMatch === b.exactMatch ? 0 : a.exactMatch ? -1 : 1) ||
          b.availableQty - a.availableQty ||
          a.modelName.localeCompare(b.modelName),
      );
    // Count all packed matching stands (including soft-archived models still packed on this event)
    const packedMatchingQty =
      st === 'custom'
        ? 0
        : allStandModels
            .filter((m) => m.specs.standType === st)
            .reduce((sum, m) => sum + (packedByModel.get(m.id) ?? 0), 0);
    standDemand.push({
      standType: st,
      label: formatStandTypeLabel(st),
      peakNeededQty,
      packedMatchingQty,
      deltaToAdd: st === 'custom' ? 0 : Math.max(0, peakNeededQty - packedMatchingQty),
      notes: [...(standNotes.get(st) ?? [])],
      breakdown: standBreakdown.get(st) ?? [],
      candidateStandModels: candidates,
    });
  }
  standDemand.sort((a, b) => b.deltaToAdd - a.deltaToAdd || a.label.localeCompare(b.label));

  // --- 3. Multi-Hop Cable & Trunk Runs ---
  const { cableRuns, cableDemand, supersededCableRequirementKinds, supersededCableShortfallKinds } =
    evaluatePatchCableRuns({
      evaluatedActs,
      devices: input.devices,
      models: input.models,
      modelsById,
      devicesById,
      packedByModel,
      warehouseByModel,
      connectorTypes,
    });

  return {
    eventId: input.event.id,
    totalActiveInputsPeak,
    totalActiveOutputsPeak,
    gearDemand,
    standDemand,
    cableRuns,
    cableDemand,
    supersededCableRequirementKinds,
    supersededCableShortfallKinds,
  };
}

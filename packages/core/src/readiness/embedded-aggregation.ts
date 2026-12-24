// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Aggregates `EventDemandSummary` payloads from embedded `stageplot` / `speakersim`
 * documents into reconciled model demands, length-aware physical cable run matches,
 * Two-Tier capability overrides, preflight diagnostics, and unlinked/unknown advisories.
 */

import {
  matchCableRunsToInventory,
  type CableRunDemand,
  type ConnectorTypeRecord,
  type InventoryCableSupply,
} from 'stagebus/interconnect';
import type { WirelessCompatibilityMap } from '../rf/wireless-families.js';
import type { ItemModel } from '../types/catalog.js';
import {
  isKnownReadinessCapabilityKind,
  type EmbedAppKind,
  type EmbeddedCableRunStatus,
  type EmbeddedModelDemandStatus,
  type EmbeddedPreflightHighlight,
  type EmbeddedPreflightSummary,
  type EmbeddedReadinessAdvisory,
  type EmbeddedSummaryInput,
} from '../types/embedded-docs.js';
import { wirelessIemTxKind, wirelessMicRxKind } from './vocabulary.js';

const WIRELESS_TOKEN_RE = /^wireless-(mic-rx|iem-tx):([^:]+):([^:]+)$/;

/** Inputs for `aggregateEmbeddedReadiness`. */
export interface AggregateEmbeddedReadinessInput {
  readonly embeddedSummaries: readonly EmbeddedSummaryInput[];
  readonly packedQtyByModelId: ReadonlyMap<string, number>;
  readonly modelsById: ReadonlyMap<string, ItemModel>;
  readonly cableSupply: readonly InventoryCableSupply[];
  readonly connectorTypes: readonly ConnectorTypeRecord[];
  readonly compatMap?: WirelessCompatibilityMap;
}

/** Aggregated readiness data derived from embedded document summaries. */
export interface EmbeddedAggregationResult {
  readonly embeddedModelDemands: readonly EmbeddedModelDemandStatus[];
  readonly embeddedCableRuns: readonly EmbeddedCableRunStatus[];
  readonly embeddedAdvisories: readonly EmbeddedReadinessAdvisory[];
  readonly embeddedPreflight: EmbeddedPreflightSummary;
  readonly capabilityDemandsByKind: ReadonlyMap<
    string,
    { readonly quantity: number; readonly label?: string }
  >;
  readonly supersededRequirementKinds: ReadonlySet<string>;
  readonly supersededShortfalls: ReadonlySet<string>;
}

function normalizeCapabilityKind(kind: string, compatMap?: WirelessCompatibilityMap): string {
  if (!compatMap) return kind;
  const match = WIRELESS_TOKEN_RE.exec(kind);
  if (!match) return kind;
  const [, role, family, band] = match;
  if (role === 'mic-rx') {
    return wirelessMicRxKind(family, band, compatMap) ?? kind;
  }
  return wirelessIemTxKind(family, band, compatMap) ?? kind;
}

interface ModelDemandBucket {
  readonly byAppKind: Map<EmbedAppKind, number>;
  domainGroup?: string;
}

interface ExpandedRunMeta {
  readonly docId: string;
  readonly docLabel: string;
  readonly appKind: EmbedAppKind;
  readonly originalRunId: string;
  readonly readinessKind?: string;
  readonly demand: CableRunDemand;
}

/**
 * Reconciles `linkedModelDemands` (summing within the same `appKind` and taking `max()`
 * across distinct `appKind`s sharing a `domainGroup`), expands `cableRunDemands`, runs
 * `matchCableRunsToInventory`, and aggregates `capabilityDemands`, preflight, and advisories.
 */
export function aggregateEmbeddedReadiness(
  input: AggregateEmbeddedReadinessInput,
): EmbeddedAggregationResult {
  const modelBuckets = new Map<string, Map<string, ModelDemandBucket>>();
  const modelNameFallback = new Map<string, string>();
  const modelAppKinds = new Map<string, Set<EmbedAppKind>>();

  const expandedRuns: CableRunDemand[] = [];
  const runMetaByExpandedId = new Map<string, ExpandedRunMeta>();

  const perAppCapQty = new Map<EmbedAppKind, Map<string, number>>();
  const capLabelByKind = new Map<string, string>();
  const supersededRequirementKinds = new Set<string>();
  const supersededShortfalls = new Set<string>();

  const advisories: EmbeddedReadinessAdvisory[] = [];
  let errorCount = 0;
  let warningCount = 0;
  let infoCount = 0;
  const highlights: Array<
    EmbeddedPreflightHighlight & {
      readonly docId: string;
      readonly docLabel: string;
      readonly appKind: EmbedAppKind;
    }
  > = [];

  input.embeddedSummaries.forEach((summary, docIdx) => {
    const docId = summary.docId ?? `doc-${docIdx}`;
    const docLabel = summary.docLabel ?? summary.title;

    // 1. Linked model demands: sum within same appKind, max() across appKinds per domainGroup
    for (const demand of summary.linkedModelDemands) {
      if (demand.modelName && !modelNameFallback.has(demand.modelId)) {
        modelNameFallback.set(demand.modelId, demand.modelName);
      }
      const kinds = modelAppKinds.get(demand.modelId) ?? new Set<EmbedAppKind>();
      kinds.add(summary.appKind);
      modelAppKinds.set(demand.modelId, kinds);

      const byBucket = modelBuckets.get(demand.modelId) ?? new Map<string, ModelDemandBucket>();
      const bucketKey = demand.domainGroup
        ? `group:${demand.domainGroup}`
        : `app:${summary.appKind}`;
      let bucket = byBucket.get(bucketKey);
      if (!bucket) {
        bucket = { byAppKind: new Map(), domainGroup: demand.domainGroup };
        byBucket.set(bucketKey, bucket);
      }
      bucket.byAppKind.set(
        summary.appKind,
        (bucket.byAppKind.get(summary.appKind) ?? 0) + demand.quantity,
      );
      modelBuckets.set(demand.modelId, byBucket);
    }

    // 2. Physical cable run demands: expand quantity > 1 before matching
    const docCableRunKinds = new Set<string>();
    for (const run of summary.cableRunDemands) {
      if (run.readinessKind?.trim()) {
        docCableRunKinds.add(
          normalizeCapabilityKind(run.readinessKind.trim(), input.compatMap).toLowerCase(),
        );
      }
      const qty = Math.max(1, Math.floor(run.quantity ?? 1));
      for (let idx = 0; idx < qty; idx++) {
        const expandedId = `${docId}:${run.id}#${idx}`;
        const expandedDemand: CableRunDemand = {
          id: expandedId,
          label: run.label,
          signalType: run.signalType,
          requiredLengthFt: run.requiredLengthFt,
          sourceConnectorType: run.sourceConnectorType,
          destinationConnectorType: run.destinationConnectorType,
          ...(run.preferredModelId !== undefined ? { preferredModelId: run.preferredModelId } : {}),
        };
        expandedRuns.push(expandedDemand);
        runMetaByExpandedId.set(expandedId, {
          docId,
          docLabel,
          appKind: summary.appKind,
          originalRunId: run.id,
          readinessKind: run.readinessKind,
          demand: expandedDemand,
        });
      }
    }

    // 3. Capability demands: surface unknown kinds, handle supersedesGenericKind, sum same appKind
    for (const cap of summary.capabilityDemands) {
      if (!isKnownReadinessCapabilityKind(cap.kind)) {
        advisories.push({
          docId,
          docLabel,
          appKind: summary.appKind,
          kind: 'unknown_capability',
          code: 'unknown_capability_kind',
          label: cap.label?.trim() || cap.kind,
          quantity: cap.quantity,
          reason: `Unrecognized capability kind "${cap.kind}"`,
        });
        continue;
      }

      const normKind = normalizeCapabilityKind(cap.kind, input.compatMap);
      if (cap.label?.trim() && !capLabelByKind.has(normKind)) {
        capLabelByKind.set(normKind, cap.label.trim());
      }

      if (cap.supersedesGenericKind) {
        supersededRequirementKinds.add(normKind);
        if (docCableRunKinds.has(normKind.toLowerCase())) {
          continue;
        }
      }

      const appMap = perAppCapQty.get(summary.appKind) ?? new Map<string, number>();
      appMap.set(normKind, (appMap.get(normKind) ?? 0) + cap.quantity);
      perAppCapQty.set(summary.appKind, appMap);
    }

    // 4. Preflight & unlinked advisories
    errorCount += summary.preflight.errorCount;
    warningCount += summary.preflight.warningCount;
    infoCount += summary.preflight.infoCount ?? 0;
    for (const h of summary.preflight.highlights) {
      highlights.push({ ...h, docId, docLabel, appKind: summary.appKind });
    }
    for (const adv of summary.unlinkedAdvisories) {
      advisories.push({
        docId,
        docLabel,
        appKind: summary.appKind,
        kind: 'unlinked_gear',
        code: 'unlinked_gear',
        label: adv.label,
        entityKind: adv.entityKind,
        ...(adv.actName ? { actName: adv.actName } : {}),
        ...(adv.reason ? { reason: adv.reason } : {}),
      });
    }
  });

  // Reconcile model demands
  const embeddedModelDemands: EmbeddedModelDemandStatus[] = [];
  for (const [modelId, byBucket] of modelBuckets.entries()) {
    let requiredQuantity = 0;
    let domainGroup: string | undefined;
    for (const bucket of byBucket.values()) {
      if (bucket.domainGroup && !domainGroup) {
        domainGroup = bucket.domainGroup;
      }
      let bucketMax = 0;
      for (const appSum of bucket.byAppKind.values()) {
        if (appSum > bucketMax) bucketMax = appSum;
      }
      requiredQuantity += bucketMax;
    }
    const packedQuantity = input.packedQtyByModelId.get(modelId) ?? 0;
    const shortfall = Math.max(0, requiredQuantity - packedQuantity);
    const modelName =
      input.modelsById.get(modelId)?.name ?? modelNameFallback.get(modelId) ?? modelId;
    const appKinds = Array.from(modelAppKinds.get(modelId) ?? []).sort();
    embeddedModelDemands.push({
      modelId,
      modelName,
      requiredQuantity,
      packedQuantity,
      shortfall,
      ...(domainGroup ? { domainGroup } : {}),
      appKinds,
    });
  }
  embeddedModelDemands.sort(
    (a, b) => a.modelName.localeCompare(b.modelName) || a.modelId.localeCompare(b.modelId),
  );

  // Match expanded cable runs against packed cable inventory
  const cableMatches =
    expandedRuns.length > 0
      ? matchCableRunsToInventory(expandedRuns, input.cableSupply, input.connectorTypes)
      : [];

  const embeddedCableRuns: EmbeddedCableRunStatus[] = cableMatches.map((m) => {
    const meta = runMetaByExpandedId.get(m.runId)!;
    if (m.status === 'missing' || m.status === 'too_short') {
      supersededShortfalls.add(meta.readinessKind ?? meta.demand.signalType);
    }
    return {
      docId: meta.docId,
      docLabel: meta.docLabel,
      appKind: meta.appKind,
      runId: m.runId,
      label: meta.demand.label,
      signalType: meta.demand.signalType,
      requiredLengthFt: meta.demand.requiredLengthFt,
      sourceConnectorType: meta.demand.sourceConnectorType,
      destinationConnectorType: meta.demand.destinationConnectorType,
      ...(meta.readinessKind ? { readinessKind: meta.readinessKind } : {}),
      status: m.status,
      matchedModelId: m.matchedModelId,
      matchedModelName: m.matchedModelName,
      allocatedLengthFt: m.allocatedLengthFt,
      longestAvailableFt: m.longestAvailableFt,
      connectorWarning: m.connectorWarning,
    };
  });

  // Sum capability demands across appKinds
  const capabilityDemandsByKind = new Map<
    string,
    { readonly quantity: number; readonly label?: string }
  >();
  for (const appMap of perAppCapQty.values()) {
    for (const [kind, qty] of appMap.entries()) {
      const prev = capabilityDemandsByKind.get(kind);
      const label = capLabelByKind.get(kind);
      capabilityDemandsByKind.set(kind, {
        quantity: (prev?.quantity ?? 0) + qty,
        ...(label ? { label } : {}),
      });
    }
  }

  return {
    embeddedModelDemands,
    embeddedCableRuns,
    embeddedAdvisories: advisories,
    embeddedPreflight: {
      documentCount: input.embeddedSummaries.length,
      errorCount,
      warningCount,
      infoCount,
      highlights,
    },
    capabilityDemandsByKind,
    supersededRequirementKinds,
    supersededShortfalls,
  };
}

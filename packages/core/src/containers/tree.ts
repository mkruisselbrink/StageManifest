// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Container/rack hierarchy builder, cycle/depth guard, and recursive weight & value rollups.
 */

import { getEffectiveUnitWeightGrams } from '../specs/effective-specs.js';
import type { AssetUnit, BulkStock, ItemModel } from '../types/catalog.js';

/** Maximum permitted nesting depth for `asset_units.parent_unit_id`. */
export const MAX_CONTAINER_DEPTH = 8;

/** Validation outcome for assigning `parentUnitId` on a serialized unit. */
export interface ParentAssignmentValidation {
  readonly ok: boolean;
  readonly reason?: 'self_parent' | 'cycle' | 'max_depth_exceeded' | 'missing_parent';
  readonly message?: string;
}

/** Recursive rollups computed for a container node and its descendants. */
export interface ContainerRollups {
  readonly unitCount: number;
  readonly bulkItemCount: number;
  readonly totalWeightGrams: number;
  readonly missingWeightCount: number;
  readonly totalValueCents: number;
}

/** Node in a hierarchical container/unit tree. */
export interface ContainerTreeNode {
  readonly unit: AssetUnit;
  readonly model: ItemModel | null;
  readonly childUnits: readonly ContainerTreeNode[];
  readonly bulkPools: readonly BulkStock[];
  readonly rollups: ContainerRollups;
}

/**
 * Validates that setting `unitId.parentUnitId = candidateParentId` introduces no
 * self-reference, cycle, or nesting deeper than `MAX_CONTAINER_DEPTH`.
 */
export function validateParentAssignment(
  unitId: string,
  candidateParentId: string | null,
  unitsById: ReadonlyMap<string, Pick<AssetUnit, 'id' | 'parentUnitId'>>,
): ParentAssignmentValidation {
  if (candidateParentId === null) {
    return { ok: true };
  }
  if (candidateParentId === unitId) {
    return {
      ok: false,
      reason: 'self_parent',
      message: 'A unit cannot be mounted inside itself.',
    };
  }
  if (!unitsById.has(candidateParentId)) {
    return {
      ok: false,
      reason: 'missing_parent',
      message: `Parent unit "${candidateParentId}" does not exist.`,
    };
  }

  // Walk upward from candidateParentId to ensure unitId is not an ancestor and depth is bounded.
  const visited = new Set<string>([unitId]);
  let cursor: string | null = candidateParentId;
  let ancestorDepth = 0;

  while (cursor !== null) {
    if (visited.has(cursor)) {
      return {
        ok: false,
        reason: 'cycle',
        message: 'Circular container nesting detected.',
      };
    }
    visited.add(cursor);
    ancestorDepth++;
    if (ancestorDepth > MAX_CONTAINER_DEPTH) {
      return {
        ok: false,
        reason: 'max_depth_exceeded',
        message: `Container nesting exceeds maximum depth of ${MAX_CONTAINER_DEPTH}.`,
      };
    }
    cursor = unitsById.get(cursor)?.parentUnitId ?? null;
  }

  // Also measure maximum subtree height under unitId so total depth stays <= MAX_CONTAINER_DEPTH.
  const childrenMap = new Map<string, string[]>();
  for (const u of unitsById.values()) {
    if (u.parentUnitId) {
      const list = childrenMap.get(u.parentUnitId) ?? [];
      list.push(u.id);
      childrenMap.set(u.parentUnitId, list);
    }
  }

  const subtreeHeight = (id: string, seen: Set<string>): number => {
    const kids = childrenMap.get(id);
    if (!kids || kids.length === 0) return 0;
    let maxH = 0;
    for (const kid of kids) {
      if (seen.has(kid)) continue;
      seen.add(kid);
      const h = 1 + subtreeHeight(kid, seen);
      if (h > maxH) maxH = h;
    }
    return maxH;
  };

  const totalDepth = ancestorDepth + subtreeHeight(unitId, new Set([unitId]));
  if (totalDepth > MAX_CONTAINER_DEPTH) {
    return {
      ok: false,
      reason: 'max_depth_exceeded',
      message: `Container nesting exceeds maximum depth of ${MAX_CONTAINER_DEPTH}.`,
    };
  }

  return { ok: true };
}

/**
 * Builds a forest of `ContainerTreeNode`s with recursive unit count, bulk count,
 * integer-gram weight, and integer-cent replacement/purchase value rollups.
 */
export function buildContainerTree(
  units: readonly AssetUnit[],
  bulkStock: readonly BulkStock[],
  modelsById: ReadonlyMap<string, ItemModel>,
): ContainerTreeNode[] {
  const unitMap = new Map<string, AssetUnit>();
  const childrenByParent = new Map<string | null, AssetUnit[]>();
  for (const u of units) {
    unitMap.set(u.id, u);
  }
  for (const u of units) {
    const parentKey = u.parentUnitId && unitMap.has(u.parentUnitId) ? u.parentUnitId : null;
    const list = childrenByParent.get(parentKey) ?? [];
    list.push(u);
    childrenByParent.set(parentKey, list);
  }

  const bulkByContainer = new Map<string, BulkStock[]>();
  for (const pool of bulkStock) {
    if (pool.containerUnitId && pool.quantity > 0) {
      const list = bulkByContainer.get(pool.containerUnitId) ?? [];
      list.push(pool);
      bulkByContainer.set(pool.containerUnitId, list);
    }
  }

  const buildNode = (unit: AssetUnit, trail: Set<string>): ContainerTreeNode => {
    const model = modelsById.get(unit.modelId) ?? null;
    const rawKids = childrenByParent.get(unit.id) ?? [];
    const childUnits: ContainerTreeNode[] = [];
    for (const kid of rawKids) {
      if (trail.has(kid.id)) continue;
      const nextTrail = new Set(trail);
      nextTrail.add(kid.id);
      childUnits.push(buildNode(kid, nextTrail));
    }

    const bulkPools = bulkByContainer.get(unit.id) ?? [];

    let unitCount = 1;
    let bulkItemCount = 0;
    let totalWeightGrams = 0;
    let missingWeightCount = 0;
    let totalValueCents = 0;

    const selfWeight = model ? getEffectiveUnitWeightGrams(model, unit) : unit.weightGramsOverride;
    if (selfWeight != null) {
      totalWeightGrams += selfWeight;
    } else {
      missingWeightCount++;
    }

    const selfValue = unit.purchaseCostCents ?? model?.defaultReplacementCostCents ?? 0;
    totalValueCents += selfValue;

    for (const pool of bulkPools) {
      bulkItemCount += pool.quantity;
      const bulkModel = modelsById.get(pool.modelId);
      if (bulkModel?.weightGrams != null) {
        totalWeightGrams += bulkModel.weightGrams * pool.quantity;
      } else {
        missingWeightCount += pool.quantity;
      }
      if (bulkModel?.defaultReplacementCostCents != null) {
        totalValueCents += bulkModel.defaultReplacementCostCents * pool.quantity;
      }
    }

    for (const child of childUnits) {
      unitCount += child.rollups.unitCount;
      bulkItemCount += child.rollups.bulkItemCount;
      totalWeightGrams += child.rollups.totalWeightGrams;
      missingWeightCount += child.rollups.missingWeightCount;
      totalValueCents += child.rollups.totalValueCents;
    }

    return {
      unit,
      model,
      childUnits,
      bulkPools,
      rollups: {
        unitCount,
        bulkItemCount,
        totalWeightGrams,
        missingWeightCount,
        totalValueCents,
      },
    };
  };

  const roots = childrenByParent.get(null) ?? [];
  return roots.map((root) => buildNode(root, new Set([root.id])));
}

/** Finds a `ContainerTreeNode` by `unitId` anywhere within a container forest. */
export function findContainerNode(
  nodes: readonly ContainerTreeNode[],
  unitId: string,
): ContainerTreeNode | null {
  for (const node of nodes) {
    if (node.unit.id === unitId) return node;
    const nested = findContainerNode(node.childUnits, unitId);
    if (nested) return nested;
  }
  return null;
}

/**
 * Returns the authoritative `ContainerTreeNode` (serialized `childUnits`,
 * positive-quantity `bulkPools`, and recursive `rollups`) for a single unit ID.
 */
export function getContainerNode(
  unitId: string,
  units: readonly AssetUnit[],
  bulkStock: readonly BulkStock[],
  modelsById: ReadonlyMap<string, ItemModel>,
): ContainerTreeNode | null {
  if (!unitId) return null;
  return findContainerNode(buildContainerTree(units, bulkStock, modelsById), unitId);
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Deterministic Edmonds-Karp max-flow solver for exact bipartite b-matching
 * between packed equipment capabilities and event requirement demands.
 */

/** Single packed supply node in the bipartite flow graph. */
export interface FlowSupplyNode {
  readonly id: string;
  readonly capacity: number;
  readonly satisfiesKinds: readonly string[];
}

/** Single demand kind node in the bipartite flow graph. */
export interface FlowDemandNode {
  readonly kind: string;
  readonly needed: number;
}

/** Concrete flow allocation assigned from one supply node to one demand kind. */
export interface FlowAllocation {
  readonly supplyId: string;
  readonly demandKind: string;
  readonly amount: number;
}

/** Result of solving the bipartite b-matching network. */
export interface BipartiteAllocationResult {
  readonly totalCovered: number;
  readonly coveredByKind: ReadonlyMap<string, number>;
  readonly allocations: readonly FlowAllocation[];
}

interface ResidualEdge {
  readonly to: number;
  readonly rev: number;
  cap: number;
}

/**
 * Computes an exact maximum-coverage allocation from `supplies` to `demands`
 * using Edmonds-Karp BFS augmenting paths (zero double-counting, deterministic).
 */
export function solveBipartiteAllocation(
  supplies: readonly FlowSupplyNode[],
  demands: readonly FlowDemandNode[],
): BipartiteAllocationResult {
  const activeSupplies = supplies.filter((s) => s.capacity > 0 && s.satisfiesKinds.length > 0);
  const activeDemands = demands.filter((d) => d.needed > 0);

  const demandIndexByKind = new Map<string, number>();
  activeDemands.forEach((d, idx) => demandIndexByKind.set(d.kind, idx));

  const S = activeSupplies.length;
  const D = activeDemands.length;
  const source = 0;
  const supplyOffset = 1;
  const demandOffset = 1 + S;
  const sink = 1 + S + D;
  const nodeCount = sink + 1;

  const adj: ResidualEdge[][] = Array.from({ length: nodeCount }, () => []);

  const addEdge = (from: number, to: number, cap: number): ResidualEdge => {
    const forward: ResidualEdge = { to, rev: adj[to].length, cap };
    const backward: ResidualEdge = { to: from, rev: adj[from].length, cap: 0 };
    adj[from].push(forward);
    adj[to].push(backward);
    return forward;
  };

  // Source -> Supply
  for (let i = 0; i < S; i++) {
    addEdge(source, supplyOffset + i, activeSupplies[i].capacity);
  }

  // Supply -> Demand (track forward edges to extract concrete allocations)
  const supplyDemandEdges: Array<{
    supplyId: string;
    demandKind: string;
    edge: ResidualEdge;
    initialCap: number;
  }> = [];

  for (let i = 0; i < S; i++) {
    const sup = activeSupplies[i];
    const seenKinds = new Set<string>();
    for (const kind of sup.satisfiesKinds) {
      if (seenKinds.has(kind)) continue;
      seenKinds.add(kind);
      const dIdx = demandIndexByKind.get(kind);
      if (dIdx === undefined) continue;
      const cap = Math.min(sup.capacity, activeDemands[dIdx].needed);
      const edge = addEdge(supplyOffset + i, demandOffset + dIdx, cap);
      supplyDemandEdges.push({ supplyId: sup.id, demandKind: kind, edge, initialCap: cap });
    }
  }

  // Demand -> Sink
  for (let j = 0; j < D; j++) {
    addEdge(demandOffset + j, sink, activeDemands[j].needed);
  }

  // Edmonds-Karp BFS augmenting paths
  let totalCovered = 0;
  while (true) {
    const parentNode = new Int32Array(nodeCount).fill(-1);
    const parentEdge = new Int32Array(nodeCount).fill(-1);
    const queue: number[] = [source];
    parentNode[source] = source;

    let head = 0;
    while (head < queue.length && parentNode[sink] === -1) {
      const u = queue[head++];
      const edges = adj[u];
      for (let eIdx = 0; eIdx < edges.length; eIdx++) {
        const e = edges[eIdx];
        if (e.cap > 0 && parentNode[e.to] === -1) {
          parentNode[e.to] = u;
          parentEdge[e.to] = eIdx;
          queue.push(e.to);
        }
      }
    }

    if (parentNode[sink] === -1) break;

    let push = Number.POSITIVE_INFINITY;
    for (let v = sink; v !== source; v = parentNode[v]) {
      const u = parentNode[v];
      const e = adj[u][parentEdge[v]];
      if (e.cap < push) push = e.cap;
    }

    for (let v = sink; v !== source; v = parentNode[v]) {
      const u = parentNode[v];
      const e = adj[u][parentEdge[v]];
      e.cap -= push;
      adj[v][e.rev].cap += push;
    }

    totalCovered += push;
  }

  const coveredByKind = new Map<string, number>();
  for (const d of demands) {
    coveredByKind.set(d.kind, 0);
  }

  const allocations: FlowAllocation[] = [];
  for (const rec of supplyDemandEdges) {
    const used = rec.initialCap - rec.edge.cap;
    if (used > 0) {
      allocations.push({ supplyId: rec.supplyId, demandKind: rec.demandKind, amount: used });
      coveredByKind.set(rec.demandKind, (coveredByKind.get(rec.demandKind) ?? 0) + used);
    }
  }

  return { totalCovered, coveredByKind, allocations };
}

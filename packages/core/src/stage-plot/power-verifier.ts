// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Port- and interconnect-driven AC electrical power tree verifier for Stage Plots.
 * Derives AC inlets, outlets, built-in cords, and multi-tap stringer taps directly
 * from `ItemModel.ports` and `ModelSpecs.interconnect`, sums continuous Watts/Amps
 * per circuit and pass-through distro, and checks 80% / 100% breaker & outlet limits.
 */

import { DEFAULT_CONNECTOR_TYPES } from '../interconnect/defaults.js';
import { checkConnectorMating } from '../interconnect/matcher.js';
import type { CableMidTap, ConnectorTypeRecord } from '../interconnect/types.js';
import type { ItemModel } from '../types/catalog.js';
import { getPortSignals } from '../interconnect/ports.js';
import {
  computeCableRunLengthBreakdown,
  interpolatePolylineAtDistance,
  resolveEndpointPosition,
} from './geometry.js';
import type {
  ComputedStringerTap,
  EffectiveStagePlot,
  PowerCircuitSummary,
  StageCableRun,
  StagePlotNode,
  StagePlotValidationIssue,
  StagePointFt,
} from './types.js';

/** Derived AC electrical profile for a catalog `ItemModel`. */
export interface ModelPowerProfile {
  readonly acPowerWatts: number | null;
  readonly acPowerAmps: number | null;
  readonly acMaxAmps: number | null;
  readonly inletConnectors: readonly string[];
  readonly outletConnectors: readonly string[];
  readonly outletCount: number;
  readonly builtInCordLengthFt: number | null;
  readonly midTaps: readonly CableMidTap[];
  readonly isPoweredDevice: boolean;
}

/** Extracts AC electrical draw, pass-through rating, inlets, outlets, and built-in cord from a model. */
export function extractModelPowerProfile(model: ItemModel): ModelPowerProfile {
  const specs = model.specs;
  const inletConnectors: string[] = [];
  const outletConnectors: string[] = [];
  let outletCount = 0;

  for (const port of model.ports.items) {
    const signals = getPortSignals(port);
    if (!signals.includes('power-ac')) continue;
    if (port.direction === 'in' || port.direction === 'bidirectional') {
      if (!inletConnectors.includes(port.connector)) inletConnectors.push(port.connector);
    }
    if (port.direction === 'out' || port.direction === 'bidirectional') {
      if (!outletConnectors.includes(port.connector)) outletConnectors.push(port.connector);
      outletCount += Math.max(1, port.count);
    }
  }

  let builtInCordLengthFt: number | null = null;
  let midTaps: readonly CableMidTap[] = [];
  const ic = specs.interconnect;
  if (ic && ic.signalTypes.includes('power-ac')) {
    for (const c of ic.endA.connectors) {
      if (!inletConnectors.includes(c.connectorType)) inletConnectors.push(c.connectorType);
    }
    for (const c of ic.endB.connectors) {
      if (!outletConnectors.includes(c.connectorType)) outletConnectors.push(c.connectorType);
      outletCount += Math.max(1, c.count);
    }
    if (ic.endA.form === 'flying' && ic.lengthFt != null && ic.lengthFt > 0) {
      builtInCordLengthFt = ic.lengthFt;
    }
    if (ic.midTaps && ic.midTaps.length > 0) {
      midTaps = ic.midTaps;
      for (const tap of ic.midTaps) {
        for (const c of tap.connectors) {
          if (!outletConnectors.includes(c.connectorType)) outletConnectors.push(c.connectorType);
          outletCount += Math.max(1, c.count);
        }
      }
    }
  }

  const legacyAcPowerWatts = (specs as unknown as Record<string, unknown>).acPowerWatts;
  const powerDrawWatts =
    specs.powerDrawWatts ?? (typeof legacyAcPowerWatts === 'number' ? legacyAcPowerWatts : null);
  const acPowerAmps = specs.acPowerAmps ?? null;
  const isPoweredDevice =
    Boolean(specs.powered) ||
    (powerDrawWatts != null && powerDrawWatts > 0) ||
    (acPowerAmps != null && acPowerAmps > 0) ||
    (inletConnectors.length > 0 && outletCount === 0);

  return {
    acPowerWatts: powerDrawWatts,
    acPowerAmps,
    acMaxAmps: specs.acMaxAmps ?? null,
    inletConnectors,
    outletConnectors,
    outletCount,
    builtInCordLengthFt,
    midTaps,
    isPoweredDevice,
  };
}

/** Computes effective continuous AC watts drawn by a single stage node at `voltage`. */
export function resolveNodePowerWatts(
  node: StagePlotNode,
  profile: ModelPowerProfile | null,
  voltage: number,
): number {
  if (node.manualPowerWatts != null && node.manualPowerWatts >= 0) {
    return node.manualPowerWatts;
  }
  if (!profile) return 0;
  if (profile.acPowerWatts != null && profile.acPowerWatts >= 0) return profile.acPowerWatts;
  if (profile.acPowerAmps != null && profile.acPowerAmps >= 0) {
    return Math.round(profile.acPowerAmps * voltage * 10) / 10;
  }
  return 0;
}

/** Computes tap coordinates along a multi-tap stringer power run. */
export function computeStringerTapsForRun(
  run: StageCableRun,
  cableModel: ItemModel | null,
  polyline: readonly StagePointFt[],
  usedByTapIndex: ReadonlyMap<number, number>,
): readonly ComputedStringerTap[] {
  const ic = cableModel?.specs.interconnect;
  if (!ic || !ic.midTaps || ic.midTaps.length === 0) return [];

  const taps: ComputedStringerTap[] = [];
  ic.midTaps.forEach((tap, idx) => {
    const pos = interpolatePolylineAtDistance(polyline, tap.offsetFt);
    const conn = tap.connectors[0]?.connectorType ?? 'nema-5-15-f';
    const count = tap.connectors.reduce((s, c) => s + Math.max(1, c.count), 0);
    taps.push({
      runId: run.id,
      tapIndex: idx,
      offsetFt: tap.offsetFt,
      xFt: pos.xFt,
      yFt: pos.yFt,
      connectorType: conn,
      outletCount: count,
      usedOutlets: usedByTapIndex.get(idx) ?? 0,
      isEndTap: false,
    });
  });

  const endOffset = ic.lengthFt ?? 0;
  const endPos =
    endOffset > 0
      ? interpolatePolylineAtDistance(polyline, endOffset)
      : (polyline[polyline.length - 1] ?? { xFt: 0, yFt: 0 });
  const endConn = ic.endB.connectors[0]?.connectorType ?? 'nema-5-15-f';
  const endCount = ic.endB.connectors.reduce((s, c) => s + Math.max(1, c.count), 0);
  if (endCount > 0) {
    taps.push({
      runId: run.id,
      tapIndex: taps.length,
      offsetFt: endOffset,
      xFt: endPos.xFt,
      yFt: endPos.yFt,
      connectorType: endConn,
      outletCount: endCount,
      usedOutlets: usedByTapIndex.get(taps.length) ?? 0,
      isEndTap: true,
    });
  }
  return taps;
}

/** Result of verifying AC electrical trees on a single effective Stage Plot. */
export interface StagePlotPowerVerificationResult {
  readonly circuits: readonly PowerCircuitSummary[];
  readonly issues: readonly StagePlotValidationIssue[];
  readonly tapsByRunId: ReadonlyMap<string, readonly ComputedStringerTap[]>;
  readonly builtInCordLengthByRunId: ReadonlyMap<string, number>;
  readonly connectorIssueByRunId: ReadonlyMap<string, string>;
}

/**
 * Verifies all AC power drops, power trees, multi-tap stringers, outlet limits,
 * connector mating, and 80%/100% circuit & pass-through amp loads for one act's Stage Plot.
 */
export function verifyStagePlotPower(
  effective: EffectiveStagePlot,
  modelsById: ReadonlyMap<string, ItemModel>,
  connectors: readonly ConnectorTypeRecord[] = DEFAULT_CONNECTOR_TYPES,
): StagePlotPowerVerificationResult {
  const issues: StagePlotValidationIssue[] = [];
  const circuits: PowerCircuitSummary[] = [];
  const tapsByRunId = new Map<string, readonly ComputedStringerTap[]>();
  const builtInCordLengthByRunId = new Map<string, number>();
  const connectorIssueByRunId = new Map<string, string>();

  const nodesById = new Map(effective.nodes.map((n) => [n.id, n]));
  const dropsById = new Map(effective.powerDrops.map((d) => [d.id, d]));
  const profilesByNodeId = new Map<string, ModelPowerProfile>();
  for (const node of effective.nodes) {
    const model = node.modelId ? modelsById.get(node.modelId) : undefined;
    if (model) profilesByNodeId.set(node.id, extractModelPowerProfile(model));
  }

  const powerRuns = effective.cableRuns.filter((r) => r.kind === 'power');
  const tapUsageByRun = new Map<string, Map<number, number>>();
  for (const run of powerRuns) {
    if (run.fromEndpoint.kind === 'run_tap') {
      const m = tapUsageByRun.get(run.fromEndpoint.runId) ?? new Map<number, number>();
      m.set(run.fromEndpoint.tapIndex, (m.get(run.fromEndpoint.tapIndex) ?? 0) + 1);
      tapUsageByRun.set(run.fromEndpoint.runId, m);
    }
  }

  // First pass: compute multi-tap stringer tap coordinates & check built-in cord lengths
  const tapPosByKey = new Map<string, StagePointFt>();
  for (const run of powerRuns) {
    if (run.fromEndpoint.kind === 'run_tap') continue;
    const startPos = resolveEndpointPosition(run.fromEndpoint, nodesById, dropsById);
    const endPos = resolveEndpointPosition(run.toEndpoint, nodesById, dropsById);
    if (!startPos || !endPos) continue;
    const cableModel = run.cableModelId ? (modelsById.get(run.cableModelId) ?? null) : null;
    const polyline: StagePointFt[] = [startPos, ...run.waypoints, endPos];
    const taps = computeStringerTapsForRun(
      run,
      cableModel,
      polyline,
      tapUsageByRun.get(run.id) ?? new Map(),
    );
    if (taps.length > 0) {
      tapsByRunId.set(run.id, taps);
      for (const tap of taps) {
        tapPosByKey.set(`${run.id}:${tap.tapIndex}`, { xFt: tap.xFt, yFt: tap.yFt });
        if (tap.usedOutlets > tap.outletCount) {
          issues.push({
            code: 'outlet_exceeded',
            severity: 'error',
            actId: effective.actId,
            actName: effective.actName,
            runId: run.id,
            message: `${run.label || 'Stringer'} tap @ ${tap.offsetFt} ft has ${tap.usedOutlets} loads plugged into ${tap.outletCount} outlet(s).`,
          });
        }
      }
    }
  }

  // Check built-in cord reach (corded power strips) and connector mating on drops/nodes
  const childrenByDrop = new Map<string, StageCableRun[]>();
  const childrenByNode = new Map<string, StageCableRun[]>();
  const childrenByRunTap = new Map<string, StageCableRun[]>();
  const poweredNodeIds = new Set<string>();

  for (const run of powerRuns) {
    poweredNodeIds.add(run.toEndpoint.id);
    if (run.fromEndpoint.kind === 'power_drop') {
      const list = childrenByDrop.get(run.fromEndpoint.id) ?? [];
      list.push(run);
      childrenByDrop.set(run.fromEndpoint.id, list);
    } else if (run.fromEndpoint.kind === 'node') {
      const list = childrenByNode.get(run.fromEndpoint.id) ?? [];
      list.push(run);
      childrenByNode.set(run.fromEndpoint.id, list);
    } else {
      const list = childrenByRunTap.get(run.fromEndpoint.runId) ?? [];
      list.push(run);
      childrenByRunTap.set(run.fromEndpoint.runId, list);
    }

    const toNode = nodesById.get(run.toEndpoint.id);
    const toProfile = toNode ? (profilesByNodeId.get(toNode.id) ?? null) : null;
    const startPos = resolveEndpointPosition(run.fromEndpoint, nodesById, dropsById, tapPosByKey);
    const endPos = resolveEndpointPosition(run.toEndpoint, nodesById, dropsById, tapPosByKey);

    if (startPos && endPos && toProfile?.builtInCordLengthFt != null) {
      builtInCordLengthByRunId.set(run.id, toProfile.builtInCordLengthFt);
      const breakdown = computeCableRunLengthBreakdown({
        startPoint: startPos,
        endPoint: endPos,
        waypoints: run.waypoints,
        startElevationFt: startPos.elevationFt,
        endElevationFt: endPos.elevationFt,
        verticalExtraFt: run.verticalExtraFt,
        slackPercent: run.slackPercent,
        slackFt: run.slackFt,
      });
      if (breakdown.roundedUpFt > toProfile.builtInCordLengthFt) {
        issues.push({
          code: 'built_in_cord_too_short',
          severity: 'error',
          actId: effective.actId,
          actName: effective.actName,
          runId: run.id,
          nodeId: toNode?.id,
          message: `${toNode?.label ?? 'Strip'} built-in cord is ${toProfile.builtInCordLengthFt} ft, but routed run needs ${breakdown.roundedUpFt} ft.`,
        });
      }
    }

    // Check wall-drop connector mating when a cable model or built-in strip plug is known
    if (run.fromEndpoint.kind === 'power_drop') {
      const drop = dropsById.get(run.fromEndpoint.id);
      const plugConn =
        (run.cableModelId
          ? modelsById.get(run.cableModelId)?.specs.interconnect?.endA.connectors[0]?.connectorType
          : undefined) ?? toProfile?.inletConnectors[0];
      if (drop && plugConn) {
        const mate = checkConnectorMating(drop.connectorType, plugConn, connectors);
        if (mate === 'incompatible') {
          const msg = `Drop "${drop.label}" (${drop.connectorType}) does not mate with ${plugConn}.`;
          connectorIssueByRunId.set(run.id, msg);
          issues.push({
            code: 'connector_mismatch',
            severity: 'error',
            actId: effective.actId,
            actName: effective.actName,
            runId: run.id,
            powerDropId: drop.id,
            message: msg,
          });
        } else if (mate === 'warn') {
          const msg = `Drop "${drop.label}" (${drop.connectorType}) mates with warning to ${plugConn}.`;
          connectorIssueByRunId.set(run.id, msg);
          issues.push({
            code: 'connector_warning',
            severity: 'warning',
            actId: effective.actId,
            actName: effective.actName,
            runId: run.id,
            powerDropId: drop.id,
            message: msg,
          });
        }
      }
    }
  }

  // Check outlet count on every power-distributing node (PDU, strip, link-thru speaker)
  for (const [nodeId, outgoing] of childrenByNode.entries()) {
    const node = nodesById.get(nodeId);
    const profile = profilesByNodeId.get(nodeId);
    if (node && profile && profile.outletCount > 0 && outgoing.length > profile.outletCount) {
      issues.push({
        code: 'outlet_exceeded',
        severity: 'error',
        actId: effective.actId,
        actName: effective.actName,
        nodeId: node.id,
        message: `${node.label} has ${outgoing.length} power runs plugged into ${profile.outletCount} available AC outlet(s).`,
      });
    }
  }

  // Traverse power tree from each Venue Power Drop
  for (const drop of effective.powerDrops) {
    const directRuns = childrenByDrop.get(drop.id) ?? [];
    if (directRuns.length > drop.outletCount) {
      issues.push({
        code: 'outlet_exceeded',
        severity: 'error',
        actId: effective.actId,
        actName: effective.actName,
        powerDropId: drop.id,
        message: `Venue drop "${drop.label}" has ${directRuns.length} cords plugged into ${drop.outletCount} wall outlet(s).`,
      });
    }

    const visited = new Set<string>();
    const downstreamIds: string[] = [];
    const downstreamLabels: string[] = [];

    const visitNode = (nodeId: string, stack: Set<string>): number => {
      if (stack.has(nodeId)) {
        issues.push({
          code: 'power_cycle',
          severity: 'error',
          actId: effective.actId,
          actName: effective.actName,
          nodeId,
          powerDropId: drop.id,
          message: `Circular AC power loop detected at "${nodesById.get(nodeId)?.label ?? nodeId}".`,
        });
        return 0;
      }
      if (visited.has(nodeId)) return 0;
      visited.add(nodeId);
      stack.add(nodeId);

      const node = nodesById.get(nodeId);
      const profile = profilesByNodeId.get(nodeId) ?? null;
      const ownWatts = node ? resolveNodePowerWatts(node, profile, drop.voltage) : 0;
      if (node) {
        downstreamIds.push(node.id);
        downstreamLabels.push(node.label);
      }

      let subtreeWatts = ownWatts;
      for (const childRun of childrenByNode.get(nodeId) ?? []) {
        subtreeWatts += visitRun(childRun, stack);
      }
      stack.delete(nodeId);

      // Check pass-through distro amp rating (`acMaxAmps`) on strips/PDUs/link-thru
      if (node && profile?.acMaxAmps != null && profile.acMaxAmps > 0 && drop.voltage > 0) {
        const amps = subtreeWatts / drop.voltage;
        if (amps > profile.acMaxAmps) {
          issues.push({
            code: 'distro_overload',
            severity: 'error',
            actId: effective.actId,
            actName: effective.actName,
            nodeId: node.id,
            powerDropId: drop.id,
            message: `${node.label} carries ${amps.toFixed(1)}A, exceeding its ${profile.acMaxAmps}A rating.`,
          });
        }
      }
      return subtreeWatts;
    };

    const visitRun = (run: StageCableRun, stack: Set<string>): number => {
      let runWatts = visitNode(run.toEndpoint.id, stack);
      for (const tapRun of childrenByRunTap.get(run.id) ?? []) {
        runWatts += visitRun(tapRun, stack);
      }
      // Check multi-tap stringer / extension cord `acMaxAmps` if assigned
      const cordModel = run.cableModelId ? modelsById.get(run.cableModelId) : undefined;
      const cordMaxAmps = cordModel?.specs.acMaxAmps ?? null;
      if (cordMaxAmps != null && cordMaxAmps > 0 && drop.voltage > 0) {
        const amps = runWatts / drop.voltage;
        if (amps > cordMaxAmps) {
          issues.push({
            code: 'distro_overload',
            severity: 'error',
            actId: effective.actId,
            actName: effective.actName,
            runId: run.id,
            powerDropId: drop.id,
            message: `${run.label || cordModel?.name || 'Power cable'} carries ${amps.toFixed(1)}A, exceeding its ${cordMaxAmps}A rating.`,
          });
        }
      }
      return runWatts;
    };

    let totalWatts = 0;
    for (const run of directRuns) {
      totalWatts += visitRun(run, new Set());
    }
    totalWatts = Math.round(totalWatts * 10) / 10;
    const totalAmps = drop.voltage > 0 ? Math.round((totalWatts / drop.voltage) * 100) / 100 : 0;
    const loadPercent =
      drop.breakerAmps > 0 ? Math.round((totalAmps / drop.breakerAmps) * 1000) / 10 : 0;
    const status: PowerCircuitSummary['status'] =
      loadPercent > 100 ? 'overload_100pct' : loadPercent >= 80 ? 'warning_80pct' : 'ok';

    if (status === 'overload_100pct') {
      issues.push({
        code: 'circuit_overload_100pct',
        severity: 'error',
        actId: effective.actId,
        actName: effective.actName,
        powerDropId: drop.id,
        message: `Circuit "${drop.label}" overloaded: ${totalAmps.toFixed(1)}A / ${drop.breakerAmps}A (${loadPercent.toFixed(0)}%, ${Math.round(totalWatts)}W).`,
      });
    } else if (status === 'warning_80pct') {
      issues.push({
        code: 'circuit_warning_80pct',
        severity: 'warning',
        actId: effective.actId,
        actName: effective.actName,
        powerDropId: drop.id,
        message: `Circuit "${drop.label}" above 80% continuous load: ${totalAmps.toFixed(1)}A / ${drop.breakerAmps}A (${loadPercent.toFixed(0)}%).`,
      });
    }

    circuits.push({
      actId: effective.actId,
      actName: effective.actName,
      powerDropId: drop.id,
      label: drop.label,
      circuitLabel: drop.circuitLabel,
      voltage: drop.voltage,
      breakerAmps: drop.breakerAmps,
      connectorType: drop.connectorType,
      outletCount: drop.outletCount,
      directUsedOutlets: directRuns.length,
      totalWatts,
      totalAmps,
      loadPercent,
      status,
      downstreamNodeIds: downstreamIds,
      downstreamLabels,
    });
  }

  // Flag powered equipment placed on the stage that has no incoming AC power run
  for (const node of effective.nodes) {
    if (poweredNodeIds.has(node.id)) continue;
    const profile = profilesByNodeId.get(node.id) ?? null;
    const watts = resolveNodePowerWatts(node, profile, 120);
    if (watts > 0 || profile?.isPoweredDevice) {
      issues.push({
        code: 'unpowered_node',
        severity: 'warning',
        actId: effective.actId,
        actName: effective.actName,
        nodeId: node.id,
        message: `"${node.label}" draws AC power${watts > 0 ? ` (${watts}W)` : ''} but is not connected to any venue power drop.`,
      });
    }
  }

  return {
    circuits,
    issues,
    tapsByRunId,
    builtInCordLengthByRunId,
    connectorIssueByRunId,
  };
}

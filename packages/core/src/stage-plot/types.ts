// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * First-class domain types for Interactive 2D Stage Plots, 3D verticality-aware
 * signal & AC power cable runs, multi-tap stage stringers, Festival Base
 * inheritance, and live electrical + cable verification.
 */

import type { CableRunMatchResult } from '../interconnect/matcher.js';
import type { PatchGearOwner } from '../patch/types.js';
import type { VersionedList } from '../types/specs.js';

/** Display unit for the Stage Plot grid and dimension labels (stored canonically in feet). */
export type StagePlotDisplayUnit = 'ft' | 'm';

/** Semantic visual & functional kind of a node placed on a Stage Plot. */
export type StagePlotNodeKind =
  'station' | 'input' | 'speaker' | 'device' | 'power_distro' | 'prop';

/** Kind of routed cable run on a Stage Plot. */
export type StageCableRunKind = 'signal' | 'power';

/** Ownership of a routed cable (non-`'ours'` runs are excluded from inventory stock shortfalls). */
export type StageCableCordOwner = 'ours' | 'built_in' | 'venue' | 'artist';

/** 2D point in canonical stage feet (`xFt`: Stage Left -> Stage Right, `yFt`: Upstage -> Downstage/FOH). */
export interface StagePointFt {
  readonly xFt: number;
  readonly yFt: number;
}

/** Optional 2-point calibration and rendering config for a background venue floorplan underlay. */
export interface StageUnderlayConfig {
  readonly opacity: number;
  readonly locked: boolean;
  readonly offsetXFt: number;
  readonly offsetYFt: number;
  readonly widthFt: number;
  readonly heightFt: number;
  readonly calibration?: {
    readonly p1Norm: { readonly x: number; readonly y: number };
    readonly p2Norm: { readonly x: number; readonly y: number };
    readonly realDistanceFt: number;
  } | null;
}

/** Optional manual side anchor for a Stage Plot node's external label pill (`'auto'` avoids collisions). */
export type StagePlotNodeLabelPosition = 'auto' | 'top' | 'bottom' | 'left' | 'right';

/** View / export layer preset shared between the live editor toolbar and Advancing Packet SVGs. */
export type StagePlotViewMode =
  'stage_setup' | 'signal_backbone' | 'power_only' | 'power_backbone' | 'combined';

/** Cable label verbosity mode shared between the live editor toolbar and SVG exports. */
export type StagePlotCableLabelMode = 'compact' | 'full' | 'selected' | 'off';

/** Equipment, grouped station/riser, speaker, subsnake, mixer, power strip/PDU, or prop on a Stage Plot. */
export interface StagePlotNode {
  readonly id: string;
  readonly kind: StagePlotNodeKind;
  readonly label: string;
  readonly labelPosition?: StagePlotNodeLabelPosition;
  readonly xFt: number;
  readonly yFt: number;
  /** Height off the stage floor in feet (used for 3D cable length verticality; default `0`). */
  readonly elevationFt: number;
  readonly rotationDeg: number;
  readonly widthFt: number;
  readonly depthFt: number;
  readonly color?: string;
  readonly modelId: string | null;
  readonly assignedUnitId: string | null;
  readonly patchDeviceId: string | null;
  readonly inputPatchIds: readonly string[];
  readonly outputPatchIds: readonly string[];
  /** Optional manual continuous AC power draw in watts (for artist/venue backline or catalog overrides). */
  readonly manualPowerWatts: number | null;
  readonly owner: PatchGearOwner;
  readonly notes: string;
}

/** Labeled venue AC wall drop / circuit available on stage or at FOH. */
export interface StagePowerDrop {
  readonly id: string;
  readonly label: string;
  readonly xFt: number;
  readonly yFt: number;
  readonly voltage: number;
  readonly breakerAmps: number;
  /** Connector ID from the connector registry (e.g. `'nema-5-15-f'`, `'powercon-blue-f'`, `'iec-c13-f'`). */
  readonly connectorType: string;
  /** Number of physical outlets available at this drop (default `2` for a standard duplex wall receptacle). */
  readonly outletCount: number;
  readonly circuitLabel: string;
  readonly notes: string;
}

/** Source endpoint of a routed cable run (a stage node, a venue power drop, or a tap along a stringer run). */
export type StageCableRunStartEndpoint =
  | { readonly kind: 'node'; readonly id: string }
  | { readonly kind: 'power_drop'; readonly id: string }
  | { readonly kind: 'run_tap'; readonly runId: string; readonly tapIndex: number };

/** Destination endpoint of a routed cable run. */
export interface StageCableRunEndEndpoint {
  readonly kind: 'node';
  readonly id: string;
}

/** Routed signal or AC power polyline connecting two endpoints on a Stage Plot. */
export interface StageCableRun {
  readonly id: string;
  readonly kind: StageCableRunKind;
  readonly label: string;
  readonly fromEndpoint: StageCableRunStartEndpoint;
  readonly toEndpoint: StageCableRunEndEndpoint;
  readonly waypoints: readonly StagePointFt[];
  /** Optional mid-run vertical detour in feet (e.g. up and over a doorway/truss or balcony drop). */
  readonly verticalExtraFt: number;
  readonly slackPercent: number;
  readonly slackFt: number;
  readonly signalType: string;
  readonly cableModelId: string | null;
  readonly linkedInputPatchId: string | null;
  /** Optional list of all Patch List input channel IDs carried by a bundled run (e.g. stereo pair / loom). */
  readonly linkedInputPatchIds?: readonly string[];
  /** Number of physical cables carried in this bundled run (defaults to `1`, or `linkedInputPatchIds.length`). */
  readonly quantity?: number;
  readonly linkedOutputPatchId: string | null;
  readonly linkedDeviceId: string | null;
  readonly cordOwner: StageCableCordOwner;
  readonly notes: string;
}

/** Persisted Stage Plot belonging 1:1 to an `EventAct` (including `festival_base`). */
export interface EventStagePlot {
  readonly id: string;
  readonly eventId: string;
  readonly actId: string;
  readonly widthFt: number;
  readonly depthFt: number;
  readonly fohDepthFt: number;
  /** Optional off-stage wing width to the left of Stage Left (negative X space, default `0`). */
  readonly leftWingFt: number;
  /** Optional off-stage wing width to the right of Stage Right (X > widthFt, default `0`). */
  readonly rightWingFt: number;
  /** Optional backstage / upstage clearance behind Upstage (negative Y space, default `0`). */
  readonly backstageDepthFt: number;
  readonly displayUnit: StagePlotDisplayUnit;
  readonly gridSizeFt: number;
  readonly underlayAttachmentId: string | null;
  readonly underlayConfig: StageUnderlayConfig | null;
  readonly nodes: VersionedList<StagePlotNode>;
  readonly powerDrops: VersionedList<StagePowerDrop>;
  readonly cableRuns: VersionedList<StageCableRun>;
  /** Optional IDs of `festival_base` nodes/drops/runs explicitly hidden on this act's plot. */
  readonly suppressedBaseIds: readonly string[];
  readonly notes: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Origin marker for an item in an effective resolved Stage Plot. */
export type EffectiveStageItemOrigin = 'act_only' | 'inherited_base' | 'overridden_base';

/** Resolved effective Stage Plot for an act after inheriting `festival_base`. */
export interface EffectiveStagePlot {
  readonly plot: EventStagePlot;
  readonly actId: string;
  readonly actName: string;
  readonly actKind: 'festival_base' | 'act';
  readonly hasBasePlot: boolean;
  readonly nodes: readonly (StagePlotNode & { readonly origin: EffectiveStageItemOrigin })[];
  readonly powerDrops: readonly (StagePowerDrop & { readonly origin: EffectiveStageItemOrigin })[];
  readonly cableRuns: readonly (StageCableRun & { readonly origin: EffectiveStageItemOrigin })[];
}

/** Detailed length calculation breakdown for a routed cable run. */
export interface CableRunLengthBreakdown {
  readonly horizontalFt: number;
  readonly verticalEndpointFt: number;
  readonly verticalExtraFt: number;
  readonly slackFt: number;
  readonly totalFt: number;
  readonly roundedUpFt: number;
}

/** Computed position & metadata for one tap along a multi-tap stringer cable run. */
export interface ComputedStringerTap {
  readonly runId: string;
  readonly tapIndex: number;
  readonly offsetFt: number;
  readonly xFt: number;
  readonly yFt: number;
  readonly connectorType: string;
  readonly outletCount: number;
  readonly usedOutlets: number;
  readonly isEndTap: boolean;
}

/** Structured electrical & cable validation issue code for Stage Plots. */
export type StagePlotIssueCode =
  | 'circuit_warning_80pct'
  | 'circuit_overload_100pct'
  | 'distro_overload'
  | 'outlet_exceeded'
  | 'built_in_cord_too_short'
  | 'connector_mismatch'
  | 'connector_warning'
  | 'power_cycle'
  | 'unpowered_node'
  | 'cable_missing'
  | 'cable_too_short'
  | 'cable_oversized';

/** Severity of a Stage Plot validation issue. */
export type StagePlotIssueSeverity = 'warning' | 'error';

/** Single validation finding reported by Stage Plot power & cable verifiers. */
export interface StagePlotValidationIssue {
  readonly code: StagePlotIssueCode;
  readonly severity: StagePlotIssueSeverity;
  readonly actId: string;
  readonly actName: string;
  readonly message: string;
  readonly nodeId?: string;
  readonly powerDropId?: string;
  readonly runId?: string;
}

/** Per-venue-drop electrical load summary for the Power Circuit Schedule. */
export interface PowerCircuitSummary {
  readonly actId: string;
  readonly actName: string;
  readonly powerDropId: string;
  readonly label: string;
  readonly circuitLabel: string;
  readonly voltage: number;
  readonly breakerAmps: number;
  readonly connectorType: string;
  readonly outletCount: number;
  readonly directUsedOutlets: number;
  readonly totalWatts: number;
  readonly totalAmps: number;
  readonly loadPercent: number;
  readonly status: 'ok' | 'warning_80pct' | 'overload_100pct';
  readonly downstreamNodeIds: readonly string[];
  readonly downstreamLabels: readonly string[];
}

/** Per-run verification outcome combining geometry, power load, and inventory cable match. */
export interface StagePlotCableRunVerification {
  readonly actId: string;
  readonly actName: string;
  readonly runId: string;
  readonly kind: StageCableRunKind;
  readonly label: string;
  readonly signalType: string;
  readonly cordOwner: StageCableCordOwner;
  readonly length: CableRunLengthBreakdown;
  readonly builtInCordLengthFt: number | null;
  readonly status: 'ok' | 'warning' | 'error';
  readonly matchResult: CableRunMatchResult | null;
  readonly connectorIssue: string | null;
  readonly taps: readonly ComputedStringerTap[];
}

/** Aggregate Stage Plot verification result across all acts on an event. */
export interface EventStagePlotVerification {
  readonly eventId: string;
  readonly circuits: readonly PowerCircuitSummary[];
  readonly runs: readonly StagePlotCableRunVerification[];
  readonly issues: readonly StagePlotValidationIssue[];
  /** Legacy readiness requirement kinds superseded by explicit Stage Plot runs (e.g. `power-ac`). */
  readonly supersededRequirementKinds: readonly string[];
  /** Superseded kinds that currently have a missing or too-short run shortfall. */
  readonly supersededShortfalls: readonly string[];
}

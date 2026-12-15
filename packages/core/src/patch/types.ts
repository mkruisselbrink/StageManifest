// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * First-class domain types for Event Input/Output Patch Lists, Multi-Act & Festival Base
 * inheritance, multi-hop Named Patch Devices, cross-act peak rollups, and live validation.
 */

import type { CableRunMatchResult } from '../interconnect/matcher.js';
import type { StandType, VersionedList } from '../types/specs.js';

/** Role of a named patch device placed on an event (`mixer`, `subsnake`, or `stagebox`). */
export type EventPatchDeviceRole = 'mixer' | 'subsnake' | 'stagebox';

/** Kind of act within an event (`festival_base` provides shared house rows inherited by acts). */
export type EventActKind = 'festival_base' | 'act';

/** Ownership of a patched mic, DI, stand, or speaker (`ours` counts toward StageManifest pack list). */
export type PatchGearOwner = 'ours' | 'artist' | 'venue';

/** Cross-act reuse behavior determining whether gear is `max`-pooled, counted once, or summed. */
export type PatchChangeoverMode = 'reusable' | 'shared_house' | 'dedicated_prewired';

/** Stand selection on an input patch row (`none` = handheld, `custom` = free-form `standNote`, or any taxonomy stand type ID). */
export type PatchStandType = 'none' | StandType | 'custom' | (string & {});

/** Action taken when an act row references a `festival_base` row (`replace` or `unused`). */
export type PatchOverrideAction = 'replace' | 'unused';

/** Ordered act or shared `festival_base` house-patch layer belonging to an event. */
export interface EventAct {
  readonly id: string;
  readonly eventId: string;
  readonly name: string;
  readonly actKind: EventActKind;
  readonly sortOrder: number;
  readonly setStartAt: string | null;
  readonly setEndAt: string | null;
  readonly notes: string;
  readonly createdAt: string;
}

/** Named mixer, stagebox, subsnake, or CAT-box/tails instance placed on an event. */
export interface EventPatchDevice {
  readonly id: string;
  readonly eventId: string;
  readonly role: EventPatchDeviceRole;
  readonly label: string;
  readonly modelId: string;
  readonly assignedUnitId: string | null;
  /** Optional upstream device this device connects into (e.g. Subsnake -> Stagebox -> Mixer). */
  readonly upstreamDeviceId: string | null;
  /** 1-based starting send/input channel on `upstreamDeviceId`. */
  readonly upstreamStartChannel: number | null;
  /** 1-based starting return/output channel on `upstreamDeviceId`. */
  readonly upstreamReturnStartChannel: number | null;
  /** Optional trunk cable length in feet between this device and `upstreamDeviceId`. */
  readonly trunkLengthFt: number | null;
  readonly sortOrder: number;
  readonly notes: string;
  readonly createdAt: string;
}

/** One explicit routing hop `(deviceId, channel)` when overriding a device's default upstream chain. */
export interface PatchRoutingHop {
  readonly deviceId: string;
  readonly channel: number;
  readonly portLabel?: string;
}

/** Stage input channel row belonging to an `EventAct`. */
export interface EventInputPatch {
  readonly id: string;
  readonly eventId: string;
  readonly actId: string;
  readonly channelNumber: number;
  readonly sourceName: string;
  readonly gearModelId: string | null;
  readonly gearOwner: PatchGearOwner;
  readonly phantom48v: boolean;
  readonly standType: PatchStandType;
  readonly standNote: string;
  readonly sharedStandWithPatchId: string | null;
  readonly standOwner: PatchGearOwner;
  /** First stagebox/subsnake device entered by the source (if routed through a snake/box). */
  readonly entryDeviceId: string | null;
  readonly entryChannel: number | null;
  /** Explicit multi-hop override chain (`items: []` means auto-resolve via device upstream links). */
  readonly routingHops: VersionedList<PatchRoutingHop>;
  /** Direct console target when not entering via an upstream-linked subsnake/stagebox. */
  readonly mixerDeviceId: string | null;
  readonly mixerChannel: number | null;
  readonly signalType: string;
  readonly cableModelId: string | null;
  readonly cableLengthFt: number | null;
  readonly changeoverMode: PatchChangeoverMode;
  readonly basePatchId: string | null;
  readonly overrideAction: PatchOverrideAction | null;
  readonly notes: string;
  readonly sortOrder: number;
}

/** Mix / output bus row belonging to an `EventAct`. */
export interface EventOutputPatch {
  readonly id: string;
  readonly eventId: string;
  readonly actId: string;
  readonly outputNumber: number;
  readonly busName: string;
  readonly mixerDeviceId: string | null;
  readonly mixerOutputLabel: string;
  readonly routingHops: VersionedList<PatchRoutingHop>;
  readonly returnDeviceId: string | null;
  readonly returnChannel: number | null;
  readonly destinationLabel: string;
  readonly destinationModelId: string | null;
  readonly destinationOwner: PatchGearOwner;
  readonly signalType: string;
  readonly cableModelId: string | null;
  readonly cableLengthFt: number | null;
  readonly changeoverMode: PatchChangeoverMode;
  readonly basePatchId: string | null;
  readonly overrideAction: PatchOverrideAction | null;
  readonly notes: string;
  readonly sortOrder: number;
}

/** One resolved physical hop along an input or output signal path. */
export interface ResolvedPatchHop {
  readonly deviceId: string;
  readonly deviceLabel: string;
  readonly role: EventPatchDeviceRole;
  readonly channel: number | null;
  readonly portLabel?: string;
}

/** Resolved multi-hop signal chain for a single patch row. */
export interface ResolvedPatchChain {
  readonly hops: readonly ResolvedPatchHop[];
  readonly mixerDeviceId: string | null;
  readonly mixerChannel: number | null;
  readonly hasCycle: boolean;
  readonly summary: string;
}

/** Origin of an effective row rendered for a specific act. */
export type EffectivePatchOrigin =
  'act_only' | 'inherited_base' | 'overridden_base' | 'unused_base';

/** Effective resolved input row for an act after applying `festival_base` inheritance. */
export interface EffectiveInputPatch {
  readonly patch: EventInputPatch;
  readonly origin: EffectivePatchOrigin;
  /** Non-null when this row inherits from or overrides a `festival_base` row. */
  readonly basePatch: EventInputPatch | null;
  /** True when the row is active (not marked `unused_base`). */
  readonly isActive: boolean;
  readonly chain: ResolvedPatchChain;
}

/** Effective resolved output row for an act after applying `festival_base` inheritance. */
export interface EffectiveOutputPatch {
  readonly patch: EventOutputPatch;
  readonly origin: EffectivePatchOrigin;
  readonly basePatch: EventOutputPatch | null;
  readonly isActive: boolean;
  readonly chain: ResolvedPatchChain;
}

/** Changeover comparison status for a single act cell in the Festival Changeover Matrix. */
export type ChangeoverCellStatus = 'base' | 'unchanged' | 'changed' | 'added' | 'unused' | 'empty';

/** Single act column cell inside a `ChangeoverMatrixRow`. */
export interface ChangeoverMatrixCell {
  readonly actId: string;
  readonly status: ChangeoverCellStatus;
  readonly label: string;
  readonly detail: string;
  /** Compact stagebox/subsnake/console routing summary for quick changeover repatching. */
  readonly route?: string;
  readonly changes: readonly string[];
}

/** One channel or output row aligned across all acts in the Festival Changeover Matrix. */
export interface ChangeoverMatrixRow {
  readonly kind: 'input' | 'output';
  readonly slotNumber: number;
  readonly baseLabel: string;
  readonly cellsByActId: Readonly<Record<string, ChangeoverMatrixCell>>;
  readonly hasAnyChange: boolean;
}

/** Side-by-side multi-act festival changeover matrix. */
export interface FestivalChangeoverMatrix {
  readonly acts: readonly EventAct[];
  readonly inputRows: readonly ChangeoverMatrixRow[];
  readonly outputRows: readonly ChangeoverMatrixRow[];
}

/** Cross-act peak catalog model demand computed from all event patch rows and devices. */
export interface PatchGearDemandItem {
  readonly modelId: string;
  readonly modelName: string;
  readonly categoryName: string | null;
  readonly peakNeededQty: number;
  readonly packedQty: number;
  readonly deltaToAdd: number;
  readonly breakdown: readonly { readonly actName: string; readonly qty: number }[];
  readonly reason: string;
}

/** Cross-act peak event-level stand demand grouped by `StandType` (or `'custom'`). */
export interface PatchStandDemandItem {
  readonly standType: StandType | 'custom';
  readonly label: string;
  readonly peakNeededQty: number;
  readonly packedMatchingQty: number;
  readonly deltaToAdd: number;
  readonly notes: readonly string[];
  readonly breakdown: readonly { readonly actName: string; readonly qty: number }[];
  readonly candidateStandModels: readonly {
    readonly modelId: string;
    readonly modelName: string;
    readonly availableQty: number;
    readonly packedQty: number;
    readonly exactMatch: boolean;
  }[];
}

/** Cross-act peak stand count provided externally by the venue or artist (for stage/patch sheets, excluded from pack-list sync). */
export interface ExternalPatchStandItem {
  readonly owner: 'artist' | 'venue';
  readonly standType: StandType | 'custom';
  readonly label: string;
  readonly peakNeededQty: number;
  readonly notes: readonly string[];
  readonly breakdown: readonly { readonly actName: string; readonly qty: number }[];
}

/** Length-aware cable or trunk run verdict evaluated for an event patch list. */
export interface PatchCableRunResult {
  readonly runId: string;
  readonly actId: string | null;
  readonly actName: string;
  readonly patchId: string | null;
  readonly deviceId: string | null;
  readonly label: string;
  readonly signalType: string;
  readonly requiredLengthFt: number;
  readonly estimatedLength: boolean;
  readonly sourceConnectorType: string;
  readonly destinationConnectorType: string;
  readonly packedMatch: CableRunMatchResult;
  readonly warehouseFallback: CableRunMatchResult | null;
}

/** Cross-act peak cable/trunk pack-list addition suggested from unmet Patch List runs. */
export interface PatchCableDemandItem {
  readonly modelId: string;
  readonly modelName: string;
  readonly quantityToAdd: number;
  readonly runs: readonly string[];
}

/** Cross-act peak inventory, stand, and cable run rollup for an event. */
export interface EventPatchRollup {
  readonly eventId: string;
  readonly totalActiveInputsPeak: number;
  readonly totalActiveOutputsPeak: number;
  readonly gearDemand: readonly PatchGearDemandItem[];
  readonly standDemand: readonly PatchStandDemandItem[];
  /** Cross-act peak venue- and artist-provided stands for stage/patch sheet summaries (never synced to pack list). */
  readonly externalStandSummary: readonly ExternalPatchStandItem[];
  readonly cableRuns: readonly PatchCableRunResult[];
  /** Canonical cross-act peak cable/trunk additions (`trunks + dedicated + max_act(reusable)`). */
  readonly cableDemand: readonly PatchCableDemandItem[];
  /** Legacy readiness requirement kinds superseded by explicit Patch List cable runs (Two-Tier Readiness). */
  readonly supersededCableRequirementKinds: readonly string[];
  /** Readiness requirement kinds (or raw signal types when non-legacy) with unresolved `missing` or `too_short` runs. */
  readonly supersededCableShortfallKinds: readonly string[];
}

/** Severity of a hardware or routing diagnostic on an event patch list. */
export type PatchValidationSeverity = 'error' | 'warning' | 'info';

/** Machine-readable diagnostic code emitted by `validateEventPatches`. */
export type PatchValidationCode =
  | 'duplicate_mixer_channel'
  | 'duplicate_channel_number'
  | 'duplicate_hop_channel'
  | 'device_upstream_cycle'
  | 'mixer_input_overflow'
  | 'mixer_output_overflow'
  | 'hop_channel_overflow'
  | 'hop_direction_mismatch'
  | 'ribbon_phantom_48v'
  | 'missing_phantom_48v'
  | 'unnecessary_phantom_48v'
  | 'connector_mismatch'
  | 'connector_warning'
  | 'invalid_shared_stand'
  | 'cable_too_short'
  | 'cable_missing'
  | 'cable_oversized'
  | 'pack_list_shortfall';

/** Single hardware, phantom, connector, shared-stand, or cable validation issue. */
export interface PatchValidationIssue {
  readonly severity: PatchValidationSeverity;
  readonly code: PatchValidationCode;
  readonly actId: string | null;
  readonly actName: string | null;
  readonly patchKind: 'input' | 'output' | 'device' | 'event';
  readonly patchId: string | null;
  readonly deviceId: string | null;
  readonly message: string;
}

/** Full payload returned by `GET /api/events/:id/patch-sheet`. */
export interface EventPatchSheetPayload {
  readonly acts: readonly EventAct[];
  readonly devices: readonly EventPatchDevice[];
  readonly inputPatches: readonly EventInputPatch[];
  readonly outputPatches: readonly EventOutputPatch[];
  readonly rollup: EventPatchRollup;
  readonly validation: readonly PatchValidationIssue[];
}

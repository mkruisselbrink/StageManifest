// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shared typed `sm-*` custom event map and dispatcher backed by `HTMLElementEventMap`. */

import type {
  AcousticProfileSummary,
  AssetUnit,
  AttachmentKind,
  Category,
  EffectiveStagePlot,
  EmbedReadinessStatus,
  EmbeddedDocumentRecord,
  EmbeddedDocumentSummaryResponse,
  EventAct,
  EventInputPatch,
  EventOutputPatch,
  EventPatchDevice,
  EventPatchDeviceRole,
  EventPatchSheetPayload,
  EventStagePlot,
  EventStatus,
  EventUnitAssignment,
  HostAssetDescriptor,
  InterconnectSpec,
  InternalProvision,
  ItemModel,
  ModelCapability,
  ModelPort,
  ModelRequirement,
  ParsedScannedCode,
  SpecCustomValue,
  StageCableRun,
  StageCableRunStartEndpoint,
  StagePlotCableLabelMode,
  StagePlotNode,
  StagePlotNodeKind,
  StagePlotViewMode,
  StagePointFt,
  StagePowerDrop,
  UnitStatus,
} from '@stagemanifest/core';
import type {
  CreateEventActInput,
  CreateInputPatchInput,
  CreatePatchDeviceInput,
  EventStagePlotsResponse,
  ThemeMode,
  UpdateInputPatchInput,
  UpdateOutputPatchInput,
} from '@stagemanifest/state';
import type { SmToastDetail } from './toast.js';

/** Selection target in the Stage Plot canvas and inspector. */
export type SmStagePlotSelection =
  | { readonly kind: 'node'; readonly id: string }
  | { readonly kind: 'power_drop'; readonly id: string }
  | { readonly kind: 'run'; readonly id: string }
  | null;

/** Active interactive cable-routing mode in the Stage Plot workspace. */
export interface SmStagePlotRouteMode {
  readonly kind: 'signal' | 'power';
  readonly from: StageCableRunStartEndpoint;
  readonly label: string;
}

/** Pending Pack & Return assignment override prompt payload. */
export interface SmPendingPackOverride {
  readonly code:
    'blocking_issue_override_required' | 'conflict_override_required' | 'unplanned_unit_scan';
  readonly message: string;
  readonly unitId: string;
  readonly assignmentId?: string;
  readonly eventItemId?: string;
  readonly overrideBlockingIssue?: boolean;
  readonly overrideConflict?: boolean;
  readonly allowAutoGrow?: boolean;
}

/** Full map of typed `sm-*` custom events dispatched across `@stagemanifest/ui` and `@stagemanifest/app`. */
export interface SmEventMap {
  'sm-toast': CustomEvent<SmToastDetail>;
  'sm-dismiss': CustomEvent<void>;
  'sm-modal-open': CustomEvent<void>;
  'sm-modals-close': CustomEvent<void>;
  'sm-close': CustomEvent<void>;
  'sm-close-device': CustomEvent<void>;
  'sm-close-modal': CustomEvent<void>;
  'sm-close-modals': CustomEvent<void>;
  'sm-close-row': CustomEvent<void>;
  'sm-close-rollup': CustomEvent<void>;
  'sm-close-transition': CustomEvent<void>;
  'sm-close-override': CustomEvent<void>;
  'sm-close-revert': CustomEvent<void>;
  'sm-close-cancel-event': CustomEvent<void>;
  'sm-cancel': CustomEvent<void>;
  'sm-cancel-delete': CustomEvent<void>;
  'sm-cancel-edit': CustomEvent<void>;
  'sm-cancel-route': CustomEvent<void>;
  'sm-cancel-calibrate': CustomEvent<void>;
  'sm-confirm': CustomEvent<void>;
  'sm-confirm-delete': CustomEvent<void>;
  'sm-confirm-retire': CustomEvent<void>;
  'sm-confirm-revert': CustomEvent<void>;
  'sm-confirm-cancel-event': CustomEvent<void>;
  'sm-confirm-transition': CustomEvent<{
    readonly targetStatus: EventStatus | null;
    readonly markUnreturnedMissing: boolean;
    readonly deductUnreturnedBulk: boolean;
  }>;
  'sm-confirm-override': CustomEvent<SmPendingPackOverride | null>;
  'sm-applied': CustomEvent<void>;
  'sm-clear-selection': CustomEvent<void>;
  'sm-dirty': CustomEvent<void>;
  'sm-start-edit': CustomEvent<void>;
  'sm-login': CustomEvent<{ readonly email: string; readonly password: string }>;
  'sm-logout': CustomEvent<void>;
  'sm-navigate': CustomEvent<{ readonly path: string }>;
  'sm-theme-toggle': CustomEvent<{ readonly theme: ThemeMode }>;
  'sm-theme-change': CustomEvent<{ readonly theme: ThemeMode }>;
  'sm-help-hover': CustomEvent<void>;
  'sm-help-open': CustomEvent<void>;
  'sm-mobile-close': CustomEvent<void>;
  'sm-scan': CustomEvent<ParsedScannedCode>;
  'sm-change': CustomEvent<{
    readonly value?: string | null;
    readonly values?: readonly string[];
    readonly cents?: number | null;
    readonly grams?: number | null;
    readonly interconnect?: InterconnectSpec;
  }>;
  'sm-create': CustomEvent<{ readonly name: string }>;
  'sm-batch-move': CustomEvent<{
    readonly mode: 'location' | 'container';
    readonly targetId: string;
  }>;
  'sm-open-event': CustomEvent<{ readonly eventId: string }>;
  'sm-event-created': CustomEvent<{ readonly eventId: string }>;
  'sm-event-updated': CustomEvent<void>;
  'sm-event-refresh': CustomEvent<{ readonly packOnly?: boolean } | undefined>;
  'sm-back': CustomEvent<void>;
  'sm-back-events': CustomEvent<void>;
  'sm-edit': CustomEvent<void>;
  'sm-print': CustomEvent<void>;
  'sm-print-advancing': CustomEvent<{
    readonly includePlot: boolean;
    readonly includeBackbonePlot: boolean;
    readonly includePower: boolean;
    readonly includePatch: boolean;
    readonly actId?: string;
  }>;
  'sm-import-wss': CustomEvent<{ readonly event: Event } | undefined>;
  'sm-export-wss': CustomEvent<void>;
  'sm-toggle-pin': CustomEvent<void>;
  'sm-refresh-pin': CustomEvent<void>;
  'sm-open-advancing': CustomEvent<void>;
  'sm-open-share': CustomEvent<void>;
  'sm-open-tab': CustomEvent<{ readonly tab: 'overview' | 'units' | 'specs' | 'files' }>;
  'sm-tab-change': CustomEvent<{ readonly tab: string }>;
  'sm-open-patch-tab': CustomEvent<void>;
  'sm-open-stage-plot-tab': CustomEvent<void>;
  'sm-embed-saved': CustomEvent<{
    readonly document: EmbeddedDocumentRecord;
    readonly readiness: EmbedReadinessStatus;
  }>;
  'sm-embed-summary-updated': CustomEvent<{
    readonly document: EmbeddedDocumentSummaryResponse;
    readonly readiness: EmbedReadinessStatus;
  }>;
  'sm-embed-dirty-changed': CustomEvent<{ readonly dirty: boolean }>;
  'sm-embed-asset-uploaded': CustomEvent<{ readonly asset: HostAssetDescriptor }>;
  'sm-patch-sheet-loaded': CustomEvent<{
    readonly sheet: EventPatchSheetPayload;
    readonly selectedActId: string;
  }>;
  'sm-patch-mutated': CustomEvent<
    { readonly selectedActId?: string; readonly refreshEvent?: boolean } | undefined
  >;
  'sm-select-view': CustomEvent<{ readonly view: string }>;
  'sm-select-act': CustomEvent<{ readonly actId: string }>;
  'sm-open-add-act': CustomEvent<void>;
  'sm-open-clone-act': CustomEvent<{ readonly act: EventAct }>;
  'sm-open-rename-act': CustomEvent<{ readonly act: EventAct }>;
  'sm-request-delete-act': CustomEvent<{ readonly actId: string }>;
  'sm-enable-festival-base': CustomEvent<void>;
  'sm-open-device-modal': CustomEvent<{ readonly device: EventPatchDevice | null }>;
  'sm-request-delete-device': CustomEvent<{ readonly deviceId: string }>;
  'sm-quick-import-device': CustomEvent<{
    readonly model: ItemModel;
    readonly role: EventPatchDeviceRole;
  }>;
  'sm-open-rollup': CustomEvent<void>;
  'sm-sync-rollup': CustomEvent<
    readonly { readonly modelId: string; readonly quantityToAdd: number; readonly notes?: string }[]
  >;
  'sm-save-device': CustomEvent<{
    readonly deviceId: string | null;
    readonly body: CreatePatchDeviceInput;
    readonly companionTailsBody?: CreatePatchDeviceInput;
  }>;
  'sm-save-act': CustomEvent<{
    readonly editingActId: string | null;
    readonly cloningActId: string | null;
    readonly body: CreateEventActInput;
  }>;
  'sm-save-row-details': CustomEvent<{
    readonly kind: 'input' | 'output';
    readonly patchId: string;
    readonly body: UpdateInputPatchInput | UpdateOutputPatchInput;
  }>;
  'sm-save-stereo-input': CustomEvent<CreateInputPatchInput>;
  'sm-add-input': CustomEvent<void>;
  'sm-add-blank-inputs': CustomEvent<{ readonly count: number }>;
  'sm-open-stereo-input': CustomEvent<void>;
  'sm-update-input': CustomEvent<{
    readonly patchId: string;
    readonly body: UpdateInputPatchInput;
  }>;
  'sm-override-input': CustomEvent<{
    readonly basePatch: EventInputPatch | null;
    readonly action: 'replace' | 'unused';
  }>;
  'sm-delete-input': CustomEvent<{
    readonly patchId: string;
    readonly confirmRequired?: boolean;
    readonly label?: string;
  }>;
  'sm-edit-input-details': CustomEvent<{ readonly patch: EventInputPatch }>;
  'sm-add-output': CustomEvent<void>;
  'sm-add-stereo-output': CustomEvent<void>;
  'sm-update-output': CustomEvent<{
    readonly patchId: string;
    readonly body: UpdateOutputPatchInput;
  }>;
  'sm-override-output': CustomEvent<{
    readonly basePatch: EventOutputPatch | null;
    readonly action: 'replace' | 'unused';
  }>;
  'sm-delete-output': CustomEvent<{
    readonly patchId: string;
    readonly confirmRequired?: boolean;
    readonly label?: string;
  }>;
  'sm-edit-output-details': CustomEvent<{ readonly patch: EventOutputPatch }>;
  'sm-request-remove-item': CustomEvent<{ readonly itemId: string }>;
  'sm-pack-assign': CustomEvent<{ readonly unitId: string; readonly eventItemId: string }>;
  'sm-pack-batch': CustomEvent<{
    readonly containerUnitId: string;
    readonly assignments: readonly EventUnitAssignment[];
  }>;
  'sm-return-batch': CustomEvent<{
    readonly containerUnitId: string;
    readonly assignments: readonly EventUnitAssignment[];
  }>;
  'sm-pack-toggle': CustomEvent<{
    readonly unitId: string;
    readonly assignmentId: string;
    readonly packed: boolean;
  }>;
  'sm-return-toggle': CustomEvent<{
    readonly assignmentId: string;
    readonly returned: boolean;
  }>;
  'sm-unassign': CustomEvent<{ readonly assignmentId: string }>;
  'sm-report-unit-issue': CustomEvent<{ readonly unitId: string; readonly label: string }>;
  'sm-stage-plot-saved': CustomEvent<EventStagePlotsResponse>;
  'sm-stage-plot-reload': CustomEvent<void>;
  'sm-update-draft': CustomEvent<{
    readonly mutator: (p: EventStagePlot) => EventStagePlot;
    readonly coalesceKey?: string;
  }>;
  'sm-select': CustomEvent<SmStagePlotSelection>;
  'sm-route-mode-change': CustomEvent<SmStagePlotRouteMode | null>;
  'sm-zoom-change': CustomEvent<number>;
  'sm-snap-change': CustomEvent<boolean>;
  'sm-underlay-visibility-change': CustomEvent<boolean>;
  'sm-calibrating-change': CustomEvent<boolean>;
  'sm-calibrate-points': CustomEvent<{
    readonly p1Norm: { readonly x: number; readonly y: number };
    readonly p2Norm: { readonly x: number; readonly y: number };
  }>;
  'sm-toggle-unit': CustomEvent<void>;
  'sm-view-mode-change': CustomEvent<StagePlotViewMode>;
  'sm-cable-label-mode-change': CustomEvent<StagePlotCableLabelMode>;
  'sm-toggle-base': CustomEvent<boolean>;
  'sm-upload-underlay': CustomEvent<{ readonly event: Event }>;
  'sm-toggle-calibrate': CustomEvent<void>;
  'sm-export-svg': CustomEvent<void>;
  'sm-undo': CustomEvent<void>;
  'sm-redo': CustomEvent<void>;
  'sm-save': CustomEvent<void>;
  'sm-move-item': CustomEvent<{
    readonly kind: 'node' | 'power_drop';
    readonly id: string;
    readonly xFt: number;
    readonly yFt: number;
  }>;
  'sm-insert-waypoint': CustomEvent<{
    readonly runId: string;
    readonly pt: StagePointFt;
    readonly index?: number;
  }>;
  'sm-move-waypoint': CustomEvent<{
    readonly runId: string;
    readonly index: number;
    readonly pt: StagePointFt;
  }>;
  'sm-remove-waypoint': CustomEvent<{ readonly runId: string; readonly index: number }>;
  'sm-complete-route': CustomEvent<{
    readonly targetKind: 'node' | 'power_drop';
    readonly targetId: string;
    readonly waypoints: StagePointFt[];
  }>;
  'sm-start-tap-route': CustomEvent<{
    readonly runId: string;
    readonly tapIndex: number;
    readonly label: string;
  }>;
  'sm-add-node': CustomEvent<{ readonly kind: StagePlotNodeKind; readonly label: string }>;
  'sm-add-drop': CustomEvent<void>;
  'sm-place-patch-device': CustomEvent<EventPatchDevice>;
  'sm-place-patch-input': CustomEvent<
    | EventInputPatch
    | {
        readonly primary: EventInputPatch;
        readonly inputs: readonly EventInputPatch[];
        readonly label: string;
      }
  >;
  'sm-place-patch-output': CustomEvent<EventOutputPatch>;
  'sm-place-all-patch': CustomEvent<void>;
  'sm-auto-route-patch': CustomEvent<void>;
  'sm-start-route': CustomEvent<SmStagePlotRouteMode>;
  'sm-update-node': CustomEvent<{
    readonly id: string;
    readonly patch: Partial<StagePlotNode>;
  }>;
  'sm-update-drop': CustomEvent<{
    readonly id: string;
    readonly patch: Partial<StagePowerDrop>;
  }>;
  'sm-update-run': CustomEvent<{
    readonly id: string;
    readonly patch: Partial<StageCableRun>;
  }>;
  'sm-split-run': CustomEvent<{ readonly id: string }>;
  'sm-patch-plot': CustomEvent<Partial<EventStagePlot>>;
  'sm-toggle-snap': CustomEvent<boolean>;
  'sm-toggle-underlay': CustomEvent<boolean>;
  'sm-remove-underlay': CustomEvent<void>;
  'sm-revert-item': CustomEvent<{
    readonly kind: 'node' | 'power_drop' | 'run';
    readonly id: string;
  }>;
  'sm-restore-base-item': CustomEvent<string>;
  'sm-delete-item': CustomEvent<{
    readonly kind: 'node' | 'power_drop' | 'run';
    readonly id: string;
  }>;
  'sm-unit-created': CustomEvent<void>;
  'sm-unit-saved': CustomEvent<{ readonly unit?: AssetUnit }>;
  'sm-unit-refresh': CustomEvent<void>;
  'sm-request-add-unit': CustomEvent<void>;
  'sm-model-saved': CustomEvent<void>;
  'sm-issue-resolved': CustomEvent<void>;
  'sm-ports-change': CustomEvent<{ readonly ports: readonly ModelPort[] }>;
  'sm-custom-change': CustomEvent<{ readonly custom: Readonly<Record<string, SpecCustomValue>> }>;
  'sm-reqs-change': CustomEvent<{ readonly requirements: readonly ModelRequirement[] }>;
  'sm-provides-change': CustomEvent<{
    readonly provides: readonly ModelCapability[];
    readonly providesInternally: readonly InternalProvision[];
  }>;
  'sm-apply-specs': CustomEvent<AcousticProfileSummary>;
  'sm-facets-change': CustomEvent<Record<string, unknown>>;
  'sm-reclassify': CustomEvent<{ readonly attachmentId: string; readonly kind: AttachmentKind }>;
  'sm-delete': CustomEvent<{ readonly attachmentId: string }>;
  'sm-upload': CustomEvent<{
    readonly kind: AttachmentKind;
    readonly filename: string;
    readonly data: Uint8Array;
    readonly contentType: string;
  }>;
  'sm-creations-loaded': CustomEvent<{ readonly count: number }>;
}

/** Any `sm-*` custom event name registered in {@link SmEventMap}. */
export type SmEventName = keyof SmEventMap;

/** Extracts the `detail` payload type for `K` from {@link SmEventMap}. */
export type SmEventDetail<K extends SmEventName> =
  SmEventMap[K] extends CustomEvent<infer D> ? D : never;

/** Typed bound emitter callback signature compatible with {@link emitSmEvent}. */
export type SmEmitFn = <K extends SmEventName>(
  name: K,
  ...args: void extends SmEventDetail<K>
    ? [detail?: SmEventDetail<K>]
    : undefined extends SmEventDetail<K>
      ? [detail?: SmEventDetail<K>]
      : [detail: SmEventDetail<K>]
) => void;

/** Dispatches a composed, bubbling, strongly typed `sm-*` custom event from `host`. */
export function emitSmEvent<K extends SmEventName>(
  host: EventTarget,
  name: K,
  ...args: void extends SmEventDetail<K>
    ? [detail?: SmEventDetail<K>]
    : undefined extends SmEventDetail<K>
      ? [detail?: SmEventDetail<K>]
      : [detail: SmEventDetail<K>]
): void {
  const detail = args[0];
  host.dispatchEvent(
    new CustomEvent(name, {
      ...(detail !== undefined ? { detail } : {}),
      bubbles: true,
      composed: true,
    }),
  );
}

export type { Category, EffectiveStagePlot, UnitStatus };

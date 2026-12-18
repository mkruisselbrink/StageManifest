// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit render helper for the 2-column Stage Plot `.workspace` (canvas + inspector)
 * inside `<sm-event-stage-plot-tab>`.
 */

import type {
  ConnectorTypeRecord,
  EffectiveStagePlot,
  EventInputPatch,
  EventOutputPatch,
  EventPatchDevice,
  EventStagePlot,
  ItemModel,
  PowerCircuitSummary,
  SignalTypeRecord,
  StageCableRun,
  StageCableRunStartEndpoint,
  StagePlotCableLabelMode,
  StagePlotCableRunVerification,
  StagePlotNode,
  StagePlotNodeKind,
  StagePlotViewMode,
  StagePointFt,
  StagePowerDrop,
  StandTypeRecord,
} from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import {
  autoRoutePatchSignalRuns,
  mutateRunWaypoints,
  placeAllUnplacedPatchItems,
  placePatchInputGroup,
  placePatchOutputNode,
  restoreSuppressedBaseItem,
  revertPlotItemOverride,
  splitBundledCableRun,
  type PatchInputPlaceGroup,
} from './sm-stage-plot-auto.js';
import type { StagePlotRouteMode, StagePlotSelection } from './sm-stage-plot-canvas.js';
import {
  addGenericStageNode,
  addVenuePowerDrop,
  createRoutedCableRun,
  deletePlotItem,
  movePlotItem,
  placePatchDeviceNode,
  placePatchInputNode,
  updatePlotDrop,
  updatePlotNode,
  updatePlotRun,
} from './sm-stage-plot-mutations.js';
import type { HiddenBaseItemSummary } from './sm-stage-plot-settings.js';

/** Minimal host callbacks required by `createWorkspaceHandlers`. */
export interface StagePlotWorkspaceHost {
  readonly getDraft: () => EventStagePlot | null;
  readonly getEffective: () => EffectiveStagePlot | null;
  readonly getRouteMode: () => StagePlotRouteMode | null;
  readonly patchDevices: readonly EventPatchDevice[];
  readonly effInputs: readonly EventInputPatch[];
  readonly effOutputs: readonly EventOutputPatch[];
  readonly models?: readonly ItemModel[];
  readonly standTypes?: readonly StandTypeRecord[];
  readonly updateDraft: (
    mutator: (p: EventStagePlot) => EventStagePlot,
    coalesceKey?: string,
  ) => void;
  readonly setSelection: (sel: StagePlotSelection) => void;
  readonly setRouteMode: (mode: StagePlotRouteMode | null) => void;
  readonly setZoom: (z: number) => void;
  readonly setSnapToGrid: (v: boolean) => void;
  readonly setShowUnderlay: (v: boolean) => void;
  readonly setCalibrating: (v: boolean) => void;
  readonly onCalibratePoints: (d: {
    p1Norm: { x: number; y: number };
    p2Norm: { x: number; y: number };
  }) => void;
  readonly emitToast: (msg: string, variant: 'info' | 'success' | 'error') => void;
}

/** Builds all canvas & inspector callback props for `renderStagePlotWorkspace`. */
export function createWorkspaceHandlers(h: StagePlotWorkspaceHost) {
  return {
    onZoomChange: h.setZoom,
    onSelect: h.setSelection,
    onMoveItem: (d: { kind: 'node' | 'power_drop'; id: string; xFt: number; yFt: number }) =>
      h.updateDraft(
        (p) => movePlotItem(p, h.getEffective(), d.kind, d.id, d.xFt, d.yFt),
        `move:${d.kind}:${d.id}`,
      ),
    onInsertWaypoint: (d: { runId: string; pt: StagePointFt; index?: number }) =>
      h.updateDraft((p) =>
        mutateRunWaypoints(p, h.getEffective(), d.runId, (w) => {
          const idx = d.index !== undefined ? Math.max(0, Math.min(w.length, d.index)) : w.length;
          return [...w.slice(0, idx), d.pt, ...w.slice(idx)];
        }),
      ),
    onMoveWaypoint: (d: { runId: string; index: number; pt: StagePointFt }) =>
      h.updateDraft(
        (p) =>
          mutateRunWaypoints(p, h.getEffective(), d.runId, (w) =>
            w.map((pt, i) => (i === d.index ? d.pt : pt)),
          ),
        `wp:${d.runId}:${d.index}`,
      ),
    onRemoveWaypoint: (d: { runId: string; index: number }) =>
      h.updateDraft((p) =>
        mutateRunWaypoints(p, h.getEffective(), d.runId, (w) => w.filter((_, i) => i !== d.index)),
      ),
    onCompleteRoute: (d: {
      targetKind: 'node' | 'power_drop';
      targetId: string;
      waypoints: StagePointFt[];
    }) => {
      const rm = h.getRouteMode();
      const draft = h.getDraft();
      if (!rm || !draft) return;
      const res = createRoutedCableRun(
        draft,
        h.getEffective(),
        rm,
        { kind: d.targetKind, id: d.targetId },
        d.waypoints,
      );
      h.setRouteMode(null);
      if (!res) return;
      h.updateDraft(() => res.plot);
      h.setSelection({ kind: 'run', id: res.id });
    },
    onCancelRoute: () => h.setRouteMode(null),
    onCancelCalibrate: () => h.setCalibrating(false),
    onStartTapRoute: (d: { runId: string; tapIndex: number; label: string }) =>
      h.setRouteMode({
        kind: 'power',
        from: { kind: 'run_tap', runId: d.runId, tapIndex: d.tapIndex },
        label: d.label,
      }),
    onCalibratePoints: h.onCalibratePoints,
    onAddNode: (d: { kind: StagePlotNodeKind; label: string }) => {
      const draft = h.getDraft();
      if (!draft) return;
      const res = addGenericStageNode(draft, d.kind, d.label);
      h.updateDraft(() => res.plot);
      h.setSelection({ kind: 'node', id: res.id });
    },
    onAddDrop: () => {
      const draft = h.getDraft();
      if (!draft) return;
      const res = addVenuePowerDrop(draft);
      h.updateDraft(() => res.plot);
      h.setSelection({ kind: 'power_drop', id: res.id });
    },
    onPlacePatchDevice: (d: EventPatchDevice) =>
      h.getDraft() && h.updateDraft((p) => placePatchDeviceNode(p, d, p.nodes.items.length).plot),
    onPlacePatchInput: (d: PatchInputPlaceGroup | EventInputPatch) =>
      h.getDraft() &&
      h.updateDraft((p) =>
        'inputs' in d
          ? placePatchInputGroup(p, d, h.standTypes).plot
          : placePatchInputNode(p, d, h.standTypes).plot,
      ),
    onPlacePatchOutput: (d: EventOutputPatch) =>
      h.getDraft() && h.updateDraft((p) => placePatchOutputNode(p, d, p.nodes.items.length).plot),
    onPlaceAllPatch: () => {
      const draft = h.getDraft();
      const eff = h.getEffective();
      if (!draft || !eff) return;
      const modelsById = h.models ? new Map(h.models.map((m) => [m.id, m])) : undefined;
      const res = placeAllUnplacedPatchItems(
        draft,
        eff,
        h.patchDevices,
        h.effInputs,
        h.effOutputs,
        h.standTypes,
        modelsById,
      );
      if (res.placedCount > 0) {
        h.updateDraft(() => res.plot);
        h.emitToast(`Placed ${res.placedCount} items from Patch List`, 'success');
      }
    },
    onAutoRoutePatch: () => {
      const draft = h.getDraft();
      const eff = h.getEffective();
      if (!draft || !eff) return;
      const modelsById = h.models ? new Map(h.models.map((m) => [m.id, m])) : undefined;
      const res = autoRoutePatchSignalRuns(
        draft,
        eff,
        h.patchDevices,
        h.effInputs,
        h.effOutputs,
        modelsById,
      );
      if (res.addedCount > 0) {
        h.updateDraft(() => res.plot);
        h.emitToast(
          `Auto-routed ${res.addedCount} signal run${res.addedCount === 1 ? '' : 's'}`,
          'success',
        );
      } else {
        h.emitToast('All placed Patch List signal connections are already routed', 'info');
      }
    },
    onStartRoute: h.setRouteMode,
    onUpdateNode: (d: { id: string; patch: Partial<StagePlotNode> }) =>
      h.updateDraft((p) => updatePlotNode(p, h.getEffective(), d.id, d.patch), `edit:node:${d.id}`),
    onUpdateDrop: (d: { id: string; patch: Partial<StagePowerDrop> }) =>
      h.updateDraft((p) => updatePlotDrop(p, h.getEffective(), d.id, d.patch), `edit:drop:${d.id}`),
    onUpdateRun: (d: { id: string; patch: Partial<StageCableRun> }) =>
      h.updateDraft((p) => updatePlotRun(p, h.getEffective(), d.id, d.patch), `edit:run:${d.id}`),
    onSplitRun: (d: { id: string }) => {
      const draft = h.getDraft();
      if (!draft) return;
      const res = splitBundledCableRun(draft, h.getEffective(), d.id, h.effInputs);
      if (!res) return;
      h.updateDraft(() => res.plot);
      h.setSelection({ kind: 'run', id: res.firstId });
      h.emitToast('Split bundled cable run into individual runs', 'info');
    },
    onPatchPlot: (d: Partial<EventStagePlot>) => h.updateDraft((p) => ({ ...p, ...d })),
    onToggleSnap: h.setSnapToGrid,
    onToggleUnderlay: h.setShowUnderlay,
    onRemoveUnderlay: () =>
      h.updateDraft((p) => ({ ...p, underlayAttachmentId: null, underlayConfig: null })),
    onRevertItem: (d: { kind: 'node' | 'power_drop' | 'run'; id: string }) =>
      h.updateDraft((p) => revertPlotItemOverride(p, d.kind, d.id)),
    onRestoreBaseItem: (id: string) => h.updateDraft((p) => restoreSuppressedBaseItem(p, id)),
    onDeleteItem: (d: { kind: 'node' | 'power_drop' | 'run'; id: string }) => {
      h.updateDraft((p) => deletePlotItem(p, d.kind, d.id, h.getEffective()));
      h.setSelection(null);
    },
  };
}

/** Props for `renderStagePlotWorkspace`. */
export interface StagePlotWorkspaceProps {
  readonly eff: EffectiveStagePlot;
  readonly actRunsVer: readonly StagePlotCableRunVerification[];
  readonly actCircuits: readonly PowerCircuitSummary[];
  readonly selection: StagePlotSelection;
  readonly routeMode: StagePlotRouteMode | null;
  readonly canEdit: boolean;
  readonly showStage: boolean;
  readonly showSignal: boolean;
  readonly showPower: boolean;
  readonly showBase: boolean;
  readonly viewMode: StagePlotViewMode;
  readonly cableLabelMode: StagePlotCableLabelMode;
  readonly showUnderlay: boolean;
  readonly snapToGrid: boolean;
  readonly zoom: number;
  readonly underlayUrl: string;
  readonly calibrating: boolean;
  readonly models: readonly ItemModel[];
  readonly signalTypes: readonly SignalTypeRecord[];
  readonly connectorTypes: readonly ConnectorTypeRecord[];
  readonly patchDevices: readonly EventPatchDevice[];
  readonly effInputs: readonly EventInputPatch[];
  readonly effOutputs: readonly EventOutputPatch[];
  readonly standTypes?: readonly StandTypeRecord[];
  readonly hiddenBaseItems: readonly HiddenBaseItemSummary[];
  readonly onZoomChange: (z: number) => void;
  readonly onSelect: (sel: StagePlotSelection) => void;
  readonly onMoveItem: (d: {
    kind: 'node' | 'power_drop';
    id: string;
    xFt: number;
    yFt: number;
  }) => void;
  readonly onInsertWaypoint: (d: { runId: string; pt: StagePointFt; index?: number }) => void;
  readonly onMoveWaypoint: (d: { runId: string; index: number; pt: StagePointFt }) => void;
  readonly onRemoveWaypoint: (d: { runId: string; index: number }) => void;
  readonly onCompleteRoute: (d: {
    targetKind: 'node' | 'power_drop';
    targetId: string;
    waypoints: StagePointFt[];
  }) => void;
  readonly onCancelRoute: () => void;
  readonly onCancelCalibrate: () => void;
  readonly onStartTapRoute: (d: { runId: string; tapIndex: number; label: string }) => void;
  readonly onCalibratePoints: (d: {
    p1Norm: { x: number; y: number };
    p2Norm: { x: number; y: number };
  }) => void;
  readonly onAddNode: (d: { kind: StagePlotNodeKind; label: string }) => void;
  readonly onAddDrop: () => void;
  readonly onPlacePatchDevice: (d: EventPatchDevice) => void;
  readonly onPlacePatchInput: (d: PatchInputPlaceGroup | EventInputPatch) => void;
  readonly onPlacePatchOutput: (d: EventOutputPatch) => void;
  readonly onPlaceAllPatch: () => void;
  readonly onAutoRoutePatch: () => void;
  readonly onStartRoute: (d: {
    kind: 'signal' | 'power';
    from: StageCableRunStartEndpoint;
    label: string;
  }) => void;
  readonly onUpdateNode: (d: { id: string; patch: Partial<StagePlotNode> }) => void;
  readonly onUpdateDrop: (d: { id: string; patch: Partial<StagePowerDrop> }) => void;
  readonly onUpdateRun: (d: { id: string; patch: Partial<StageCableRun> }) => void;
  readonly onSplitRun: (d: { id: string }) => void;
  readonly onPatchPlot: (d: Partial<EventStagePlot>) => void;
  readonly onToggleSnap: (checked: boolean) => void;
  readonly onToggleUnderlay: (checked: boolean) => void;
  readonly onRemoveUnderlay: () => void;
  readonly onRevertItem: (d: { kind: 'node' | 'power_drop' | 'run'; id: string }) => void;
  readonly onRestoreBaseItem: (id: string) => void;
  readonly onDeleteItem: (d: { kind: 'node' | 'power_drop' | 'run'; id: string }) => void;
}

/** Renders the Stage Plot `<sm-stage-plot-canvas>` and `<sm-stage-plot-inspector>` workspace. */
export function renderStagePlotWorkspace(p: StagePlotWorkspaceProps): TemplateResult {
  return html`
    <div class="workspace">
      <sm-stage-plot-canvas
        .effective=${p.eff}
        .runVerifications=${p.actRunsVer}
        .circuits=${p.actCircuits}
        .selection=${p.selection}
        .routeMode=${p.routeMode}
        ?canEdit=${p.canEdit}
        ?showStage=${p.showStage}
        ?showSignal=${p.showSignal}
        ?showPower=${p.showPower}
        ?showBase=${p.showBase}
        .viewMode=${p.viewMode}
        .cableLabelMode=${p.cableLabelMode}
        .mixerDeviceIds=${new Set(p.patchDevices.filter((d) => d.role === 'mixer').map((d) => d.id))}
        ?showUnderlay=${p.showUnderlay}
        ?snapToGrid=${p.snapToGrid}
        .zoom=${p.zoom}
        .underlayUrl=${p.underlayUrl}
        ?calibrating=${p.calibrating}
        @sm-zoom-change=${(e: CustomEvent<number>) => p.onZoomChange(e.detail)}
        @sm-select=${(e: CustomEvent<StagePlotSelection>) => p.onSelect(e.detail)}
        @sm-move-item=${(e: CustomEvent<{ kind: 'node' | 'power_drop'; id: string; xFt: number; yFt: number }>) => p.onMoveItem(e.detail)}
        @sm-insert-waypoint=${(e: CustomEvent<{ runId: string; pt: StagePointFt; index?: number }>) => p.onInsertWaypoint(e.detail)}
        @sm-move-waypoint=${(e: CustomEvent<{ runId: string; index: number; pt: StagePointFt }>) => p.onMoveWaypoint(e.detail)}
        @sm-remove-waypoint=${(e: CustomEvent<{ runId: string; index: number }>) => p.onRemoveWaypoint(e.detail)}
        @sm-complete-route=${(e: CustomEvent<{ targetKind: 'node' | 'power_drop'; targetId: string; waypoints: StagePointFt[] }>) => p.onCompleteRoute(e.detail)}
        @sm-cancel-route=${() => p.onCancelRoute()}
        @sm-cancel-calibrate=${() => p.onCancelCalibrate()}
        @sm-start-tap-route=${(e: CustomEvent<{ runId: string; tapIndex: number; label: string }>) => p.onStartTapRoute(e.detail)}
        @sm-calibrate-points=${(e: CustomEvent<{ p1Norm: { x: number; y: number }; p2Norm: { x: number; y: number } }>) => p.onCalibratePoints(e.detail)}
      ></sm-stage-plot-canvas>

      <sm-stage-plot-inspector
        .effective=${p.eff}
        .selection=${p.selection}
        .runVerifications=${p.actRunsVer}
        .models=${p.models}
        .signalTypes=${p.signalTypes}
        .connectorTypes=${p.connectorTypes}
        .patchDevices=${p.patchDevices}
        .inputPatches=${p.effInputs}
        .outputPatches=${p.effOutputs}
        ?canEdit=${p.canEdit}
        ?snapToGrid=${p.snapToGrid}
        ?showUnderlay=${p.showUnderlay}
        .hiddenBaseItems=${p.hiddenBaseItems}
        @sm-select=${(e: CustomEvent<StagePlotSelection>) => p.onSelect(e.detail)}
        @sm-add-node=${(e: CustomEvent<{ kind: StagePlotNodeKind; label: string }>) => p.onAddNode(e.detail)}
        @sm-add-drop=${() => p.onAddDrop()}
        @sm-place-patch-device=${(e: CustomEvent<EventPatchDevice>) => p.onPlacePatchDevice(e.detail)}
        @sm-place-patch-input=${(e: CustomEvent<EventInputPatch>) => p.onPlacePatchInput(e.detail)}
        @sm-place-patch-output=${(e: CustomEvent<EventOutputPatch>) => p.onPlacePatchOutput(e.detail)}
        @sm-place-all-patch=${() => p.onPlaceAllPatch()}
        @sm-auto-route-patch=${() => p.onAutoRoutePatch()}
        @sm-start-route=${(e: CustomEvent<{ kind: 'signal' | 'power'; from: StageCableRunStartEndpoint; label: string }>) => p.onStartRoute(e.detail)}
        @sm-update-node=${(e: CustomEvent<{ id: string; patch: Partial<StagePlotNode> }>) => p.onUpdateNode(e.detail)}
        @sm-update-drop=${(e: CustomEvent<{ id: string; patch: Partial<StagePowerDrop> }>) => p.onUpdateDrop(e.detail)}
        @sm-update-run=${(e: CustomEvent<{ id: string; patch: Partial<StageCableRun> }>) => p.onUpdateRun(e.detail)}
        @sm-split-run=${(e: CustomEvent<{ id: string }>) => p.onSplitRun(e.detail)}
        @sm-patch-plot=${(e: CustomEvent<Partial<EventStagePlot>>) => p.onPatchPlot(e.detail)}
        @sm-toggle-snap=${(e: CustomEvent<boolean>) => p.onToggleSnap(e.detail)}
        @sm-toggle-underlay=${(e: CustomEvent<boolean>) => p.onToggleUnderlay(e.detail)}
        @sm-remove-underlay=${() => p.onRemoveUnderlay()}
        @sm-revert-item=${(e: CustomEvent<{ kind: 'node' | 'power_drop' | 'run'; id: string }>) => p.onRevertItem(e.detail)}
        @sm-restore-base-item=${(e: CustomEvent<string>) => p.onRestoreBaseItem(e.detail)}
        @sm-delete-item=${(e: CustomEvent<{ kind: 'node' | 'power_drop' | 'run'; id: string }>) => p.onDeleteItem(e.detail)}
      ></sm-stage-plot-inspector>
    </div>
  `;
}

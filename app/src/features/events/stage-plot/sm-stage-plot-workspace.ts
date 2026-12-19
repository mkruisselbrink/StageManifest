// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Autonomous 2-column Stage Plot `.workspace` component
 * (`<sm-stage-plot-workspace>`) pairing `<sm-stage-plot-canvas>` and
 * `<sm-stage-plot-inspector>` and translating DOM canvas/inspector actions into
 * immutable draft mutations.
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
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { emitSmEvent } from '../../../lib/events.js';
import { emitToast } from '../../../lib/toast.js';
import './sm-stage-plot-canvas.js';
import type { StagePlotRouteMode, StagePlotSelection } from './sm-stage-plot-canvas.js';
import './sm-stage-plot-inspector.js';
import { stagePlotStyles } from './sm-stage-plot.css.js';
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
} from './stage-plot-auto.js';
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
} from './stage-plot-mutations.js';
import type { HiddenBaseItemSummary } from './stage-plot-settings.js';

/** Reference catalog types passed into `<sm-stage-plot-workspace>`. */
export interface StagePlotWorkspaceCatalog {
  readonly models: readonly ItemModel[];
  readonly signalTypes: readonly SignalTypeRecord[];
  readonly connectorTypes: readonly ConnectorTypeRecord[];
  readonly standTypes: readonly StandTypeRecord[];
}

/** Patch-sheet context passed into `<sm-stage-plot-workspace>`. */
export interface StagePlotWorkspacePatchContext {
  readonly devices: readonly EventPatchDevice[];
  readonly effInputs: readonly EventInputPatch[];
  readonly effOutputs: readonly EventOutputPatch[];
}

/** Display & interaction options for `<sm-stage-plot-workspace>`. */
export interface StagePlotWorkspaceViewOptions {
  readonly canEdit: boolean;
  readonly showStage: boolean;
  readonly showSignal: boolean;
  readonly showPower: boolean;
  readonly showBase: boolean;
  readonly showUnderlay: boolean;
  readonly snapToGrid: boolean;
  readonly viewMode: StagePlotViewMode;
  readonly cableLabelMode: StagePlotCableLabelMode;
  readonly zoom: number;
  readonly underlayUrl: string;
  readonly calibrating: boolean;
  readonly hiddenBaseItems: readonly HiddenBaseItemSummary[];
}

/**
 * Stage Plot 2-column canvas + inspector workspace (`<sm-stage-plot-workspace>`).
 *
 * @fires sm-update-draft
 * @fires sm-select
 * @fires sm-route-mode-change
 * @fires sm-zoom-change
 * @fires sm-snap-change
 * @fires sm-underlay-visibility-change
 * @fires sm-calibrating-change
 * @fires sm-calibrate-points
 */
export class SmStagePlotWorkspace extends LitElement {
  public static override styles = [baseControlStyles, stagePlotStyles];

  public static override properties = {
    draftPlot: { attribute: false },
    eff: { attribute: false },
    actRunsVer: { attribute: false },
    actCircuits: { attribute: false },
    selection: { attribute: false },
    routeMode: { attribute: false },
    catalog: { attribute: false },
    patchContext: { attribute: false },
    viewOptions: { attribute: false },
  };

  public draftPlot: EventStagePlot | null = null;
  public eff!: EffectiveStagePlot;
  public actRunsVer: readonly StagePlotCableRunVerification[] = [];
  public actCircuits: readonly PowerCircuitSummary[] = [];
  public selection: StagePlotSelection = null;
  public routeMode: StagePlotRouteMode | null = null;
  public catalog!: StagePlotWorkspaceCatalog;
  public patchContext!: StagePlotWorkspacePatchContext;
  public viewOptions!: StagePlotWorkspaceViewOptions;

  private emitUpdateDraft(
    mutator: (p: EventStagePlot) => EventStagePlot,
    coalesceKey?: string,
  ): void {
    emitSmEvent(this, 'sm-update-draft', { mutator, coalesceKey });
  }

  private handleCompleteRoute(d: {
    targetKind: 'node' | 'power_drop';
    targetId: string;
    waypoints: StagePointFt[];
  }): void {
    const rm = this.routeMode;
    const draft = this.draftPlot;
    if (!rm || !draft) return;
    const res = createRoutedCableRun(
      draft,
      this.eff,
      rm,
      { kind: d.targetKind, id: d.targetId },
      d.waypoints,
    );
    emitSmEvent(this, 'sm-route-mode-change', null);
    if (!res) return;
    this.emitUpdateDraft(() => res.plot);
    emitSmEvent(this, 'sm-select', { kind: 'run', id: res.id });
  }

  private handlePlaceAllPatch(): void {
    const draft = this.draftPlot;
    const eff = this.eff;
    if (!draft || !eff) return;
    const modelsById = new Map(this.catalog.models.map((m) => [m.id, m]));
    const res = placeAllUnplacedPatchItems(
      draft,
      eff,
      this.patchContext.devices,
      this.patchContext.effInputs,
      this.patchContext.effOutputs,
      this.catalog.standTypes,
      modelsById,
    );
    if (res.placedCount > 0) {
      this.emitUpdateDraft(() => res.plot);
      emitToast(this, `Placed ${res.placedCount} items from Patch List`, 'success');
    }
  }

  private handleAutoRoutePatch(): void {
    const draft = this.draftPlot;
    const eff = this.eff;
    if (!draft || !eff) return;
    const modelsById = new Map(this.catalog.models.map((m) => [m.id, m]));
    const res = autoRoutePatchSignalRuns(
      draft,
      eff,
      this.patchContext.devices,
      this.patchContext.effInputs,
      this.patchContext.effOutputs,
      modelsById,
    );
    if (res.addedCount > 0) {
      this.emitUpdateDraft(() => res.plot);
      emitToast(
        this,
        `Auto-routed ${res.addedCount} signal run${res.addedCount === 1 ? '' : 's'}`,
        'success',
      );
    } else {
      emitToast(this, 'All placed Patch List signal connections are already routed', 'info');
    }
  }

  protected override render() {
    if (!this.eff || !this.catalog || !this.patchContext || !this.viewOptions) return html``;
    const v = this.viewOptions;
    const cat = this.catalog;
    const ctx = this.patchContext;
    const standTypes = cat.standTypes;

    return html`
      <div class="workspace">
        <sm-stage-plot-canvas
          .effective=${this.eff}
          .runVerifications=${this.actRunsVer}
          .circuits=${this.actCircuits}
          .selection=${this.selection}
          .routeMode=${this.routeMode}
          ?canEdit=${v.canEdit}
          ?showStage=${v.showStage}
          ?showSignal=${v.showSignal}
          ?showPower=${v.showPower}
          ?showBase=${v.showBase}
          .viewMode=${v.viewMode}
          .cableLabelMode=${v.cableLabelMode}
          .mixerDeviceIds=${new Set(ctx.devices.filter((d) => d.role === 'mixer').map((d) => d.id))}
          ?showUnderlay=${v.showUnderlay}
          ?snapToGrid=${v.snapToGrid}
          .zoom=${v.zoom}
          .underlayUrl=${v.underlayUrl}
          ?calibrating=${v.calibrating}
          @sm-zoom-change=${(e: CustomEvent<number>) => {
            e.stopPropagation();
            emitSmEvent(this, 'sm-zoom-change', e.detail);
          }}
          @sm-select=${(e: CustomEvent<StagePlotSelection>) => {
            e.stopPropagation();
            emitSmEvent(this, 'sm-select', e.detail);
          }}
          @sm-move-item=${(
            e: CustomEvent<{ kind: 'node' | 'power_drop'; id: string; xFt: number; yFt: number }>,
          ) => {
            const d = e.detail;
            this.emitUpdateDraft(
              (p) => movePlotItem(p, this.eff, d.kind, d.id, d.xFt, d.yFt),
              `move:${d.kind}:${d.id}`,
            );
          }}
          @sm-insert-waypoint=${(
            e: CustomEvent<{ runId: string; pt: StagePointFt; index?: number }>,
          ) => {
            const d = e.detail;
            this.emitUpdateDraft((p) =>
              mutateRunWaypoints(p, this.eff, d.runId, (w) => {
                const idx =
                  d.index !== undefined ? Math.max(0, Math.min(w.length, d.index)) : w.length;
                return [...w.slice(0, idx), d.pt, ...w.slice(idx)];
              }),
            );
          }}
          @sm-move-waypoint=${(
            e: CustomEvent<{ runId: string; index: number; pt: StagePointFt }>,
          ) => {
            const d = e.detail;
            this.emitUpdateDraft(
              (p) =>
                mutateRunWaypoints(p, this.eff, d.runId, (w) =>
                  w.map((pt, i) => (i === d.index ? d.pt : pt)),
                ),
              `wp:${d.runId}:${d.index}`,
            );
          }}
          @sm-remove-waypoint=${(e: CustomEvent<{ runId: string; index: number }>) => {
            const d = e.detail;
            this.emitUpdateDraft((p) =>
              mutateRunWaypoints(p, this.eff, d.runId, (w) => w.filter((_, i) => i !== d.index)),
            );
          }}
          @sm-complete-route=${(
            e: CustomEvent<{
              targetKind: 'node' | 'power_drop';
              targetId: string;
              waypoints: StagePointFt[];
            }>,
          ) => this.handleCompleteRoute(e.detail)}
          @sm-cancel-route=${() => emitSmEvent(this, 'sm-route-mode-change', null)}
          @sm-cancel-calibrate=${() => emitSmEvent(this, 'sm-calibrating-change', false)}
          @sm-start-tap-route=${(
            e: CustomEvent<{ runId: string; tapIndex: number; label: string }>,
          ) =>
            emitSmEvent(this, 'sm-route-mode-change', {
              kind: 'power',
              from: { kind: 'run_tap', runId: e.detail.runId, tapIndex: e.detail.tapIndex },
              label: e.detail.label,
            })}
          @sm-calibrate-points=${(
            e: CustomEvent<{
              p1Norm: { x: number; y: number };
              p2Norm: { x: number; y: number };
            }>,
          ) => {
            e.stopPropagation();
            emitSmEvent(this, 'sm-calibrate-points', e.detail);
          }}
        ></sm-stage-plot-canvas>

        <sm-stage-plot-inspector
          .effective=${this.eff}
          .selection=${this.selection}
          .runVerifications=${this.actRunsVer}
          .models=${cat.models}
          .signalTypes=${cat.signalTypes}
          .connectorTypes=${cat.connectorTypes}
          .patchDevices=${ctx.devices}
          .inputPatches=${ctx.effInputs}
          .outputPatches=${ctx.effOutputs}
          ?canEdit=${v.canEdit}
          ?snapToGrid=${v.snapToGrid}
          ?showUnderlay=${v.showUnderlay}
          .hiddenBaseItems=${v.hiddenBaseItems}
          @sm-select=${(e: CustomEvent<StagePlotSelection>) => {
            e.stopPropagation();
            emitSmEvent(this, 'sm-select', e.detail);
          }}
          @sm-add-node=${(e: CustomEvent<{ kind: StagePlotNodeKind; label: string }>) => {
            if (!this.draftPlot) return;
            const res = addGenericStageNode(this.draftPlot, e.detail.kind, e.detail.label);
            this.emitUpdateDraft(() => res.plot);
            emitSmEvent(this, 'sm-select', { kind: 'node', id: res.id });
          }}
          @sm-add-drop=${() => {
            if (!this.draftPlot) return;
            const res = addVenuePowerDrop(this.draftPlot);
            this.emitUpdateDraft(() => res.plot);
            emitSmEvent(this, 'sm-select', { kind: 'power_drop', id: res.id });
          }}
          @sm-place-patch-device=${(e: CustomEvent<EventPatchDevice>) => {
            if (!this.draftPlot) return;
            this.emitUpdateDraft(
              (p) => placePatchDeviceNode(p, e.detail, p.nodes.items.length).plot,
            );
          }}
          @sm-place-patch-input=${(e: CustomEvent<PatchInputPlaceGroup | EventInputPatch>) => {
            if (!this.draftPlot) return;
            const d = e.detail;
            this.emitUpdateDraft((p) =>
              'inputs' in d
                ? placePatchInputGroup(p, d, standTypes).plot
                : placePatchInputNode(p, d, standTypes).plot,
            );
          }}
          @sm-place-patch-output=${(e: CustomEvent<EventOutputPatch>) => {
            if (!this.draftPlot) return;
            this.emitUpdateDraft(
              (p) => placePatchOutputNode(p, e.detail, p.nodes.items.length).plot,
            );
          }}
          @sm-place-all-patch=${() => this.handlePlaceAllPatch()}
          @sm-auto-route-patch=${() => this.handleAutoRoutePatch()}
          @sm-start-route=${(
            e: CustomEvent<{
              kind: 'signal' | 'power';
              from: StageCableRunStartEndpoint;
              label: string;
            }>,
          ) => emitSmEvent(this, 'sm-route-mode-change', e.detail)}
          @sm-update-node=${(e: CustomEvent<{ id: string; patch: Partial<StagePlotNode> }>) => {
            const d = e.detail;
            this.emitUpdateDraft(
              (p) => updatePlotNode(p, this.eff, d.id, d.patch),
              `edit:node:${d.id}`,
            );
          }}
          @sm-update-drop=${(e: CustomEvent<{ id: string; patch: Partial<StagePowerDrop> }>) => {
            const d = e.detail;
            this.emitUpdateDraft(
              (p) => updatePlotDrop(p, this.eff, d.id, d.patch),
              `edit:drop:${d.id}`,
            );
          }}
          @sm-update-run=${(e: CustomEvent<{ id: string; patch: Partial<StageCableRun> }>) => {
            const d = e.detail;
            this.emitUpdateDraft(
              (p) => updatePlotRun(p, this.eff, d.id, d.patch),
              `edit:run:${d.id}`,
            );
          }}
          @sm-split-run=${(e: CustomEvent<{ id: string }>) => {
            if (!this.draftPlot) return;
            const res = splitBundledCableRun(this.draftPlot, this.eff, e.detail.id, ctx.effInputs);
            if (!res) return;
            this.emitUpdateDraft(() => res.plot);
            emitSmEvent(this, 'sm-select', { kind: 'run', id: res.firstId });
            emitToast(this, 'Split bundled cable run into individual runs', 'info');
          }}
          @sm-patch-plot=${(e: CustomEvent<Partial<EventStagePlot>>) =>
            this.emitUpdateDraft((p) => ({ ...p, ...e.detail }))}
          @sm-toggle-snap=${(e: CustomEvent<boolean>) => emitSmEvent(this, 'sm-snap-change', e.detail)}
          @sm-toggle-underlay=${(e: CustomEvent<boolean>) =>
            emitSmEvent(this, 'sm-underlay-visibility-change', e.detail)}
          @sm-remove-underlay=${() =>
            this.emitUpdateDraft((p) => ({
              ...p,
              underlayAttachmentId: null,
              underlayConfig: null,
            }))}
          @sm-revert-item=${(e: CustomEvent<{ kind: 'node' | 'power_drop' | 'run'; id: string }>) =>
            this.emitUpdateDraft((p) => revertPlotItemOverride(p, e.detail.kind, e.detail.id))}
          @sm-restore-base-item=${(e: CustomEvent<string>) =>
            this.emitUpdateDraft((p) => restoreSuppressedBaseItem(p, e.detail))}
          @sm-delete-item=${(
            e: CustomEvent<{ kind: 'node' | 'power_drop' | 'run'; id: string }>,
          ) => {
            this.emitUpdateDraft((p) => deletePlotItem(p, e.detail.kind, e.detail.id, this.eff));
            emitSmEvent(this, 'sm-select', null);
          }}
        ></sm-stage-plot-inspector>
      </div>
    `;
  }
}

if (!customElements.get('sm-stage-plot-workspace')) {
  customElements.define('sm-stage-plot-workspace', SmStagePlotWorkspace);
}

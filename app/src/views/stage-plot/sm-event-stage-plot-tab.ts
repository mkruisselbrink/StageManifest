// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Top-level Stage Plot workspace tab (`<sm-event-stage-plot-tab>`) inside
 * `<sm-event-detail-view>`. Coordinates act selection, Festival Base inheritance,
 * SVG canvas editing, floorplan underlay upload & 2-point calibration,
 * `.wss-project.json` speaker-position import, SVG export, and AC Power Circuit verification.
 */

import {
  computeTwoPointUnderlaySize,
  createEmptyStagePlot,
  JSON_SCHEMA_VERSION,
  renderStagePlotSvg,
  resolveEffectiveStagePlot,
  type EventInputPatch,
  type EventPatchDevice,
  type EventPatchSheetPayload,
  type EventStagePlot,
  type StageCableRun,
  type StageCableRunStartEndpoint,
  type StagePlotNode,
  type StagePlotNodeKind,
  type StagePowerDrop,
} from '@stagemanifest/core';
import type {
  AppStateSnapshot,
  AppStateStore,
  EventStagePlotsResponse,
} from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import './sm-stage-plot-canvas.js';
import type { StagePlotRouteMode, StagePlotSelection } from './sm-stage-plot-canvas.js';
import './sm-stage-plot-inspector.js';
import {
  addGenericStageNode,
  addVenuePowerDrop,
  createRoutedCableRun,
  deletePlotItem,
  movePlotItem,
  placePatchDeviceNode,
  placePatchInputNode,
} from './sm-stage-plot-mutations.js';
import { renderStagePlotPowerPanel } from './sm-stage-plot-power-panel.js';
import { renderStagePlotToolbar } from './sm-stage-plot-toolbar.js';
import { stagePlotStyles } from './sm-stage-plot.css.js';

/** Interactive 2D Stage Plot & Power Budgeting tab (`<sm-event-stage-plot-tab>`). */
export class SmEventStagePlotTab extends LitElement {
  public static override styles = [baseControlStyles, stagePlotStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    eventId: { type: String },
    canEdit: { type: Boolean },
    patchSheet: { attribute: false },
    stagePlotsData: { attribute: false },
    selectedActId: { type: String },
    draftPlot: { state: true },
    dirty: { state: true },
    saving: { state: true },
    selection: { state: true },
    routeMode: { state: true },
    showStage: { state: true },
    showSignal: { state: true },
    showPower: { state: true },
    showBase: { state: true },
    showUnderlay: { state: true },
    snapToGrid: { state: true },
    zoom: { state: true },
    calibrating: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public eventId = '';
  public canEdit = false;
  public patchSheet: EventPatchSheetPayload | null = null;
  public stagePlotsData: EventStagePlotsResponse | null = null;
  public selectedActId = '';

  private draftPlot: EventStagePlot | null = null;
  private dirty = false;
  private saving = false;
  private selection: StagePlotSelection = null;
  private routeMode: StagePlotRouteMode | null = null;
  private showStage = true;
  private showSignal = true;
  private showPower = true;
  private showBase = true;
  private showUnderlay = true;
  private snapToGrid = true;
  private zoom = 1;
  private calibrating = false;
  private loadedActKey = '';

  protected override willUpdate(changed: Map<string, unknown>): void {
    const acts = this.stagePlotsData?.acts ?? this.patchSheet?.acts ?? [];
    const activeActId = this.selectedActId || acts[0]?.id || '';
    const key = `${this.eventId}:${activeActId}:${this.stagePlotsData?.plots.length ?? 0}`;
    if (
      activeActId &&
      (key !== this.loadedActKey || (changed.has('stagePlotsData') && !this.dirty))
    ) {
      this.loadedActKey = key;
      const existing = this.stagePlotsData?.plots.find((p) => p.actId === activeActId) ?? null;
      const baseAct = acts.find((a) => a.actKind === 'festival_base') ?? null;
      const basePlot =
        baseAct && baseAct.id !== activeActId
          ? (this.stagePlotsData?.plots.find((p) => p.actId === baseAct.id) ?? null)
          : null;
      this.draftPlot = existing ?? createEmptyStagePlot(this.eventId, activeActId, basePlot);
      this.dirty = false;
      this.selection = null;
      this.routeMode = null;
    }
  }

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private getActiveAct() {
    const acts = this.stagePlotsData?.acts ?? this.patchSheet?.acts ?? [];
    return acts.find((a) => a.id === this.selectedActId) ?? acts[0] ?? null;
  }

  private getEffectivePlot() {
    const act = this.getActiveAct();
    if (!act || !this.draftPlot) return null;
    const acts = this.stagePlotsData?.acts ?? this.patchSheet?.acts ?? [];
    const baseAct = acts.find((a) => a.actKind === 'festival_base') ?? null;
    const basePlot =
      baseAct && baseAct.id !== act.id
        ? (this.stagePlotsData?.plots.find((p) => p.actId === baseAct.id) ?? null)
        : null;
    return resolveEffectiveStagePlot(act, this.draftPlot, basePlot);
  }

  private updateDraft(mutator: (p: EventStagePlot) => EventStagePlot): void {
    if (!this.draftPlot) return;
    this.draftPlot = mutator(this.draftPlot);
    this.dirty = true;
  }

  private async handleSave(): Promise<void> {
    if (!this.draftPlot || !this.canEdit) return;
    const act = this.getActiveAct();
    if (!act) return;
    this.saving = true;
    try {
      const res = await this.store.client.saveEventStagePlot(this.eventId, act.id, {
        widthFt: this.draftPlot.widthFt,
        depthFt: this.draftPlot.depthFt,
        fohDepthFt: this.draftPlot.fohDepthFt,
        displayUnit: this.draftPlot.displayUnit,
        gridSizeFt: this.draftPlot.gridSizeFt,
        underlayAttachmentId: this.draftPlot.underlayAttachmentId,
        underlayConfig: this.draftPlot.underlayConfig,
        nodes: this.draftPlot.nodes.items,
        powerDrops: this.draftPlot.powerDrops.items,
        cableRuns: this.draftPlot.cableRuns.items,
        suppressedBaseIds: this.draftPlot.suppressedBaseIds,
        notes: this.draftPlot.notes,
      });
      this.dirty = false;
      this.dispatchEvent(
        new CustomEvent('sm-stage-plot-saved', { detail: res, bubbles: true, composed: true }),
      );
      this.emitToast('Stage Plot saved & Patch List lengths synced', 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to save Stage Plot', 'error');
    } finally {
      this.saving = false;
    }
  }

  private async handleUploadUnderlay(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !this.draftPlot) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const kind = file.type === 'image/svg+xml' ? 'other' : 'photo';
      const { attachment } = await this.store.client.uploadAttachment(
        'event',
        this.eventId,
        kind,
        file.name,
        bytes,
        file.type || 'image/png',
      );
      this.updateDraft((p) => ({
        ...p,
        underlayAttachmentId: attachment.id,
        underlayConfig: {
          opacity: 0.45,
          locked: false,
          offsetXFt: 0,
          offsetYFt: 0,
          widthFt: p.widthFt,
          heightFt: p.depthFt,
          calibration: null,
        },
      }));
      this.emitToast('Floorplan underlay uploaded — click Calibrate Scale or Save', 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Underlay upload failed', 'error');
    }
  }

  private async handleImportWss(): Promise<void> {
    const act = this.getActiveAct();
    if (!act) return;
    try {
      const res = await this.store.client.importWssToStagePlot(this.eventId, act.id);
      this.dispatchEvent(
        new CustomEvent('sm-stage-plot-saved', { detail: res, bubbles: true, composed: true }),
      );
      this.emitToast(`Imported ${res.importedCount} speaker positions from WSS`, 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'WSS speaker import failed', 'error');
    }
  }

  private handleExportSvg(): void {
    const eff = this.getEffectivePlot();
    if (!eff) return;
    const svgText = renderStagePlotSvg(eff, {
      showStageNodes: this.showStage,
      showSignalRuns: this.showSignal,
      showPowerRuns: this.showPower,
      runVerifications: this.stagePlotsData?.verification.runs ?? [],
    });
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stage-plot-${eff.actName.toLowerCase().replace(/\s+/g, '-')}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  }

  protected override render() {
    const acts = this.stagePlotsData?.acts ?? this.patchSheet?.acts ?? [];
    const activeAct = this.getActiveAct();
    const eff = this.getEffectivePlot();

    if (!activeAct || !eff || !this.draftPlot) {
      return html`
        <div class="card" style="padding:1.25rem;text-align:center">
          <p style="margin:0 0 0.65rem;color:var(--sm-text-muted)">
            Create an act on the <strong>Patch List</strong> tab (or add a default Main Set below)
            to start authoring your 2D Stage Plot and AC Power Schedule.
          </p>
          ${
            this.canEdit
              ? html`<button
                  type="button"
                  class="btn btn-primary btn-sm"
                  @click=${async () => {
                    try {
                      await this.store.client.createEventAct(this.eventId, {
                        name: 'Main Set',
                        actKind: 'act',
                      });
                      this.dispatchEvent(
                        new CustomEvent('sm-stage-plot-reload', { bubbles: true, composed: true }),
                      );
                    } catch (err) {
                      this.emitToast(
                        err instanceof Error ? err.message : 'Failed to create act',
                        'error',
                      );
                    }
                  }}
                >
                  + Create Main Set &amp; Stage Plot
                </button>`
              : ''
          }
        </div>
      `;
    }

    const underlayUrl = eff.plot.underlayAttachmentId
      ? `/api/attachments/${encodeURIComponent(eff.plot.underlayAttachmentId)}/file`
      : '';
    const actRunsVer = (this.stagePlotsData?.verification.runs ?? []).filter(
      (r) => r.actId === activeAct.id,
    );

    return html`
      ${renderStagePlotToolbar({
        acts,
        activeAct,
        displayUnit: this.draftPlot.displayUnit,
        zoom: this.zoom,
        showStage: this.showStage,
        showSignal: this.showSignal,
        showPower: this.showPower,
        showBase: this.showBase,
        hasBasePlot: eff.hasBasePlot,
        canEdit: this.canEdit,
        hasUnderlay: Boolean(underlayUrl),
        calibrating: this.calibrating,
        dirty: this.dirty,
        saving: this.saving,
        onSelectAct: (actId) =>
          this.dispatchEvent(
            new CustomEvent('sm-select-act', { detail: { actId }, bubbles: true, composed: true }),
          ),
        onToggleUnit: () =>
          this.updateDraft((p) => ({ ...p, displayUnit: p.displayUnit === 'ft' ? 'm' : 'ft' })),
        onZoomChange: (z) => (this.zoom = z),
        onToggleLayer: (layer, checked) => {
          if (layer === 'stage') this.showStage = checked;
          else if (layer === 'signal') this.showSignal = checked;
          else if (layer === 'power') this.showPower = checked;
          else this.showBase = checked;
        },
        onUploadUnderlay: (e) => void this.handleUploadUnderlay(e),
        onToggleCalibrate: () => (this.calibrating = !this.calibrating),
        onImportWss: () => void this.handleImportWss(),
        onSave: () => void this.handleSave(),
        onExportSvg: () => this.handleExportSvg(),
        onPrintAdvancing: () =>
          this.dispatchEvent(
            new CustomEvent('sm-open-advancing-print', { bubbles: true, composed: true }),
          ),
      })}

      <div class="workspace">
        <sm-stage-plot-canvas
          .effective=${eff}
          .runVerifications=${actRunsVer}
          .selection=${this.selection}
          .routeMode=${this.routeMode}
          ?canEdit=${this.canEdit}
          ?showStage=${this.showStage}
          ?showSignal=${this.showSignal}
          ?showPower=${this.showPower}
          ?showBase=${this.showBase}
          ?showUnderlay=${this.showUnderlay}
          ?snapToGrid=${this.snapToGrid}
          .zoom=${this.zoom}
          .underlayUrl=${underlayUrl}
          ?calibrating=${this.calibrating}
          @sm-select=${(e: CustomEvent<StagePlotSelection>) => (this.selection = e.detail)}
          @sm-move-item=${(
            e: CustomEvent<{ kind: 'node' | 'power_drop'; id: string; xFt: number; yFt: number }>,
          ) =>
            this.updateDraft((p) =>
              movePlotItem(
                p,
                this.getEffectivePlot(),
                e.detail.kind,
                e.detail.id,
                e.detail.xFt,
                e.detail.yFt,
              ),
            )}
          @sm-complete-route=${(e: CustomEvent<{ toNodeId: string }>) => {
            if (!this.routeMode || !this.draftPlot) return;
            const res = createRoutedCableRun(
              this.draftPlot,
              this.getEffectivePlot(),
              this.routeMode,
              e.detail.toNodeId,
            );
            this.routeMode = null;
            if (!res) return;
            this.draftPlot = res.plot;
            this.dirty = true;
            this.selection = { kind: 'run', id: res.id };
          }}
          @sm-cancel-route=${() => (this.routeMode = null)}
          @sm-cancel-calibrate=${() => (this.calibrating = false)}
          @sm-start-tap-route=${(
            e: CustomEvent<{ runId: string; tapIndex: number; label: string }>,
          ) => {
            this.routeMode = {
              kind: 'power',
              from: { kind: 'run_tap', runId: e.detail.runId, tapIndex: e.detail.tapIndex },
              label: e.detail.label,
            };
          }}
          @sm-calibrate-points=${(
            e: CustomEvent<{
              p1Norm: { x: number; y: number };
              p2Norm: { x: number; y: number };
            }>,
          ) => {
            this.calibrating = false;
            const raw = window.prompt(
              'Real-world distance between the two points (in feet):',
              '24',
            );
            const dist = Number(raw);
            if (!Number.isFinite(dist) || dist <= 0 || !this.draftPlot?.underlayConfig) return;
            const sized = computeTwoPointUnderlaySize({
              imageWidthPx: 1000,
              imageHeightPx: Math.round(
                (this.draftPlot.underlayConfig.heightFt / this.draftPlot.underlayConfig.widthFt) *
                  1000,
              ),
              p1Norm: e.detail.p1Norm,
              p2Norm: e.detail.p2Norm,
              realDistanceFt: dist,
            });
            if (!sized) return;
            this.updateDraft((p) => ({
              ...p,
              underlayConfig: p.underlayConfig
                ? {
                    ...p.underlayConfig,
                    widthFt: sized.widthFt,
                    heightFt: sized.heightFt,
                    calibration: {
                      p1Norm: e.detail.p1Norm,
                      p2Norm: e.detail.p2Norm,
                      realDistanceFt: dist,
                    },
                  }
                : null,
            }));
          }}
        ></sm-stage-plot-canvas>

        <sm-stage-plot-inspector
          .effective=${eff}
          .selection=${this.selection}
          .runVerifications=${actRunsVer}
          .models=${this.state.allModels}
          .signalTypes=${this.state.signalTypes}
          .connectorTypes=${this.state.connectorTypes}
          .patchDevices=${this.patchSheet?.devices ?? []}
          .inputPatches=${(this.patchSheet?.inputPatches ?? []).filter((p) => p.actId === activeAct.id)}
          .outputPatches=${(this.patchSheet?.outputPatches ?? []).filter(
            (p) => p.actId === activeAct.id,
          )}
          ?canEdit=${this.canEdit}
          @sm-add-node=${(e: CustomEvent<{ kind: StagePlotNodeKind; label: string }>) => {
            if (!this.draftPlot) return;
            const res = addGenericStageNode(this.draftPlot, e.detail.kind, e.detail.label);
            this.draftPlot = res.plot;
            this.dirty = true;
            this.selection = { kind: 'node', id: res.id };
          }}
          @sm-add-drop=${() => {
            if (!this.draftPlot) return;
            const res = addVenuePowerDrop(this.draftPlot);
            this.draftPlot = res.plot;
            this.dirty = true;
            this.selection = { kind: 'power_drop', id: res.id };
          }}
          @sm-place-patch-device=${(e: CustomEvent<EventPatchDevice>) => {
            if (!this.draftPlot) return;
            const res = placePatchDeviceNode(this.draftPlot, e.detail);
            this.draftPlot = res.plot;
            this.dirty = true;
            this.selection = { kind: 'node', id: res.id };
          }}
          @sm-place-patch-input=${(e: CustomEvent<EventInputPatch>) => {
            if (!this.draftPlot) return;
            const res = placePatchInputNode(this.draftPlot, e.detail);
            this.draftPlot = res.plot;
            this.dirty = true;
            this.selection = { kind: 'node', id: res.id };
          }}
          @sm-start-route=${(
            e: CustomEvent<{
              kind: 'signal' | 'power';
              from: StageCableRunStartEndpoint;
              label: string;
            }>,
          ) => {
            this.routeMode = e.detail;
          }}
          @sm-update-node=${(e: CustomEvent<{ id: string; patch: Partial<StagePlotNode> }>) =>
            this.updateDraft((p) => ({
              ...p,
              nodes: {
                schemaVersion: JSON_SCHEMA_VERSION,
                items: p.nodes.items.map((n) =>
                  n.id === e.detail.id ? { ...n, ...e.detail.patch } : n,
                ),
              },
            }))}
          @sm-update-drop=${(e: CustomEvent<{ id: string; patch: Partial<StagePowerDrop> }>) =>
            this.updateDraft((p) => ({
              ...p,
              powerDrops: {
                schemaVersion: JSON_SCHEMA_VERSION,
                items: p.powerDrops.items.map((d) =>
                  d.id === e.detail.id ? { ...d, ...e.detail.patch } : d,
                ),
              },
            }))}
          @sm-update-run=${(e: CustomEvent<{ id: string; patch: Partial<StageCableRun> }>) =>
            this.updateDraft((p) => ({
              ...p,
              cableRuns: {
                schemaVersion: JSON_SCHEMA_VERSION,
                items: p.cableRuns.items.map((r) =>
                  r.id === e.detail.id ? { ...r, ...e.detail.patch } : r,
                ),
              },
            }))}
          @sm-delete-item=${(
            e: CustomEvent<{ kind: 'node' | 'power_drop' | 'run'; id: string }>,
          ) => {
            this.updateDraft((p) => deletePlotItem(p, e.detail.kind, e.detail.id));
            this.selection = null;
          }}
        ></sm-stage-plot-inspector>
      </div>

      ${renderStagePlotPowerPanel({
        actId: activeAct.id,
        circuits: this.stagePlotsData?.verification.circuits ?? [],
        issues: this.stagePlotsData?.verification.issues ?? [],
      })}
    `;
  }
}

if (!customElements.get('sm-event-stage-plot-tab')) {
  customElements.define('sm-event-stage-plot-tab', SmEventStagePlotTab);
}

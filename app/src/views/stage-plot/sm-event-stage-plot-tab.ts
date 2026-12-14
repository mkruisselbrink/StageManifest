// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Top-level Stage Plot workspace tab (`<sm-event-stage-plot-tab>`) inside
 * `<sm-event-detail-view>`. Coordinates act selection, live client-side AC power &
 * cable verification, Undo/Redo, dirty-state guards, SVG canvas editing, floorplan
 * underlay & calibration, `.wss-project.json` import, and SVG export.
 */

import {
  createEmptyStagePlot,
  resolveEffectiveStagePlot,
  type EventItem,
  type EventPatchSheetPayload,
  type EventStagePlot,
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
  applyUnderlayCalibration,
  computeLiveStagePlotVerification,
  computeMissingPowerPackItems,
  downloadStagePlotSvg,
  listHiddenBaseItems,
  resolveActiveActPatchLists,
  saveStagePlotDraft,
  syncMissingPowerToPackList,
  uploadStagePlotUnderlay,
} from './sm-stage-plot-live.js';
import { deletePlotItem } from './sm-stage-plot-mutations.js';
import { renderStagePlotPowerPanel } from './sm-stage-plot-power-panel.js';
import {
  renderCalibrationDistanceBar,
  renderEmptyStagePlotCard,
} from './sm-stage-plot-settings.js';
import { renderStagePlotToolbar } from './sm-stage-plot-toolbar.js';
import { createWorkspaceHandlers, renderStagePlotWorkspace } from './sm-stage-plot-workspace.js';
import { stagePlotStyles } from './sm-stage-plot.css.js';

const MAX_UNDO = 50;

/** Interactive 2D Stage Plot & Power Budgeting tab (`<sm-event-stage-plot-tab>`). */
export class SmEventStagePlotTab extends LitElement {
  public static override styles = [baseControlStyles, stagePlotStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    eventId: { type: String },
    canEdit: { type: Boolean },
    eventItems: { attribute: false },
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
    pendingCalib: { state: true },
    calibInput: { state: true },
    pendingActId: { state: true },
    undoStack: { state: true },
    redoStack: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public eventId = '';
  public canEdit = false;
  public eventItems: readonly EventItem[] = [];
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
  private pendingCalib: {
    p1Norm: { x: number; y: number };
    p2Norm: { x: number; y: number };
  } | null = null;
  private calibInput = '24';
  private pendingActId: string | null = null;
  private undoStack: EventStagePlot[] = [];
  private redoStack: EventStagePlot[] = [];
  private loadedActKey = '';
  private lastCoalesceKey = '';
  private lastCoalesceAt = 0;

  private readonly onBeforeUnload = (e: BeforeUnloadEvent): void => {
    if (!this.dirty) return;
    e.preventDefault();
    e.returnValue = '';
  };

  private readonly onWindowKeydown = (e: KeyboardEvent): void => {
    if (!this.canEdit || !this.draftPlot) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (this.dirty && !this.saving) void this.handleSave();
      return;
    }
    const tag = (e.composedPath()[0] as HTMLElement | undefined)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) this.handleRedo();
      else this.handleUndo();
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && this.selection) {
      e.preventDefault();
      const sel = this.selection;
      this.updateDraft((p) => deletePlotItem(p, sel.kind, sel.id));
      this.selection = null;
    }
  };

  public override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('beforeunload', this.onBeforeUnload);
    window.addEventListener('keydown', this.onWindowKeydown);
  }

  public override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('beforeunload', this.onBeforeUnload);
    window.removeEventListener('keydown', this.onWindowKeydown);
  }

  /** Returns `true` when unsaved Stage Plot edits exist. */
  public hasUnsavedChanges(): boolean {
    return this.dirty;
  }

  /** Saves the current Stage Plot draft (used by parent dirty-state guards). */
  public async saveNow(): Promise<boolean> {
    await this.handleSave();
    return !this.dirty;
  }

  protected override willUpdate(changed: Map<string, unknown>): void {
    const acts = this.stagePlotsData?.acts ?? this.patchSheet?.acts ?? [];
    const activeActId = acts.some((a) => a.id === this.selectedActId)
      ? this.selectedActId
      : (acts[0]?.id ?? '');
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
      this.undoStack = [];
      this.redoStack = [];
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

  private getBasePlot(): EventStagePlot | null {
    const act = this.getActiveAct();
    if (!act) return null;
    const acts = this.stagePlotsData?.acts ?? this.patchSheet?.acts ?? [];
    const baseAct = acts.find((a) => a.actKind === 'festival_base') ?? null;
    return baseAct && baseAct.id !== act.id
      ? (this.stagePlotsData?.plots.find((p) => p.actId === baseAct.id) ?? null)
      : null;
  }

  private getEffectivePlot() {
    const act = this.getActiveAct();
    if (!act || !this.draftPlot) return null;
    return resolveEffectiveStagePlot(act, this.draftPlot, this.getBasePlot());
  }

  private updateDraft(mutator: (p: EventStagePlot) => EventStagePlot, coalesceKey?: string): void {
    if (!this.draftPlot) return;
    const prev = this.draftPlot;
    const next = mutator(prev);
    if (next === prev) return;
    const now = Date.now();
    const shouldCoalesce =
      Boolean(coalesceKey) &&
      coalesceKey === this.lastCoalesceKey &&
      now - this.lastCoalesceAt < 800;
    if (!shouldCoalesce) {
      this.undoStack = [...this.undoStack.slice(-(MAX_UNDO - 1)), prev];
    }
    this.lastCoalesceKey = coalesceKey ?? '';
    this.lastCoalesceAt = now;
    this.redoStack = [];
    this.draftPlot = next;
    this.dirty = true;
  }

  private handleUndo(): void {
    if (this.undoStack.length === 0 || !this.draftPlot) return;
    const prev = this.undoStack[this.undoStack.length - 1]!;
    this.undoStack = this.undoStack.slice(0, -1);
    this.redoStack = [...this.redoStack, this.draftPlot];
    this.lastCoalesceKey = '';
    this.draftPlot = prev;
    this.dirty = true;
  }

  private handleRedo(): void {
    if (this.redoStack.length === 0 || !this.draftPlot) return;
    const next = this.redoStack[this.redoStack.length - 1]!;
    this.redoStack = this.redoStack.slice(0, -1);
    this.undoStack = [...this.undoStack, this.draftPlot];
    this.lastCoalesceKey = '';
    this.draftPlot = next;
    this.dirty = true;
  }

  private async handleSave(): Promise<void> {
    if (!this.draftPlot || !this.canEdit) return;
    const act = this.getActiveAct();
    if (!act) return;
    this.saving = true;
    try {
      const res = await saveStagePlotDraft(this.store, this.eventId, act.id, this.draftPlot);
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
      const patch = await uploadStagePlotUnderlay(
        this.store,
        this.eventId,
        file,
        this.draftPlot.widthFt,
        this.draftPlot.depthFt,
      );
      this.updateDraft((p) => ({ ...p, ...patch }));
      this.emitToast('Floorplan underlay uploaded — click Calibrate Scale or Save', 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Underlay upload failed', 'error');
    }
  }

  private applyPendingCalibration(): void {
    if (!this.pendingCalib || !this.draftPlot) return;
    const updated = applyUnderlayCalibration(this.draftPlot, this.pendingCalib, this.calibInput);
    this.pendingCalib = null;
    if (updated) this.updateDraft(() => updated);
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

  protected override render() {
    const acts = this.stagePlotsData?.acts ?? this.patchSheet?.acts ?? [];
    const activeAct = this.getActiveAct();
    const eff = this.getEffectivePlot();
    if (!activeAct || !eff || !this.draftPlot) {
      return renderEmptyStagePlotCard(this.canEdit, async () => {
        try {
          await this.store.client.createEventAct(this.eventId, {
            name: 'Main Set',
            actKind: 'act',
          });
          this.dispatchEvent(
            new CustomEvent('sm-stage-plot-reload', { bubbles: true, composed: true }),
          );
        } catch (err) {
          this.emitToast(err instanceof Error ? err.message : 'Failed to create act', 'error');
        }
      });
    }

    const liveVer = computeLiveStagePlotVerification({
      eventId: this.eventId,
      acts,
      savedPlots: this.stagePlotsData?.plots ?? [],
      draftPlot: this.draftPlot,
      eventItems: this.eventItems,
      models: this.state.allModels,
      bulkStock: this.state.bulkStock,
      connectors: this.state.connectorTypes,
    });
    const actRunsVer = liveVer.runs.filter((r) => r.actId === activeAct.id);
    const actCircuits = liveVer.circuits.filter((c) => c.actId === activeAct.id);
    const missingPower = computeMissingPowerPackItems({
      plot: this.draftPlot,
      eventItems: this.eventItems,
      models: this.state.allModels,
      runVerifications: actRunsVer,
    });

    const { inputs: effInputs, outputs: effOutputs } = resolveActiveActPatchLists(
      this.patchSheet,
      activeAct.id,
    );
    const underlayUrl = eff.plot.underlayAttachmentId
      ? `/api/attachments/${encodeURIComponent(eff.plot.underlayAttachmentId)}/file`
      : '';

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
        canUndo: this.undoStack.length > 0,
        canRedo: this.redoStack.length > 0,
        onUndo: () => this.handleUndo(),
        onRedo: () => this.handleRedo(),
        onSelectAct: (actId) => {
          if (this.dirty) {
            this.pendingActId = actId;
            return;
          }
          this.dispatchEvent(
            new CustomEvent('sm-select-act', { detail: { actId }, bubbles: true, composed: true }),
          );
        },
        onToggleUnit: () => {
          if (!this.draftPlot) return;
          const nextUnit = this.draftPlot.displayUnit === 'ft' ? 'm' : 'ft';
          if (this.canEdit) this.updateDraft((p) => ({ ...p, displayUnit: nextUnit }));
          else this.draftPlot = { ...this.draftPlot, displayUnit: nextUnit };
        },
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
        onExportSvg: () =>
          downloadStagePlotSvg(eff, {
            showStage: this.showStage,
            showSignal: this.showSignal,
            showPower: this.showPower,
            runVerifications: actRunsVer,
            circuits: actCircuits,
          }),
      })}
      ${
        activeAct.actKind === 'festival_base'
          ? html`<div
              style="margin-bottom:0.55rem;padding:0.5rem 0.75rem;border-radius:var(--sm-radius-sm);font-size:0.84rem;background:color-mix(in srgb,var(--sm-ok) 10%,var(--sm-surface));border:1px solid color-mix(in srgb,var(--sm-ok) 45%,var(--sm-border))"
            >
              <strong>★ ${this.canEdit ? 'Editing' : 'Viewing'} Festival House Base</strong> —
              placements, drops, and runs here are inherited by all non-base acts.
            </div>`
          : ''
      }
      ${
        this.pendingCalib
          ? renderCalibrationDistanceBar({
              displayUnit: this.draftPlot.displayUnit,
              value: this.calibInput,
              onInput: (v) => (this.calibInput = v),
              onApply: () => this.applyPendingCalibration(),
              onCancel: () => (this.pendingCalib = null),
            })
          : ''
      }
      ${renderStagePlotWorkspace({
        eff,
        actRunsVer,
        actCircuits,
        selection: this.selection,
        routeMode: this.routeMode,
        canEdit: this.canEdit,
        showStage: this.showStage,
        showSignal: this.showSignal,
        showPower: this.showPower,
        showBase: this.showBase,
        showUnderlay: this.showUnderlay,
        snapToGrid: this.snapToGrid,
        zoom: this.zoom,
        underlayUrl,
        calibrating: this.calibrating,
        models: this.state.allModels,
        signalTypes: this.state.signalTypes,
        connectorTypes: this.state.connectorTypes,
        patchDevices: this.patchSheet?.devices ?? [],
        effInputs,
        effOutputs,
        hiddenBaseItems: listHiddenBaseItems(this.getBasePlot(), this.draftPlot),
        ...createWorkspaceHandlers({
          getDraft: () => this.draftPlot,
          getEffective: () => this.getEffectivePlot(),
          getRouteMode: () => this.routeMode,
          patchDevices: this.patchSheet?.devices ?? [],
          effInputs,
          effOutputs,
          updateDraft: (fn, key) => this.updateDraft(fn, key),
          setSelection: (sel) => (this.selection = sel),
          setRouteMode: (rm) => (this.routeMode = rm),
          setZoom: (z) => (this.zoom = z),
          setSnapToGrid: (v) => (this.snapToGrid = v),
          setShowUnderlay: (v) => (this.showUnderlay = v),
          setCalibrating: (v) => (this.calibrating = v),
          onCalibratePoints: (d) => {
            this.calibrating = false;
            this.pendingCalib = d;
            this.calibInput = this.draftPlot?.displayUnit === 'm' ? '8' : '24';
          },
          emitToast: (msg, v) => this.emitToast(msg, v),
        }),
      })}
      ${renderStagePlotPowerPanel({
        actId: activeAct.id,
        circuits: liveVer.circuits,
        issues: liveVer.issues,
        connectorTypes: this.state.connectorTypes,
        missingPowerCount: missingPower.length,
        canSyncPower: this.canEdit,
        onSelectDrop: (dropId) => (this.selection = { kind: 'power_drop', id: dropId }),
        onSyncPower: async () => {
          try {
            await syncMissingPowerToPackList(this.store, this.eventId, missingPower);
            this.dispatchEvent(
              new CustomEvent('sm-stage-plot-reload', { bubbles: true, composed: true }),
            );
            this.emitToast(
              `Synced ${missingPower.length} power item${missingPower.length === 1 ? '' : 's'} to Pack List`,
              'success',
            );
          } catch (err) {
            this.emitToast(err instanceof Error ? err.message : 'Power sync failed', 'error');
          }
        },
      })}

      <sm-confirm-dialog
        ?open=${this.pendingActId !== null}
        heading="Unsaved Stage Plot Changes"
        message="You have unsaved Stage Plot edits. Discard them and switch acts?"
        confirm-label="Discard & Switch"
        danger
        @sm-cancel=${() => (this.pendingActId = null)}
        @sm-confirm=${() => {
          const next = this.pendingActId;
          this.pendingActId = null;
          this.dirty = false;
          if (next) {
            this.dispatchEvent(
              new CustomEvent('sm-select-act', {
                detail: { actId: next },
                bubbles: true,
                composed: true,
              }),
            );
          }
        }}
      ></sm-confirm-dialog>
    `;
  }
}

if (!customElements.get('sm-event-stage-plot-tab')) {
  customElements.define('sm-event-stage-plot-tab', SmEventStagePlotTab);
}

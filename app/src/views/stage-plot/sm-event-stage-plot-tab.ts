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
  pickAndUploadUnderlay,
  resolveActiveActPatchLists,
  saveStagePlotDraft,
  syncMissingPowerToPackList,
} from './sm-stage-plot-live.js';
import { deletePlotItem } from './sm-stage-plot-mutations.js';
import { renderStagePlotPowerPanel } from './sm-stage-plot-power-panel.js';
import {
  renderCalibrationDistanceBar,
  renderEmptyStagePlotCard,
  renderStagePlotOverlays,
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
    saveError: { state: true },
    selection: { state: true },
    routeMode: { state: true },
    layers: { state: true },
    snapToGrid: { state: true },
    zoom: { state: true },
    calib: { state: true },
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
  private saveError = false;
  private autoSaveTimer: ReturnType<typeof setTimeout> | null = null;
  private saveInFlight: Promise<void> | null = null;
  private skipNextServerSync = false;
  private selection: StagePlotSelection = null;
  private routeMode: StagePlotRouteMode | null = null;
  private layers = { stage: true, signal: true, power: true, base: true, underlay: true };
  private snapToGrid = true;
  private zoom = 1;
  private calib: {
    active: boolean;
    pending: { p1Norm: { x: number; y: number }; p2Norm: { x: number; y: number } } | null;
    input: string;
  } = { active: false, pending: null, input: '24' };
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
      if (this.dirty) void this.handleSave();
      return;
    }
    const tag = (e.composedPath()[0] as HTMLElement | undefined)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) this.handleHistoryStep('redo');
      else this.handleHistoryStep('undo');
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && this.selection) {
      e.preventDefault();
      const sel = this.selection;
      this.updateDraft((p) => deletePlotItem(p, sel.kind, sel.id, this.getEffectivePlot()));
      this.selection = null;
    }
  };

  public override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('beforeunload', this.onBeforeUnload);
    window.addEventListener('keydown', this.onWindowKeydown);
  }

  private clearAutoSave(): void {
    if (this.autoSaveTimer) {
      clearTimeout(this.autoSaveTimer);
      this.autoSaveTimer = null;
    }
  }

  public override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.clearAutoSave();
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
    const key = `${this.eventId}:${activeActId}`;
    if (
      activeActId &&
      (key !== this.loadedActKey ||
        (changed.has('stagePlotsData') && !this.dirty && !this.saving && !this.skipNextServerSync))
    ) {
      const actChanged = key !== this.loadedActKey;
      this.loadedActKey = key;
      const existing = this.stagePlotsData?.plots.find((p) => p.actId === activeActId) ?? null;
      const basePlot = this.findBasePlotFor(acts, activeActId);
      this.draftPlot = existing ?? createEmptyStagePlot(this.eventId, activeActId, basePlot);
      this.dirty = false;
      this.saveError = false;
      if (actChanged) {
        this.selection = null;
        this.routeMode = null;
        this.undoStack = [];
        this.redoStack = [];
      }
    }
    if (changed.has('stagePlotsData')) this.skipNextServerSync = false;
  }

  private emit(name: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.emit('sm-toast', { message, variant });
  }

  private getActs() {
    return this.stagePlotsData?.acts ?? this.patchSheet?.acts ?? [];
  }

  private getActiveAct() {
    const acts = this.getActs();
    return acts.find((a) => a.id === this.selectedActId) ?? acts[0] ?? null;
  }

  private findBasePlotFor(
    acts: readonly { readonly id: string; readonly actKind: string }[],
    actId: string,
  ): EventStagePlot | null {
    const baseAct = acts.find((a) => a.actKind === 'festival_base');
    return baseAct && baseAct.id !== actId
      ? (this.stagePlotsData?.plots.find((p) => p.actId === baseAct.id) ?? null)
      : null;
  }

  private getBasePlot(): EventStagePlot | null {
    const act = this.getActiveAct();
    return act ? this.findBasePlotFor(this.getActs(), act.id) : null;
  }

  private getEffectivePlot() {
    const act = this.getActiveAct();
    if (!act || !this.draftPlot) return null;
    return resolveEffectiveStagePlot(act, this.draftPlot, this.getBasePlot());
  }

  private scheduleAutoSave(): void {
    if (!this.canEdit) return;
    if (this.autoSaveTimer) clearTimeout(this.autoSaveTimer);
    this.autoSaveTimer = setTimeout(() => {
      this.autoSaveTimer = null;
      if (this.dirty && !this.saving) void this.handleSave(true);
    }, 1000);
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
    this.saveError = false;
    this.scheduleAutoSave();
  }

  private handleHistoryStep(dir: 'undo' | 'redo'): void {
    const src = dir === 'undo' ? this.undoStack : this.redoStack;
    if (src.length === 0 || !this.draftPlot) return;
    const target = src[src.length - 1]!;
    if (dir === 'undo') {
      this.undoStack = src.slice(0, -1);
      this.redoStack = [...this.redoStack, this.draftPlot];
    } else {
      this.redoStack = src.slice(0, -1);
      this.undoStack = [...this.undoStack, this.draftPlot];
    }
    this.lastCoalesceKey = '';
    this.draftPlot = target;
    this.dirty = true;
    this.scheduleAutoSave();
  }

  private async handleSave(isAuto = false): Promise<void> {
    while (this.saveInFlight) {
      await this.saveInFlight;
      if (!this.dirty) return;
    }
    if (!this.draftPlot || !this.canEdit) return;
    const act = this.getActiveAct();
    if (!act) return;
    this.clearAutoSave();
    const snapshot = this.draftPlot;
    this.saving = true;
    this.saveError = false;
    const run = (async () => {
      try {
        const res = await saveStagePlotDraft(this.store, this.eventId, act.id, snapshot);
        if (this.draftPlot === snapshot) this.dirty = false;
        this.skipNextServerSync = true;
        this.emit('sm-stage-plot-saved', res);
        if (!isAuto) this.emitToast('Stage Plot saved & Patch List lengths synced', 'success');
      } catch (err) {
        this.saveError = true;
        this.emitToast(err instanceof Error ? err.message : 'Failed to save Stage Plot', 'error');
      } finally {
        this.saving = false;
        this.saveInFlight = null;
        if (this.dirty && !this.saveError) this.scheduleAutoSave();
      }
    })();
    this.saveInFlight = run;
    await run;
  }

  private async handleUploadUnderlay(e: Event): Promise<void> {
    const patch = await pickAndUploadUnderlay(this.store, this.eventId, this.draftPlot, e, (m, v) =>
      this.emitToast(m, v),
    );
    if (patch) this.updateDraft((p) => ({ ...p, ...patch }));
  }

  private applyPendingCalibration(): void {
    if (!this.calib.pending || !this.draftPlot) return;
    const updated = applyUnderlayCalibration(this.draftPlot, this.calib.pending, this.calib.input);
    this.calib = { ...this.calib, pending: null };
    if (updated) this.updateDraft(() => updated);
  }

  private async handleImportWss(): Promise<void> {
    const act = this.getActiveAct();
    if (!act) return;
    if (this.dirty) {
      await this.handleSave(true);
      if (this.dirty) return;
    }
    try {
      const res = await this.store.client.importWssToStagePlot(this.eventId, act.id);
      this.skipNextServerSync = false;
      this.emit('sm-stage-plot-saved', res);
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
          this.emit('sm-stage-plot-reload');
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

    const overlays = renderStagePlotOverlays({
      isFestivalBase: activeAct.actKind === 'festival_base',
      canEdit: this.canEdit,
      pendingActOpen: this.pendingActId !== null,
      onCancelActSwitch: () => (this.pendingActId = null),
      onConfirmActSwitch: () => {
        const next = this.pendingActId;
        this.pendingActId = null;
        this.dirty = false;
        if (next) this.emit('sm-select-act', { actId: next });
      },
    });

    return html`
      ${renderStagePlotToolbar({
        acts,
        activeAct,
        displayUnit: this.draftPlot.displayUnit,
        zoom: this.zoom,
        showStage: this.layers.stage,
        showSignal: this.layers.signal,
        showPower: this.layers.power,
        showBase: this.layers.base,
        hasBasePlot: eff.hasBasePlot,
        canEdit: this.canEdit,
        hasUnderlay: Boolean(underlayUrl),
        calibrating: this.calib.active,
        dirty: this.dirty,
        saving: this.saving,
        saveError: this.saveError,
        canUndo: this.undoStack.length > 0,
        canRedo: this.redoStack.length > 0,
        onUndo: () => this.handleHistoryStep('undo'),
        onRedo: () => this.handleHistoryStep('redo'),
        onSelectAct: (actId) => {
          void (async () => {
            if (this.dirty) {
              await this.handleSave(true);
              if (this.dirty) {
                this.pendingActId = actId;
                return;
              }
            }
            this.emit('sm-select-act', { actId });
          })();
        },
        onToggleUnit: () => {
          if (!this.draftPlot) return;
          const displayUnit = this.draftPlot.displayUnit === 'ft' ? 'm' : 'ft';
          if (this.canEdit) this.updateDraft((p) => ({ ...p, displayUnit }));
          else this.draftPlot = { ...this.draftPlot, displayUnit };
        },
        onZoomChange: (z) => (this.zoom = z),
        onToggleLayer: (l, c) => (this.layers = { ...this.layers, [l]: c }),
        onUploadUnderlay: (e) => void this.handleUploadUnderlay(e),
        onToggleCalibrate: () => (this.calib = { ...this.calib, active: !this.calib.active }),
        onImportWss: () => void this.handleImportWss(),
        onSave: () => void this.handleSave(),
        onExportSvg: () =>
          downloadStagePlotSvg(eff, {
            showStage: this.layers.stage,
            showSignal: this.layers.signal,
            showPower: this.layers.power,
            runVerifications: actRunsVer,
            circuits: actCircuits,
          }),
      })}
      ${overlays.banner}
      ${
        this.calib.pending
          ? renderCalibrationDistanceBar({
              displayUnit: this.draftPlot.displayUnit,
              value: this.calib.input,
              onInput: (v) => (this.calib = { ...this.calib, input: v }),
              onApply: () => this.applyPendingCalibration(),
              onCancel: () => (this.calib = { ...this.calib, pending: null }),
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
        showStage: this.layers.stage,
        showSignal: this.layers.signal,
        showPower: this.layers.power,
        showBase: this.layers.base,
        showUnderlay: this.layers.underlay,
        snapToGrid: this.snapToGrid,
        zoom: this.zoom,
        underlayUrl,
        calibrating: this.calib.active,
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
          models: this.state.allModels,
          standTypes: this.state.standTypes,
          updateDraft: (fn, key) => this.updateDraft(fn, key),
          setSelection: (sel) => (this.selection = sel),
          setRouteMode: (rm) => (this.routeMode = rm),
          setZoom: (z) => (this.zoom = z),
          setSnapToGrid: (v) => (this.snapToGrid = v),
          setShowUnderlay: (v) => (this.layers = { ...this.layers, underlay: v }),
          setCalibrating: (v) => (this.calib = { ...this.calib, active: v }),
          onCalibratePoints: (d) =>
            (this.calib = {
              active: false,
              pending: d,
              input: this.draftPlot?.displayUnit === 'm' ? '8' : '24',
            }),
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
            this.emit('sm-stage-plot-reload');
            const n = missingPower.length;
            this.emitToast(`Synced ${n} power item${n === 1 ? '' : 's'} to Pack List`, 'success');
          } catch (err) {
            this.emitToast(err instanceof Error ? err.message : 'Power sync failed', 'error');
          }
        },
      })}
      ${overlays.confirmDialog}
    `;
  }
}

if (!customElements.get('sm-event-stage-plot-tab')) {
  customElements.define('sm-event-stage-plot-tab', SmEventStagePlotTab);
}

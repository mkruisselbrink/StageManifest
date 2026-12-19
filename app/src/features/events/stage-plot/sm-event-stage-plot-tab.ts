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
  type StagePlotCableLabelMode,
  type StagePlotViewMode,
} from '@stagemanifest/core';
import type {
  AppStateSnapshot,
  AppStateStore,
  EventStagePlotsResponse,
} from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { emitSmEvent } from '../../../lib/events.js';
import { emitToast } from '../../../lib/toast.js';
import { html, LitElement } from 'lit';
import './sm-stage-plot-canvas.js';
import type { StagePlotRouteMode, StagePlotSelection } from './sm-stage-plot-canvas.js';
import './sm-stage-plot-inspector.js';
import {
  applyUnderlayCalibration,
  buildStagePlotWorkspaceContext,
  createDefaultActWithToast,
  downloadStagePlotSvg,
  importWssSpeakersWithToast,
  listHiddenBaseItems,
  pickAndUploadUnderlay,
  saveStagePlotDraft,
  syncMissingPowerWithToast,
} from './stage-plot-live.js';
import { deletePlotItem } from './stage-plot-mutations.js';
import { renderStagePlotPowerPanel } from './stage-plot-power-panel.js';
import {
  renderCalibrationDistanceBar,
  renderEmptyStagePlotCard,
  renderStagePlotOverlays,
} from './stage-plot-settings.js';
import './sm-stage-plot-toolbar.js';
import './sm-stage-plot-workspace.js';
import { stagePlotStyles } from './sm-stage-plot.css.js';

const MAX_UNDO = 50;

/**
 * Interactive 2D Stage Plot & Power Budgeting tab (`<sm-event-stage-plot-tab>`).
 *
 * @fires sm-select-act
 * @fires sm-stage-plot-saved
 * @fires sm-stage-plot-reload
 */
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
    viewMode: { state: true },
    cableLabelMode: { state: true },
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
  private viewMode: StagePlotViewMode = 'combined';
  private cableLabelMode: StagePlotCableLabelMode = 'compact';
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
      this.handleHistoryStep(e.shiftKey ? 'redo' : 'undo');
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
    if (!this.autoSaveTimer) return;
    clearTimeout(this.autoSaveTimer);
    this.autoSaveTimer = null;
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
      const basePlot = this.findBasePlotFor(activeActId);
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

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    emitToast(this, message, variant);
  }

  private getActs() {
    return this.stagePlotsData?.acts ?? this.patchSheet?.acts ?? [];
  }

  private getActiveAct() {
    const acts = this.getActs();
    return acts.find((a) => a.id === this.selectedActId) ?? acts[0] ?? null;
  }

  private findBasePlotFor(actId: string): EventStagePlot | null {
    const base = this.getActs().find((a) => a.actKind === 'festival_base');
    return base && base.id !== actId
      ? (this.stagePlotsData?.plots.find((p) => p.actId === base.id) ?? null)
      : null;
  }

  private getEffectivePlot() {
    const act = this.getActiveAct();
    if (!act || !this.draftPlot) return null;
    return resolveEffectiveStagePlot(act, this.draftPlot, this.findBasePlotFor(act.id));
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
    const rest = src.slice(0, -1);
    const pushed = [...(dir === 'undo' ? this.redoStack : this.undoStack), this.draftPlot];
    this.undoStack = dir === 'undo' ? rest : pushed;
    this.redoStack = dir === 'undo' ? pushed : rest;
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
        emitSmEvent(this, 'sm-stage-plot-saved', res);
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
    const res = await importWssSpeakersWithToast(this.store, this.eventId, act.id, (m, v) =>
      this.emitToast(m, v),
    );
    if (res) {
      this.skipNextServerSync = false;
      emitSmEvent(this, 'sm-stage-plot-saved', res);
    }
  }

  private async handleSelectAct(actId: string): Promise<void> {
    if (this.dirty) {
      await this.handleSave(true);
      if (this.dirty) {
        this.pendingActId = actId;
        return;
      }
    }
    emitSmEvent(this, 'sm-select-act', { actId });
  }

  private toggleDisplayUnit(): void {
    if (!this.draftPlot) return;
    const displayUnit = this.draftPlot.displayUnit === 'ft' ? 'm' : 'ft';
    if (this.canEdit) this.updateDraft((p) => ({ ...p, displayUnit }));
    else this.draftPlot = { ...this.draftPlot, displayUnit };
  }

  private exportCurrentSvg(
    eff: ReturnType<typeof resolveEffectiveStagePlot>,
    actRunsVer: ReturnType<typeof buildStagePlotWorkspaceContext>['actRunsVer'],
    actCircuits: ReturnType<typeof buildStagePlotWorkspaceContext>['actCircuits'],
  ): void {
    const mixerDeviceIds = new Set(
      (this.patchSheet?.devices ?? []).filter((d) => d.role === 'mixer').map((d) => d.id),
    );
    downloadStagePlotSvg(eff, {
      plotMode: this.viewMode,
      cableLabelMode: this.cableLabelMode,
      mixerDeviceIds,
      runVerifications: actRunsVer,
      circuits: actCircuits,
    });
  }

  protected override render() {
    const acts = this.stagePlotsData?.acts ?? this.patchSheet?.acts ?? [];
    const activeAct = this.getActiveAct();
    const eff = this.getEffectivePlot();
    if (!activeAct || !eff || !this.draftPlot) {
      return renderEmptyStagePlotCard(this.canEdit, async () => {
        if (
          await createDefaultActWithToast(this.store, this.eventId, (m, v) => this.emitToast(m, v))
        )
          emitSmEvent(this, 'sm-stage-plot-reload');
      });
    }

    const { liveVer, actRunsVer, actCircuits, missingPower, effInputs, effOutputs, underlayUrl } =
      buildStagePlotWorkspaceContext({
        eventId: this.eventId,
        acts,
        activeAct,
        eff,
        draftPlot: this.draftPlot,
        savedPlots: this.stagePlotsData?.plots ?? [],
        patchSheet: this.patchSheet,
        eventItems: this.eventItems,
        models: this.state.allModels,
        bulkStock: this.state.bulkStock,
        connectors: this.state.connectorTypes,
      });
    const overlays = renderStagePlotOverlays({
      isFestivalBase: activeAct.actKind === 'festival_base',
      canEdit: this.canEdit,
      pendingActOpen: this.pendingActId !== null,
      onCancelActSwitch: () => (this.pendingActId = null),
      onConfirmActSwitch: () => {
        const next = this.pendingActId;
        this.pendingActId = null;
        this.dirty = false;
        if (next) emitSmEvent(this, 'sm-select-act', { actId: next });
      },
    });
    const catalog = {
      models: this.state.allModels,
      signalTypes: this.state.signalTypes,
      connectorTypes: this.state.connectorTypes,
      standTypes: this.state.standTypes,
    };
    const patchContext = { devices: this.patchSheet?.devices ?? [], effInputs, effOutputs };
    const viewOptions = {
      canEdit: this.canEdit,
      showStage: this.layers.stage,
      showSignal: this.layers.signal,
      showPower: this.layers.power,
      showBase: this.layers.base,
      showUnderlay: this.layers.underlay,
      snapToGrid: this.snapToGrid,
      viewMode: this.viewMode,
      cableLabelMode: this.cableLabelMode,
      zoom: this.zoom,
      underlayUrl,
      calibrating: this.calib.active,
      hiddenBaseItems: listHiddenBaseItems(this.findBasePlotFor(activeAct.id), this.draftPlot),
    };

    return html`
      <sm-stage-plot-toolbar
        .acts=${acts}
        .activeAct=${activeAct}
        .displayUnit=${this.draftPlot.displayUnit}
        .zoom=${this.zoom}
        .viewMode=${this.viewMode}
        .cableLabelMode=${this.cableLabelMode}
        .layers=${{ showBase: this.layers.base, hasBasePlot: eff.hasBasePlot, hasUnderlay: Boolean(underlayUrl) }}
        .status=${{
          canEdit: this.canEdit,
          calibrating: this.calib.active,
          dirty: this.dirty,
          saving: this.saving,
          saveError: this.saveError,
          canUndo: this.undoStack.length > 0,
          canRedo: this.redoStack.length > 0,
        }}
        @sm-undo=${() => this.handleHistoryStep('undo')}
        @sm-redo=${() => this.handleHistoryStep('redo')}
        @sm-select-act=${(e: CustomEvent<{ actId: string }>) => {
          e.stopPropagation();
          void this.handleSelectAct(e.detail.actId);
        }}
        @sm-toggle-unit=${() => this.toggleDisplayUnit()}
        @sm-zoom-change=${(e: CustomEvent<number>) => (this.zoom = e.detail)}
        @sm-view-mode-change=${(e: CustomEvent<StagePlotViewMode>) => (this.viewMode = e.detail)}
        @sm-cable-label-mode-change=${(e: CustomEvent<StagePlotCableLabelMode>) =>
          (this.cableLabelMode = e.detail)}
        @sm-toggle-base=${(e: CustomEvent<boolean>) => (this.layers = { ...this.layers, base: e.detail })}
        @sm-upload-underlay=${(e: CustomEvent<{ event: Event }>) =>
          void this.handleUploadUnderlay(e.detail.event)}
        @sm-toggle-calibrate=${() => (this.calib = { ...this.calib, active: !this.calib.active })}
        @sm-import-wss=${() => void this.handleImportWss()}
        @sm-save=${() => void this.handleSave()}
        @sm-export-svg=${() => this.exportCurrentSvg(eff, actRunsVer, actCircuits)}
      ></sm-stage-plot-toolbar>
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
      <sm-stage-plot-workspace
        .draftPlot=${this.draftPlot}
        .eff=${eff}
        .actRunsVer=${actRunsVer}
        .actCircuits=${actCircuits}
        .selection=${this.selection}
        .routeMode=${this.routeMode}
        .catalog=${catalog}
        .patchContext=${patchContext}
        .viewOptions=${viewOptions}
        @sm-update-draft=${(
          e: CustomEvent<{ mutator: (p: EventStagePlot) => EventStagePlot; coalesceKey?: string }>,
        ) => this.updateDraft(e.detail.mutator, e.detail.coalesceKey)}
        @sm-select=${(e: CustomEvent<StagePlotSelection>) => (this.selection = e.detail)}
        @sm-route-mode-change=${(e: CustomEvent<StagePlotRouteMode | null>) => (this.routeMode = e.detail)}
        @sm-zoom-change=${(e: CustomEvent<number>) => (this.zoom = e.detail)}
        @sm-snap-change=${(e: CustomEvent<boolean>) => (this.snapToGrid = e.detail)}
        @sm-underlay-visibility-change=${(e: CustomEvent<boolean>) =>
          (this.layers = { ...this.layers, underlay: e.detail })}
        @sm-calibrating-change=${(e: CustomEvent<boolean>) =>
          (this.calib = { ...this.calib, active: e.detail })}
        @sm-calibrate-points=${(
          e: CustomEvent<{ p1Norm: { x: number; y: number }; p2Norm: { x: number; y: number } }>,
        ) =>
          (this.calib = {
            active: false,
            pending: e.detail,
            input: this.draftPlot?.displayUnit === 'm' ? '8' : '24',
          })}
      ></sm-stage-plot-workspace>
      ${renderStagePlotPowerPanel({
        actId: activeAct.id,
        circuits: liveVer.circuits,
        issues: liveVer.issues,
        connectorTypes: this.state.connectorTypes,
        missingPowerCount: missingPower.length,
        canSyncPower: this.canEdit,
        onSelectDrop: (dropId) => (this.selection = { kind: 'power_drop', id: dropId }),
        onSyncPower: async () => {
          const ok = await syncMissingPowerWithToast(
            this.store,
            this.eventId,
            missingPower,
            (m, v) => this.emitToast(m, v),
          );
          if (ok) emitSmEvent(this, 'sm-stage-plot-reload');
        },
      })}
      ${overlays.confirmDialog}
    `;
  }
}

if (!customElements.get('sm-event-stage-plot-tab')) {
  customElements.define('sm-event-stage-plot-tab', SmEventStagePlotTab);
}

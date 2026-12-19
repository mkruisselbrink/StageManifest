// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Autonomous Stage Plot workspace toolbar (`<sm-stage-plot-toolbar>`): act
 * switcher, units, zoom, layer/label modes, upload/calibrate, WSS sync, SVG
 * export, undo/redo, and save status.
 */

import type {
  EventAct,
  StagePlotCableLabelMode,
  StagePlotDisplayUnit,
  StagePlotViewMode,
} from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { emitSmEvent } from '../../../lib/events.js';
import { stagePlotStyles } from './sm-stage-plot.css.js';

/** Layer & asset presence flags shown in `<sm-stage-plot-toolbar>`. */
export interface StagePlotToolbarLayers {
  readonly showBase: boolean;
  readonly hasBasePlot: boolean;
  readonly hasUnderlay: boolean;
}

/** Edit/history/save flags shown in `<sm-stage-plot-toolbar>`. */
export interface StagePlotToolbarStatus {
  readonly canEdit: boolean;
  readonly calibrating: boolean;
  readonly dirty: boolean;
  readonly saving: boolean;
  readonly saveError: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

const VIEW_MODES: readonly { readonly id: StagePlotViewMode; readonly label: string }[] = [
  { id: 'combined', label: 'All' },
  { id: 'stage_setup', label: 'Stage & Mics' },
  { id: 'signal_backbone', label: 'Signal Backbone' },
  { id: 'power_only', label: 'AC Power' },
];

/**
 * Stage Plot workspace toolbar (`<sm-stage-plot-toolbar>`).
 *
 * @fires sm-undo
 * @fires sm-redo
 * @fires sm-select-act
 * @fires sm-toggle-unit
 * @fires sm-zoom-change
 * @fires sm-view-mode-change
 * @fires sm-cable-label-mode-change
 * @fires sm-toggle-base
 * @fires sm-upload-underlay
 * @fires sm-toggle-calibrate
 * @fires sm-import-wss
 * @fires sm-save
 * @fires sm-export-svg
 */
export class SmStagePlotToolbar extends LitElement {
  public static override styles = [baseControlStyles, stagePlotStyles];

  public static override properties = {
    acts: { attribute: false },
    activeAct: { attribute: false },
    displayUnit: { type: String },
    zoom: { type: Number },
    viewMode: { type: String },
    cableLabelMode: { type: String },
    layers: { attribute: false },
    status: { attribute: false },
  };

  public acts: readonly EventAct[] = [];
  public activeAct!: EventAct;
  public displayUnit: StagePlotDisplayUnit = 'ft';
  public zoom = 1;
  public viewMode: StagePlotViewMode = 'combined';
  public cableLabelMode: StagePlotCableLabelMode = 'compact';
  public layers: StagePlotToolbarLayers = {
    showBase: true,
    hasBasePlot: false,
    hasUnderlay: false,
  };
  public status: StagePlotToolbarStatus = {
    canEdit: false,
    calibrating: false,
    dirty: false,
    saving: false,
    saveError: false,
    canUndo: false,
    canRedo: false,
  };

  protected override render() {
    if (!this.activeAct) return html``;
    const { layers, status } = this;

    return html`
      <div class="toolbar">
        <div class="toolbar-group">
          <label class="sp-act-label" for="sp-act"> Act: </label>
          <select
            id="sp-act"
            class="select sp-act-select"
            .value=${this.activeAct.id}
            @change=${(e: Event) => {
              const el = e.target as HTMLSelectElement;
              const nextId = el.value;
              if (status.dirty) el.value = this.activeAct.id;
              emitSmEvent(this, 'sm-select-act', { actId: nextId });
            }}
          >
            ${this.acts.map((a) => {
              const label =
                a.actKind === 'festival_base'
                  ? `★ ${a.name}${/\bbase\b/i.test(a.name) ? '' : ' (Base)'}`
                  : a.name;
              return html`<option value=${a.id} ?selected=${a.id === this.activeAct.id}>
                ${label}
              </option>`;
            })}
          </select>

          <button
            type="button"
            class="btn btn-sm"
            @click=${() => emitSmEvent(this, 'sm-toggle-unit')}
          >
            Units: ${this.displayUnit}
          </button>

          <button
            type="button"
            class="btn btn-sm"
            @click=${() =>
              emitSmEvent(
                this,
                'sm-zoom-change',
                Math.max(0.6, Math.round((this.zoom - 0.15) * 100) / 100),
              )}
            aria-label="Zoom out"
          >
            −
          </button>
          <button
            type="button"
            class="btn btn-sm"
            @click=${() => emitSmEvent(this, 'sm-zoom-change', 1)}
            aria-label="Reset zoom"
          >
            ${Math.round(this.zoom * 100)}%
          </button>
          <button
            type="button"
            class="btn btn-sm"
            @click=${() =>
              emitSmEvent(
                this,
                'sm-zoom-change',
                Math.min(2, Math.round((this.zoom + 0.15) * 100) / 100),
              )}
            aria-label="Zoom in"
          >
            +
          </button>
        </div>

        <div class="toolbar-group" role="group" aria-label="Stage plot view mode">
          ${VIEW_MODES.map(
            (m) =>
              html`<button
                type="button"
                class="btn btn-sm ${this.viewMode === m.id ? 'btn-primary' : ''}"
                aria-pressed=${this.viewMode === m.id ? 'true' : 'false'}
                @click=${() => emitSmEvent(this, 'sm-view-mode-change', m.id)}
              >
                ${m.label}
              </button>`,
          )}
          <select
            class="select sp-label-mode-select"
            aria-label="Cable label style"
            .value=${this.cableLabelMode}
            @change=${(e: Event) =>
              emitSmEvent(
                this,
                'sm-cable-label-mode-change',
                (e.target as HTMLSelectElement).value as StagePlotCableLabelMode,
              )}
          >
            <option value="compact" ?selected=${this.cableLabelMode === 'compact'}>
              Labels: Compact
            </option>
            <option value="full" ?selected=${this.cableLabelMode === 'full'}>Labels: Full</option>
            <option value="selected" ?selected=${this.cableLabelMode === 'selected'}>
              Labels: Selected
            </option>
            <option value="off" ?selected=${this.cableLabelMode === 'off'}>Labels: Off</option>
          </select>
          ${
            layers.hasBasePlot
              ? html`<label class="layer-pill">
                  <input
                    type="checkbox"
                    .checked=${layers.showBase}
                    @change=${(e: Event) =>
                      emitSmEvent(this, 'sm-toggle-base', (e.target as HTMLInputElement).checked)}
                  />
                  Festival Base
                </label>`
              : ''
          }
        </div>

        <div class="toolbar-group">
          ${
            status.canEdit
              ? html`
                  <label class="btn btn-sm file-trigger">
                    Upload Floorplan
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      class="sr-only"
                      @change=${(e: Event) => emitSmEvent(this, 'sm-upload-underlay', { event: e })}
                    />
                  </label>
                  ${
                    layers.hasUnderlay
                      ? html`<button
                          type="button"
                          class="btn btn-sm"
                          @click=${() => emitSmEvent(this, 'sm-toggle-calibrate')}
                        >
                          ${status.calibrating ? 'Calibrating…' : 'Calibrate Scale'}
                        </button>`
                      : ''
                  }
                  <button
                    type="button"
                    class="btn btn-sm"
                    @click=${() => emitSmEvent(this, 'sm-import-wss')}
                  >
                    Sync WSS Speakers
                  </button>
                `
              : ''
          }
          <button
            type="button"
            class="btn btn-sm"
            @click=${() => emitSmEvent(this, 'sm-export-svg')}
          >
            Export SVG
          </button>
          ${
            status.canEdit
              ? html`
                  <button
                    type="button"
                    class="btn btn-sm"
                    title="Undo (Ctrl/Cmd+Z)"
                    aria-label="Undo"
                    ?disabled=${!status.canUndo}
                    @click=${() => emitSmEvent(this, 'sm-undo')}
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2.2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M9 14 4 9l5-5" />
                      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm"
                    title="Redo (Ctrl/Cmd+Shift+Z)"
                    aria-label="Redo"
                    ?disabled=${!status.canRedo}
                    @click=${() => emitSmEvent(this, 'sm-redo')}
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2.2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <path d="m15 14 5-5-5-5" />
                      <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
                    </svg>
                  </button>
                `
              : ''
          }
          ${
            status.canEdit
              ? status.saving
                ? html`<span class="badge">Saving…</span>`
                : status.saveError
                  ? html`<button
                      type="button"
                      class="btn btn-sm btn-danger-outline"
                      @click=${() => emitSmEvent(this, 'sm-save')}
                    >
                      Retry Save
                    </button>`
                  : status.dirty
                    ? html`<button
                        type="button"
                        class="btn btn-sm btn-primary"
                        @click=${() => emitSmEvent(this, 'sm-save')}
                      >
                        Save Now
                      </button>`
                    : html`<span class="badge">✓ Saved</span>`
              : ''
          }
        </div>
      </div>
    `;
  }
}

if (!customElements.get('sm-stage-plot-toolbar')) {
  customElements.define('sm-stage-plot-toolbar', SmStagePlotToolbar);
}

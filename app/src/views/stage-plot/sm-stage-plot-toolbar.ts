// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Pure Lit render helper for the Stage Plot workspace toolbar (act switcher, units, zoom, layers, actions). */

import type {
  EventAct,
  StagePlotCableLabelMode,
  StagePlotDisplayUnit,
  StagePlotViewMode,
} from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';

const VIEW_MODES: readonly { readonly id: StagePlotViewMode; readonly label: string }[] = [
  { id: 'combined', label: 'All' },
  { id: 'stage_setup', label: 'Stage & Mics' },
  { id: 'signal_backbone', label: 'Signal Backbone' },
  { id: 'power_only', label: 'AC Power' },
];

/** Renders the top toolbar of `<sm-event-stage-plot-tab>`. */
export function renderStagePlotToolbar(p: {
  readonly acts: readonly EventAct[];
  readonly activeAct: EventAct;
  readonly displayUnit: StagePlotDisplayUnit;
  readonly zoom: number;
  readonly viewMode: StagePlotViewMode;
  readonly cableLabelMode: StagePlotCableLabelMode;
  readonly showBase: boolean;
  readonly hasBasePlot: boolean;
  readonly canEdit: boolean;
  readonly hasUnderlay: boolean;
  readonly calibrating: boolean;
  readonly dirty: boolean;
  readonly saving: boolean;
  readonly saveError?: boolean;
  readonly canUndo?: boolean;
  readonly canRedo?: boolean;
  readonly onUndo?: () => void;
  readonly onRedo?: () => void;
  readonly onSelectAct: (actId: string) => void;
  readonly onToggleUnit: () => void;
  readonly onZoomChange: (zoom: number) => void;
  readonly onViewModeChange: (mode: StagePlotViewMode) => void;
  readonly onCableLabelModeChange: (mode: StagePlotCableLabelMode) => void;
  readonly onToggleBase: (checked: boolean) => void;
  readonly onUploadUnderlay: (e: Event) => void;
  readonly onToggleCalibrate: () => void;
  readonly onImportWss: () => void;
  readonly onSave: () => void;
  readonly onExportSvg: () => void;
}): TemplateResult {
  return html`
    <div class="toolbar">
      <div class="toolbar-group">
        <label style="font-size:0.8rem;font-weight:600;color:var(--sm-text-muted)" for="sp-act">
          Act:
        </label>
        <select
          id="sp-act"
          class="select"
          style="width:auto;min-width:150px;padding:0.28rem 1.85rem 0.28rem 0.5rem;font-size:0.82rem;height:30px"
          .value=${p.activeAct.id}
          @change=${(e: Event) => {
            const el = e.target as HTMLSelectElement;
            const nextId = el.value;
            if (p.dirty) el.value = p.activeAct.id;
            p.onSelectAct(nextId);
          }}
        >
          ${p.acts.map((a) => {
            const label =
              a.actKind === 'festival_base'
                ? `★ ${a.name}${/\bbase\b/i.test(a.name) ? '' : ' (Base)'}`
                : a.name;
            return html`<option value=${a.id} ?selected=${a.id === p.activeAct.id}>
              ${label}
            </option>`;
          })}
        </select>

        <button type="button" class="btn btn-sm" @click=${p.onToggleUnit}>
          Units: ${p.displayUnit}
        </button>

        <button
          type="button"
          class="btn btn-sm"
          @click=${() => p.onZoomChange(Math.max(0.6, Math.round((p.zoom - 0.15) * 100) / 100))}
          aria-label="Zoom out"
        >
          −
        </button>
        <button
          type="button"
          class="btn btn-sm"
          @click=${() => p.onZoomChange(1)}
          aria-label="Reset zoom"
        >
          ${Math.round(p.zoom * 100)}%
        </button>
        <button
          type="button"
          class="btn btn-sm"
          @click=${() => p.onZoomChange(Math.min(2, Math.round((p.zoom + 0.15) * 100) / 100))}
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
              class="btn btn-sm ${p.viewMode === m.id ? 'btn-primary' : ''}"
              aria-pressed=${p.viewMode === m.id ? 'true' : 'false'}
              @click=${() => p.onViewModeChange(m.id)}
            >
              ${m.label}
            </button>`,
        )}
        <select
          class="select"
          aria-label="Cable label style"
          style="width:auto;padding:0.2rem 1.65rem 0.2rem 0.45rem;font-size:0.78rem;height:28px"
          .value=${p.cableLabelMode}
          @change=${(e: Event) =>
            p.onCableLabelModeChange(
              (e.target as HTMLSelectElement).value as StagePlotCableLabelMode,
            )}
        >
          <option value="compact" ?selected=${p.cableLabelMode === 'compact'}>
            Labels: Compact
          </option>
          <option value="full" ?selected=${p.cableLabelMode === 'full'}>Labels: Full</option>
          <option value="selected" ?selected=${p.cableLabelMode === 'selected'}>
            Labels: Selected
          </option>
          <option value="off" ?selected=${p.cableLabelMode === 'off'}>Labels: Off</option>
        </select>
        ${
          p.hasBasePlot
            ? html`<label class="layer-pill">
                <input
                  type="checkbox"
                  .checked=${p.showBase}
                  @change=${(e: Event) => p.onToggleBase((e.target as HTMLInputElement).checked)}
                />
                Festival Base
              </label>`
            : ''
        }
      </div>

      <div class="toolbar-group">
        ${
          p.canEdit
            ? html`
                <label class="btn btn-sm file-trigger">
                  Upload Floorplan
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    class="sr-only"
                    @change=${p.onUploadUnderlay}
                  />
                </label>
                ${
                  p.hasUnderlay
                    ? html`<button type="button" class="btn btn-sm" @click=${p.onToggleCalibrate}>
                        ${p.calibrating ? 'Calibrating…' : 'Calibrate Scale'}
                      </button>`
                    : ''
                }
                <button type="button" class="btn btn-sm" @click=${p.onImportWss}>
                  Sync WSS Speakers
                </button>
              `
            : ''
        }
        <button type="button" class="btn btn-sm" @click=${p.onExportSvg}>Export SVG</button>
        ${
          p.canEdit
            ? html`
                <button
                  type="button"
                  class="btn btn-sm"
                  title="Undo (Ctrl/Cmd+Z)"
                  aria-label="Undo"
                  ?disabled=${!p.canUndo}
                  @click=${() => p.onUndo?.()}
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
                  ?disabled=${!p.canRedo}
                  @click=${() => p.onRedo?.()}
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
          p.canEdit
            ? p.saving
              ? html`<span class="badge">Saving…</span>`
              : p.saveError
                ? html`<button
                    type="button"
                    class="btn btn-sm btn-danger-outline"
                    @click=${p.onSave}
                  >
                    Retry Save
                  </button>`
                : p.dirty
                  ? html`<button type="button" class="btn btn-sm btn-primary" @click=${p.onSave}>
                      Save Now
                    </button>`
                  : html`<span class="badge">✓ Saved</span>`
            : ''
        }
      </div>
    </div>
  `;
}

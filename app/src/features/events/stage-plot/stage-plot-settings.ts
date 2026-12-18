// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Collapsible Stage Dimensions, Grid Snap, Underlay controls, Hidden Base Items
 * recovery list, and inline 2-point scale calibration bar for `<sm-event-stage-plot-tab>`.
 */

import type { EventStagePlot } from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import '@stagemanifest/ui/define/sm-confirm-dialog';

/** Hidden base item summary shown in the Restore list. */
export interface HiddenBaseItemSummary {
  readonly id: string;
  readonly label: string;
  readonly kindLabel: string;
}

/** Renders the "Add to Stage" quick-add palette buttons in the Stage Plot inspector. */
export function renderAddToStageSection(props: {
  readonly canEdit: boolean;
  readonly showAutoRoute: boolean;
  readonly onAddNode: (kind: 'station' | 'speaker' | 'power_distro', label: string) => void;
  readonly onAddDrop: () => void;
  readonly onAutoRoute: () => void;
}): TemplateResult {
  return html`
    <div class="inspector-section">
      <h3>Add to Stage</h3>
      <div style="display:flex;flex-wrap:wrap;gap:0.35rem">
        <button
          type="button"
          class="btn btn-sm"
          ?disabled=${!props.canEdit}
          @click=${() => props.onAddNode('station', 'Stage Station')}
        >
          + Station / Riser
        </button>
        <button
          type="button"
          class="btn btn-sm"
          ?disabled=${!props.canEdit}
          @click=${() => props.onAddNode('speaker', 'Speaker')}
        >
          + Speaker
        </button>
        <button
          type="button"
          class="btn btn-sm"
          ?disabled=${!props.canEdit}
          @click=${() => props.onAddNode('power_distro', 'Power Strip')}
        >
          + Power Strip / PDU
        </button>
        <button
          type="button"
          class="btn btn-sm"
          ?disabled=${!props.canEdit}
          @click=${() => props.onAddDrop()}
        >
          ⚡ Venue Power Drop
        </button>
        ${
          props.canEdit && props.showAutoRoute
            ? html`<button
                type="button"
                class="btn btn-sm"
                title="Auto-create signal runs for placed Patch List sources &amp; subsnakes"
                @click=${() => props.onAutoRoute()}
              >
                Auto-Route Signal
              </button>`
            : ''
        }
      </div>
    </div>
  `;
}

/** Renders the collapsible Stage & Floorplan Settings panel inside the Stage Plot inspector. */
export function renderStageSettingsPanel(props: {
  readonly plot: EventStagePlot;
  readonly snapToGrid: boolean;
  readonly showUnderlay: boolean;
  readonly canEdit: boolean;
  readonly hiddenBaseItems: readonly HiddenBaseItemSummary[];
  readonly onPatchPlot: (patch: Partial<EventStagePlot>) => void;
  readonly onToggleSnap: (checked: boolean) => void;
  readonly onToggleUnderlay: (checked: boolean) => void;
  readonly onRemoveUnderlay: () => void;
  readonly onRestoreBaseItem: (id: string) => void;
}): TemplateResult {
  const { plot, canEdit } = props;
  const dis = !canEdit;
  const u = plot.underlayConfig;

  return html`
    <details class="inspector-section" style="padding-top:0.2rem">
      <summary
        style="cursor:pointer;font-size:0.84rem;font-weight:700;color:var(--sm-text);list-style:none;display:flex;justify-content:space-between;align-items:center"
      >
        <span>Stage &amp; Floorplan Settings</span>
        <span style="font-size:0.75rem;color:var(--sm-text-muted)">▸</span>
      </summary>
      <div style="display:flex;flex-direction:column;gap:0.45rem;margin-top:0.5rem">
        <div class="field-row">
          <div class="field-sm">
            <label for="sp-s-w">Width (ft)</label>
            <input
              id="sp-s-w"
              type="number"
              min="8"
              max="200"
              step="1"
              class="tabular"
              ?disabled=${dis}
              .value=${String(plot.widthFt)}
              @change=${(e: Event) => {
                const v = Number((e.target as HTMLInputElement).value);
                if (Number.isFinite(v) && v >= 8 && v <= 200) props.onPatchPlot({ widthFt: v });
              }}
            />
          </div>
          <div class="field-sm">
            <label for="sp-s-d">Depth (ft)</label>
            <input
              id="sp-s-d"
              type="number"
              min="6"
              max="150"
              step="1"
              class="tabular"
              ?disabled=${dis}
              .value=${String(plot.depthFt)}
              @change=${(e: Event) => {
                const v = Number((e.target as HTMLInputElement).value);
                if (Number.isFinite(v) && v >= 6 && v <= 150) props.onPatchPlot({ depthFt: v });
              }}
            />
          </div>
        </div>
        <div class="field-row">
          <div class="field-sm">
            <label for="sp-s-back">Backstage (ft)</label>
            <input
              id="sp-s-back"
              type="number"
              min="0"
              max="150"
              step="1"
              class="tabular"
              ?disabled=${dis}
              .value=${String(plot.backstageDepthFt ?? 0)}
              @change=${(e: Event) => {
                const v = Number((e.target as HTMLInputElement).value);
                if (Number.isFinite(v) && v >= 0 && v <= 150) {
                  props.onPatchPlot({ backstageDepthFt: v });
                }
              }}
            />
          </div>
          <div class="field-sm">
            <label for="sp-s-foh">FOH Depth (ft)</label>
            <input
              id="sp-s-foh"
              type="number"
              min="0"
              max="150"
              step="1"
              class="tabular"
              ?disabled=${dis}
              .value=${String(plot.fohDepthFt)}
              @change=${(e: Event) => {
                const v = Number((e.target as HTMLInputElement).value);
                if (Number.isFinite(v) && v >= 0 && v <= 150) props.onPatchPlot({ fohDepthFt: v });
              }}
            />
          </div>
        </div>
        <div class="field-row">
          <div class="field-sm">
            <label for="sp-s-lw">Left Wing (ft)</label>
            <input
              id="sp-s-lw"
              type="number"
              min="0"
              max="150"
              step="1"
              class="tabular"
              ?disabled=${dis}
              .value=${String(plot.leftWingFt ?? 0)}
              @change=${(e: Event) => {
                const v = Number((e.target as HTMLInputElement).value);
                if (Number.isFinite(v) && v >= 0 && v <= 150) props.onPatchPlot({ leftWingFt: v });
              }}
            />
          </div>
          <div class="field-sm">
            <label for="sp-s-rw">Right Wing (ft)</label>
            <input
              id="sp-s-rw"
              type="number"
              min="0"
              max="150"
              step="1"
              class="tabular"
              ?disabled=${dis}
              .value=${String(plot.rightWingFt ?? 0)}
              @change=${(e: Event) => {
                const v = Number((e.target as HTMLInputElement).value);
                if (Number.isFinite(v) && v >= 0 && v <= 150) {
                  props.onPatchPlot({ rightWingFt: v });
                }
              }}
            />
          </div>
        </div>
        <div class="field-row">
          <div class="field-sm">
            <label for="sp-s-grid">Grid (ft)</label>
            <input
              id="sp-s-grid"
              type="number"
              min="0"
              max="20"
              step="0.5"
              class="tabular"
              ?disabled=${dis}
              .value=${String(plot.gridSizeFt)}
              @change=${(e: Event) => {
                const v = Number((e.target as HTMLInputElement).value);
                if (Number.isFinite(v) && v >= 0 && v <= 20) props.onPatchPlot({ gridSizeFt: v });
              }}
            />
          </div>
        </div>
        <label style="display:flex;align-items:center;gap:0.4rem;font-size:0.8rem">
          <input
            type="checkbox"
            .checked=${props.snapToGrid}
            @change=${(e: Event) => props.onToggleSnap((e.target as HTMLInputElement).checked)}
          />
          Snap to grid while dragging
        </label>

        ${
          plot.underlayAttachmentId && u
            ? html`
                <div
                  style="margin-top:0.35rem;padding-top:0.45rem;border-top:1px solid var(--sm-border);display:flex;flex-direction:column;gap:0.4rem"
                >
                  <div style="display:flex;justify-content:space-between;align-items:center">
                    <label style="display:flex;align-items:center;gap:0.4rem;font-size:0.8rem">
                      <input
                        type="checkbox"
                        .checked=${props.showUnderlay}
                        @change=${(e: Event) =>
                          props.onToggleUnderlay((e.target as HTMLInputElement).checked)}
                      />
                      Show Floorplan Underlay
                    </label>
                    ${
                      canEdit
                        ? html`<button
                            type="button"
                            class="btn btn-sm"
                            style="color:var(--sm-danger)"
                            @click=${props.onRemoveUnderlay}
                          >
                            Remove
                          </button>`
                        : ''
                    }
                  </div>
                  <div class="field-sm">
                    <label for="sp-u-op">Opacity (${Math.round(u.opacity * 100)}%)</label>
                    <input
                      id="sp-u-op"
                      type="range"
                      min="0.1"
                      max="1"
                      step="0.05"
                      ?disabled=${dis}
                      .value=${String(u.opacity)}
                      @input=${(e: Event) =>
                        props.onPatchPlot({
                          underlayConfig: {
                            ...u,
                            opacity: Number((e.target as HTMLInputElement).value),
                          },
                        })}
                    />
                  </div>
                  <div class="field-row">
                    <div class="field-sm">
                      <label for="sp-u-ox">Offset X (ft)</label>
                      <input
                        id="sp-u-ox"
                        type="number"
                        step="0.5"
                        class="tabular"
                        ?disabled=${dis}
                        .value=${String(u.offsetXFt)}
                        @change=${(e: Event) =>
                          props.onPatchPlot({
                            underlayConfig: {
                              ...u,
                              offsetXFt: Number((e.target as HTMLInputElement).value) || 0,
                            },
                          })}
                      />
                    </div>
                    <div class="field-sm">
                      <label for="sp-u-oy">Offset Y (ft)</label>
                      <input
                        id="sp-u-oy"
                        type="number"
                        step="0.5"
                        class="tabular"
                        ?disabled=${dis}
                        .value=${String(u.offsetYFt)}
                        @change=${(e: Event) =>
                          props.onPatchPlot({
                            underlayConfig: {
                              ...u,
                              offsetYFt: Number((e.target as HTMLInputElement).value) || 0,
                            },
                          })}
                      />
                    </div>
                  </div>
                </div>
              `
            : ''
        }
      </div>
    </details>

    ${
      props.hiddenBaseItems.length > 0 && canEdit
        ? html`
            <details class="inspector-section" style="padding-top:0.2rem">
              <summary
                style="cursor:pointer;font-size:0.84rem;font-weight:700;color:var(--sm-text);list-style:none;display:flex;justify-content:space-between;align-items:center"
              >
                <span>Hidden Base Items (${props.hiddenBaseItems.length})</span>
                <span style="font-size:0.75rem;color:var(--sm-text-muted)">▸</span>
              </summary>
              <div style="display:flex;flex-direction:column;gap:0.3rem;margin-top:0.45rem">
                ${props.hiddenBaseItems.map(
                  (item) => html`
                    <div class="unplaced-item">
                      <span>
                        <strong>${item.label}</strong>
                        <span style="font-size:0.74rem;color:var(--sm-text-muted)">
                          (${item.kindLabel})
                        </span>
                      </span>
                      <button
                        type="button"
                        class="btn btn-sm"
                        @click=${() => props.onRestoreBaseItem(item.id)}
                      >
                        Restore
                      </button>
                    </div>
                  `,
                )}
              </div>
            </details>
          `
        : ''
    }
  `;
}

/** Renders the empty-act Stage Plot onboarding card. */
export function renderEmptyStagePlotCard(
  canEdit: boolean,
  onCreateMainSet: () => void,
): TemplateResult {
  return html`
    <div class="card" style="padding:1.25rem;text-align:center">
      <p style="margin:0 0 0.65rem;color:var(--sm-text-muted)">
        Create an act on the <strong>Patch List</strong> tab (or add a default Main Set below) to
        start authoring your 2D Stage Plot and AC Power Schedule.
      </p>
      ${
        canEdit
          ? html`<button type="button" class="btn btn-primary btn-sm" @click=${onCreateMainSet}>
              + Create Main Set &amp; Stage Plot
            </button>`
          : ''
      }
    </div>
  `;
}

/** Renders the inline 2-point scale calibration bar (replacing `window.prompt()`). */
export function renderCalibrationDistanceBar(props: {
  readonly displayUnit: 'ft' | 'm';
  readonly value: string;
  readonly onInput: (value: string) => void;
  readonly onApply: () => void;
  readonly onCancel: () => void;
}): TemplateResult {
  const unitLabel = props.displayUnit === 'm' ? 'meters' : 'feet';
  return html`
    <div
      class="route-banner"
      style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.5rem"
    >
      <span>Enter real-world distance between the 2 calibration points (${unitLabel}):</span>
      <input
        type="number"
        min="0.5"
        step="any"
        class="input tabular"
        style="width:90px;padding:0.25rem 0.45rem;font-size:0.84rem"
        aria-label="Calibration distance"
        .value=${props.value}
        @input=${(e: Event) => props.onInput((e.target as HTMLInputElement).value)}
        @keydown=${(e: KeyboardEvent) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            props.onApply();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            props.onCancel();
          }
        }}
      />
      <button type="button" class="btn btn-primary btn-sm" @click=${props.onApply}>
        Apply Scale
      </button>
      <button type="button" class="btn btn-sm" @click=${props.onCancel}>Cancel</button>
    </div>
  `;
}

/** Renders the Festival House Base inheritance banner and unsaved act-switch confirm dialog. */
export function renderStagePlotOverlays(p: {
  readonly isFestivalBase: boolean;
  readonly canEdit: boolean;
  readonly pendingActOpen: boolean;
  readonly onCancelActSwitch: () => void;
  readonly onConfirmActSwitch: () => void;
}): { readonly banner: TemplateResult | ''; readonly confirmDialog: TemplateResult } {
  const banner = p.isFestivalBase
    ? html`<div
        style="margin-bottom:0.55rem;padding:0.5rem 0.75rem;border-radius:var(--sm-radius-sm);font-size:0.84rem;background:color-mix(in srgb,var(--sm-ok) 10%,var(--sm-surface));border:1px solid color-mix(in srgb,var(--sm-ok) 45%,var(--sm-border))"
      >
        <strong>★ ${p.canEdit ? 'Editing' : 'Viewing'} Festival House Base</strong> — placements,
        drops, and runs here are inherited by all non-base acts.
      </div>`
    : '';
  const confirmDialog = html`
    <sm-confirm-dialog
      ?open=${p.pendingActOpen}
      heading="Unsaved Stage Plot Changes"
      message="You have unsaved Stage Plot edits. Discard them and switch acts?"
      confirm-label="Discard & Switch"
      danger
      @sm-cancel=${p.onCancelActSwitch}
      @sm-confirm=${p.onConfirmActSwitch}
    ></sm-confirm-dialog>
  `;
  return { banner, confirmDialog };
}

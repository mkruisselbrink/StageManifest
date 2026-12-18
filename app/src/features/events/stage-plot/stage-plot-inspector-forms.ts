// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Pure Lit render helpers for Venue Power Drop and Cable Run inspector forms. */

import {
  getRunCableCount,
  getRunLinkedInputIds,
  type ConnectorTypeRecord,
  type EffectiveStageItemOrigin,
  type EventInputPatch,
  type ItemModel,
  type StageCableCordOwner,
  type StageCableRun,
  type StagePlotCableRunVerification,
  type StagePowerDrop,
} from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import { renderRunPatchSyncField } from './stage-plot-spot-layout.js';
import '@stagemanifest/ui/define/sm-model-picker';

/** Renders the Venue Power Drop inspector section. */
export function renderDropEditorForm(props: {
  readonly drop: StagePowerDrop & { readonly origin: EffectiveStageItemOrigin };
  readonly connectorTypes: readonly ConnectorTypeRecord[];
  readonly canEdit: boolean;
  readonly emit: (name: string, detail?: unknown) => void;
}): TemplateResult {
  const { drop, connectorTypes, canEdit, emit } = props;
  const dis = !canEdit;
  const acConns = connectorTypes.filter((c) => c.family === 'Power AC');
  const connOpts = acConns.length > 0 ? acConns : connectorTypes;
  return html`
    <div class="inspector-section">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.4rem">
        <h3>Venue Power Drop</h3>
        <button
          type="button"
          class="btn btn-sm"
          aria-label="Back to palette"
          @click=${() => emit('sm-select', null)}
        >
          ✕
        </button>
      </div>
      <div class="field-sm">
        <label for="sp-d-label">Drop Label</label>
        <input
          id="sp-d-label"
          ?disabled=${dis}
          .value=${drop.label}
          @input=${(e: Event) =>
            emit('sm-update-drop', {
              id: drop.id,
              patch: { label: (e.target as HTMLInputElement).value },
            })}
        />
      </div>
      <div class="field-row">
        <div class="field-sm">
          <label for="sp-d-amps">Breaker (A)</label>
          <input
            id="sp-d-amps"
            type="number"
            min="1"
            class="tabular"
            ?disabled=${dis}
            .value=${String(drop.breakerAmps)}
            @input=${(e: Event) =>
              emit('sm-update-drop', {
                id: drop.id,
                patch: {
                  breakerAmps: Math.max(1, Number((e.target as HTMLInputElement).value) || 20),
                },
              })}
          />
        </div>
        <div class="field-sm">
          <label for="sp-d-volts">Voltage (V)</label>
          <input
            id="sp-d-volts"
            type="number"
            min="12"
            class="tabular"
            ?disabled=${dis}
            .value=${String(drop.voltage)}
            @input=${(e: Event) =>
              emit('sm-update-drop', {
                id: drop.id,
                patch: {
                  voltage: Math.max(12, Number((e.target as HTMLInputElement).value) || 120),
                },
              })}
          />
        </div>
      </div>
      <div class="field-row">
        <div class="field-sm">
          <label for="sp-d-outlets">Outlets</label>
          <input
            id="sp-d-outlets"
            type="number"
            min="1"
            class="tabular"
            ?disabled=${dis}
            .value=${String(drop.outletCount)}
            @input=${(e: Event) =>
              emit('sm-update-drop', {
                id: drop.id,
                patch: {
                  outletCount: Math.max(
                    1,
                    Math.trunc(Number((e.target as HTMLInputElement).value) || 2),
                  ),
                },
              })}
          />
        </div>
        <div class="field-sm">
          <label for="sp-d-circuit">Circuit / Panel</label>
          <input
            id="sp-d-circuit"
            placeholder="e.g. Panel B #4"
            ?disabled=${dis}
            .value=${drop.circuitLabel}
            @input=${(e: Event) =>
              emit('sm-update-drop', {
                id: drop.id,
                patch: { circuitLabel: (e.target as HTMLInputElement).value },
              })}
          />
        </div>
      </div>
      <div class="field-sm">
        <label for="sp-d-conn">Receptacle Connector</label>
        <select
          id="sp-d-conn"
          ?disabled=${dis}
          .value=${drop.connectorType}
          @change=${(e: Event) =>
            emit('sm-update-drop', {
              id: drop.id,
              patch: { connectorType: (e.target as HTMLSelectElement).value },
            })}
        >
          ${connOpts.map(
            (c) =>
              html`<option value=${c.id} ?selected=${c.id === drop.connectorType}>
                ${c.label}
              </option>`,
          )}
        </select>
      </div>
      ${
        canEdit
          ? html`
              <div style="display:flex;flex-wrap:wrap;gap:0.4rem;margin-top:0.2rem">
                <button
                  type="button"
                  class="btn btn-sm btn-primary"
                  @click=${() =>
                    emit('sm-start-route', {
                      kind: 'power',
                      from: { kind: 'power_drop', id: drop.id },
                      label: drop.label,
                    })}
                >
                  ⚡ Route Power From Drop
                </button>
                ${
                  drop.origin === 'overridden_base'
                    ? html`<button
                        type="button"
                        class="btn btn-sm"
                        @click=${() => emit('sm-revert-item', { kind: 'power_drop', id: drop.id })}
                      >
                        Revert to Base
                      </button>`
                    : ''
                }
                <button
                  type="button"
                  class="btn btn-sm btn-danger-outline"
                  @click=${() => emit('sm-delete-item', { kind: 'power_drop', id: drop.id })}
                >
                  ${drop.origin === 'act_only' ? 'Delete' : 'Hide on Act'}
                </button>
              </div>
            `
          : ''
      }
    </div>
  `;
}

function formatMatchStatus(ver: StagePlotCableRunVerification): string {
  const m = ver.matchResult;
  if (!m) return '';
  if (m.matchedModelName) return m.matchedModelName;
  switch (m.status) {
    case 'too_short':
      return m.longestAvailableFt != null
        ? `Too short (max ${m.longestAvailableFt} ft)`
        : 'Too short';
    case 'missing':
      return 'No matching cable';
    case 'oversized_warning':
      return 'Oversized cable';
    default:
      return 'Matched';
  }
}

function formatCordOwnerLabel(owner: StageCableCordOwner): string {
  switch (owner) {
    case 'built_in':
      return 'built-in';
    case 'ours':
      return 'our';
    default:
      return owner;
  }
}

/** Renders the Signal / AC Power Cable Run inspector section. */
export function renderRunEditorForm(props: {
  readonly run: StageCableRun;
  readonly verification: StagePlotCableRunVerification | undefined;
  readonly models: readonly ItemModel[];
  readonly inputPatches: readonly EventInputPatch[];
  readonly canEdit: boolean;
  readonly emit: (name: string, detail?: unknown) => void;
}): TemplateResult {
  const { run, verification: ver, models, inputPatches, canEdit, emit } = props;
  const dis = !canEdit;
  const cables = models.filter((m) => Boolean(m.specs.interconnect));
  return html`
    <div class="inspector-section">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.4rem">
        <h3>${run.kind === 'power' ? 'AC Power Cable Run' : 'Signal Cable Run'}</h3>
        <button
          type="button"
          class="btn btn-sm"
          aria-label="Back to palette"
          @click=${() => emit('sm-select', null)}
        >
          ✕
        </button>
      </div>
      ${
        ver
          ? html`
              <div class="breakdown-box">
                <div>
                  <strong>Total: ${ver.length.roundedUpFt} ft</strong>
                  <span>
                    (${ver.length.horizontalFt.toFixed(1)} horiz +
                    ${(ver.length.verticalEndpointFt + ver.length.verticalExtraFt).toFixed(1)}
                    elev/vert + ${ver.length.slackFt.toFixed(1)} slack)
                  </span>
                </div>
                ${
                  ver.builtInCordLengthFt != null
                    ? html`<div>Built-in strip cord: ${ver.builtInCordLengthFt} ft</div>`
                    : ver.matchResult
                      ? html`<div>
                          Match:
                          <strong
                            style="color:${
                              ver.status === 'error'
                                ? 'light-dark(#b91c1c, #fca5a5)'
                                : ver.status === 'warning'
                                  ? 'light-dark(#b45309, #fcd34d)'
                                  : 'light-dark(#15803d, #86efac)'
                            }"
                          >
                            ${formatMatchStatus(ver)}
                          </strong>
                        </div>`
                      : html`<div>
                          Excluded from inventory (${formatCordOwnerLabel(run.cordOwner)} cord)
                        </div>`
                }
              </div>
            `
          : ''
      }
      <div class="field-row" style="grid-template-columns:minmax(0,1fr) 5.5rem">
        <div class="field-sm">
          <label for="sp-r-label">Run Label</label>
          <input
            id="sp-r-label"
            ?disabled=${dis}
            .value=${run.label}
            @input=${(e: Event) =>
              emit('sm-update-run', {
                id: run.id,
                patch: { label: (e.target as HTMLInputElement).value },
              })}
          />
        </div>
        <div class="field-sm">
          <label for="sp-r-qty">Bundle Qty</label>
          <input
            id="sp-r-qty"
            type="number"
            min=${Math.max(1, getRunLinkedInputIds(run).length)}
            max="64"
            class="tabular"
            title="Number of physical cables bundled along this route"
            ?disabled=${dis}
            .value=${String(getRunCableCount(run))}
            @input=${(e: Event) => {
              const minQty = Math.max(1, getRunLinkedInputIds(run).length);
              const val = Math.max(
                minQty,
                Math.min(64, Math.floor(Number((e.target as HTMLInputElement).value) || 1)),
              );
              emit('sm-update-run', { id: run.id, patch: { quantity: val } });
            }}
          />
        </div>
      </div>
      <div class="field-row">
        <div class="field-sm">
          <label for="sp-r-vextra">Vertical Detour (ft)</label>
          <input
            id="sp-r-vextra"
            type="number"
            min="0"
            step="1"
            class="tabular"
            title="Extra vertical distance (e.g. up and over a doorway or truss)"
            ?disabled=${dis}
            .value=${String(run.verticalExtraFt)}
            @input=${(e: Event) =>
              emit('sm-update-run', {
                id: run.id,
                patch: {
                  verticalExtraFt: Math.max(0, Number((e.target as HTMLInputElement).value) || 0),
                },
              })}
          />
        </div>
        <div class="field-sm">
          <label for="sp-r-slack-pct">Slack (%)</label>
          <input
            id="sp-r-slack-pct"
            type="number"
            min="0"
            max="100"
            class="tabular"
            ?disabled=${dis}
            .value=${String(run.slackPercent)}
            @input=${(e: Event) =>
              emit('sm-update-run', {
                id: run.id,
                patch: {
                  slackPercent: Math.max(0, Number((e.target as HTMLInputElement).value) || 0),
                },
              })}
          />
        </div>
      </div>
      <div class="field-row">
        <div class="field-sm">
          <label for="sp-r-slack-ft">Extra Slack (ft)</label>
          <input
            id="sp-r-slack-ft"
            type="number"
            min="0"
            class="tabular"
            ?disabled=${dis}
            .value=${String(run.slackFt)}
            @input=${(e: Event) =>
              emit('sm-update-run', {
                id: run.id,
                patch: { slackFt: Math.max(0, Number((e.target as HTMLInputElement).value) || 0) },
              })}
          />
        </div>
        <div class="field-sm">
          <label for="sp-r-owner">Cord Ownership</label>
          <select
            id="sp-r-owner"
            ?disabled=${dis}
            .value=${run.cordOwner}
            @change=${(e: Event) =>
              emit('sm-update-run', {
                id: run.id,
                patch: { cordOwner: (e.target as HTMLSelectElement).value as StageCableCordOwner },
              })}
          >
            <option value="ours">Ours</option>
            <option value="built_in">Built-in</option>
            <option value="venue">Venue</option>
            <option value="artist">Artist</option>
          </select>
        </div>
      </div>
      <div class="field-sm">
        <label>Preferred Cable / Stringer Model</label>
        <sm-model-picker
          compact
          aria-label="Preferred Cable / Stringer Model"
          placeholder="Auto-match shortest sufficient"
          .models=${cables}
          .value=${run.cableModelId ?? ''}
          ?disabled=${dis}
          @sm-change=${(e: CustomEvent<{ value: string }>) =>
            emit('sm-update-run', {
              id: run.id,
              patch: { cableModelId: e.detail.value || null },
            })}
        ></sm-model-picker>
      </div>
      ${renderRunPatchSyncField({ run, inputPatches, disabled: dis, emit })}
      ${
        canEdit
          ? html`
              <div style="font-size:0.75rem;color:var(--sm-text-muted)">
                Tip: Double-click cable on canvas to add a bend; Shift+click a handle to remove.
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:0.4rem;margin-top:0.2rem">
                ${
                  getRunCableCount(run) > 1
                    ? html`<button
                        type="button"
                        class="btn btn-sm"
                        @click=${() => emit('sm-split-run', { id: run.id })}
                      >
                        Split into ${getRunCableCount(run)} Runs
                      </button>`
                    : ''
                }
                ${
                  run.waypoints.length > 0
                    ? html`<button
                        type="button"
                        class="btn btn-sm"
                        @click=${() => emit('sm-update-run', { id: run.id, patch: { waypoints: [] } })}
                      >
                        Clear Bends (${run.waypoints.length})
                      </button>`
                    : ''
                }
                ${
                  (run as StageCableRun & { origin?: EffectiveStageItemOrigin }).origin ===
                  'overridden_base'
                    ? html`<button
                        type="button"
                        class="btn btn-sm"
                        @click=${() => emit('sm-revert-item', { kind: 'run', id: run.id })}
                      >
                        Revert to Base
                      </button>`
                    : ''
                }
                <button
                  type="button"
                  class="btn btn-sm btn-danger-outline"
                  @click=${() => emit('sm-delete-item', { kind: 'run', id: run.id })}
                >
                  ${
                    (run as StageCableRun & { origin?: EffectiveStageItemOrigin }).origin &&
                    (run as StageCableRun & { origin?: EffectiveStageItemOrigin }).origin !==
                      'act_only'
                      ? 'Hide on Act'
                      : 'Delete Run'
                  }
                </button>
              </div>
            `
          : ''
      }
    </div>
  `;
}

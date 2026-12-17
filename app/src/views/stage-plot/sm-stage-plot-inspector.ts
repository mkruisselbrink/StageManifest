// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Contextual right-hand inspector & "Place from Patch List" tray
 * (`<sm-stage-plot-inspector>`) for the Stage Plot workspace.
 */

import type {
  ConnectorTypeRecord,
  EffectiveStagePlot,
  EventInputPatch,
  EventOutputPatch,
  EventPatchDevice,
  ItemModel,
  SignalTypeRecord,
  StagePlotCableRunVerification,
  StagePlotNode,
  StagePlotNodeKind,
} from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import { formatPatchInputGroupLabel, groupUnplacedPatchInputs } from './sm-stage-plot-auto.js';
import type { StagePlotSelection } from './sm-stage-plot-canvas.js';
import {
  renderCoLocatedSpotSwitcher,
  renderLinkedInputsField,
  renderParallelRunsSwitcher,
} from './sm-stage-plot-spot-helpers.js';
import { renderDropEditorForm, renderRunEditorForm } from './sm-stage-plot-inspector-forms.js';
import { renderStageSettingsPanel, type HiddenBaseItemSummary } from './sm-stage-plot-settings.js';
import { stagePlotStyles } from './sm-stage-plot.css.js';

/**
 * Contextual palette and property inspector (`<sm-stage-plot-inspector>`).
 *
 * @fires sm-update-drop
 * @fires sm-update-run
 * @fires sm-split-run
 */
export class SmStagePlotInspector extends LitElement {
  public static override styles = [baseControlStyles, stagePlotStyles];

  public static override properties = {
    effective: { attribute: false },
    selection: { attribute: false },
    runVerifications: { attribute: false },
    models: { attribute: false },
    signalTypes: { attribute: false },
    connectorTypes: { attribute: false },
    patchDevices: { attribute: false },
    inputPatches: { attribute: false },
    outputPatches: { attribute: false },
    canEdit: { type: Boolean },
    snapToGrid: { type: Boolean },
    showUnderlay: { type: Boolean },
    hiddenBaseItems: { attribute: false },
  };

  public effective: EffectiveStagePlot | null = null;
  public selection: StagePlotSelection = null;
  public runVerifications: readonly StagePlotCableRunVerification[] = [];
  public models: readonly ItemModel[] = [];
  public signalTypes: readonly SignalTypeRecord[] = [];
  public connectorTypes: readonly ConnectorTypeRecord[] = [];
  public patchDevices: readonly EventPatchDevice[] = [];
  public inputPatches: readonly EventInputPatch[] = [];
  public outputPatches: readonly EventOutputPatch[] = [];
  public canEdit = false;
  public snapToGrid = true;
  public showUnderlay = true;
  public hiddenBaseItems: readonly HiddenBaseItemSummary[] = [];

  private readonly emit = (name: string, detail?: unknown): void => {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  };

  private renderNodeEditor(node: StagePlotNode & { readonly origin: string }) {
    const dis = !this.canEdit;
    const isInherited = node.origin === 'inherited_base';
    return html`
      <div class="inspector-section">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.4rem">
          <h3>Stage Node</h3>
          <div style="display:flex;align-items:center;gap:0.3rem">
            ${isInherited ? html`<span class="badge">Base layer</span>` : ''}
            <button
              type="button"
              class="btn btn-sm"
              aria-label="Back to palette"
              @click=${() => this.emit('sm-select', null)}
            >
              ✕
            </button>
          </div>
        </div>
        ${
          this.effective
            ? renderCoLocatedSpotSwitcher({
                effective: this.effective,
                selectedKind: 'node',
                selectedId: node.id,
                xFt: node.xFt,
                yFt: node.yFt,
                emit: this.emit,
              })
            : ''
        }
        <div class="field-sm">
          <label for="sp-n-label">Label</label>
          <input
            id="sp-n-label"
            ?disabled=${dis}
            .value=${node.label}
            @input=${(e: Event) =>
              this.emit('sm-update-node', {
                id: node.id,
                patch: { label: (e.target as HTMLInputElement).value },
              })}
          />
        </div>
        <div class="field-row">
          <div class="field-sm">
            <label for="sp-n-kind">Kind</label>
            <select
              id="sp-n-kind"
              ?disabled=${dis}
              .value=${node.kind}
              @change=${(e: Event) =>
                this.emit('sm-update-node', {
                  id: node.id,
                  patch: { kind: (e.target as HTMLSelectElement).value as StagePlotNodeKind },
                })}
            >
              <option value="station">Station / Riser</option>
              <option value="input">Mic / DI Input</option>
              <option value="speaker">Speaker / Wedge</option>
              <option value="device">Mixer / Subsnake</option>
              <option value="power_distro">Power Strip / PDU</option>
              <option value="prop">Stage Prop</option>
            </select>
          </div>
          <div class="field-sm">
            <label for="sp-n-elev">Elevation (ft)</label>
            <input
              id="sp-n-elev"
              type="number"
              min="0"
              step="0.5"
              class="tabular"
              ?disabled=${dis}
              .value=${String(node.elevationFt)}
              @input=${(e: Event) =>
                this.emit('sm-update-node', {
                  id: node.id,
                  patch: {
                    elevationFt: Math.max(0, Number((e.target as HTMLInputElement).value) || 0),
                  },
                })}
            />
          </div>
        </div>
        <div class="field-row">
          <div class="field-sm">
            <label for="sp-n-x">X (ft)</label>
            <input
              id="sp-n-x"
              type="number"
              step="0.5"
              class="tabular"
              ?disabled=${dis}
              .value=${String(node.xFt)}
              @input=${(e: Event) =>
                this.emit('sm-update-node', {
                  id: node.id,
                  patch: { xFt: Number((e.target as HTMLInputElement).value) || 0 },
                })}
            />
          </div>
          <div class="field-sm">
            <label for="sp-n-y">Y (ft)</label>
            <input
              id="sp-n-y"
              type="number"
              step="0.5"
              class="tabular"
              ?disabled=${dis}
              .value=${String(node.yFt)}
              @input=${(e: Event) =>
                this.emit('sm-update-node', {
                  id: node.id,
                  patch: { yFt: Number((e.target as HTMLInputElement).value) || 0 },
                })}
            />
          </div>
        </div>
        <div class="field-row">
          <div class="field-sm">
            <label for="sp-n-watts">Manual Power (W)</label>
            <input
              id="sp-n-watts"
              type="number"
              min="0"
              step="10"
              class="tabular"
              placeholder="from model"
              ?disabled=${dis}
              .value=${node.manualPowerWatts == null ? '' : String(node.manualPowerWatts)}
              @input=${(e: Event) => {
                const raw = (e.target as HTMLInputElement).value;
                this.emit('sm-update-node', {
                  id: node.id,
                  patch: { manualPowerWatts: raw === '' ? null : Math.max(0, Number(raw)) },
                });
              }}
            />
          </div>
          <div class="field-sm">
            <label for="sp-n-owner">Owner</label>
            <select
              id="sp-n-owner"
              ?disabled=${dis}
              .value=${node.owner}
              @change=${(e: Event) =>
                this.emit('sm-update-node', {
                  id: node.id,
                  patch: { owner: (e.target as HTMLSelectElement).value },
                })}
            >
              <option value="ours">Ours</option>
              <option value="artist">Artist</option>
              <option value="venue">Venue</option>
            </select>
          </div>
        </div>
        <div class="field-sm">
          <label>Linked Catalog Model</label>
          <sm-model-picker
            compact
            aria-label="Linked Catalog Model"
            placeholder="— None —"
            .models=${this.models}
            .value=${node.modelId ?? ''}
            ?disabled=${dis}
            @sm-change=${(e: CustomEvent<{ value: string }>) =>
              this.emit('sm-update-node', {
                id: node.id,
                patch: { modelId: e.detail.value || null },
              })}
          ></sm-model-picker>
        </div>
        ${renderLinkedInputsField({
          node,
          allPlacedInputIds: new Set(this.effective?.nodes.flatMap((n) => n.inputPatchIds) ?? []),
          inputPatches: this.inputPatches,
          canEdit: this.canEdit,
          emit: this.emit,
        })}
        ${
          this.canEdit
            ? html`
                <div style="display:flex;flex-wrap:wrap;gap:0.4rem;margin-top:0.2rem">
                  <button
                    type="button"
                    class="btn btn-sm btn-primary"
                    @click=${() =>
                      this.emit('sm-start-route', {
                        kind: 'signal',
                        from: { kind: 'node', id: node.id },
                        label: node.label,
                      })}
                  >
                    + Route Signal
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm"
                    @click=${() =>
                      this.emit('sm-start-route', {
                        kind: 'power',
                        from: { kind: 'node', id: node.id },
                        label: node.label,
                      })}
                  >
                    ⚡ Route Power
                  </button>
                  ${
                    node.origin === 'overridden_base'
                      ? html`<button
                          type="button"
                          class="btn btn-sm"
                          @click=${() => this.emit('sm-revert-item', { kind: 'node', id: node.id })}
                        >
                          Revert to Base
                        </button>`
                      : ''
                  }
                  <button
                    type="button"
                    class="btn btn-sm btn-danger-outline"
                    @click=${() => this.emit('sm-delete-item', { kind: 'node', id: node.id })}
                  >
                    ${node.origin === 'act_only' ? 'Delete' : 'Hide on Act'}
                  </button>
                </div>
              `
            : ''
        }
      </div>
    `;
  }

  private renderPalette() {
    const eff = this.effective;
    if (!eff) return '';
    const placedDevIds = new Set(eff.nodes.map((n) => n.patchDeviceId).filter(Boolean));
    const placedInputIds = new Set(eff.nodes.flatMap((n) => n.inputPatchIds));
    const placedOutputIds = new Set(eff.nodes.flatMap((n) => n.outputPatchIds));
    const unplacedDevs = this.patchDevices.filter((d) => !placedDevIds.has(d.id));
    const unplacedInputGroups = groupUnplacedPatchInputs(this.inputPatches, placedInputIds);
    const unplacedOutputs = this.outputPatches.filter((o) => !placedOutputIds.has(o.id));
    const totalUnplaced = unplacedDevs.length + unplacedInputGroups.length + unplacedOutputs.length;

    return html`
      <div class="inspector-section">
        <h3>Add to Stage</h3>
        <div style="display:flex;flex-wrap:wrap;gap:0.35rem">
          <button
            type="button"
            class="btn btn-sm"
            ?disabled=${!this.canEdit}
            @click=${() => this.emit('sm-add-node', { kind: 'station', label: 'Stage Station' })}
          >
            + Station / Riser
          </button>
          <button
            type="button"
            class="btn btn-sm"
            ?disabled=${!this.canEdit}
            @click=${() => this.emit('sm-add-node', { kind: 'speaker', label: 'Speaker' })}
          >
            + Speaker
          </button>
          <button
            type="button"
            class="btn btn-sm"
            ?disabled=${!this.canEdit}
            @click=${() => this.emit('sm-add-node', { kind: 'power_distro', label: 'Power Strip' })}
          >
            + Power Strip / PDU
          </button>
          <button
            type="button"
            class="btn btn-sm"
            ?disabled=${!this.canEdit}
            @click=${() => this.emit('sm-add-drop')}
          >
            ⚡ Venue Power Drop
          </button>
          ${
            this.canEdit && (this.inputPatches.length > 0 || this.patchDevices.length > 1)
              ? html`<button
                  type="button"
                  class="btn btn-sm"
                  title="Auto-create signal runs for placed Patch List sources &amp; subsnakes"
                  @click=${() => this.emit('sm-auto-route-patch')}
                >
                  Auto-Route Signal
                </button>`
              : ''
          }
        </div>
      </div>

      ${
        totalUnplaced > 0
          ? html`
              <div class="inspector-section">
                <div
                  style="display:flex;justify-content:space-between;align-items:center;gap:0.35rem"
                >
                  <div style="display:flex;align-items:center;gap:0.35rem">
                    <h3>Place from Patch List</h3>
                    <span class="badge tabular">${totalUnplaced}</span>
                  </div>
                  ${
                    this.canEdit && totalUnplaced > 1
                      ? html`<button
                          type="button"
                          class="btn btn-sm"
                          @click=${() => this.emit('sm-place-all-patch')}
                        >
                          Place All
                        </button>`
                      : ''
                  }
                </div>
                <div class="tray-list">
                  ${unplacedDevs.map((d) => {
                    const roleLabel =
                      d.role === 'mixer'
                        ? 'Mixer'
                        : d.role === 'stagebox'
                          ? 'Stagebox'
                          : 'Subsnake';
                    const showRole = !d.label.toLowerCase().includes(roleLabel.toLowerCase());
                    return html`
                      <div class="tray-item">
                        <span>
                          <strong>${d.label}</strong>${showRole ? ` · ${roleLabel}` : ''}
                        </span>
                        <button
                          type="button"
                          class="btn btn-sm"
                          ?disabled=${!this.canEdit}
                          @click=${() => this.emit('sm-place-patch-device', d)}
                        >
                          Place
                        </button>
                      </div>
                    `;
                  })}
                  ${unplacedInputGroups.map(
                    (grp) => html`
                      <div class="tray-item">
                        <span>${formatPatchInputGroupLabel(grp)}</span>
                        <button
                          type="button"
                          class="btn btn-sm"
                          ?disabled=${!this.canEdit}
                          @click=${() => this.emit('sm-place-patch-input', grp)}
                        >
                          Place
                        </button>
                      </div>
                    `,
                  )}
                  ${unplacedOutputs.map(
                    (o) => html`
                      <div class="tray-item">
                        <span>Out ${o.outputNumber}: ${o.destinationLabel || o.busName}</span>
                        <button
                          type="button"
                          class="btn btn-sm"
                          ?disabled=${!this.canEdit}
                          @click=${() => this.emit('sm-place-patch-output', o)}
                        >
                          Place
                        </button>
                      </div>
                    `,
                  )}
                </div>
              </div>
            `
          : ''
      }
      ${renderStageSettingsPanel({
        plot: eff.plot,
        snapToGrid: this.snapToGrid,
        showUnderlay: this.showUnderlay,
        canEdit: this.canEdit,
        hiddenBaseItems: this.hiddenBaseItems,
        onPatchPlot: (patch) => this.emit('sm-patch-plot', patch),
        onToggleSnap: (checked) => this.emit('sm-toggle-snap', checked),
        onToggleUnderlay: (checked) => this.emit('sm-toggle-underlay', checked),
        onRemoveUnderlay: () => this.emit('sm-remove-underlay'),
        onRestoreBaseItem: (id) => this.emit('sm-restore-base-item', id),
      })}
    `;
  }

  protected override render() {
    const eff = this.effective;
    if (!eff) return html``;

    const sel = this.selection;
    const selectedNode = sel?.kind === 'node' ? eff.nodes.find((n) => n.id === sel.id) : null;
    const selectedDrop =
      sel?.kind === 'power_drop' ? eff.powerDrops.find((d) => d.id === sel.id) : null;
    const selectedRun = sel?.kind === 'run' ? eff.cableRuns.find((r) => r.id === sel.id) : null;

    return html`
      <aside class="inspector" aria-label="Stage Plot Inspector">
        ${
          selectedNode
            ? this.renderNodeEditor(selectedNode)
            : selectedDrop
              ? html`
                  ${renderCoLocatedSpotSwitcher({
                    effective: eff,
                    selectedKind: 'power_drop',
                    selectedId: selectedDrop.id,
                    xFt: selectedDrop.xFt,
                    yFt: selectedDrop.yFt,
                    emit: this.emit,
                  })}
                  ${renderDropEditorForm({
                    drop: selectedDrop,
                    connectorTypes: this.connectorTypes,
                    canEdit: this.canEdit,
                    emit: this.emit,
                  })}
                `
              : selectedRun
                ? html`
                    ${renderParallelRunsSwitcher({ effective: eff, selectedRun, emit: this.emit })}
                    ${renderRunEditorForm({
                      run: selectedRun,
                      verification: this.runVerifications.find((v) => v.runId === selectedRun.id),
                      models: this.models,
                      inputPatches: this.inputPatches,
                      canEdit: this.canEdit,
                      emit: this.emit,
                    })}
                  `
                : this.renderPalette()
        }
      </aside>
    `;
  }
}

if (!customElements.get('sm-stage-plot-inspector')) {
  customElements.define('sm-stage-plot-inspector', SmStagePlotInspector);
}

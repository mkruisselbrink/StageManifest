// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Collapsible optional Additional Details and Initial Inventory sections rendered
 * inside `<sm-add-model-modal>`.
 */

import type { TrackingMode } from '@stagemanifest/core';
import type { AppStateSnapshot } from '@stagemanifest/state';
import { html, type TemplateResult } from 'lit';
import '@stagemanifest/ui/define/sm-unit-picker';
import '@stagemanifest/ui/define/sm-location-picker';
import '@stagemanifest/ui/define/sm-money-input';
import '@stagemanifest/ui/define/sm-weight-input';

/** State and callbacks for the optional Additional Details section. */
export interface AddModelDetailsProps {
  readonly state: AppStateSnapshot;
  readonly costCents: number | null;
  readonly weightGrams: number | null;
  readonly isContainer: boolean;
  readonly notes: string;
  readonly onCostChange: (v: number | null) => void;
  readonly onWeightChange: (v: number | null) => void;
  readonly onContainerChange: (v: boolean) => void;
  readonly onNotesChange: (v: string) => void;
}

/** State and callbacks for the optional Initial Inventory section. */
export interface AddModelInventoryProps {
  readonly state: AppStateSnapshot;
  readonly trackingMode: TrackingMode;
  readonly qty: number;
  readonly serial: string;
  readonly holderMode: 'location' | 'container';
  readonly locationId: string;
  readonly containerId: string;
  readonly onQtyChange: (v: number) => void;
  readonly onSerialChange: (v: string) => void;
  readonly onHolderModeChange: (v: 'location' | 'container') => void;
  readonly onLocationChange: (v: string) => void;
  readonly onCreateLocation?: (name: string) => void;
  readonly onContainerChange: (v: string) => void;
}

/** Renders collapsible Additional Details (Cost, Weight, Container, Notes). */
export function renderAddModelDetailsSection(p: AddModelDetailsProps): TemplateResult {
  const s = p.state;
  const optCount =
    (p.costCents !== null ? 1 : 0) +
    (p.weightGrams !== null ? 1 : 0) +
    (p.isContainer ? 1 : 0) +
    (p.notes.trim() ? 1 : 0);

  return html`
    <details class="opt-section">
      <summary>
        Additional Details (Optional)
        ${optCount > 0 ? html`<span class="badge">${optCount}</span>` : ''}
      </summary>
      <div style="margin-top:0.65rem">
        <div class="form-grid">
          <sm-money-input
            label="Replacement Cost"
            currency=${s.instanceCurrency}
            .valueCents=${p.costCents}
            @sm-change=${(e: CustomEvent<{ valueCents: number | null }>) =>
              p.onCostChange(e.detail.valueCents)}
          ></sm-money-input>
          <sm-weight-input
            label="Weight"
            unit-system=${s.unitSystem}
            .weightGrams=${p.weightGrams}
            @sm-change=${(e: CustomEvent<{ weightGrams: number | null }>) =>
              p.onWeightChange(e.detail.weightGrams)}
          ></sm-weight-input>
          <label
            style="display:flex;align-items:center;gap:0.45rem;padding-top:1.35rem;font-size:0.88rem"
          >
            <input
              type="checkbox"
              .checked=${p.isContainer}
              @change=${(e: Event) => p.onContainerChange((e.target as HTMLInputElement).checked)}
            />
            Container / Rack / Case
          </label>
        </div>
        <div class="field" style="margin-top:0.7rem">
          <label for="m-notes">Notes (optional)</label>
          <textarea
            id="m-notes"
            class="textarea"
            rows="2"
            .value=${p.notes}
            @input=${(e: Event) => p.onNotesChange((e.target as HTMLTextAreaElement).value)}
          ></textarea>
        </div>
      </div>
    </details>
  `;
}

/** Renders collapsible Initial Inventory (Units or Bulk Stock Pool) fields. */
export function renderAddModelInventorySection(p: AddModelInventoryProps): TemplateResult {
  const s = p.state;
  const isSerialized = p.trackingMode === 'serialized';

  return html`
    <details class="opt-section">
      <summary>
        Initial Inventory (Optional) ${p.qty > 0 ? html`<span class="badge">${p.qty}</span>` : ''}
      </summary>
      <div style="margin-top:0.65rem">
        ${
          !isSerialized
            ? html`
                <div class="seg-row">
                  <label>
                    <input
                      type="radio"
                      name="init-holder"
                      .checked=${p.holderMode === 'location'}
                      @change=${() => p.onHolderModeChange('location')}
                    />
                    Storage Location
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="init-holder"
                      .checked=${p.holderMode === 'container'}
                      @change=${() => p.onHolderModeChange('container')}
                    />
                    Inside Container
                  </label>
                </div>
              `
            : ''
        }
        <div class="form-grid">
          <div class="field">
            <label for="m-init-qty">
              ${isSerialized ? 'Initial Units to Create' : 'Initial Stock Quantity'}
            </label>
            <input
              id="m-init-qty"
              class="input tabular"
              type="number"
              min="0"
              max=${isSerialized ? '100' : '999999'}
              .value=${String(p.qty)}
              @input=${(e: Event) => {
                const raw = Number((e.target as HTMLInputElement).value) || 0;
                p.onQtyChange(Math.max(0, isSerialized ? Math.min(100, raw) : Math.trunc(raw)));
              }}
            />
          </div>
          ${
            isSerialized || p.holderMode === 'location'
              ? html`
                  <sm-location-picker
                    label="Home Location"
                    creatable
                    create-prefix="Create location"
                    .locations=${s.locations}
                    .value=${p.locationId}
                    @sm-change=${(e: CustomEvent<{ value: string | null }>) =>
                      p.onLocationChange(e.detail.value ?? '')}
                    @sm-create=${(e: CustomEvent<{ name: string }>) =>
                      p.onCreateLocation?.(e.detail.name)}
                  ></sm-location-picker>
                `
              : html`
                  <sm-unit-picker
                    label="Container Unit"
                    .units=${s.units.filter((u) => u.status !== 'retired')}
                    .models=${s.allModels}
                    containers-first
                    .value=${p.containerId}
                    @sm-change=${(e: CustomEvent<{ value: string | null }>) =>
                      p.onContainerChange(e.detail.value ?? '')}
                  ></sm-unit-picker>
                `
          }
          ${
            isSerialized && p.qty === 1
              ? html`
                  <div class="field">
                    <label for="m-init-serial">Serial Number (optional)</label>
                    <input
                      id="m-init-serial"
                      class="input mono"
                      .value=${p.serial}
                      @input=${(e: Event) => p.onSerialChange((e.target as HTMLInputElement).value)}
                    />
                  </div>
                `
              : ''
          }
        </div>
      </div>
    </details>
  `;
}

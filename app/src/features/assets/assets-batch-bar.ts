// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Batch selection bar and Move-to-Location/Container modal helpers for `/assets`. */

import type { UnitStatus } from '@stagemanifest/core';
import type { AppStateSnapshot } from '@stagemanifest/state';
import { html, type TemplateResult } from 'lit';

/** Renders the Assets batch "Move to Location / Container" modal. */
export function renderAssetsBatchMoveModal(p: {
  readonly state: AppStateSnapshot;
  readonly open: boolean;
  readonly selectedCount: number;
  readonly mode: 'location' | 'container';
  readonly targetId: string;
  readonly onModeChange: (mode: 'location' | 'container') => void;
  readonly onTargetChange: (id: string) => void;
  readonly onClose: () => void;
  readonly onSubmit: (e: Event) => void;
}): TemplateResult {
  const s = p.state;
  return html`
    <sm-modal
      heading="Move ${p.selectedCount} Selected Unit(s)"
      ?open=${p.open}
      @sm-close=${p.onClose}
    >
      <form
        id="batch-move-form"
        style="display:flex;flex-direction:column;gap:0.75rem"
        @submit=${p.onSubmit}
      >
        <div style="display:flex;gap:1rem;font-size:0.88rem">
          <label>
            <input
              type="radio"
              name="bm-mode"
              .checked=${p.mode === 'location'}
              @change=${() => p.onModeChange('location')}
            />
            Storage Location
          </label>
          <label>
            <input
              type="radio"
              name="bm-mode"
              .checked=${p.mode === 'container'}
              @change=${() => p.onModeChange('container')}
            />
            Container Unit
          </label>
        </div>
        ${
          p.mode === 'location'
            ? html`<sm-location-picker
                label="Destination Location"
                .locations=${s.locations}
                .value=${p.targetId}
                @sm-change=${(e: CustomEvent<{ value: string | null }>) =>
                  p.onTargetChange(e.detail.value ?? '')}
              ></sm-location-picker>`
            : html`<sm-unit-picker
                label="Destination Container"
                .units=${s.units.filter((u) => u.status !== 'retired')}
                .models=${s.allModels}
                containers-first
                .value=${p.targetId}
                @sm-change=${(e: CustomEvent<{ value: string | null }>) =>
                  p.onTargetChange(e.detail.value ?? '')}
              ></sm-unit-picker>`
        }
      </form>
      <div slot="footer">
        <button type="button" class="btn" @click=${p.onClose}>Cancel</button>
        <button
          type="submit"
          form="batch-move-form"
          class="btn btn-primary"
          ?disabled=${!p.targetId}
        >
          Move Units
        </button>
      </div>
    </sm-modal>
  `;
}

/** Renders the `/assets` batch selection action bar. */
export function renderAssetsBatchBar(p: {
  readonly count: number;
  readonly batchStatus: UnitStatus | '';
  readonly onBatchStatusChange: (s: UnitStatus | '') => void;
  readonly onApplyStatus: () => void;
  readonly onOpenMove: () => void;
  readonly onOpenBulkEdit: () => void;
  readonly onPrintLabels: () => void;
  readonly onClear: () => void;
}): TemplateResult {
  return html`
    <div class="batch-bar">
      <strong class="tabular">${p.count} selected</strong>
      <select
        class="select"
        style="width:auto;min-height:30px;padding:0.2rem 1.8rem 0.2rem 0.5rem"
        aria-label="Batch status"
        .value=${p.batchStatus}
        @change=${(e: Event) =>
          p.onBatchStatusChange((e.target as HTMLSelectElement).value as UnitStatus | '')}
      >
        <option value="">Set status…</option>
        <option value="available">Set Available</option>
        <option value="needs_repair">Set Needs Repair</option>
        <option value="missing">Set Missing</option>
        <option value="retired">Set Retired</option>
      </select>
      <button
        type="button"
        class="btn ${p.batchStatus ? 'btn-primary' : ''} btn-sm"
        ?disabled=${!p.batchStatus}
        @click=${p.onApplyStatus}
      >
        Apply Status
      </button>
      <button type="button" class="btn btn-sm" @click=${p.onOpenMove}>
        Move to Location / Container
      </button>
      <button type="button" class="btn btn-sm" @click=${p.onOpenBulkEdit}>Bulk Edit…</button>
      <button type="button" class="btn btn-sm" @click=${p.onPrintLabels}>
        Print ${p.count} Label${p.count === 1 ? '' : 's'}
      </button>
      <button type="button" class="btn btn-sm" @click=${p.onClear}>Clear</button>
    </div>
  `;
}

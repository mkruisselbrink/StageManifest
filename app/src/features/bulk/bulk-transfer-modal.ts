// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Pure Lit render helper for the Bulk Stock Transfer modal in `<sm-bulk-view>`. */

import type { AssetUnit, BulkStock, ItemModel, Location } from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import { formatLocationPath } from '../../lib/location-tree.js';
import '@stagemanifest/ui/define/sm-unit-picker';
import '@stagemanifest/ui/define/sm-location-picker';
import '@stagemanifest/ui/define/sm-modal';

/** Props for `renderBulkTransferModal`. */
export interface BulkTransferModalProps {
  readonly source: BulkStock | null;
  readonly modelById: ReadonlyMap<string, ItemModel>;
  readonly unitById: ReadonlyMap<string, AssetUnit>;
  readonly locations: readonly Location[];
  readonly models: readonly ItemModel[];
  readonly targetContainers: readonly AssetUnit[];
  readonly mode: 'location' | 'container';
  readonly targetLocId: string;
  readonly targetContainerId: string;
  readonly qty: number;
  readonly destValid: boolean;
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onSubmit: (e: Event) => void;
  readonly onQty: (qty: number) => void;
  readonly onMode: (mode: 'location' | 'container') => void;
  readonly onLocation: (id: string) => void;
  readonly onContainer: (id: string) => void;
}

/** Renders the validated Bulk & Consumable Stock transfer modal. */
export function renderBulkTransferModal(p: BulkTransferModalProps): TemplateResult {
  const src = p.source;
  const fromLabel = !src
    ? ''
    : src.locationId
      ? formatLocationPath(src.locationId, p.locations)
      : src.containerUnitId
        ? `Container: ${p.unitById.get(src.containerUnitId)?.name ?? p.unitById.get(src.containerUnitId)?.assetTag ?? 'Container'}`
        : 'Unassigned';

  return html`
    <sm-modal heading="Transfer Stock" ?open=${src !== null} @sm-close=${p.onClose}>
      ${
        src
          ? html`<div
              style="padding:0.55rem 0.75rem;margin-bottom:0.75rem;border-radius:var(--sm-radius-sm);background:var(--sm-surface-raised);border:1px solid var(--sm-border);font-size:0.86rem"
            >
              <strong>${p.modelById.get(src.modelId)?.name ?? src.modelId}</strong> · From:
              <strong>${fromLabel}</strong> (${src.quantity} available)
            </div>`
          : ''
      }
      <form
        id="bulk-tx-form"
        style="display:flex;flex-direction:column;gap:0.75rem"
        @submit=${p.onSubmit}
      >
        <div class="field">
          <label for="tx-qty">Quantity to transfer (max ${src?.quantity ?? 0})</label>
          <input
            id="tx-qty"
            class="input tabular"
            type="number"
            min="1"
            max=${src?.quantity ?? 1}
            required
            .value=${String(p.qty)}
            @input=${(e: Event) =>
              p.onQty(Math.max(1, Math.trunc(Number((e.target as HTMLInputElement).value) || 1)))}
          />
        </div>
        <div style="display:flex;gap:1rem;font-size:0.88rem">
          <label style="display:inline-flex;align-items:center;gap:0.35rem;cursor:pointer">
            <input
              type="radio"
              name="tx-dest-mode"
              .checked=${p.mode === 'location'}
              @change=${() => p.onMode('location')}
            />
            Storage Location
          </label>
          <label style="display:inline-flex;align-items:center;gap:0.35rem;cursor:pointer">
            <input
              type="radio"
              name="tx-dest-mode"
              .checked=${p.mode === 'container'}
              @change=${() => p.onMode('container')}
            />
            Inside Container
          </label>
        </div>
        ${
          p.mode === 'location'
            ? html`<sm-location-picker
                label="Target Location"
                .locations=${p.locations}
                .excludeIds=${src?.locationId ? [src.locationId] : []}
                .value=${p.targetLocId}
                @sm-change=${(e: CustomEvent<{ value: string | null }>) =>
                  p.onLocation(e.detail.value ?? '')}
              ></sm-location-picker>`
            : html`<sm-unit-picker
                label="Target Container"
                .units=${p.targetContainers}
                .models=${p.models}
                containers-first
                .value=${p.targetContainerId}
                @sm-change=${(e: CustomEvent<{ value: string | null }>) =>
                  p.onContainer(e.detail.value ?? '')}
              ></sm-unit-picker>`
        }
        ${
          !p.destValid
            ? html`<div class="inline-error">
                Select a target ${p.mode === 'location' ? 'location' : 'container'} and valid
                quantity to transfer.
              </div>`
            : ''
        }
      </form>
      <div slot="footer">
        <button type="button" class="btn" @click=${p.onClose}>Cancel</button>
        <button
          type="submit"
          form="bulk-tx-form"
          class="btn btn-primary"
          ?disabled=${!p.destValid || p.busy}
        >
          ${p.busy ? 'Transferring…' : 'Transfer'}
        </button>
      </div>
    </sm-modal>
  `;
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Pure Lit render helper for the Bulk Stock Transfer modal in `<sm-bulk-view>`. */

import type { AssetUnit, BulkStock, ItemModel, Location } from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import { formatLocationPath } from '../../lib/location-tree.js';
import '@stagemanifest/ui/define/sm-unit-picker';
import '@stagemanifest/ui/define/sm-location-picker';
import '@stagemanifest/ui/define/sm-modal';

/** Catalog and holder lookups needed by `renderBulkTransferModal`. */
export interface BulkTransferCatalogData {
  readonly modelById: ReadonlyMap<string, ItemModel>;
  readonly unitById: ReadonlyMap<string, AssetUnit>;
  readonly locations: readonly Location[];
  readonly models: readonly ItemModel[];
  readonly targetContainers: readonly AssetUnit[];
}

/** Controlled form state for the Bulk Stock Transfer modal. */
export interface BulkTransferFormState {
  readonly mode: 'location' | 'container';
  readonly targetLocId: string;
  readonly targetContainerId: string;
  readonly qty: number;
  readonly destValid: boolean;
  readonly busy: boolean;
}

/** Action callbacks for `renderBulkTransferModal`. */
export interface BulkTransferActions {
  readonly onClose: () => void;
  readonly onSubmit: (e: Event) => void;
  readonly onQty: (qty: number) => void;
  readonly onMode: (mode: 'location' | 'container') => void;
  readonly onLocation: (id: string) => void;
  readonly onContainer: (id: string) => void;
}

/** Props for `renderBulkTransferModal`. */
export interface BulkTransferModalProps {
  readonly source: BulkStock | null;
  readonly catalog: BulkTransferCatalogData;
  readonly form: BulkTransferFormState;
  readonly actions: BulkTransferActions;
}

/** Renders the validated Bulk & Consumable Stock transfer modal. */
export function renderBulkTransferModal(p: BulkTransferModalProps): TemplateResult {
  const { source: src, catalog, form, actions } = p;
  const fromLabel = !src
    ? ''
    : src.locationId
      ? formatLocationPath(src.locationId, catalog.locations)
      : src.containerUnitId
        ? `Container: ${catalog.unitById.get(src.containerUnitId)?.name ?? catalog.unitById.get(src.containerUnitId)?.assetTag ?? 'Container'}`
        : 'Unassigned';

  return html`
    <sm-modal heading="Transfer Stock" ?open=${src !== null} @sm-close=${actions.onClose}>
      ${
        src
          ? html`<div class="sm-callout sm-mb-md">
              <strong>${catalog.modelById.get(src.modelId)?.name ?? src.modelId}</strong> · From:
              <strong>${fromLabel}</strong> (${src.quantity} available)
            </div>`
          : ''
      }
      <form id="bulk-tx-form" class="sm-stack" @submit=${actions.onSubmit}>
        <div class="field">
          <label for="tx-qty">Quantity to transfer (max ${src?.quantity ?? 0})</label>
          <input
            id="tx-qty"
            class="input tabular"
            type="number"
            min="1"
            max=${src?.quantity ?? 1}
            required
            .value=${String(form.qty)}
            @input=${(e: Event) =>
              actions.onQty(
                Math.max(1, Math.trunc(Number((e.target as HTMLInputElement).value) || 1)),
              )}
          />
        </div>
        <div class="holder-radios">
          <label class="sm-check-label">
            <input
              type="radio"
              name="tx-dest-mode"
              .checked=${form.mode === 'location'}
              @change=${() => actions.onMode('location')}
            />
            Storage Location
          </label>
          <label class="sm-check-label">
            <input
              type="radio"
              name="tx-dest-mode"
              .checked=${form.mode === 'container'}
              @change=${() => actions.onMode('container')}
            />
            Inside Container
          </label>
        </div>
        ${
          form.mode === 'location'
            ? html`<sm-location-picker
                label="Target Location"
                .locations=${catalog.locations}
                .excludeIds=${src?.locationId ? [src.locationId] : []}
                .value=${form.targetLocId}
                @sm-change=${(e: CustomEvent<{ value: string | null }>) =>
                  actions.onLocation(e.detail.value ?? '')}
              ></sm-location-picker>`
            : html`<sm-unit-picker
                label="Target Container"
                .units=${catalog.targetContainers}
                .models=${catalog.models}
                containers-first
                .value=${form.targetContainerId}
                @sm-change=${(e: CustomEvent<{ value: string | null }>) =>
                  actions.onContainer(e.detail.value ?? '')}
              ></sm-unit-picker>`
        }
        ${
          !form.destValid
            ? html`<div class="inline-error">
                Select a target ${form.mode === 'location' ? 'location' : 'container'} and valid
                quantity to transfer.
              </div>`
            : ''
        }
      </form>
      <div slot="footer">
        <button type="button" class="btn" @click=${actions.onClose}>Cancel</button>
        <button
          type="submit"
          form="bulk-tx-form"
          class="btn btn-primary"
          ?disabled=${!form.destValid || form.busy}
        >
          ${form.busy ? 'Transferring…' : 'Transfer'}
        </button>
      </div>
    </sm-modal>
  `;
}

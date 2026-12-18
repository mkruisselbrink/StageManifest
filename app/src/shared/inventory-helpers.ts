// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared pure Lit render helpers for Inventory, Bulk, Assets, Containers, and
 * Model Detail modals and filter bars.
 */

import type { AssetUnit, BulkStock, ItemModel, MountKind, UnitStatus } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { html, type TemplateResult } from 'lit';
import { formatLocationPath } from '../lib/location-helpers.js';
import { handleSpaLinkClick, safeExternalHttpUrl } from '../routing/router.js';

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

/** Renders the Containers "+ Add Gear" placement modal. */
export function renderContainerAddGearModal(p: {
  readonly target: AssetUnit | null;
  readonly candidates: readonly AssetUnit[];
  readonly models: readonly ItemModel[];
  readonly unitId: string;
  readonly mountKind: MountKind;
  readonly saving: boolean;
  readonly onUnitChange: (id: string) => void;
  readonly onMountKindChange: (kind: MountKind) => void;
  readonly onClose: () => void;
  readonly onSubmit: (e: Event) => void;
}): TemplateResult {
  return html`
    <sm-modal
      heading=${p.target ? `Add Gear to ${p.target.assetTag}` : 'Add Gear'}
      ?open=${p.target !== null}
      @sm-close=${p.onClose}
    >
      <form
        id="container-add-gear-form"
        style="display:flex;flex-direction:column;gap:0.75rem"
        @submit=${p.onSubmit}
      >
        <sm-unit-picker
          label="Select Unit to Place Inside"
          .units=${p.candidates}
          .models=${p.models}
          .value=${p.unitId}
          placeholder="Search tag, name, or model…"
          @sm-change=${(e: CustomEvent<{ value: string | null }>) =>
            p.onUnitChange(e.detail.value ?? '')}
        ></sm-unit-picker>
        <div class="field">
          <label for="ag-kind">Attachment Kind</label>
          <select
            id="ag-kind"
            class="select"
            .value=${p.mountKind}
            @change=${(e: Event) =>
              p.onMountKindChange((e.target as HTMLSelectElement).value as MountKind)}
          >
            <option value="mounted">Mounted (racked / bolted)</option>
            <option value="stored">Stored (packed inside case)</option>
            <option value="attached">Attached (bag / accessory)</option>
          </select>
        </div>
      </form>
      <div slot="footer">
        <button type="button" class="btn" @click=${p.onClose}>Cancel</button>
        <button
          type="submit"
          form="container-add-gear-form"
          class="btn btn-primary"
          ?disabled=${p.saving || !p.unitId}
        >
          ${p.saving ? 'Saving…' : 'Add to Container'}
        </button>
      </div>
    </sm-modal>
  `;
}

/** Renders the filter bar for `/bulk` (search, type, location/container, Hide 0 qty). */
export function renderBulkFilterBar(p: {
  readonly state: AppStateSnapshot;
  readonly containerModelIds: ReadonlySet<string>;
  readonly searchQuery: string;
  readonly typeFilter: string;
  readonly holderFilter: string;
  readonly hideZero: boolean;
  readonly onSearch: (v: string) => void;
  readonly onType: (v: string) => void;
  readonly onHolder: (v: string) => void;
  readonly onHideZero: (v: boolean) => void;
}): TemplateResult {
  const s = p.state;
  return html`
    <div style="display:flex;gap:0.5rem;flex-wrap:wrap;align-items:center;margin-bottom:0.85rem">
      <input
        type="search"
        class="input"
        style="max-width:240px"
        aria-label="Search bulk stock"
        placeholder="Search model or location…"
        .value=${p.searchQuery}
        @input=${(e: Event) => p.onSearch((e.target as HTMLInputElement).value)}
      />
      <select
        class="select"
        style="width:auto"
        aria-label="Filter by tracking type"
        .value=${p.typeFilter}
        @change=${(e: Event) => p.onType((e.target as HTMLSelectElement).value)}
      >
        <option value="">All types</option>
        <option value="bulk">Bulk</option>
        <option value="consumable">Consumable</option>
      </select>
      <select
        class="select"
        style="width:auto;max-width:240px"
        aria-label="Filter by location or container"
        .value=${p.holderFilter}
        @change=${(e: Event) => p.onHolder((e.target as HTMLSelectElement).value)}
      >
        <option value="">All locations &amp; containers</option>
        ${s.locations.map(
          (l) =>
            html`<option value=${`loc:${l.id}`}>${formatLocationPath(l.id, s.locations)}</option>`,
        )}
        ${s.units
          .filter((u) => p.containerModelIds.has(u.modelId) && u.status !== 'retired')
          .map(
            (u) =>
              html`<option value=${`cont:${u.id}`}>
                Container: ${u.assetTag}${u.name ? ` · ${u.name}` : ''}
              </option>`,
          )}
      </select>
      <label style="display:inline-flex;align-items:center;gap:0.35rem;font-size:0.84rem">
        <input
          type="checkbox"
          .checked=${p.hideZero}
          @change=${(e: Event) => p.onHideZero((e.target as HTMLInputElement).checked)}
        />
        Hide 0 qty
      </label>
    </div>
  `;
}

/** Renders the empty-state actions row for Equipment Catalog table. */
export function renderCatalogEmptyActions(p: {
  readonly isAdmin: boolean;
  readonly onReset: () => void;
  readonly onAddModel: () => void;
}): TemplateResult {
  return html`
    No matching equipment models.
    <div style="margin-top:0.5rem;display:flex;gap:0.5rem;justify-content:center">
      <button type="button" class="btn btn-sm" @click=${p.onReset}>Reset filters</button>
      ${
        p.isAdmin
          ? html`<button type="button" class="btn btn-primary btn-sm" @click=${p.onAddModel}>
              + Add Model
            </button>`
          : ''
      }
    </div>
  `;
}

/** Filters and sorts `/bulk` stock pools by search, type, holder, and sort column. */
export function filterAndSortBulkPools(opts: {
  readonly pools: readonly BulkStock[];
  readonly modelById: ReadonlyMap<string, ItemModel>;
  readonly holderText: (pool: BulkStock) => string;
  readonly searchQuery: string;
  readonly typeFilter: string;
  readonly holderFilter: string;
  readonly hideZero: boolean;
  readonly sortKey: 'model' | 'holder' | 'qty';
  readonly sortDir: 'asc' | 'desc';
}): BulkStock[] {
  const q = opts.searchQuery.trim().toLowerCase();
  return opts.pools
    .filter((pool) => {
      const m = opts.modelById.get(pool.modelId);
      if (opts.hideZero && pool.quantity <= 0) return false;
      if (opts.typeFilter && (m?.trackingMode ?? 'bulk') !== opts.typeFilter) return false;
      if (opts.holderFilter.startsWith('loc:') && pool.locationId !== opts.holderFilter.slice(4)) {
        return false;
      }
      if (
        opts.holderFilter.startsWith('cont:') &&
        pool.containerUnitId !== opts.holderFilter.slice(5)
      ) {
        return false;
      }
      if (q) {
        const hay = `${m?.name ?? pool.modelId} ${opts.holderText(pool)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const mult = opts.sortDir === 'asc' ? 1 : -1;
      if (opts.sortKey === 'qty') return (a.quantity - b.quantity) * mult;
      if (opts.sortKey === 'holder') {
        return opts.holderText(a).localeCompare(opts.holderText(b)) * mult;
      }
      return (
        (opts.modelById.get(a.modelId)?.name ?? a.modelId).localeCompare(
          opts.modelById.get(b.modelId)?.name ?? b.modelId,
        ) * mult
      );
    });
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

/** Clones an `ItemModel` via REST API and refreshes store state. */
export async function duplicateCatalogModel(
  store: AppStateStore,
  m: ItemModel,
): Promise<{ readonly id: string; readonly name: string }> {
  const { model } = await store.client.createModel({
    name: `${m.name} (Copy)`,
    modelNumber: m.modelNumber,
    manufacturerId: m.manufacturerId,
    categoryId: m.categoryId,
    trackingMode: m.trackingMode,
    isContainer: m.isContainer,
    defaultReplacementCostCents: m.defaultReplacementCostCents,
    weightGrams: m.weightGrams,
    wssBuiltinSpeakerId: m.wssBuiltinSpeakerId,
    specs: m.specs,
    ports: m.ports,
    requirements: m.requirements,
    provides: m.provides,
    notes: m.notes,
  });
  await store.refreshAll();
  return model;
}

/** Builds unit-list and bulk-qty lookup maps keyed by `modelId`. */
export function indexInventoryByModel(
  units: readonly AssetUnit[],
  bulkStock: readonly BulkStock[],
): {
  readonly unitsByModel: Map<string, AssetUnit[]>;
  readonly bulkByModel: Map<string, number>;
} {
  const unitsByModel = new Map<string, AssetUnit[]>();
  for (const u of units) {
    const list = unitsByModel.get(u.modelId) ?? [];
    list.push(u);
    unitsByModel.set(u.modelId, list);
  }
  const bulkByModel = new Map<string, number>();
  for (const b of bulkStock) {
    bulkByModel.set(b.modelId, (bulkByModel.get(b.modelId) ?? 0) + b.quantity);
  }
  return { unitsByModel, bulkByModel };
}

/** Renders the discard + archive/delete confirm dialogs for Model Detail. */
export function renderModelDetailDialogs(p: {
  readonly modelName: string;
  readonly isReferenced: boolean;
  readonly discardOpen: boolean;
  readonly deleteOpen: boolean;
  readonly onCancelDiscard: () => void;
  readonly onConfirmDiscard: () => void;
  readonly onCancelDelete: () => void;
  readonly onConfirmDelete: () => void;
}): TemplateResult {
  return html`
    <sm-confirm-dialog
      heading="Discard unsaved changes?"
      message="You have unsaved edits on this model. Leaving edit mode will discard them."
      confirm-label="Discard"
      danger
      ?open=${p.discardOpen}
      @sm-cancel=${p.onCancelDiscard}
      @sm-confirm=${p.onConfirmDiscard}
    ></sm-confirm-dialog>
    <sm-confirm-dialog
      heading=${p.isReferenced ? 'Archive Model?' : 'Permanently Delete Model?'}
      message=${
        p.isReferenced
          ? `"${p.modelName}" is referenced by existing units, bulk stock, or kits, so it will be archived (hidden from new picks while preserving history).`
          : `"${p.modelName}" has no units, bulk stock, or kit references and will be permanently deleted.`
      }
      confirm-label=${p.isReferenced ? 'Archive Model' : 'Delete Permanently'}
      danger
      ?open=${p.deleteOpen}
      @sm-cancel=${p.onCancelDelete}
      @sm-confirm=${p.onConfirmDelete}
    ></sm-confirm-dialog>
  `;
}

/** Renders the discard + delete confirm dialogs for `<sm-kits-view>`. */
export function renderKitsConfirmDialogs(p: {
  readonly discardOpen: boolean;
  readonly deleteName: string;
  readonly deleteOpen: boolean;
  readonly onCancelDiscard: () => void;
  readonly onConfirmDiscard: () => void;
  readonly onCancelDelete: () => void;
  readonly onConfirmDelete: () => void;
}): TemplateResult {
  return html`
    <sm-confirm-dialog
      heading="Discard Kit Changes?"
      message="You have unsaved edits in this kit. Discard them?"
      confirm-label="Discard"
      danger
      ?open=${p.discardOpen}
      @sm-cancel=${p.onCancelDiscard}
      @sm-confirm=${p.onConfirmDiscard}
    ></sm-confirm-dialog>
    <sm-confirm-dialog
      heading="Delete Gear Kit?"
      message=${
        p.deleteName
          ? `Delete "${p.deleteName}"? Existing events using gear from this kit are not affected.`
          : ''
      }
      confirm-label="Delete Kit"
      danger
      ?open=${p.deleteOpen}
      @sm-cancel=${p.onCancelDelete}
      @sm-confirm=${p.onConfirmDelete}
    ></sm-confirm-dialog>
  `;
}

/** Renders a subtle clickable table-row SPA link for Taxonomy entity names. */
export function renderTaxonomyRowLink(href: string, label: string, title: string): TemplateResult {
  return html`<a
    class="entity-link-subtle"
    href=${href}
    title=${title}
    @click=${(e: MouseEvent) => handleSpaLinkClick(e, href)}
    ><strong>${label}</strong></a
  >`;
}

/** Renders an `http(s)://` URL as a clickable external link, or falls back to plain text. */
export function renderExternalUrl(
  raw: string | null | undefined,
  fallback: string,
): TemplateResult | string {
  const safe = safeExternalHttpUrl(raw);
  return safe
    ? html`<a class="entity-link" href=${safe} target="_blank" rel="noopener">${safe}</a>`
    : fallback;
}

/** Renders the taxonomy search input and Categories default-ports hint. */
export function renderTaxonomyFilterBar(p: {
  readonly isCategories: boolean;
  readonly searchQuery: string;
  readonly onSearch: (v: string) => void;
}): TemplateResult {
  return html`
    <div
      style="display:flex;justify-content:space-between;align-items:center;gap:0.65rem;flex-wrap:wrap;margin-bottom:0.65rem"
    >
      <input
        type="search"
        class="input"
        style="max-width:260px"
        aria-label="Filter taxonomy entries"
        placeholder="Filter by name…"
        .value=${p.searchQuery}
        @input=${(e: Event) => p.onSearch((e.target as HTMLInputElement).value)}
      />
      ${
        p.isCategories
          ? html`<span style="font-size:0.82rem;color:var(--sm-text-muted)">
              Tip: click <strong>Edit</strong> on a category to configure default I/O ports
              inherited by new models.
            </span>`
          : ''
      }
    </div>
  `;
}

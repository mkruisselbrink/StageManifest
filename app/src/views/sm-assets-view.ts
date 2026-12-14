// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Snipe-IT-style All Assets (Serialized Units) power table (`/assets`,
 * `<sm-assets-view>`) with thumbnails, sortable columns, status/category/location/nesting
 * filters, and batch status/location actions.
 */

import { formatCents, type AssetUnit, type UnitStatus } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import {
  ariaSortValue,
  formatMountKind,
  formatUnitStatus,
  unitStatusBadgeClass,
} from '../formatters.js';
import { formatLocationPath, resolveInheritedLocationId } from '../location-helpers.js';
import { navigateTo } from '../router.js';
import { assetsStyles } from './sm-assets-view.css.js';
import './sm-catalog-modals.js';
import { renderAssetsBatchBar, renderAssetsBatchMoveModal } from './sm-inventory-helpers.js';

type AssetSortKey = 'tag' | 'model' | 'status' | 'location' | 'cost';

/** All Serialized Assets table view (`<sm-assets-view>`). */
export class SmAssetsView extends LitElement {
  public static override styles = [baseControlStyles, assetsStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    initialCategoryId: { type: String },
    initialStatus: { type: String },
    initialLocationId: { type: String },
    searchQuery: { state: true },
    categoryFilter: { state: true },
    statusFilter: { state: true },
    locationFilter: { state: true },
    nestingFilter: { state: true },
    sortKey: { state: true },
    sortDir: { state: true },
    selectedIds: { state: true },
    batchStatus: { state: true },
    batchMoveOpen: { state: true },
    batchMoveMode: { state: true },
    batchMoveTargetId: { state: true },
    showAddUnit: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public initialCategoryId = '';
  public initialStatus = '';
  public initialLocationId = '';

  private searchQuery = '';
  private categoryFilter = '';
  private statusFilter = '';
  private locationFilter = '';
  private nestingFilter: 'all' | 'top' | 'nested' = 'all';
  private sortKey: AssetSortKey = 'tag';
  private sortDir: 'asc' | 'desc' = 'asc';
  private selectedIds = new Set<string>();
  private batchStatus: UnitStatus = 'available';
  private batchMoveOpen = false;
  private batchMoveMode: 'location' | 'container' = 'location';
  private batchMoveTargetId = '';
  private showAddUnit = false;

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('initialCategoryId')) {
      this.categoryFilter = this.initialCategoryId;
    }
    if (changed.has('initialStatus')) {
      this.statusFilter = this.initialStatus;
    }
    if (changed.has('initialLocationId')) {
      this.locationFilter = this.initialLocationId;
    }
  }

  private get isAdmin(): boolean {
    return this.state.user?.role === 'admin' && !this.state.offlineMode;
  }

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private toggleSort(key: AssetSortKey): void {
    if (this.sortKey === key) {
      this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortKey = key;
      this.sortDir = key === 'cost' ? 'desc' : 'asc';
    }
  }

  private toggleRow(id: string): void {
    const next = new Set(this.selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.selectedIds = next;
  }

  private async handleBatchMove(e: Event): Promise<void> {
    e.preventDefault();
    if (this.selectedIds.size === 0 || !this.batchMoveTargetId) return;
    let updated = 0;
    try {
      for (const id of this.selectedIds) {
        if (this.batchMoveMode === 'container' && id === this.batchMoveTargetId) continue;
        await this.store.client.updateUnit(
          id,
          this.batchMoveMode === 'location'
            ? { parentUnitId: null, mountKind: null, homeLocationId: this.batchMoveTargetId }
            : { parentUnitId: this.batchMoveTargetId, mountKind: 'stored', homeLocationId: null },
        );
        updated += 1;
      }
      this.batchMoveOpen = false;
      this.selectedIds = new Set();
      this.emitToast(`Moved ${updated} unit(s)`, 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Batch move failed', 'error');
    } finally {
      if (updated > 0) await this.store.refreshAll();
    }
  }

  private async handleBatchStatus(): Promise<void> {
    if (this.selectedIds.size === 0) return;
    let updated = 0;
    try {
      for (const id of this.selectedIds) {
        await this.store.client.updateUnit(id, { status: this.batchStatus });
        updated++;
      }
      this.selectedIds = new Set();
      this.emitToast(`Updated status on ${updated} unit(s)`, 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Batch update failed', 'error');
    } finally {
      if (updated > 0) await this.store.refreshAll();
    }
  }

  protected override render() {
    const s = this.state;
    const modelById = new Map(s.allModels.map((m) => [m.id, m]));
    const unitById = new Map(s.units.map((u) => [u.id, u]));
    const showCosts = s.user?.role === 'admin' && !s.offlineMode;

    const locationLabel = (u: AssetUnit): string => {
      if (u.parentUnitId) {
        const parent = unitById.get(u.parentUnitId);
        const mountLabel = u.mountKind ? formatMountKind(u.mountKind) : 'In Container';
        return `↳ ${parent?.name ?? parent?.assetTag ?? 'Container'} (${mountLabel})`;
      }
      return u.homeLocationId ? formatLocationPath(u.homeLocationId, s.locations) : 'Unassigned';
    };

    const q = this.searchQuery.trim().toLowerCase();
    const filtered = s.units.filter((u) => {
      const m = modelById.get(u.modelId);
      if (this.categoryFilter && m?.categoryId !== this.categoryFilter) return false;
      if (this.statusFilter && u.status !== this.statusFilter) return false;
      if (this.locationFilter) {
        const effLoc = u.parentUnitId
          ? resolveInheritedLocationId(u.parentUnitId, unitById)
          : u.homeLocationId;
        if (effLoc !== this.locationFilter) return false;
      }
      if (this.nestingFilter === 'top' && u.parentUnitId !== null) return false;
      if (this.nestingFilter === 'nested' && u.parentUnitId === null) return false;
      if (q) {
        const hit =
          u.assetTag.toLowerCase().includes(q) ||
          (u.name?.toLowerCase().includes(q) ?? false) ||
          (u.serial?.toLowerCase().includes(q) ?? false) ||
          (m?.name.toLowerCase().includes(q) ?? false);
        if (!hit) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      const mult = this.sortDir === 'asc' ? 1 : -1;
      switch (this.sortKey) {
        case 'tag':
          return a.assetTag.localeCompare(b.assetTag) * mult;
        case 'model':
          return (
            (modelById.get(a.modelId)?.name ?? '').localeCompare(
              modelById.get(b.modelId)?.name ?? '',
            ) * mult
          );
        case 'status':
          return a.status.localeCompare(b.status) * mult;
        case 'location':
          return locationLabel(a).localeCompare(locationLabel(b)) * mult;
        case 'cost':
          return ((a.purchaseCostCents ?? -1) - (b.purchaseCostCents ?? -1)) * mult;
      }
    });

    const arrow = (k: AssetSortKey) =>
      this.sortKey === k ? (this.sortDir === 'asc' ? ' ▲' : ' ▼') : '';

    return html`
      <div class="toolbar">
        <div>
          <h1 style="margin:0;font-size:1.35rem">All Assets (Serialized Units)</h1>
          <span style="color:var(--sm-text-muted);font-size:0.86rem" class="tabular">
            ${filtered.length} of ${s.units.length} serialized units
          </span>
        </div>
        ${
          this.isAdmin
            ? html`<button
                type="button"
                class="btn btn-primary btn-sm"
                @click=${() => (this.showAddUnit = true)}
              >
                + Add Unit
              </button>`
            : ''
        }
      </div>

      <div class="filters">
        <input
          class="input"
          type="search"
          aria-label="Search assets"
          placeholder="Search tag, model, name, or serial…"
          .value=${this.searchQuery}
          @input=${(e: Event) => {
            this.searchQuery = (e.target as HTMLInputElement).value;
          }}
        />
        <select
          class="select"
          aria-label="Filter by category"
          .value=${this.categoryFilter}
          @change=${(e: Event) => {
            this.categoryFilter = (e.target as HTMLSelectElement).value;
          }}
        >
          <option value="" ?selected=${this.categoryFilter === ''}>All categories</option>
          ${s.categories.map(
            (c) =>
              html`<option value=${c.id} ?selected=${c.id === this.categoryFilter}>
                ${c.name}
              </option>`,
          )}
        </select>
        <select
          class="select"
          aria-label="Filter by status"
          .value=${this.statusFilter}
          @change=${(e: Event) => {
            this.statusFilter = (e.target as HTMLSelectElement).value;
          }}
        >
          <option value="" ?selected=${this.statusFilter === ''}>All statuses</option>
          <option value="available" ?selected=${this.statusFilter === 'available'}>
            Available
          </option>
          <option value="needs_repair" ?selected=${this.statusFilter === 'needs_repair'}>
            Needs repair
          </option>
          <option value="missing" ?selected=${this.statusFilter === 'missing'}>Missing</option>
          <option value="retired" ?selected=${this.statusFilter === 'retired'}>Retired</option>
        </select>
        <select
          class="select"
          aria-label="Filter by location"
          .value=${this.locationFilter}
          @change=${(e: Event) => {
            this.locationFilter = (e.target as HTMLSelectElement).value;
          }}
        >
          <option value="" ?selected=${this.locationFilter === ''}>All locations</option>
          ${s.locations.map(
            (l) =>
              html`<option value=${l.id} ?selected=${l.id === this.locationFilter}>
                ${formatLocationPath(l.id, s.locations)}
              </option>`,
          )}
        </select>
        <select
          class="select"
          aria-label="Filter by nesting"
          .value=${this.nestingFilter}
          @change=${(e: Event) => {
            this.nestingFilter = (e.target as HTMLSelectElement).value as 'all' | 'top' | 'nested';
          }}
        >
          <option value="all">All nesting</option>
          <option value="top">Top-level only</option>
          <option value="nested">Mounted / Attached only</option>
        </select>
        ${
          this.searchQuery ||
          this.categoryFilter ||
          this.statusFilter ||
          this.locationFilter ||
          this.nestingFilter !== 'all'
            ? html`<button
                type="button"
                class="btn btn-sm"
                @click=${() => {
                  this.searchQuery = '';
                  this.categoryFilter = '';
                  this.statusFilter = '';
                  this.locationFilter = '';
                  this.nestingFilter = 'all';
                }}
              >
                Reset filters
              </button>`
            : ''
        }
      </div>

      ${
        this.isAdmin && this.selectedIds.size > 0
          ? renderAssetsBatchBar({
              count: this.selectedIds.size,
              batchStatus: this.batchStatus,
              onBatchStatusChange: (v) => (this.batchStatus = v),
              onApplyStatus: () => void this.handleBatchStatus(),
              onOpenMove: () => {
                this.batchMoveMode = 'location';
                this.batchMoveTargetId = '';
                this.batchMoveOpen = true;
              },
              onPrintLabels: () =>
                navigateTo(
                  `/containers?labels=1&units=${encodeURIComponent([...this.selectedIds].join(','))}`,
                ),
              onClear: () => (this.selectedIds = new Set()),
            })
          : ''
      }

      <div class="table-wrap" tabindex="0">
        <table>
          <thead>
            <tr>
              ${
                this.isAdmin
                  ? html`<th scope="col" style="width:32px">
                      <input
                        type="checkbox"
                        aria-label="Select all visible assets"
                        .checked=${
                          filtered.length > 0 && filtered.every((u) => this.selectedIds.has(u.id))
                        }
                        @change=${(e: Event) => {
                          const checked = (e.target as HTMLInputElement).checked;
                          this.selectedIds = checked
                            ? new Set(filtered.map((u) => u.id))
                            : new Set();
                        }}
                      />
                    </th>`
                  : ''
              }
              <th scope="col" aria-sort=${ariaSortValue(this.sortKey, 'tag', this.sortDir)}>
                <button type="button" class="sort-btn" @click=${() => this.toggleSort('tag')}>
                  Tag${arrow('tag')}
                </button>
              </th>
              <th scope="col" aria-sort=${ariaSortValue(this.sortKey, 'model', this.sortDir)}>
                <button type="button" class="sort-btn" @click=${() => this.toggleSort('model')}>
                  Asset / Model${arrow('model')}
                </button>
              </th>
              <th scope="col">Serial</th>
              <th scope="col" aria-sort=${ariaSortValue(this.sortKey, 'status', this.sortDir)}>
                <button type="button" class="sort-btn" @click=${() => this.toggleSort('status')}>
                  Status${arrow('status')}
                </button>
              </th>
              <th scope="col" aria-sort=${ariaSortValue(this.sortKey, 'location', this.sortDir)}>
                <button type="button" class="sort-btn" @click=${() => this.toggleSort('location')}>
                  Location / Container${arrow('location')}
                </button>
              </th>
              ${
                showCosts
                  ? html`<th
                      scope="col"
                      style="text-align:right"
                      aria-sort=${ariaSortValue(this.sortKey, 'cost', this.sortDir)}
                    >
                      <button
                        type="button"
                        class="sort-btn"
                        @click=${() => this.toggleSort('cost')}
                      >
                        Purchase Cost${arrow('cost')}
                      </button>
                    </th>`
                  : ''
              }
            </tr>
          </thead>
          <tbody>
            ${filtered.map((u) => {
              const m = modelById.get(u.modelId);
              return html`
                <tr
                  style="cursor:pointer"
                  @click=${() => navigateTo(`/u/${encodeURIComponent(u.assetTag)}`)}
                >
                  ${
                    this.isAdmin
                      ? html`<td @click=${(e: Event) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            aria-label="Select ${u.assetTag}"
                            .checked=${this.selectedIds.has(u.id)}
                            @change=${() => this.toggleRow(u.id)}
                          />
                        </td>`
                      : ''
                  }
                  <td class="mono">
                    <button
                      type="button"
                      class="link-btn mono"
                      @click=${(e: Event) => {
                        e.stopPropagation();
                        navigateTo(`/u/${encodeURIComponent(u.assetTag)}`);
                      }}
                    >
                      ${u.assetTag}
                    </button>
                  </td>
                  <td>
                    <div class="unit-cell">
                      <sm-thumbnail
                        attachment-id=${m?.imageAttachmentId ?? ''}
                        label=${m?.name ?? u.assetTag}
                        size="sm"
                      ></sm-thumbnail>
                      <div>
                        <strong>${m?.name ?? 'Unknown Model'}</strong>
                        ${
                          u.name
                            ? html`<div style="font-size:0.8rem;color:var(--sm-text-muted)">
                                ${u.name}
                              </div>`
                            : ''
                        }
                      </div>
                    </div>
                  </td>
                  <td class="mono" style="font-size:0.84rem">${u.serial ?? '—'}</td>
                  <td>
                    <span class="badge ${unitStatusBadgeClass(u.status)}"
                      >${formatUnitStatus(u.status)}</span
                    >
                  </td>
                  <td style="font-size:0.86rem">${locationLabel(u)}</td>
                  ${
                    showCosts
                      ? html`<td class="tabular" style="text-align:right">
                          ${
                            u.purchaseCostCents !== null
                              ? formatCents(u.purchaseCostCents, s.instanceCurrency)
                              : '—'
                          }
                        </td>`
                      : ''
                  }
                </tr>
              `;
            })}
            ${
              filtered.length === 0
                ? html`<tr>
                    <td
                      colspan=${5 + (this.isAdmin ? 1 : 0) + (showCosts ? 1 : 0)}
                      style="text-align:center;color:var(--sm-text-muted)"
                    >
                      No matching assets.
                    </td>
                  </tr>`
                : ''
            }
          </tbody>
        </table>
      </div>

      <sm-catalog-modals
        .store=${this.store}
        .state=${s}
        ?openUnit=${this.showAddUnit}
        @sm-modals-close=${() => (this.showAddUnit = false)}
      ></sm-catalog-modals>

      ${renderAssetsBatchMoveModal({
        state: s,
        open: this.batchMoveOpen,
        selectedCount: this.selectedIds.size,
        mode: this.batchMoveMode,
        targetId: this.batchMoveTargetId,
        onModeChange: (mode) => {
          this.batchMoveMode = mode;
          this.batchMoveTargetId = '';
        },
        onTargetChange: (id) => (this.batchMoveTargetId = id),
        onClose: () => (this.batchMoveOpen = false),
        onSubmit: (e) => void this.handleBatchMove(e),
      })}
    `;
  }
}

if (!customElements.get('sm-assets-view')) {
  customElements.define('sm-assets-view', SmAssetsView);
}

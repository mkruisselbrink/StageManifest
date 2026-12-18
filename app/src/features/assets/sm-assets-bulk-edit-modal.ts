// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Targeted Bulk Edit modal for serialized assets (`/assets`,
 * `<sm-assets-bulk-edit-modal>`): batch-updates Status, wireless/custom
 * `specOverrides` (e.g. `rfBand`, `rfRangeMhz`, custom key/value), and/or
 * appends a shop note across selected units in one atomic API call.
 */

import type { Category, Location, Supplier } from '@stagemanifest/core';
import { ApiError, type AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement, type TemplateResult } from 'lit';
import { formatLocationPath } from '../../lib/location-helpers.js';

const styles = css`
  .stack {
    display: grid;
    gap: 0.85rem;
  }
  .row-2 {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: 0.65rem;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .field label {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--sm-text-muted);
  }
  .hint {
    font-size: 0.78rem;
    color: var(--sm-text-muted);
    margin: 0;
  }
  .sel-summary {
    padding: 0.45rem 0.65rem;
    border-radius: var(--sm-radius-sm);
    border: 1px solid var(--sm-border);
    background: var(--sm-surface-raised);
    font-size: 0.8rem;
    color: var(--sm-text-muted);
  }
  .check-row {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.82rem;
    color: var(--sm-text-muted);
    cursor: pointer;
  }
`;

/** Modal for batch-editing selected serialized units on `/assets`. */
export class SmAssetsBulkEditModal extends LitElement {
  public static override styles = [baseControlStyles, styles];

  public static override properties = {
    open: { type: Boolean },
    store: { attribute: false },
    unitIds: { attribute: false },
    selectedTags: { attribute: false },
    status: { state: true },
    rfBand: { state: true },
    rfRangeMhz: { state: true },
    customKey: { state: true },
    customValue: { state: true },
    clearCustomKey: { state: true },
    appendNote: { state: true },
    busy: { state: true },
  };

  public open = false;
  public store!: AppStateStore;
  public unitIds: readonly string[] = [];
  public selectedTags: readonly string[] = [];

  private status = '';
  private rfBand = '';
  private rfRangeMhz = '';
  private customKey = '';
  private customValue = '';
  private clearCustomKey = false;
  private appendNote = '';
  private busy = false;

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has('open') && this.open) {
      this.status = '';
      this.rfBand = '';
      this.rfRangeMhz = '';
      this.customKey = '';
      this.customValue = '';
      this.clearCustomKey = false;
      this.appendNote = '';
      this.busy = false;
    }
  }

  private get customSpecIncomplete(): string {
    const hasKey = Boolean(this.customKey.trim());
    const hasVal = Boolean(this.customValue.trim());
    if (hasKey && !hasVal && !this.clearCustomKey) {
      return 'Enter a Custom Spec Value or check "Remove custom spec key".';
    }
    if (!hasKey && hasVal) {
      return 'Enter a Custom Spec Key for the value above.';
    }
    return '';
  }

  private get hasChanges(): boolean {
    const hasCustom = Boolean(
      this.customKey.trim() && (this.customValue.trim() || this.clearCustomKey),
    );
    return Boolean(
      this.status ||
      this.rfBand.trim() ||
      this.rfRangeMhz.trim() ||
      hasCustom ||
      this.appendNote.trim(),
    );
  }

  private async handleSubmit(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.hasChanges || this.customSpecIncomplete || this.unitIds.length === 0) return;
    this.busy = true;
    try {
      const patch: Record<string, unknown> = {};
      if (this.rfBand.trim()) patch.rfBand = this.rfBand.trim();
      if (this.rfRangeMhz.trim()) patch.rfRangeMhz = this.rfRangeMhz.trim();
      if (this.customKey.trim() && (this.customValue.trim() || this.clearCustomKey)) {
        patch.custom = {
          [this.customKey.trim()]: this.clearCustomKey ? null : this.customValue.trim(),
        };
      }
      const res = await this.store.client.bulkEditUnits({
        unitIds: this.unitIds,
        ...(this.status ? { status: this.status } : {}),
        ...(Object.keys(patch).length > 0 ? { specOverridesPatch: patch } : {}),
        ...(this.appendNote.trim() ? { appendNote: this.appendNote.trim() } : {}),
      });
      await this.store.refreshAll();
      this.dispatchEvent(
        new CustomEvent('sm-toast', {
          detail: {
            message: `Updated ${res.updatedCount} unit${res.updatedCount === 1 ? '' : 's'}.`,
            variant: 'success',
          },
          bubbles: true,
          composed: true,
        }),
      );
      this.dispatchEvent(new CustomEvent('sm-applied', { bubbles: true, composed: true }));
      this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }));
    } catch (err) {
      this.dispatchEvent(
        new CustomEvent('sm-toast', {
          detail: {
            message: err instanceof ApiError ? err.message : String(err),
            variant: 'error',
          },
          bubbles: true,
          composed: true,
        }),
      );
    } finally {
      this.busy = false;
    }
  }

  protected override render() {
    if (!this.open) return html``;
    return html`
      <sm-modal
        ?open=${this.open}
        heading="Bulk Edit ${this.unitIds.length} Selected Unit${
          this.unitIds.length === 1 ? '' : 's'
        }"
        @sm-close=${() => {
          if (!this.busy) {
            this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }));
          }
        }}
      >
        <form
          id="assets-bulk-edit-form"
          class="stack"
          @submit=${(e: Event) => this.handleSubmit(e)}
        >
          ${
            this.selectedTags.length > 0
              ? html`<div class="sel-summary">
                  <strong>Selected:</strong>
                  ${this.selectedTags.slice(0, 5).join(', ')}${
                    this.selectedTags.length > 5 ? ` (+${this.selectedTags.length - 5} more)` : ''
                  }
                </div>`
              : ''
          }
          <p class="hint">Leave any field blank to keep each unit's existing value unchanged.</p>

          <div class="field">
            <label for="abe-status">Status</label>
            <select
              id="abe-status"
              class="select"
              .value=${this.status}
              @change=${(e: Event) => (this.status = (e.target as HTMLSelectElement).value)}
            >
              <option value="">(No change)</option>
              <option value="available">Available</option>
              <option value="needs_repair">Needs Repair</option>
              <option value="missing">Missing</option>
              <option value="retired">Retired</option>
            </select>
          </div>

          <div class="row-2">
            <div class="field">
              <label for="abe-rf-band">RF Band Override</label>
              <input
                id="abe-rf-band"
                class="input"
                placeholder="e.g. G57, H50"
                .value=${this.rfBand}
                @input=${(e: Event) => (this.rfBand = (e.target as HTMLInputElement).value)}
              />
            </div>
            <div class="field">
              <label for="abe-rf-range">RF Range (MHz) Override</label>
              <input
                id="abe-rf-range"
                class="input"
                placeholder="e.g. 470-608"
                .value=${this.rfRangeMhz}
                @input=${(e: Event) => (this.rfRangeMhz = (e.target as HTMLInputElement).value)}
              />
            </div>
          </div>

          <div class="row-2">
            <div class="field">
              <label for="abe-ckey">Custom Spec Key</label>
              <input
                id="abe-ckey"
                class="input"
                placeholder="e.g. firmware"
                .value=${this.customKey}
                @input=${(e: Event) => (this.customKey = (e.target as HTMLInputElement).value)}
              />
            </div>
            <div class="field">
              <label for="abe-cval">Custom Spec Value</label>
              <input
                id="abe-cval"
                class="input"
                placeholder="Value to set"
                ?disabled=${this.clearCustomKey}
                .value=${this.customValue}
                @input=${(e: Event) => (this.customValue = (e.target as HTMLInputElement).value)}
              />
            </div>
          </div>
          ${
            this.customKey.trim()
              ? html`<label class="check-row">
                  <input
                    type="checkbox"
                    .checked=${this.clearCustomKey}
                    @change=${(e: Event) =>
                      (this.clearCustomKey = (e.target as HTMLInputElement).checked)}
                  />
                  Remove custom spec key "${this.customKey.trim()}" from selected units
                </label>`
              : ''
          }
          ${
            this.customSpecIncomplete
              ? html`<div style="font-size:0.78rem;color:var(--sm-danger)">
                  ${this.customSpecIncomplete}
                </div>`
              : ''
          }

          <div class="field">
            <label for="abe-note">Append Note</label>
            <input
              id="abe-note"
              class="input"
              placeholder="Optional note appended on a new line to each selected unit"
              .value=${this.appendNote}
              @input=${(e: Event) => (this.appendNote = (e.target as HTMLInputElement).value)}
            />
          </div>
        </form>

        <div slot="footer" style="display:flex;justify-content:flex-end;gap:0.5rem">
          <button
            type="button"
            class="btn"
            ?disabled=${this.busy}
            @click=${() =>
              this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }))}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="assets-bulk-edit-form"
            class="btn btn-primary"
            ?disabled=${this.busy || !this.hasChanges || Boolean(this.customSpecIncomplete)}
          >
            ${this.busy ? 'Applying…' : 'Apply to Selected'}
          </button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-assets-bulk-edit-modal')) {
  customElements.define('sm-assets-bulk-edit-modal', SmAssetsBulkEditModal);
}

/** Renders the `/assets` search, category, status, location, and nesting filter bar. */
export function renderAssetsFilterBar(p: {
  readonly categories: readonly Category[];
  readonly locations: readonly Location[];
  readonly suppliers: readonly Supplier[];
  readonly searchQuery: string;
  readonly categoryFilter: string;
  readonly statusFilter: string;
  readonly locationFilter: string;
  readonly supplierFilter: string;
  readonly nestingFilter: 'all' | 'top' | 'nested';
  readonly onSearch: (v: string) => void;
  readonly onCategory: (v: string) => void;
  readonly onStatus: (v: string) => void;
  readonly onLocation: (v: string) => void;
  readonly onSupplier: (v: string) => void;
  readonly onNesting: (v: 'all' | 'top' | 'nested') => void;
  readonly onReset: () => void;
}): TemplateResult {
  const hasFilters = Boolean(
    p.searchQuery ||
    p.categoryFilter ||
    p.statusFilter ||
    p.locationFilter ||
    p.supplierFilter ||
    p.nestingFilter !== 'all',
  );
  return html`
    <div class="filters">
      <input
        class="input"
        type="search"
        aria-label="Search assets"
        placeholder="Search tag, model, name, or serial…"
        .value=${p.searchQuery}
        @input=${(e: Event) => p.onSearch((e.target as HTMLInputElement).value)}
      />
      <select
        class="select"
        aria-label="Filter by category"
        .value=${p.categoryFilter}
        @change=${(e: Event) => p.onCategory((e.target as HTMLSelectElement).value)}
      >
        <option value="" ?selected=${p.categoryFilter === ''}>All categories</option>
        ${p.categories.map(
          (c) =>
            html`<option value=${c.id} ?selected=${c.id === p.categoryFilter}>${c.name}</option>`,
        )}
      </select>
      <select
        class="select"
        aria-label="Filter by status"
        .value=${p.statusFilter}
        @change=${(e: Event) => p.onStatus((e.target as HTMLSelectElement).value)}
      >
        <option value="" ?selected=${p.statusFilter === ''}>All statuses</option>
        <option value="available" ?selected=${p.statusFilter === 'available'}>Available</option>
        <option value="needs_repair" ?selected=${p.statusFilter === 'needs_repair'}>
          Needs repair
        </option>
        <option value="missing" ?selected=${p.statusFilter === 'missing'}>Missing</option>
        <option value="retired" ?selected=${p.statusFilter === 'retired'}>Retired</option>
      </select>
      <select
        class="select"
        aria-label="Filter by location"
        .value=${p.locationFilter}
        @change=${(e: Event) => p.onLocation((e.target as HTMLSelectElement).value)}
      >
        <option value="" ?selected=${p.locationFilter === ''}>All locations</option>
        ${p.locations.map(
          (l) =>
            html`<option value=${l.id} ?selected=${l.id === p.locationFilter}>
              ${formatLocationPath(l.id, p.locations)}
            </option>`,
        )}
      </select>
      ${
        p.suppliers.length > 0
          ? html`<select
              class="select"
              aria-label="Filter by supplier"
              .value=${p.supplierFilter}
              @change=${(e: Event) => p.onSupplier((e.target as HTMLSelectElement).value)}
            >
              <option value="" ?selected=${p.supplierFilter === ''}>All suppliers</option>
              ${p.suppliers.map(
                (sup) =>
                  html`<option value=${sup.id} ?selected=${sup.id === p.supplierFilter}>
                    ${sup.name}
                  </option>`,
              )}
            </select>`
          : ''
      }
      <select
        class="select"
        aria-label="Filter by nesting"
        .value=${p.nestingFilter}
        @change=${(e: Event) =>
          p.onNesting((e.target as HTMLSelectElement).value as 'all' | 'top' | 'nested')}
      >
        <option value="all">All nesting</option>
        <option value="top">Top-level only</option>
        <option value="nested">Mounted / Attached only</option>
      </select>
      ${
        hasFilters
          ? html`<button type="button" class="btn btn-sm" @click=${p.onReset}>
              Reset filters
            </button>`
          : ''
      }
    </div>
  `;
}

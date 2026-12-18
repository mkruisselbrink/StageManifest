// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Targeted Bulk Edit modal & batch action bar for Catalog Models (`/catalog`,
 * `<sm-catalog-bulk-edit-modal>`): batch-reassigns Category or Manufacturer
 * and optionally applies Category Default I/O Ports to selected unported models.
 */

import { ApiError, type AppStateSnapshot, type AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { css, html, LitElement, type TemplateResult } from 'lit';
import '@stagemanifest/ui/define/sm-modal';

const styles = css`
  .stack {
    display: grid;
    gap: 0.85rem;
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
  .check-row {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    font-size: 0.86rem;
    cursor: pointer;
  }
  .sel-summary {
    padding: 0.45rem 0.65rem;
    border-radius: var(--sm-radius-sm);
    border: 1px solid var(--sm-border);
    background: var(--sm-surface-2);
    font-size: 0.8rem;
    color: var(--sm-text-muted);
  }
`;

/** Renders the `/catalog` multi-select action bar when one or more models are selected. */
export function renderCatalogBatchBar(p: {
  readonly count: number;
  readonly onOpenBulkEdit: () => void;
  readonly onClear: () => void;
}): TemplateResult {
  return html`
    <div
      style="display:flex;align-items:center;gap:0.65rem;flex-wrap:wrap;padding:0.5rem 0.75rem;margin-bottom:0.75rem;border-radius:var(--sm-radius);border:1px solid var(--sm-accent);background:var(--sm-surface-2)"
    >
      <strong class="tabular">${p.count} model${p.count === 1 ? '' : 's'} selected</strong>
      <button type="button" class="btn btn-primary btn-sm" @click=${p.onOpenBulkEdit}>
        Bulk Edit…
      </button>
      <button type="button" class="btn btn-sm" @click=${p.onClear}>Clear</button>
    </div>
  `;
}

/** Modal for batch-editing selected catalog models on `/catalog`. */
export class SmCatalogBulkEditModal extends LitElement {
  public static override styles = [baseControlStyles, styles];

  public static override properties = {
    open: { type: Boolean },
    store: { attribute: false },
    state: { attribute: false },
    modelIds: { attribute: false },
    categoryId: { state: true },
    manufacturerMode: { state: true },
    applyCategoryDefaultPorts: { state: true },
    busy: { state: true },
  };

  public open = false;
  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public modelIds: readonly string[] = [];

  private categoryId = '';
  private manufacturerMode = '__unchanged__';
  private applyCategoryDefaultPorts = false;
  private busy = false;

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has('open') && this.open) {
      this.categoryId = '';
      this.manufacturerMode = '__unchanged__';
      this.applyCategoryDefaultPorts = false;
      this.busy = false;
    }
  }

  private get hasChanges(): boolean {
    return Boolean(
      this.categoryId ||
      this.manufacturerMode !== '__unchanged__' ||
      this.applyCategoryDefaultPorts,
    );
  }

  private async handleSubmit(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.hasChanges || this.modelIds.length === 0) return;
    this.busy = true;
    try {
      const res = await this.store.client.bulkEditModels({
        modelIds: this.modelIds,
        ...(this.categoryId ? { categoryId: this.categoryId } : {}),
        ...(this.manufacturerMode !== '__unchanged__'
          ? { manufacturerId: this.manufacturerMode === '__clear__' ? null : this.manufacturerMode }
          : {}),
        ...(this.applyCategoryDefaultPorts ? { applyCategoryDefaultPorts: true } : {}),
      });
      await this.store.refresh('models');
      const portsNote =
        res.portsAppliedCount > 0 ? ` (default I/O ports applied to ${res.portsAppliedCount})` : '';
      this.dispatchEvent(
        new CustomEvent('sm-toast', {
          detail: {
            message: `Updated ${res.updatedCount} model${res.updatedCount === 1 ? '' : 's'}${portsNote}.`,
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
    if (!this.open || !this.state) return html``;
    const idSet = new Set(this.modelIds);
    const selectedModels = this.state.models.filter((m) => idSet.has(m.id));
    const unportedCount = selectedModels.filter((m) => m.ports.items.length === 0).length;
    const chosenCat = this.categoryId
      ? this.state.categories.find((c) => c.id === this.categoryId)
      : null;
    const portsLabel = chosenCat
      ? `Apply ${chosenCat.name} default I/O ports to unported models (existing ports are kept; ${unportedCount} of ${selectedModels.length} selected have no ports)`
      : `Apply each model's category default I/O ports to unported models (existing ports are kept; ${unportedCount} of ${selectedModels.length} selected have no ports)`;
    return html`
      <sm-modal
        ?open=${this.open}
        heading="Bulk Edit ${this.modelIds.length} Selected Model${
          this.modelIds.length === 1 ? '' : 's'
        }"
        @sm-close=${() => {
          if (!this.busy) {
            this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }));
          }
        }}
      >
        <form
          id="catalog-bulk-edit-form"
          class="stack"
          @submit=${(e: Event) => this.handleSubmit(e)}
        >
          ${
            selectedModels.length > 0
              ? html`<div class="sel-summary">
                  <strong>Selected:</strong>
                  ${selectedModels
                    .slice(0, 4)
                    .map((m) => m.name)
                    .join(', ')}${
                    selectedModels.length > 4 ? ` (+${selectedModels.length - 4} more)` : ''
                  }
                </div>`
              : ''
          }
          <p class="hint">
            Leave Category or Manufacturer unchanged to only modify the fields you select.
          </p>

          <div class="field">
            <label for="cbe-cat">Category</label>
            <select
              id="cbe-cat"
              class="select"
              .value=${this.categoryId}
              @change=${(e: Event) => (this.categoryId = (e.target as HTMLSelectElement).value)}
            >
              <option value="">(No change)</option>
              ${this.state.categories.map((c) => html`<option value=${c.id}>${c.name}</option>`)}
            </select>
          </div>

          <div class="field">
            <label for="cbe-mfr">Manufacturer</label>
            <select
              id="cbe-mfr"
              class="select"
              .value=${this.manufacturerMode}
              @change=${(e: Event) =>
                (this.manufacturerMode = (e.target as HTMLSelectElement).value)}
            >
              <option value="__unchanged__">(No change)</option>
              <option value="__clear__">(Clear manufacturer)</option>
              ${this.state.manufacturers.map((m) => html`<option value=${m.id}>${m.name}</option>`)}
            </select>
          </div>

          <label class="check-row" style=${unportedCount === 0 ? 'opacity:0.55' : ''}>
            <input
              type="checkbox"
              ?disabled=${unportedCount === 0}
              .checked=${unportedCount > 0 && this.applyCategoryDefaultPorts}
              @change=${(e: Event) =>
                (this.applyCategoryDefaultPorts = (e.target as HTMLInputElement).checked)}
            />
            <span>${portsLabel}</span>
          </label>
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
            form="catalog-bulk-edit-form"
            class="btn btn-primary"
            ?disabled=${this.busy || !this.hasChanges}
          >
            ${this.busy ? 'Applying…' : 'Apply to Selected'}
          </button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-catalog-bulk-edit-modal')) {
  customElements.define('sm-catalog-bulk-edit-modal', SmCatalogBulkEditModal);
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Reusable gear kits view (`<sm-kits-view>`) for creating and managing kit templates. */

import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';

const kitsCss = css`
  .kit-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: 0.85rem;
  }
  .item-row {
    display: flex;
    justify-content: space-between;
    padding: 0.3rem 0;
    border-bottom: 1px solid var(--sm-border);
    font-size: 0.88rem;
  }
  .item-row:last-child {
    border-bottom: none;
  }
`;

/** Kits management view (`<sm-kits-view>`). */
export class SmKitsView extends LitElement {
  public static override styles = [baseControlStyles, kitsCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    showCreate: { state: true },
    draftName: { state: true },
    draftDescription: { state: true },
    draftItems: { state: true },
    pickModelId: { state: true },
    pickQty: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;

  private showCreate = false;
  private draftName = '';
  private draftDescription = '';
  private draftItems: Array<{ modelId: string; quantity: number }> = [];
  private pickModelId = '';
  private pickQty = 1;

  private get isAdmin(): boolean {
    return this.state.user?.role === 'admin' && !this.state.offlineMode;
  }

  private async handleCreate(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.draftName.trim()) return;
    await this.store.client.createKit({
      name: this.draftName.trim(),
      description: this.draftDescription.trim(),
      items: this.draftItems,
    });
    this.showCreate = false;
    this.draftName = '';
    this.draftDescription = '';
    this.draftItems = [];
    await this.store.refreshAll();
  }

  private async handleDelete(id: string): Promise<void> {
    await this.store.client.deleteKit(id);
    await this.store.refreshAll();
  }

  protected override render() {
    const s = this.state;
    const modelById = new Map(s.models.map((m) => [m.id, m]));

    return html`
      <div
        style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;flex-wrap:wrap;gap:0.5rem"
      >
        <h1 style="margin:0;font-size:1.35rem">Reusable Gear Kits</h1>
        ${
          this.isAdmin
            ? html`<button
                type="button"
                class="btn btn-primary"
                @click=${() => {
                  this.pickModelId = s.models[0]?.id ?? '';
                  this.showCreate = true;
                }}
              >
                + New Kit
              </button>`
            : ''
        }
      </div>

      <div class="kit-grid">
        ${s.kits.map((kit) => {
          const items = s.kitItems.filter((ki) => ki.kitId === kit.id);
          return html`
            <div class="card">
              <div style="display:flex;justify-content:space-between;align-items:start;gap:0.5rem">
                <div>
                  <strong>${kit.name}</strong>
                  ${
                    kit.description
                      ? html`<p
                          style="margin:0.25rem 0 0;color:var(--sm-text-muted);font-size:0.85rem"
                        >
                          ${kit.description}
                        </p>`
                      : ''
                  }
                </div>
                ${
                  this.isAdmin
                    ? html`<button
                        type="button"
                        class="btn btn-danger btn-sm"
                        @click=${() => void this.handleDelete(kit.id)}
                      >
                        Delete
                      </button>`
                    : ''
                }
              </div>
              <div style="margin-top:0.75rem">
                ${items.map(
                  (ki) => html`
                    <div class="item-row">
                      <span>${modelById.get(ki.modelId)?.name ?? ki.modelId}</span>
                      <strong class="tabular">×${ki.quantity}</strong>
                    </div>
                  `,
                )}
              </div>
            </div>
          `;
        })}
        ${
          s.kits.length === 0
            ? html`<div class="card" style="color:var(--sm-text-muted)">No kits defined yet.</div>`
            : ''
        }
      </div>

      <sm-modal
        heading="Create Gear Kit"
        ?open=${this.showCreate}
        @sm-close=${() => (this.showCreate = false)}
      >
        <form
          id="kit-form"
          style="display:flex;flex-direction:column;gap:0.75rem"
          @submit=${this.handleCreate}
        >
          <div class="field">
            <label for="kit-name">Kit Name</label>
            <input
              id="kit-name"
              class="input"
              required
              .value=${this.draftName}
              @input=${(e: Event) => {
                this.draftName = (e.target as HTMLInputElement).value;
              }}
            />
          </div>
          <div class="field">
            <label for="kit-desc">Description</label>
            <input
              id="kit-desc"
              class="input"
              .value=${this.draftDescription}
              @input=${(e: Event) => {
                this.draftDescription = (e.target as HTMLInputElement).value;
              }}
            />
          </div>
          <div style="display:grid;grid-template-columns:1fr 80px auto;gap:0.5rem;align-items:end">
            <sm-model-picker
              label="Add Model"
              .models=${s.models}
              .value=${this.pickModelId}
              @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                this.pickModelId = e.detail.value ?? '';
              }}
            ></sm-model-picker>
            <div class="field">
              <label for="kit-qty">Qty</label>
              <input
                id="kit-qty"
                class="input tabular"
                type="number"
                min="1"
                .value=${String(this.pickQty)}
                @input=${(e: Event) => {
                  this.pickQty = Math.max(1, Number((e.target as HTMLInputElement).value) || 1);
                }}
              />
            </div>
            <button
              type="button"
              class="btn"
              @click=${() => {
                if (!this.pickModelId) return;
                this.draftItems = [
                  ...this.draftItems,
                  { modelId: this.pickModelId, quantity: this.pickQty },
                ];
              }}
            >
              Add
            </button>
          </div>
          <div>
            ${this.draftItems.map(
              (di, idx) => html`
                <div class="item-row">
                  <span>${modelById.get(di.modelId)?.name ?? di.modelId} ×${di.quantity}</span>
                  <button
                    type="button"
                    class="btn btn-sm"
                    @click=${() => {
                      this.draftItems = this.draftItems.filter((_, i) => i !== idx);
                    }}
                  >
                    Remove
                  </button>
                </div>
              `,
            )}
          </div>
        </form>
        <div slot="footer">
          <button type="button" class="btn" @click=${() => (this.showCreate = false)}>
            Cancel
          </button>
          <button type="submit" form="kit-form" class="btn btn-primary">Create Kit</button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-kits-view')) {
  customElements.define('sm-kits-view', SmKitsView);
}

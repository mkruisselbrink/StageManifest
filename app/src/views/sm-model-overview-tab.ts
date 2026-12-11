// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Model Overview tab (`<sm-model-overview-tab>`) for `/models/:id`,
 * displaying a clean read-only summary by default and switching to the
 * full metadata editor when `editing` is enabled.
 */

import {
  CATEGORY_SPEC_SCHEMAS,
  formatCents,
  formatWeight,
  WSS_BUILTIN_SPEAKERS,
  type Attachment,
  type ItemModel,
  type TrackingMode,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import { modelOverviewStyles } from './sm-model-overview-tab.css.js';

/** Read-only overview and editable metadata form for one `ItemModel` (`<sm-model-overview-tab>`). */
export class SmModelOverviewTab extends LitElement {
  public static override styles = [baseControlStyles, modelOverviewStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    model: { attribute: false },
    attachments: { attribute: false },
    canEdit: { type: Boolean },
    editing: { type: Boolean },
    saving: { state: true },
    draftName: { state: true },
    draftModelNumber: { state: true },
    draftManufacturerId: { state: true },
    draftCategoryId: { state: true },
    draftTrackingMode: { state: true },
    draftIsContainer: { state: true },
    draftWeightGrams: { state: true },
    draftCostCents: { state: true },
    draftWssBuiltinId: { state: true },
    draftNotes: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public model!: ItemModel;
  public attachments: readonly Attachment[] = [];
  public canEdit = false;
  public editing = false;

  private saving = false;
  private draftName = '';
  private draftModelNumber = '';
  private draftManufacturerId = '';
  private draftCategoryId = '';
  private draftTrackingMode: TrackingMode = 'serialized';
  private draftIsContainer = false;
  private draftWeightGrams: number | null = null;
  private draftCostCents: number | null = null;
  private draftWssBuiltinId = '';
  private draftNotes = '';

  protected override willUpdate(changed: Map<string, unknown>): void {
    if ((changed.has('model') || changed.has('editing')) && this.model) {
      const m = this.model;
      this.draftName = m.name;
      this.draftModelNumber = m.modelNumber ?? '';
      this.draftManufacturerId = m.manufacturerId ?? '';
      this.draftCategoryId = m.categoryId;
      this.draftTrackingMode = m.trackingMode;
      this.draftIsContainer = m.isContainer;
      this.draftWeightGrams = m.weightGrams;
      this.draftCostCents = m.defaultReplacementCostCents;
      this.draftWssBuiltinId = m.wssBuiltinSpeakerId ?? '';
      this.draftNotes = m.notes;
    }
  }

  private emit(name: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  private async handleSave(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.model || !this.draftName.trim()) return;
    this.saving = true;
    try {
      await this.store.client.updateModel(this.model.id, {
        name: this.draftName.trim(),
        modelNumber: this.draftModelNumber.trim() || null,
        manufacturerId: this.draftManufacturerId || null,
        categoryId: this.draftCategoryId,
        trackingMode: this.draftTrackingMode,
        isContainer: this.draftIsContainer,
        weightGrams: this.draftWeightGrams,
        defaultReplacementCostCents: this.draftCostCents,
        wssBuiltinSpeakerId: this.draftWssBuiltinId || null,
        notes: this.draftNotes,
      });
      this.emit('sm-model-saved');
      this.emit('sm-toast', { message: 'Model saved', variant: 'success' });
    } catch (err) {
      this.emit('sm-toast', {
        message: err instanceof Error ? err.message : 'Failed to save model',
        variant: 'error',
      });
    } finally {
      this.saving = false;
    }
  }

  private renderReadOnly() {
    const s = this.state;
    const m = this.model;
    const mfr = s.manufacturers.find((x) => x.id === m.manufacturerId);
    const cat = s.categories.find((c) => c.id === m.categoryId);
    const schema = cat?.specSchemaKey ? CATEGORY_SPEC_SCHEMAS[cat.specSchemaKey] : null;
    const wssBuiltin = WSS_BUILTIN_SPEAKERS.find((b) => b.id === m.wssBuiltinSpeakerId);

    const specEntries: Array<{ label: string; value: string }> = [];
    if (schema) {
      for (const f of schema.fields) {
        const raw = (m.specs as unknown as Record<string, unknown>)[f.key];
        if (raw === undefined || raw === null || raw === '') continue;
        const formatted = Array.isArray(raw)
          ? raw.join(', ')
          : typeof raw === 'boolean'
            ? raw
              ? 'Yes'
              : 'No'
            : String(raw);
        specEntries.push({ label: f.label, value: formatted });
      }
    }
    for (const [k, v] of Object.entries(m.specs.custom ?? {})) {
      specEntries.push({ label: k, value: Array.isArray(v) ? v.join(', ') : String(v) });
    }

    const docs = this.attachments.filter((a) => a.id !== m.imageAttachmentId);

    return html`
      <div class="ro-layout">
        <div style="display:flex;flex-direction:column;gap:1rem">
          <section class="card">
            <h2 style="margin:0 0 0.75rem;font-size:1.02rem">Model Summary</h2>
            <div class="kv-grid">
              <div>
                <div class="kv-label">Manufacturer</div>
                <div class="kv-val">${mfr?.name ?? '—'}</div>
              </div>
              <div>
                <div class="kv-label">Model / Part #</div>
                <div class="kv-val mono">${m.modelNumber ?? '—'}</div>
              </div>
              <div>
                <div class="kv-label">Category</div>
                <div class="kv-val">${cat?.name ?? '—'}</div>
              </div>
              <div>
                <div class="kv-label">Tracking Mode</div>
                <div class="kv-val">${m.trackingMode}</div>
              </div>
              <div>
                <div class="kv-label">Weight</div>
                <div class="kv-val tabular">
                  ${m.weightGrams !== null ? formatWeight(m.weightGrams, s.unitSystem) : '—'}
                </div>
              </div>
              ${
                this.canEdit
                  ? html`
                      <div>
                        <div class="kv-label">Default Replacement Cost</div>
                        <div class="kv-val tabular">
                          ${
                            m.defaultReplacementCostCents !== null
                              ? formatCents(m.defaultReplacementCostCents, s.instanceCurrency)
                              : '—'
                          }
                        </div>
                      </div>
                    `
                  : ''
              }
              ${
                wssBuiltin
                  ? html`
                      <div>
                        <div class="kv-label">WebSpeakerSim Built-In</div>
                        <div class="kv-val">${wssBuiltin.name}</div>
                      </div>
                    `
                  : ''
              }
            </div>
            ${
              m.notes
                ? html`
                    <div
                      style="margin-top:0.9rem;padding-top:0.75rem;border-top:1px solid var(--sm-border)"
                    >
                      <div class="kv-label">Notes</div>
                      <div style="white-space:pre-wrap;font-size:0.88rem">${m.notes}</div>
                    </div>
                  `
                : ''
            }
          </section>

          ${
            m.specs.interconnect
              ? html`
                  <section class="card">
                    <h2 style="margin:0 0 0.6rem;font-size:1.02rem">Interconnect</h2>
                    <sm-interconnect-editor
                      readonly
                      .value=${m.specs.interconnect}
                      .signalTypes=${s.signalTypes}
                      .connectorTypes=${s.connectorTypes}
                    ></sm-interconnect-editor>
                  </section>
                `
              : ''
          }

          <section class="card">
            <div
              style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.7rem"
            >
              <h2 style="margin:0;font-size:1.02rem">
                AV Specifications ${schema ? html`<span class="badge">${schema.label}</span>` : ''}
              </h2>
              <button
                type="button"
                class="btn btn-sm"
                @click=${() =>
                  this.dispatchEvent(
                    new CustomEvent('sm-open-tab', {
                      detail: { tab: 'specs' },
                      bubbles: true,
                      composed: true,
                    }),
                  )}
              >
                Full Specs &amp; Readiness →
              </button>
            </div>
            ${
              specEntries.length > 0
                ? html`
                    <div class="kv-grid">
                      ${specEntries.map(
                        (e) => html`
                          <div>
                            <div class="kv-label">${e.label}</div>
                            <div class="kv-val">${e.value}</div>
                          </div>
                        `,
                      )}
                    </div>
                  `
                : html`<p style="margin:0;color:var(--sm-text-muted);font-size:0.86rem">
                    No specifications recorded yet.
                  </p>`
            }
          </section>
        </div>

        <div style="display:flex;flex-direction:column;gap:1rem">
          <section class="card">
            <h2 style="margin:0 0 0.6rem;font-size:1rem">Readiness &amp; Ports</h2>
            <div style="display:flex;flex-direction:column;gap:0.45rem;font-size:0.85rem">
              <div>
                <span class="kv-label">Ports (${m.ports.items.length})</span>
                <div style="display:flex;flex-wrap:wrap;gap:0.3rem;margin-top:0.2rem">
                  ${
                    m.ports.items.length > 0
                      ? m.ports.items.map(
                          (p) =>
                            html`<span class="badge"
                              >${p.count}× ${p.connector} (${p.direction})</span
                            >`,
                        )
                      : html`<span style="color:var(--sm-text-muted)">None declared</span>`
                  }
                </div>
              </div>
              <div>
                <span class="kv-label">Needs (${m.requirements.items.length})</span>
                <div style="display:flex;flex-wrap:wrap;gap:0.3rem;margin-top:0.2rem">
                  ${
                    m.requirements.items.length > 0
                      ? m.requirements.items.map(
                          (r) => html`<span class="badge">${r.kind} ×${r.quantity}</span>`,
                        )
                      : html`<span style="color:var(--sm-text-muted)">None</span>`
                  }
                </div>
              </div>
              <div>
                <span class="kv-label">Provides (${m.provides.items.length})</span>
                <div style="display:flex;flex-wrap:wrap;gap:0.3rem;margin-top:0.2rem">
                  ${
                    m.provides.items.length > 0
                      ? m.provides.items.map(
                          (p) => html`<span class="badge">${p.kind} (cap ${p.capacity})</span>`,
                        )
                      : html`<span style="color:var(--sm-text-muted)">None</span>`
                  }
                </div>
              </div>
            </div>
          </section>

          <section class="card">
            <div
              style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.5rem"
            >
              <h2 style="margin:0;font-size:1rem">Manuals &amp; Files (${docs.length})</h2>
              <button
                type="button"
                class="btn btn-sm"
                @click=${() =>
                  this.dispatchEvent(
                    new CustomEvent('sm-open-tab', {
                      detail: { tab: 'files' },
                      bubbles: true,
                      composed: true,
                    }),
                  )}
              >
                Manage →
              </button>
            </div>
            ${
              docs.length > 0
                ? docs.map(
                    (a) => html`
                      <div class="att-row">
                        <a
                          href=${this.store.client.attachmentFileUrl(a.id)}
                          target="_blank"
                          rel="noopener"
                          style="color:var(--sm-accent);text-decoration:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"
                        >
                          ${a.filename}
                        </a>
                        <span class="badge">${a.kind}</span>
                      </div>
                    `,
                  )
                : html`<p style="margin:0;color:var(--sm-text-muted);font-size:0.84rem">
                    No manuals or reference files attached yet.
                  </p>`
            }
          </section>
        </div>
      </div>
    `;
  }

  protected override render() {
    if (!this.editing || !this.canEdit) return this.renderReadOnly();
    const s = this.state;
    return html`
      <form class="card" @submit=${this.handleSave}>
        <div class="form-grid">
          <div class="field">
            <label for="md-name">Model Name</label>
            <input
              id="md-name"
              class="input"
              required
              .value=${this.draftName}
              @input=${(e: Event) => (this.draftName = (e.target as HTMLInputElement).value)}
            />
          </div>
          <div class="field">
            <label for="md-num">Model / Part Number</label>
            <input
              id="md-num"
              class="input"
              .value=${this.draftModelNumber}
              @input=${(e: Event) => (this.draftModelNumber = (e.target as HTMLInputElement).value)}
            />
          </div>
          <div class="field">
            <label for="md-mfr">Manufacturer</label>
            <select
              id="md-mfr"
              class="select"
              .value=${this.draftManufacturerId}
              @change=${(e: Event) =>
                (this.draftManufacturerId = (e.target as HTMLSelectElement).value)}
            >
              <option value="" ?selected=${this.draftManufacturerId === ''}>— None —</option>
              ${s.manufacturers.map(
                (m) =>
                  html`<option value=${m.id} ?selected=${m.id === this.draftManufacturerId}>
                    ${m.name}
                  </option>`,
              )}
            </select>
          </div>
          <div class="field">
            <label for="md-cat">Category</label>
            <select
              id="md-cat"
              class="select"
              .value=${this.draftCategoryId}
              @change=${(e: Event) =>
                (this.draftCategoryId = (e.target as HTMLSelectElement).value)}
            >
              ${s.categories.map(
                (c) =>
                  html`<option value=${c.id} ?selected=${c.id === this.draftCategoryId}>
                    ${c.name}
                  </option>`,
              )}
            </select>
          </div>
          <div class="field">
            <label for="md-track">Tracking Mode</label>
            <select
              id="md-track"
              class="select"
              .value=${this.draftTrackingMode}
              @change=${(e: Event) =>
                (this.draftTrackingMode = (e.target as HTMLSelectElement).value as TrackingMode)}
            >
              <option value="serialized" ?selected=${this.draftTrackingMode === 'serialized'}>
                Serialized
              </option>
              <option value="bulk" ?selected=${this.draftTrackingMode === 'bulk'}>Bulk</option>
              <option value="consumable" ?selected=${this.draftTrackingMode === 'consumable'}>
                Consumable
              </option>
            </select>
          </div>
          <sm-weight-input
            label="Weight"
            .weightGrams=${this.draftWeightGrams}
            @sm-change=${(e: CustomEvent<{ weightGrams: number | null }>) => {
              this.draftWeightGrams = e.detail.weightGrams;
            }}
          ></sm-weight-input>
          <sm-money-input
            label="Default Replacement Cost"
            currency=${s.instanceCurrency}
            .valueCents=${this.draftCostCents}
            @sm-change=${(e: CustomEvent<{ valueCents: number | null }>) => {
              this.draftCostCents = e.detail.valueCents;
            }}
          ></sm-money-input>
          <div class="field">
            <label for="md-wss">WebSpeakerSim Built-In Mapping</label>
            <select
              id="md-wss"
              class="select"
              .value=${this.draftWssBuiltinId}
              @change=${(e: Event) =>
                (this.draftWssBuiltinId = (e.target as HTMLSelectElement).value)}
            >
              <option value="" ?selected=${this.draftWssBuiltinId === ''}>— None —</option>
              ${WSS_BUILTIN_SPEAKERS.map(
                (b) =>
                  html`<option value=${b.id} ?selected=${b.id === this.draftWssBuiltinId}>
                    ${b.name}
                  </option>`,
              )}
            </select>
          </div>
          <label style="display:flex;align-items:center;gap:0.5rem;padding-top:1.4rem">
            <input
              type="checkbox"
              .checked=${this.draftIsContainer}
              @change=${(e: Event) =>
                (this.draftIsContainer = (e.target as HTMLInputElement).checked)}
            />
            Is a Container / Rack
          </label>
        </div>
        <div class="field" style="margin-top:0.85rem">
          <label for="md-notes">Notes</label>
          <textarea
            id="md-notes"
            class="textarea"
            rows="3"
            .value=${this.draftNotes}
            @input=${(e: Event) => (this.draftNotes = (e.target as HTMLTextAreaElement).value)}
          ></textarea>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:0.9rem">
          <button
            type="button"
            class="btn"
            @click=${() =>
              this.dispatchEvent(
                new CustomEvent('sm-cancel-edit', { bubbles: true, composed: true }),
              )}
          >
            Cancel
          </button>
          <button type="submit" class="btn btn-primary" ?disabled=${this.saving}>
            ${this.saving ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </form>
    `;
  }
}

if (!customElements.get('sm-model-overview-tab')) {
  customElements.define('sm-model-overview-tab', SmModelOverviewTab);
}

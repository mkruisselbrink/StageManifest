// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Edit modals (`<sm-taxonomy-interconnect-modals>`) for Signal Types and
 * Connector Types (with `<sm-connector-multi-picker>` for mates and warning mates).
 */

import type { ConnectorGender, ConnectorTypeRecord, SignalTypeRecord } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';

/** Edit modals for Signal Types & Connector Types (`<sm-taxonomy-interconnect-modals>`). */
export class SmTaxonomyInterconnectModals extends LitElement {
  public static override styles = [baseControlStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    signal: { attribute: false },
    connector: { attribute: false },
    draftSignal: { state: true },
    draftConnector: { state: true },
    saving: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public signal: SignalTypeRecord | null = null;
  public connector: ConnectorTypeRecord | null = null;

  private draftSignal: SignalTypeRecord | null = null;
  private draftConnector: ConnectorTypeRecord | null = null;
  private saving = false;

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('signal')) this.draftSignal = this.signal ? { ...this.signal } : null;
    if (changed.has('connector')) {
      this.draftConnector = this.connector ? { ...this.connector } : null;
    }
  }

  private emit(name: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  private async handleSave(e: Event): Promise<void> {
    e.preventDefault();
    this.saving = true;
    try {
      if (this.draftSignal) {
        await this.store.client.updateSignalType(this.draftSignal.id, {
          label: this.draftSignal.label.trim(),
          groupName: this.draftSignal.groupName.trim() || 'Other',
          notes: this.draftSignal.notes,
        });
        this.emit('sm-toast', { message: `Updated ${this.draftSignal.label}`, variant: 'success' });
      } else if (this.draftConnector) {
        await this.store.client.updateConnectorType(this.draftConnector.id, {
          label: this.draftConnector.label.trim(),
          family: this.draftConnector.family.trim() || 'Other',
          gender: this.draftConnector.gender,
          matesWith: this.draftConnector.matesWith,
          warnMatesWith: this.draftConnector.warnMatesWith,
        });
        this.emit('sm-toast', {
          message: `Updated ${this.draftConnector.label}`,
          variant: 'success',
        });
      }
      await this.store.refreshAll();
      this.emit('sm-close-modals');
    } catch (err) {
      this.emit('sm-toast', {
        message: err instanceof Error ? err.message : 'Update failed',
        variant: 'error',
      });
    } finally {
      this.saving = false;
    }
  }

  protected override render() {
    const s = this.state;
    return html`
      <sm-modal
        heading=${
          this.draftSignal ? `Edit Signal Type (${this.draftSignal.id})` : 'Edit Signal Type'
        }
        ?open=${this.draftSignal !== null}
        @sm-close=${() => this.emit('sm-close-modals')}
      >
        ${
          this.draftSignal
            ? html`
                <form
                  id="edit-sig-form"
                  style="display:flex;flex-direction:column;gap:0.75rem"
                  @submit=${this.handleSave}
                >
                  <div class="field">
                    <label for="es-label">Label</label>
                    <input
                      id="es-label"
                      class="input"
                      required
                      .value=${this.draftSignal.label}
                      @input=${(e: Event) =>
                        (this.draftSignal = {
                          ...this.draftSignal!,
                          label: (e.target as HTMLInputElement).value,
                        })}
                    />
                  </div>
                  <div class="field">
                    <label for="es-group">Group</label>
                    <input
                      id="es-group"
                      class="input"
                      .value=${this.draftSignal.groupName}
                      @input=${(e: Event) =>
                        (this.draftSignal = {
                          ...this.draftSignal!,
                          groupName: (e.target as HTMLInputElement).value,
                        })}
                    />
                  </div>
                  <div class="field">
                    <label for="es-notes">Notes</label>
                    <textarea
                      id="es-notes"
                      class="textarea"
                      rows="2"
                      .value=${this.draftSignal.notes}
                      @input=${(e: Event) =>
                        (this.draftSignal = {
                          ...this.draftSignal!,
                          notes: (e.target as HTMLTextAreaElement).value,
                        })}
                    ></textarea>
                  </div>
                </form>
              `
            : ''
        }
        <div slot="footer">
          <button type="button" class="btn" @click=${() => this.emit('sm-close-modals')}>
            Cancel
          </button>
          <button
            type="submit"
            form="edit-sig-form"
            class="btn btn-primary"
            ?disabled=${this.saving}
          >
            ${this.saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </sm-modal>

      <sm-modal
        heading=${
          this.draftConnector ? `Edit Connector (${this.draftConnector.id})` : 'Edit Connector'
        }
        ?open=${this.draftConnector !== null}
        @sm-close=${() => this.emit('sm-close-modals')}
      >
        ${
          this.draftConnector
            ? html`
                <form
                  id="edit-conn-form"
                  style="display:flex;flex-direction:column;gap:0.75rem"
                  @submit=${this.handleSave}
                >
                  <div class="field">
                    <label for="ec-label">Label</label>
                    <input
                      id="ec-label"
                      class="input"
                      required
                      .value=${this.draftConnector.label}
                      @input=${(e: Event) =>
                        (this.draftConnector = {
                          ...this.draftConnector!,
                          label: (e.target as HTMLInputElement).value,
                        })}
                    />
                  </div>
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.5rem">
                    <div class="field">
                      <label for="ec-fam">Family</label>
                      <input
                        id="ec-fam"
                        class="input"
                        list="ec-family-suggestions"
                        .value=${this.draftConnector.family}
                        @input=${(e: Event) =>
                          (this.draftConnector = {
                            ...this.draftConnector!,
                            family: (e.target as HTMLInputElement).value,
                          })}
                      />
                      <datalist id="ec-family-suggestions">
                        ${[...new Set(s.connectorTypes.map((c) => c.family))]
                          .sort()
                          .map((fam) => html`<option value=${fam}></option>`)}
                      </datalist>
                      <datalist id="ec-family-suggestions">
                        ${[...new Set(s.connectorTypes.map((c) => c.family))]
                          .sort()
                          .map((fam) => html`<option value=${fam}></option>`)}
                      </datalist>
                    </div>
                    <div class="field">
                      <label for="ec-gen">Gender</label>
                      <select
                        id="ec-gen"
                        class="select"
                        .value=${this.draftConnector.gender}
                        @change=${(e: Event) =>
                          (this.draftConnector = {
                            ...this.draftConnector!,
                            gender: (e.target as HTMLSelectElement).value as ConnectorGender,
                          })}
                      >
                        <option value="male">Male (-m)</option>
                        <option value="female">Female (-f)</option>
                      </select>
                    </div>
                  </div>
                  <sm-connector-multi-picker
                    label="Mates With"
                    excludeId=${this.draftConnector.id}
                    .connectorTypes=${s.connectorTypes}
                    .value=${this.draftConnector.matesWith}
                    @sm-change=${(e: CustomEvent<{ value: readonly string[] }>) => {
                      this.draftConnector = {
                        ...this.draftConnector!,
                        matesWith: e.detail.value,
                      };
                    }}
                  ></sm-connector-multi-picker>
                  <sm-connector-multi-picker
                    label="Warning Mates With (mechanically fits with caveat)"
                    excludeId=${this.draftConnector.id}
                    .connectorTypes=${s.connectorTypes}
                    .value=${this.draftConnector.warnMatesWith}
                    @sm-change=${(e: CustomEvent<{ value: readonly string[] }>) => {
                      this.draftConnector = {
                        ...this.draftConnector!,
                        warnMatesWith: e.detail.value,
                      };
                    }}
                  ></sm-connector-multi-picker>
                </form>
              `
            : ''
        }
        <div slot="footer">
          <button type="button" class="btn" @click=${() => this.emit('sm-close-modals')}>
            Cancel
          </button>
          <button
            type="submit"
            form="edit-conn-form"
            class="btn btn-primary"
            ?disabled=${this.saving}
          >
            ${this.saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-taxonomy-interconnect-modals')) {
  customElements.define('sm-taxonomy-interconnect-modals', SmTaxonomyInterconnectModals);
}

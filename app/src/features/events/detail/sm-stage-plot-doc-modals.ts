// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Child dialog component (`<sm-stage-plot-doc-modals>`) owning the create, rename,
 * delete, and unsaved-switch confirmation dialogs for `<sm-event-stage-plot-host>`.
 */

import '@stagemanifest/ui/define/sm-confirm-dialog';
import '@stagemanifest/ui/define/sm-modal';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { eventStagePlotHostStyles } from './sm-event-stage-plot-host.css.js';

/** Modal & confirm dialogs for stage plot document management (`<sm-stage-plot-doc-modals>`). */
export class SmStagePlotDocModals extends LitElement {
  public static override styles = [baseControlStyles, eventStagePlotHostStyles];

  public static override properties = {
    createOpen: { type: Boolean },
    renameOpen: { type: Boolean },
    deleteOpen: { type: Boolean },
    discardOpen: { type: Boolean },
    busy: { type: Boolean },
    initialCreateLabel: { type: String },
    initialRenameLabel: { type: String },
    deleteTargetLabel: { type: String },
    createValue: { state: true },
    renameValue: { state: true },
  };

  public createOpen = false;
  public renameOpen = false;
  public deleteOpen = false;
  public discardOpen = false;
  public busy = false;
  public initialCreateLabel = '';
  public initialRenameLabel = '';
  public deleteTargetLabel = '';

  private createValue = '';
  private renameValue = '';

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('createOpen') && this.createOpen) {
      this.createValue = this.initialCreateLabel;
    }
    if (changed.has('renameOpen') && this.renameOpen) {
      this.renameValue = this.initialRenameLabel;
    }
  }

  private emit(name: string, detail?: unknown): void {
    this.dispatchEvent(
      new CustomEvent(name, {
        ...(detail !== undefined ? { detail } : {}),
        bubbles: true,
        composed: true,
      }),
    );
  }

  protected override render() {
    return html`
      <sm-modal
        heading="Add Stage Plot"
        ?open=${this.createOpen}
        @sm-close=${() => {
          if (!this.busy) this.emit('sm-doc-create-close');
        }}
      >
        <form
          id="sp-create-doc-form"
          class="sp-modal-form"
          @submit=${(e: Event) => {
            e.preventDefault();
            this.emit('sm-doc-create-submit', { label: this.createValue });
          }}
        >
          <div class="field">
            <label for="sp-new-label">Stage / Document Label</label>
            <input
              id="sp-new-label"
              class="input"
              required
              .value=${this.createValue}
              @input=${(e: Event) => (this.createValue = (e.target as HTMLInputElement).value)}
            />
          </div>
        </form>
        <div slot="footer" class="sp-modal-footer">
          <button
            type="button"
            class="btn btn-sm"
            ?disabled=${this.busy}
            @click=${() => this.emit('sm-doc-create-close')}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="sp-create-doc-form"
            class="btn btn-primary btn-sm"
            ?disabled=${this.busy || !this.createValue.trim()}
          >
            Create
          </button>
        </div>
      </sm-modal>

      <sm-modal
        heading="Rename Stage Plot"
        ?open=${this.renameOpen}
        @sm-close=${() => {
          if (!this.busy) this.emit('sm-doc-rename-close');
        }}
      >
        <form
          id="sp-rename-doc-form"
          class="sp-modal-form"
          @submit=${(e: Event) => {
            e.preventDefault();
            this.emit('sm-doc-rename-submit', { label: this.renameValue });
          }}
        >
          <div class="field">
            <label for="sp-rename-label">Stage / Document Label</label>
            <input
              id="sp-rename-label"
              class="input"
              required
              .value=${this.renameValue}
              @input=${(e: Event) => (this.renameValue = (e.target as HTMLInputElement).value)}
            />
          </div>
        </form>
        <div slot="footer" class="sp-modal-footer">
          <button
            type="button"
            class="btn btn-sm"
            ?disabled=${this.busy}
            @click=${() => this.emit('sm-doc-rename-close')}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="sp-rename-doc-form"
            class="btn btn-primary btn-sm"
            ?disabled=${this.busy || !this.renameValue.trim()}
          >
            Save Name
          </button>
        </div>
      </sm-modal>

      <sm-confirm-dialog
        heading="Delete Stage Plot?"
        message=${`Delete "${this.deleteTargetLabel || 'Stage Plot'}" from this event?`}
        confirm-label="Delete"
        danger
        ?open=${this.deleteOpen}
        @sm-cancel=${() => this.emit('sm-doc-delete-cancel')}
        @sm-confirm=${() => this.emit('sm-doc-delete-confirm')}
      ></sm-confirm-dialog>

      <sm-confirm-dialog
        heading="Discard Unsaved Stage Plot Changes?"
        message="You have unsaved edits on this stage plot. Discard them and switch stages?"
        confirm-label="Discard & Switch"
        danger
        ?open=${this.discardOpen}
        @sm-cancel=${() => this.emit('sm-doc-discard-cancel')}
        @sm-confirm=${() => this.emit('sm-doc-discard-confirm')}
      ></sm-confirm-dialog>
    `;
  }
}

if (!customElements.get('sm-stage-plot-doc-modals')) {
  customElements.define('sm-stage-plot-doc-modals', SmStagePlotDocModals);
}

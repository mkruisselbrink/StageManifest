// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Child dialog component (`<sm-embedded-doc-modals>`) owning the create, rename,
 * delete, and unsaved-switch confirmation dialogs for `<sm-event-embedded-doc-host>`.
 */

import type { EmbedAppKind } from '@stagemanifest/core';
import '@stagemanifest/ui/define/sm-confirm-dialog';
import '@stagemanifest/ui/define/sm-modal';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { getEmbeddedDocCopy } from './embedded-doc-bar.js';
import { eventEmbeddedDocHostStyles } from './sm-event-embedded-doc-host.css.js';

/** Modal & confirm dialogs for embedded document management (`<sm-embedded-doc-modals>`). */
export class SmEmbeddedDocModals extends LitElement {
  public static override styles = [baseControlStyles, eventEmbeddedDocHostStyles];

  public static override properties = {
    appKind: { type: String },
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

  public appKind: EmbedAppKind = 'stageplot';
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
    const copy = getEmbeddedDocCopy(this.appKind);

    return html`
      <sm-modal
        heading=${`Add ${copy.singularTitle}`}
        ?open=${this.createOpen}
        @sm-close=${() => {
          if (!this.busy) this.emit('sm-doc-create-close');
        }}
      >
        <form
          id="ed-create-doc-form"
          class="ed-modal-form"
          @submit=${(e: Event) => {
            e.preventDefault();
            this.emit('sm-doc-create-submit', { label: this.createValue });
          }}
        >
          <div class="field">
            <label for="ed-new-label">${copy.inputLabel}</label>
            <input
              id="ed-new-label"
              class="input"
              required
              .value=${this.createValue}
              @input=${(e: Event) => (this.createValue = (e.target as HTMLInputElement).value)}
            />
          </div>
        </form>
        <div slot="footer" class="ed-modal-footer">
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
            form="ed-create-doc-form"
            class="btn btn-primary btn-sm"
            ?disabled=${this.busy || !this.createValue.trim()}
          >
            Create
          </button>
        </div>
      </sm-modal>

      <sm-modal
        heading=${`Rename ${copy.singularTitle}`}
        ?open=${this.renameOpen}
        @sm-close=${() => {
          if (!this.busy) this.emit('sm-doc-rename-close');
        }}
      >
        <form
          id="ed-rename-doc-form"
          class="ed-modal-form"
          @submit=${(e: Event) => {
            e.preventDefault();
            this.emit('sm-doc-rename-submit', { label: this.renameValue });
          }}
        >
          <div class="field">
            <label for="ed-rename-label">${copy.inputLabel}</label>
            <input
              id="ed-rename-label"
              class="input"
              required
              .value=${this.renameValue}
              @input=${(e: Event) => (this.renameValue = (e.target as HTMLInputElement).value)}
            />
          </div>
        </form>
        <div slot="footer" class="ed-modal-footer">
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
            form="ed-rename-doc-form"
            class="btn btn-primary btn-sm"
            ?disabled=${this.busy || !this.renameValue.trim()}
          >
            Save Name
          </button>
        </div>
      </sm-modal>

      <sm-confirm-dialog
        heading=${`Delete ${copy.singularTitle}?`}
        message=${`Delete "${this.deleteTargetLabel || copy.singularTitle}" from this event?`}
        confirm-label="Delete"
        danger
        ?open=${this.deleteOpen}
        @sm-cancel=${() => this.emit('sm-doc-delete-cancel')}
        @sm-confirm=${() => this.emit('sm-doc-delete-confirm')}
      ></sm-confirm-dialog>

      <sm-confirm-dialog
        heading=${`Discard Unsaved ${copy.singularTitle} Changes?`}
        message=${`You have unsaved edits on this ${copy.docNounLower}. Discard them and switch ${copy.itemNounLower}?`}
        confirm-label="Discard & Switch"
        danger
        ?open=${this.discardOpen}
        @sm-cancel=${() => this.emit('sm-doc-discard-cancel')}
        @sm-confirm=${() => this.emit('sm-doc-discard-confirm')}
      ></sm-confirm-dialog>
    `;
  }
}

if (!customElements.get('sm-embedded-doc-modals')) {
  customElements.define('sm-embedded-doc-modals', SmEmbeddedDocModals);
}

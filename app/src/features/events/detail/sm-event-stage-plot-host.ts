// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Multi-stage Stage Plot workspace host (`<sm-event-stage-plot-host>`), lazy-loaded
 * for the Event Detail Stage Plot tab. Manages per-stage `event_embedded_documents`
 * selection, creation, rename, deletion, and delegates editing to `<sm-embed-app-frame>`.
 */

import type {
  EmbeddedDocumentRecord,
  EmbeddedDocumentSummaryResponse,
  EventEmbedContextResponse,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore, OfflineEventBundle } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { emitToast } from '../../../lib/toast.js';
import { resolveEmbedTheme } from '../../../shared/embed-host-controller.js';
import '../../../shared/sm-embed-app-frame.js';
import type { SmEmbedAppFrame } from '../../../shared/sm-embed-app-frame.js';
import { eventStagePlotHostStyles } from './sm-event-stage-plot-host.css.js';
import './sm-stage-plot-doc-modals.js';

/**
 * Multi-stage embedded Stage Plot host (`<sm-event-stage-plot-host>`).
 *
 * @fires sm-stage-plot-saved
 * @fires sm-embed-dirty-changed
 */
export class SmEventStagePlotHost extends LitElement {
  public static override styles = [baseControlStyles, eventStagePlotHostStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    eventId: { type: String },
    canEdit: { type: Boolean },
    offlineBundle: { attribute: false },
    docs: { state: true },
    activeDoc: { state: true },
    embedContext: { state: true },
    loading: { state: true },
    loadError: { state: true },
    showCreateModal: { state: true },
    createLabel: { state: true },
    renamingDocId: { state: true },
    renameLabel: { state: true },
    confirmDeleteDocId: { state: true },
    pendingDocSwitchId: { state: true },
    busy: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public eventId = '';
  public canEdit = false;
  public offlineBundle: OfflineEventBundle | null = null;

  private docs: readonly EmbeddedDocumentSummaryResponse[] = [];
  private activeDoc: EmbeddedDocumentRecord | null = null;
  private embedContext: EventEmbedContextResponse | null = null;
  private loading = false;
  private loadError = '';
  private showCreateModal = false;
  private createLabel = '';
  private renamingDocId: string | null = null;
  private renameLabel = '';
  private confirmDeleteDocId: string | null = null;
  private pendingDocSwitchId: string | null = null;
  private busy = false;
  private loadSeq = 0;

  private get isEffectiveOffline(): boolean {
    return Boolean(this.state?.offlineMode) || this.offlineBundle !== null;
  }

  private getFrame(): SmEmbedAppFrame | null {
    return this.renderRoot.querySelector('sm-embed-app-frame') as SmEmbedAppFrame | null;
  }

  /** Returns `true` when the active embedded stage plot has unsaved changes. */
  public hasUnsavedChanges(): boolean {
    return this.getFrame()?.hasUnsavedChanges() ?? false;
  }

  /** Attempts to save the active embedded stage plot and resolves `true` when clean. */
  public async saveNow(): Promise<boolean> {
    const frame = this.getFrame();
    if (!frame) return true;
    return frame.saveNow();
  }

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has('eventId') || changed.has('offlineBundle')) {
      if (this.eventId) {
        void this.loadAll();
      }
    }
  }

  private async loadAll(preferredDocId?: string): Promise<void> {
    if (!this.eventId || !this.store) return;
    const seq = ++this.loadSeq;
    this.loading = true;
    this.loadError = '';

    if (this.isEffectiveOffline) {
      const offlineDocs = (this.offlineBundle?.embeddedDocuments ?? []).filter(
        (d) => d.appKind === 'stageplot',
      );
      this.docs = offlineDocs;
      this.embedContext = null;
      const targetId = preferredDocId ?? this.activeDoc?.id ?? offlineDocs[0]?.id ?? '';
      this.activeDoc = offlineDocs.find((d) => d.id === targetId) ?? offlineDocs[0] ?? null;
      this.loading = false;
      return;
    }

    try {
      const [docsRes, ctx] = await Promise.all([
        this.store.events.listEmbeddedDocuments(this.eventId, 'stageplot'),
        this.store.events.getEventEmbedContext(this.eventId, 'stageplot'),
      ]);
      if (seq !== this.loadSeq) return;
      this.docs = docsRes.documents;
      this.embedContext = ctx;

      const targetId =
        preferredDocId && docsRes.documents.some((d) => d.id === preferredDocId)
          ? preferredDocId
          : this.activeDoc && docsRes.documents.some((d) => d.id === this.activeDoc!.id)
            ? this.activeDoc.id
            : (docsRes.documents[0]?.id ?? '');

      if (targetId) {
        const full = await this.store.events.getEmbeddedDocument(this.eventId, targetId);
        if (seq !== this.loadSeq) return;
        this.activeDoc = full.document;
      } else {
        this.activeDoc = null;
      }
    } catch (err) {
      if (seq !== this.loadSeq) return;
      this.loadError = err instanceof Error ? err.message : 'Failed to load stage plots.';
    } finally {
      if (seq === this.loadSeq) {
        this.loading = false;
      }
    }
  }

  private async selectDoc(docId: string): Promise<void> {
    if (docId === this.activeDoc?.id) return;
    if (this.hasUnsavedChanges()) {
      const saved = await this.saveNow();
      if (!saved) {
        this.pendingDocSwitchId = docId;
        return;
      }
    }
    await this.commitSelectDoc(docId);
  }

  private async commitSelectDoc(docId: string): Promise<void> {
    if (this.isEffectiveOffline) {
      const offlineDocs = (this.offlineBundle?.embeddedDocuments ?? []).filter(
        (d) => d.appKind === 'stageplot',
      );
      this.activeDoc = offlineDocs.find((d) => d.id === docId) ?? null;
      return;
    }
    this.loading = true;
    try {
      const res = await this.store.events.getEmbeddedDocument(this.eventId, docId);
      this.activeDoc = res.document;
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Failed to switch stage plot', 'error');
    } finally {
      this.loading = false;
    }
  }

  private async createStageDoc(label: string): Promise<void> {
    const trimmed = label.trim();
    if (!trimmed || this.busy) return;
    this.busy = true;
    try {
      const res = await this.store.events.createEmbeddedDocument(this.eventId, {
        appKind: 'stageplot',
        label: trimmed,
      });
      this.showCreateModal = false;
      this.createLabel = '';
      await this.loadAll(res.document.id);
      this.emitSavedSignal();
      emitToast(this, `Created stage plot "${res.document.label}"`, 'success');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Failed to create stage plot', 'error');
    } finally {
      this.busy = false;
    }
  }

  private async renameActiveDoc(label: string): Promise<void> {
    const trimmed = label.trim();
    if (!trimmed || !this.renamingDocId || !this.activeDoc || this.busy) return;
    if (this.hasUnsavedChanges() && !(await this.saveNow())) {
      emitToast(this, 'Save pending stage plot changes before renaming.', 'info');
      return;
    }
    this.busy = true;
    try {
      const res = await this.store.events.saveEmbeddedDocument(this.eventId, this.activeDoc.id, {
        baseRevision: this.activeDoc.revision,
        documentJson: this.activeDoc.documentJson,
        label: trimmed,
        summary: this.activeDoc.summary,
        derivedExports: this.activeDoc.derivedExports,
      });
      this.activeDoc = res.document;
      this.docs = this.docs.map((d) =>
        d.id === res.document.id
          ? { ...d, label: res.document.label, revision: res.document.revision }
          : d,
      );
      this.renamingDocId = null;
      this.emitSavedSignal();
      emitToast(this, `Renamed stage plot to "${res.document.label}"`, 'success');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Failed to rename stage plot', 'error');
    } finally {
      this.busy = false;
    }
  }

  private async deleteDoc(docId: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await this.store.events.deleteEmbeddedDocument(this.eventId, docId);
      this.confirmDeleteDocId = null;
      if (this.activeDoc?.id === docId) this.activeDoc = null;
      await this.loadAll();
      this.emitSavedSignal();
      emitToast(this, 'Deleted stage plot', 'info');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Failed to delete stage plot', 'error');
    } finally {
      this.busy = false;
    }
  }

  /** Refreshes `embedContext.catalogContext` from the server and pushes `catalog-updated` live. */
  public async refreshCatalogContext(): Promise<void> {
    if (!this.eventId || !this.store || this.isEffectiveOffline) return;
    if (!this.embedContext && this.loading) return;
    try {
      const ctx = await this.store.events.getEventEmbedContext(this.eventId, 'stageplot');
      this.embedContext = ctx;
      this.getFrame()?.sendCatalogUpdated(ctx.catalogContext);
    } catch {
      // Non-fatal; active doc remains mounted.
    }
  }

  private emitSavedSignal(): void {
    this.dispatchEvent(new CustomEvent('sm-stage-plot-saved', { bubbles: true, composed: true }));
  }

  protected override render() {
    if (this.loading && this.docs.length === 0) {
      return html`<div class="card">Loading stage plots…</div>`;
    }
    if (this.loadError) {
      return html`
        <div class="card sp-empty-card">
          <div class="sm-text-danger">${this.loadError}</div>
          <button type="button" class="btn btn-sm" @click=${() => void this.loadAll()}>
            Retry
          </button>
        </div>
      `;
    }

    const canMutate = this.canEdit && !this.isEffectiveOffline;
    const defaultNewLabel = `Stage ${this.docs.length + 1}`;
    const deleteTarget = this.docs.find((d) => d.id === this.confirmDeleteDocId);

    return html`
      <div class="sp-host-stack">
        ${
          this.docs.length > 0
            ? html`
                <div class="card sp-doc-bar">
                  <div class="sp-doc-tabs" role="tablist" aria-label="Stage Plot documents">
                    ${this.docs.map(
                      (doc) => html`
                        <button
                          type="button"
                          role="tab"
                          aria-selected=${this.activeDoc?.id === doc.id}
                          class="btn btn-sm ${this.activeDoc?.id === doc.id ? 'btn-primary' : ''}"
                          @click=${() => void this.selectDoc(doc.id)}
                        >
                          ${doc.label}
                        </button>
                      `,
                    )}
                    ${
                      canMutate
                        ? html`
                            <button
                              type="button"
                              class="btn btn-sm"
                              @click=${() => {
                                this.createLabel = defaultNewLabel;
                                this.showCreateModal = true;
                              }}
                            >
                              + Add Stage Plot
                            </button>
                          `
                        : ''
                    }
                  </div>
                  ${
                    canMutate && this.activeDoc
                      ? html`
                          <div class="sp-doc-actions">
                            <button
                              type="button"
                              class="btn btn-sm"
                              @click=${() => {
                                this.renamingDocId = this.activeDoc!.id;
                                this.renameLabel = this.activeDoc!.label;
                              }}
                            >
                              Rename
                            </button>
                            <button
                              type="button"
                              class="btn btn-sm btn-danger"
                              @click=${() => (this.confirmDeleteDocId = this.activeDoc!.id)}
                            >
                              Delete
                            </button>
                          </div>
                        `
                      : ''
                  }
                </div>
              `
            : html`
                <div class="card sp-empty-card">
                  <div class="sm-muted-sm">
                    ${
                      canMutate
                        ? 'No stage plots have been added to this event yet.'
                        : 'No stage plots have been created for this event.'
                    }
                  </div>
                  ${
                    canMutate
                      ? html`
                          <button
                            type="button"
                            class="btn btn-primary btn-sm"
                            ?disabled=${this.busy}
                            @click=${() => void this.createStageDoc('Main Stage')}
                          >
                            + Create Main Stage Plot
                          </button>
                        `
                      : ''
                  }
                </div>
              `
        }
        ${
          this.activeDoc
            ? html`
                <sm-embed-app-frame
                  .store=${this.store}
                  .eventId=${this.eventId}
                  .documentRecord=${this.activeDoc}
                  .embedContext=${this.embedContext}
                  .mode=${canMutate ? 'edit' : 'view'}
                  .theme=${resolveEmbedTheme(this.state?.theme)}
                  ?offlineMode=${this.isEffectiveOffline}
                  @sm-embed-saved=${(e: CustomEvent<{ document: EmbeddedDocumentRecord }>) => {
                    const savedDoc = e.detail.document;
                    this.activeDoc = savedDoc;
                    this.docs = this.docs.map((d) =>
                      d.id === savedDoc.id
                        ? {
                            ...d,
                            label: savedDoc.label,
                            revision: savedDoc.revision,
                            summary: savedDoc.summary,
                            summarySha256: savedDoc.summarySha256,
                            derivedExports: savedDoc.derivedExports,
                            updatedAt: savedDoc.updatedAt,
                          }
                        : d,
                    );
                    this.emitSavedSignal();
                  }}
                  @sm-embed-summary-updated=${(
                    e: CustomEvent<{ document: EmbeddedDocumentSummaryResponse }>,
                  ) => {
                    const updated = e.detail.document;
                    if (this.activeDoc?.id === updated.id) {
                      this.activeDoc = {
                        ...this.activeDoc,
                        summary: updated.summary,
                        summarySha256: updated.summarySha256,
                        derivedExports: updated.derivedExports,
                        updatedAt: updated.updatedAt,
                      };
                    }
                    this.docs = this.docs.map((d) => (d.id === updated.id ? updated : d));
                    this.emitSavedSignal();
                  }}
                  @sm-embed-asset-uploaded=${() => void this.refreshCatalogContext()}
                ></sm-embed-app-frame>
              `
            : ''
        }
      </div>

      <sm-stage-plot-doc-modals
        ?createOpen=${this.showCreateModal}
        ?renameOpen=${this.renamingDocId !== null}
        ?deleteOpen=${this.confirmDeleteDocId !== null}
        ?discardOpen=${this.pendingDocSwitchId !== null}
        ?busy=${this.busy}
        initialCreateLabel=${defaultNewLabel}
        initialRenameLabel=${this.activeDoc?.label ?? ''}
        deleteTargetLabel=${deleteTarget?.label ?? 'Stage Plot'}
        @sm-doc-create-close=${() => (this.showCreateModal = false)}
        @sm-doc-create-submit=${(e: CustomEvent<{ label: string }>) =>
          void this.createStageDoc(e.detail.label)}
        @sm-doc-rename-close=${() => (this.renamingDocId = null)}
        @sm-doc-rename-submit=${(e: CustomEvent<{ label: string }>) =>
          void this.renameActiveDoc(e.detail.label)}
        @sm-doc-delete-cancel=${() => (this.confirmDeleteDocId = null)}
        @sm-doc-delete-confirm=${() => {
          const id = this.confirmDeleteDocId;
          if (id) void this.deleteDoc(id);
        }}
        @sm-doc-discard-cancel=${() => (this.pendingDocSwitchId = null)}
        @sm-doc-discard-confirm=${() => {
          const nextId = this.pendingDocSwitchId;
          this.pendingDocSwitchId = null;
          if (nextId) void this.commitSelectDoc(nextId);
        }}
      ></sm-stage-plot-doc-modals>
    `;
  }
}

if (!customElements.get('sm-event-stage-plot-host')) {
  customElements.define('sm-event-stage-plot-host', SmEventStagePlotHost);
}

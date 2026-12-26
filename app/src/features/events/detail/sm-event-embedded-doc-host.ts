// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Unified multi-document embedded editor workspace host (`<sm-event-embedded-doc-host>`),
 * lazy-loaded for Event Detail embedded tabs (`stageplot` and `speakersim`). Manages per-document
 * `event_embedded_documents` selection, creation, rename, deletion, and delegates editing to
 * `<sm-embed-app-frame>`.
 */

import type {
  EmbedAppKind,
  EmbeddedDocumentRecord,
  EmbeddedDocumentSummaryResponse,
  EventEmbedContextResponse,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore, OfflineEventBundle } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement, nothing } from 'lit';
import { sbusPopoverCss, sbusTokensCss } from 'stagebus/ui/styles';
import { emitSmEvent } from '../../../lib/events.js';
import { emitToast } from '../../../lib/toast.js';
import { resolveEmbedAppUrl, resolveEmbedTheme } from '../../../shared/embed-host-controller.js';
import '../../../shared/sm-embed-app-frame.js';
import type { SmEmbedAppFrame } from '../../../shared/sm-embed-app-frame.js';
import {
  dispatchGuestDocumentAction,
  getEmbeddedDocCopy,
  mergeSavedDocSummary,
  mergeSummaryUpdatedDoc,
  renderEmbeddedDocBar,
  renderEmbeddedDocFramePanel,
  shouldShowFallbackDocBar,
  toHostDocumentDescriptors,
} from './embedded-doc-bar.js';
import { renderEmbeddedDocHostModals, type PendingDocAction } from './sm-embedded-doc-modals.js';
import { eventEmbeddedDocHostStyles } from './sm-event-embedded-doc-host.css.js';

/**
 * Multi-document embedded editor host (`<sm-event-embedded-doc-host>`).
 *
 * @fires sm-embedded-doc-saved
 * @fires sm-embed-dirty-changed
 */
export class SmEventEmbeddedDocHost extends LitElement {
  public static override styles = [
    baseControlStyles,
    sbusTokensCss,
    sbusPopoverCss,
    eventEmbeddedDocHostStyles,
  ];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    eventId: { type: String },
    appKind: { type: String },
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
    pendingDocAction: { state: true },
    embedDirty: { state: true },
    busy: { state: true },
    frameConnected: { state: true },
    guestSupportsDocumentSwitching: { state: true },
    frameFallbackActive: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public eventId = '';
  public appKind: EmbedAppKind = 'stageplot';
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
  private pendingDocAction: PendingDocAction | null = null;
  private embedDirty = false;
  private busy = false;
  private frameConnected = false;
  private guestSupportsDocumentSwitching = false;
  private frameFallbackActive = false;
  private loadSeq = 0;
  private inFlightSelectId: string | null = null;

  private get isEffectiveOffline(): boolean {
    return Boolean(this.state?.offlineMode) || this.offlineBundle !== null;
  }

  private getFrame(): SmEmbedAppFrame | null {
    return this.renderRoot.querySelector('sm-embed-app-frame') as SmEmbedAppFrame | null;
  }

  /** Returns the currently selected embedded document ID, if any. */
  public getActiveDocId(): string | null {
    return this.activeDoc?.id ?? null;
  }

  /** Returns `true` when the active embedded document has unsaved changes. */
  public hasUnsavedChanges(): boolean {
    return this.getFrame()?.hasUnsavedChanges() ?? false;
  }

  /** Attempts to save the active embedded document and resolves `true` when clean. */
  public async saveNow(): Promise<boolean> {
    const frame = this.getFrame();
    if (!frame) return true;
    return frame.saveNow();
  }

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has('eventId') || changed.has('offlineBundle') || changed.has('appKind')) {
      this.frameConnected = false;
      this.guestSupportsDocumentSwitching = false;
      this.frameFallbackActive = false;
      this.inFlightSelectId = null;
      if (changed.has('eventId') || changed.has('appKind')) {
        this.activeDoc = null;
        this.embedDirty = false;
        this.pendingDocAction = null;
      }
      if (this.eventId) {
        void this.loadAll();
      }
    }
  }

  private async loadAll(preferredDocId?: string): Promise<void> {
    if (!this.eventId || !this.store) return;
    const seq = ++this.loadSeq;
    this.inFlightSelectId = null;
    const appKind = this.appKind;
    const copy = getEmbeddedDocCopy(appKind);
    const prevActiveId = this.activeDoc?.id ?? null;
    this.loading = true;
    this.loadError = '';

    if (this.isEffectiveOffline) {
      const offlineDocs = (this.offlineBundle?.embeddedDocuments ?? []).filter(
        (d) => d.appKind === appKind,
      );
      this.docs = offlineDocs;
      this.embedContext = null;
      const targetId = preferredDocId ?? prevActiveId ?? offlineDocs[0]?.id ?? '';
      const nextActive = offlineDocs.find((d) => d.id === targetId) ?? offlineDocs[0] ?? null;
      this.activeDoc = nextActive;
      if ((nextActive?.id ?? null) !== prevActiveId) {
        this.embedDirty = false;
      }
      this.loading = false;
      return;
    }

    try {
      const [docsRes, ctx] = await Promise.all([
        this.store.events.listEmbeddedDocuments(this.eventId, appKind),
        this.store.events.getEventEmbedContext(this.eventId, appKind),
      ]);
      if (seq !== this.loadSeq) return;
      this.docs = docsRes.documents;
      this.embedContext = ctx;

      const targetId =
        preferredDocId && docsRes.documents.some((d) => d.id === preferredDocId)
          ? preferredDocId
          : prevActiveId && docsRes.documents.some((d) => d.id === prevActiveId)
            ? prevActiveId
            : (docsRes.documents[0]?.id ?? '');

      if (targetId) {
        if (targetId !== prevActiveId || !this.activeDoc || Boolean(preferredDocId)) {
          const full = await this.store.events.getEmbeddedDocument(this.eventId, targetId);
          if (seq !== this.loadSeq) return;
          this.activeDoc = full.document;
          if (full.document.id !== prevActiveId) {
            this.embedDirty = false;
          }
        }
      } else {
        this.activeDoc = null;
        if (prevActiveId !== null) {
          this.embedDirty = false;
        }
      }
    } catch (err) {
      if (seq !== this.loadSeq) return;
      this.loadError = err instanceof Error ? err.message : `Failed to load ${copy.pluralLower}.`;
    } finally {
      if (seq === this.loadSeq) {
        this.loading = false;
      }
    }
  }

  private async selectDoc(docId: string): Promise<void> {
    if (docId === this.inFlightSelectId) return;
    if (docId === this.activeDoc?.id && this.inFlightSelectId === null) return;
    this.inFlightSelectId = docId;
    const seq = ++this.loadSeq;
    if (this.hasUnsavedChanges()) {
      const saved = await this.saveNow();
      if (seq !== this.loadSeq) return;
      if (!saved) {
        this.inFlightSelectId = null;
        this.pendingDocAction = { kind: 'select', docId };
        return;
      }
    }
    await this.commitSelectDoc(docId, seq);
  }

  private async commitSelectDoc(docId: string, expectedSeq?: number): Promise<void> {
    const seq = expectedSeq ?? ++this.loadSeq;
    this.inFlightSelectId = docId;
    const appKind = this.appKind;
    const copy = getEmbeddedDocCopy(appKind);
    if (this.isEffectiveOffline) {
      const offlineDocs = (this.offlineBundle?.embeddedDocuments ?? []).filter(
        (d) => d.appKind === appKind,
      );
      this.activeDoc = offlineDocs.find((d) => d.id === docId) ?? null;
      this.embedDirty = false;
      this.inFlightSelectId = null;
      return;
    }
    this.loading = true;
    try {
      const res = await this.store.events.getEmbeddedDocument(this.eventId, docId);
      if (seq !== this.loadSeq) return;
      this.activeDoc = res.document;
      this.embedDirty = false;
    } catch (err) {
      if (seq !== this.loadSeq) return;
      emitToast(
        this,
        err instanceof Error ? err.message : `Failed to switch ${copy.docNounLower}`,
        'error',
      );
    } finally {
      if (seq === this.loadSeq) {
        this.inFlightSelectId = null;
        this.loading = false;
      }
    }
  }

  private async createDoc(label: string, silent = false): Promise<void> {
    const trimmed = label.trim();
    if (!trimmed || this.busy) return;
    this.showCreateModal = false;
    if (this.hasUnsavedChanges()) {
      const saved = await this.saveNow();
      if (!saved) {
        this.pendingDocAction = { kind: 'create', label: trimmed, silent };
        return;
      }
    }
    await this.commitCreateDoc(trimmed, silent);
  }

  private async commitCreateDoc(label: string, silent = false): Promise<void> {
    if (this.busy) return;
    const copy = getEmbeddedDocCopy(this.appKind);
    ++this.loadSeq;
    this.inFlightSelectId = null;
    this.busy = true;
    try {
      const res = await this.store.events.createEmbeddedDocument(this.eventId, {
        appKind: this.appKind,
        label,
      });
      this.createLabel = '';
      await this.loadAll(res.document.id);
      this.emitSavedSignal();
      if (!silent) {
        emitToast(this, `Created ${copy.docNounLower} "${res.document.label}"`, 'success');
      }
    } catch (err) {
      emitToast(
        this,
        err instanceof Error ? err.message : `Failed to create ${copy.docNounLower}`,
        'error',
      );
    } finally {
      this.busy = false;
    }
  }

  private async renameDoc(label: string): Promise<void> {
    const trimmed = label.trim();
    const targetId = this.renamingDocId;
    if (!trimmed || !targetId || this.busy) return;
    const copy = getEmbeddedDocCopy(this.appKind);
    const isRenamingActive = this.activeDoc?.id === targetId;

    if (isRenamingActive && this.hasUnsavedChanges() && !(await this.saveNow())) {
      emitToast(this, `Save pending ${copy.docNounLower} changes before renaming.`, 'info');
      return;
    }

    this.busy = true;
    try {
      const targetDoc =
        isRenamingActive && this.activeDoc
          ? this.activeDoc
          : (await this.store.events.getEmbeddedDocument(this.eventId, targetId)).document;
      const res = await this.store.events.saveEmbeddedDocument(this.eventId, targetDoc.id, {
        baseRevision: targetDoc.revision,
        documentJson: targetDoc.documentJson,
        label: trimmed,
        summary: targetDoc.summary,
        derivedExports: targetDoc.derivedExports,
      });
      if (isRenamingActive) {
        this.activeDoc = res.document;
      }
      this.docs = this.docs.map((d) =>
        d.id === res.document.id
          ? { ...d, label: res.document.label, revision: res.document.revision }
          : d,
      );
      this.renamingDocId = null;
      this.renameLabel = '';
      this.emitSavedSignal();
      emitToast(this, `Renamed ${copy.docNounLower} to "${res.document.label}"`, 'success');
    } catch (err) {
      emitToast(
        this,
        err instanceof Error ? err.message : `Failed to rename ${copy.docNounLower}`,
        'error',
      );
    } finally {
      this.busy = false;
    }
  }

  private async deleteDoc(docId: string): Promise<void> {
    if (this.busy) return;
    const copy = getEmbeddedDocCopy(this.appKind);
    const wasActive = this.activeDoc?.id === docId;
    ++this.loadSeq;
    this.inFlightSelectId = null;
    this.busy = true;
    try {
      await this.store.events.deleteEmbeddedDocument(this.eventId, docId);
      this.confirmDeleteDocId = null;
      if (wasActive) {
        this.activeDoc = null;
        this.embedDirty = false;
      }
      await this.loadAll();
      this.emitSavedSignal();
      emitToast(this, `Deleted ${copy.docNounLower}`, 'info');
    } catch (err) {
      emitToast(
        this,
        err instanceof Error ? err.message : `Failed to delete ${copy.docNounLower}`,
        'error',
      );
    } finally {
      this.busy = false;
    }
  }

  /** Refreshes `embedContext.catalogContext` from the server and pushes `catalog-updated` live. */
  public async refreshCatalogContext(): Promise<void> {
    if (!this.eventId || !this.store || this.isEffectiveOffline) return;
    if (!this.embedContext && this.loading) return;
    try {
      const ctx = await this.store.events.getEventEmbedContext(this.eventId, this.appKind);
      this.embedContext = ctx;
      this.getFrame()?.sendCatalogUpdated(ctx.catalogContext);
    } catch {
      // Non-fatal; active doc remains mounted.
    }
  }

  private emitSavedSignal(): void {
    emitSmEvent(this, 'sm-embedded-doc-saved');
  }

  protected override render() {
    const copy = getEmbeddedDocCopy(this.appKind);
    if (this.loading && this.docs.length === 0) {
      return html`<div class="card">Loading ${copy.pluralLower}…</div>`;
    }
    if (this.loadError) {
      return html`
        <div class="card ed-empty-card">
          <div class="sm-text-danger">${this.loadError}</div>
          <button type="button" class="btn btn-sm" @click=${() => void this.loadAll()}>
            Retry
          </button>
        </div>
      `;
    }

    const canMutate = this.canEdit && !this.isEffectiveOffline;
    const defaultNewLabel = `${copy.defaultNewPrefix} ${this.docs.length + 1}`;
    const deleteTarget = this.docs.find((d) => d.id === this.confirmDeleteDocId);
    const urlConfigured = Boolean(
      this.embedContext && resolveEmbedAppUrl(this.embedContext, this.appKind).trim(),
    );
    const showDocBar = shouldShowFallbackDocBar({
      docCount: this.docs.length,
      isOffline: this.isEffectiveOffline,
      urlConfigured,
      frameFallbackActive: this.frameFallbackActive,
      frameConnected: this.frameConnected,
      guestSupportsDocumentSwitching: this.guestSupportsDocumentSwitching,
    });

    return html`
      <div class="ed-host-stack">
        ${
          showDocBar
            ? renderEmbeddedDocBar({
                appKind: this.appKind,
                docs: this.docs,
                activeDoc: this.activeDoc,
                canMutate,
                embedDirty: this.embedDirty,
                busy: this.busy,
                onSelectDoc: (docId) => void this.selectDoc(docId),
                onOpenCreate: () => {
                  this.createLabel = defaultNewLabel;
                  this.showCreateModal = true;
                },
                onCreateInitial: () => void this.createDoc(copy.initialLabel, true),
                onOpenRename: (docId, label) => {
                  this.renamingDocId = docId;
                  this.renameLabel = label;
                },
                onOpenDelete: (docId) => (this.confirmDeleteDocId = docId),
              })
            : nothing
        }
        ${
          this.activeDoc
            ? renderEmbeddedDocFramePanel({
                store: this.store,
                eventId: this.eventId,
                activeDoc: this.activeDoc,
                embedContext: this.embedContext,
                siblingDocuments: toHostDocumentDescriptors(this.docs),
                canMutate,
                mode: canMutate ? 'edit' : 'view',
                theme: resolveEmbedTheme(this.state?.theme),
                offlineMode: this.isEffectiveOffline,
                showDocBar,
                onDirtyChanged: (dirty) => (this.embedDirty = dirty),
                onCapabilitiesChanged: (cap) => {
                  this.frameConnected = cap.connected;
                  this.guestSupportsDocumentSwitching = cap.supportsDocumentSwitching;
                },
                onFallbackChanged: (fallbackActive) => (this.frameFallbackActive = fallbackActive),
                onDocumentAction: (detail) =>
                  dispatchGuestDocumentAction({
                    detail,
                    canMutate,
                    docs: this.docs,
                    activeDoc: this.activeDoc,
                    onSelect: (docId) => void this.selectDoc(docId),
                    onCreate: () => {
                      this.createLabel = defaultNewLabel;
                      this.showCreateModal = true;
                    },
                    onRename: (docId, label) => {
                      this.renamingDocId = docId;
                      this.renameLabel = label;
                    },
                    onDelete: (docId) => (this.confirmDeleteDocId = docId),
                  }),
                onSaved: (savedDoc) => {
                  this.activeDoc = savedDoc;
                  this.embedDirty = false;
                  this.docs = mergeSavedDocSummary(this.docs, savedDoc);
                  this.emitSavedSignal();
                },
                onSummaryUpdated: (updated) => {
                  const next = mergeSummaryUpdatedDoc(this.activeDoc, this.docs, updated);
                  this.activeDoc = next.activeDoc;
                  this.docs = next.docs;
                  this.emitSavedSignal();
                },
                onAssetUploaded: () => void this.refreshCatalogContext(),
              })
            : ''
        }
      </div>

      ${renderEmbeddedDocHostModals({
        appKind: this.appKind,
        createOpen: this.showCreateModal,
        renameOpen: this.renamingDocId !== null,
        deleteOpen: this.confirmDeleteDocId !== null,
        pendingDocAction: this.pendingDocAction,
        busy: this.busy,
        initialCreateLabel: this.createLabel || defaultNewLabel,
        initialRenameLabel: this.renameLabel,
        deleteTargetLabel: deleteTarget?.label ?? copy.singularTitle,
        onCreateClose: () => (this.showCreateModal = false),
        onCreateSubmit: (label) => void this.createDoc(label),
        onRenameClose: () => {
          this.renamingDocId = null;
          this.renameLabel = '';
        },
        onRenameSubmit: (label) => void this.renameDoc(label),
        onDeleteCancel: () => (this.confirmDeleteDocId = null),
        onDeleteConfirm: () => {
          if (this.confirmDeleteDocId) void this.deleteDoc(this.confirmDeleteDocId);
        },
        onDiscardCancel: () => (this.pendingDocAction = null),
        onDiscardConfirm: (pending) => {
          this.pendingDocAction = null;
          if (pending?.kind === 'select') void this.commitSelectDoc(pending.docId);
          else if (pending?.kind === 'create') {
            void this.commitCreateDoc(pending.label, pending.silent);
          }
        },
      })}
    `;
  }
}

if (!customElements.get('sm-event-embedded-doc-host')) {
  customElements.define('sm-event-embedded-doc-host', SmEventEmbeddedDocHost);
}

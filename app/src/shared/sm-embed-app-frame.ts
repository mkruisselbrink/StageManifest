// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable `<sm-embed-app-frame>` component hosting a sandboxed guest editor
 * (`WebStagePlot` / `WebSpeakerSim`) via {@link EmbedHostController}.
 * Enforces origin/asset allowlists, fullscreen toggling, protocol mismatch
 * recovery, and offline SVG/patch fallback.
 */

import type {
  EmbedDocumentsUpdatedMessage,
  EmbeddedDocumentRecord,
  EventEmbedContextResponse,
  HostCatalogContext,
  HostDocumentDescriptor,
} from '@stagemanifest/core';
import type { AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement, type TemplateResult } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import type { EmbedMode, EmbedTheme } from 'stagebus/embed';
import { emitSmEvent } from '../lib/events.js';
import { emitToast } from '../lib/toast.js';
import {
  EmbedHostController,
  resolveEmbedAppUrl,
  resolveEmbedTarget,
  resolveEmbedTheme,
} from './embed-host-controller.js';
import { renderOfflineDerivedPreview } from './embedded-preview.js';
import { embedAppFrameStyles } from './sm-embed-app-frame.css.js';
import { SvgBlobUrlCache } from './svg-blob-url.js';

/**
 * Sandboxed `<iframe>` host for embedded stage editors (`<sm-embed-app-frame>`).
 *
 * @fires sm-embed-saved
 * @fires sm-embed-summary-updated
 * @fires sm-embed-dirty-changed
 * @fires sm-embed-asset-uploaded
 * @fires sm-embed-capabilities-changed
 * @fires sm-embed-fallback-changed
 * @fires sm-embed-document-action
 */
export class SmEmbedAppFrame extends LitElement {
  public static override styles = [baseControlStyles, embedAppFrameStyles];

  public static override properties = {
    store: { attribute: false },
    eventId: { type: String },
    documentRecord: { attribute: false },
    embedContext: { attribute: false },
    siblingDocuments: { attribute: false },
    canManageDocuments: { type: Boolean },
    mode: { type: String },
    theme: { type: String },
    offlineMode: { type: Boolean },
    hideToolbar: { type: Boolean, attribute: 'hide-toolbar' },
    fullscreen: { state: true },
    iframeFailed: { state: true },
    offlineActId: { state: true },
    offlineSection: { state: true },
    offlineColorMode: { state: true },
  };

  public store!: AppStateStore;
  public eventId = '';
  public documentRecord: EmbeddedDocumentRecord | null = null;
  public embedContext: EventEmbedContextResponse | null = null;
  public siblingDocuments: readonly HostDocumentDescriptor[] | undefined = undefined;
  public canManageDocuments = false;
  public mode: EmbedMode = 'edit';
  public theme: EmbedTheme = 'light';
  public offlineMode = false;
  public hideToolbar = false;

  private fullscreen = false;
  private iframeFailed = false;
  private offlineActId = '';
  private offlineSection: 'plot' | 'power' | 'patch' = 'plot';
  private offlineColorMode: 'print_bw' | 'print_color' = 'print_color';
  private activeHostKey = '';
  private pendingMountOrigin = '';
  private activeIframeSrc = '';
  private lastSentDocsKey = '';
  private lastEmittedCapabilitiesKey = 'false|false';
  private lastEmittedFallback = false;
  private readonly svgCache = new SvgBlobUrlCache(this);

  private readonly embedCtrl = new EmbedHostController(this, {
    getIframe: () => this.renderRoot.querySelector('iframe'),
    getInputs: () => ({
      store: this.store,
      eventId: this.eventId,
      documentRecord: this.documentRecord,
      embedContext: this.embedContext,
      mode: this.mode,
      theme: resolveEmbedTheme(this.theme),
      siblingDocuments: this.siblingDocuments,
      canManageDocuments: this.canManageDocuments,
    }),
    onDocumentSaved: (doc, readiness) => {
      this.documentRecord = doc;
      emitSmEvent(this, 'sm-embed-saved', { document: doc, readiness });
    },
    onSummaryUpdated: (doc, readiness) => {
      this.documentRecord = doc;
      emitSmEvent(this, 'sm-embed-summary-updated', {
        document: {
          id: doc.id,
          eventId: doc.eventId,
          appKind: doc.appKind,
          label: doc.label,
          sortOrder: doc.sortOrder,
          revision: doc.revision,
          documentSha256: doc.documentSha256,
          summary: doc.summary,
          summarySha256: doc.summarySha256,
          derivedExports: doc.derivedExports,
          updatedAt: doc.updatedAt,
          updatedByUserId: doc.updatedByUserId,
        },
        readiness,
      });
    },
    onAssetUploaded: (asset) => {
      emitSmEvent(this, 'sm-embed-asset-uploaded', { asset });
    },
    onDirtyChanged: (dirty) => {
      emitSmEvent(this, 'sm-embed-dirty-changed', { dirty });
    },
    onDocumentAction: (msg) => {
      this.emitFrameEvent('sm-embed-document-action', {
        action: msg.action,
        ...(msg.documentId ? { documentId: msg.documentId } : {}),
      });
    },
    onConnected: () => {
      const synced = this.buildSyncedDocsState();
      if (synced) {
        this.lastSentDocsKey = synced.key;
      }
    },
    onToggleFullscreen: () => this.toggleFullscreen(),
    onEscapeFullscreen: () => {
      if (this.fullscreen) this.fullscreen = false;
    },
    onError: (msg) => emitToast(this, msg, 'error'),
  });

  /** Returns `true` when the connected guest supports the in-embed document switcher. */
  public get guestSupportsDocumentSwitching(): boolean {
    return this.embedCtrl.guestSupportsDocumentSwitching;
  }

  /** Returns `true` when the embedded guest has reported unsaved edits. */
  public hasUnsavedChanges(): boolean {
    return this.embedCtrl.dirty;
  }

  /** Pushes an updated catalog context to the live guest without reloading the iframe. */
  public sendCatalogUpdated(catalogContext: HostCatalogContext): boolean {
    return this.embedCtrl.sendCatalogUpdated(catalogContext);
  }

  /** Pushes an updated sibling document list, active ID, and management permission to the live guest. */
  public sendDocumentsUpdated(payload: Omit<EmbedDocumentsUpdatedMessage, 'type'>): boolean {
    return this.embedCtrl.sendDocumentsUpdated(payload);
  }

  /** Requests the guest to save and resolves `true` when persistence completes (or already clean). */
  public saveNow(timeoutMs = 5000): Promise<boolean> {
    return this.embedCtrl.saveNow(timeoutMs);
  }

  /** Toggles fullscreen overlay mode for the embedded editor container. */
  public toggleFullscreen(): void {
    this.fullscreen = !this.fullscreen;
  }

  private emitFrameEvent(name: string, detail: unknown): void {
    this.dispatchEvent(
      new CustomEvent(name, {
        detail,
        bubbles: true,
        composed: true,
      }),
    );
  }

  private buildSyncedDocsState(): {
    readonly activeDocumentId: string;
    readonly canManageDocuments: boolean;
    readonly documents: readonly HostDocumentDescriptor[];
    readonly key: string;
  } | null {
    const doc = this.documentRecord;
    if (!doc || this.siblingDocuments === undefined) return null;
    const documents = this.siblingDocuments.map((d) =>
      d.id === doc.id ? { id: d.id, label: doc.label, revision: doc.revision } : d,
    );
    const payload = {
      activeDocumentId: doc.id,
      canManageDocuments: this.canManageDocuments,
      documents,
    };
    return {
      ...payload,
      key: JSON.stringify(payload),
    };
  }

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('documentRecord')) {
      this.embedCtrl.clearUploadedAssets();
    }

    const doc = this.documentRecord;
    const ctx = this.embedContext;
    const rawUrl = doc && ctx ? resolveEmbedAppUrl(ctx, doc.appKind) : '';
    const target =
      !this.offlineMode && !this.iframeFailed && doc && ctx
        ? resolveEmbedTarget(rawUrl, this.mode, this.theme)
        : null;
    const nextKey = target && doc ? `${doc.id}|${doc.appKind}|${target.origin}|${this.mode}` : '';

    if (nextKey !== this.activeHostKey) {
      this.embedCtrl.dispose();
      this.activeHostKey = nextKey;
      this.activeIframeSrc = target?.src ?? '';
      this.pendingMountOrigin = target && doc ? target.origin : '';
      this.lastSentDocsKey = '';
    }
  }

  protected override updated(changed: Map<string, unknown>): void {
    if (this.pendingMountOrigin) {
      const origin = this.pendingMountOrigin;
      this.pendingMountOrigin = '';
      this.embedCtrl.resetAndMount(origin);
    } else if (changed.has('theme') && this.embedCtrl.connected) {
      this.embedCtrl.sendThemeChanged(this.theme);
    }

    if (
      changed.has('embedContext') &&
      this.embedContext &&
      this.embedCtrl.connected &&
      !changed.has('documentRecord')
    ) {
      this.embedCtrl.sendCatalogUpdated(this.embedContext.catalogContext);
    }

    const capConnected = this.embedCtrl.connected;
    const capSwitching = this.embedCtrl.guestSupportsDocumentSwitching;
    const capKey = `${capConnected}|${capSwitching}`;
    if (capKey !== this.lastEmittedCapabilitiesKey) {
      this.lastEmittedCapabilitiesKey = capKey;
      this.emitFrameEvent('sm-embed-capabilities-changed', {
        connected: capConnected,
        supportsDocumentSwitching: capSwitching,
      });
    }

    const fallbackActive = this.iframeFailed || this.embedCtrl.protocolMismatch;
    if (fallbackActive !== this.lastEmittedFallback) {
      this.lastEmittedFallback = fallbackActive;
      this.emitFrameEvent('sm-embed-fallback-changed', { fallbackActive });
    }

    const synced = this.buildSyncedDocsState();
    if (this.embedCtrl.connected && synced && synced.key !== this.lastSentDocsKey) {
      this.lastSentDocsKey = synced.key;
      this.sendDocumentsUpdated({
        activeDocumentId: synced.activeDocumentId,
        documents: synced.documents,
        canManageDocuments: synced.canManageDocuments,
      });
    }
  }

  private handleIframeError(): void {
    this.iframeFailed = true;
    this.embedCtrl.dispose();
  }

  private handleRetryIframe(): void {
    this.iframeFailed = false;
    this.activeHostKey = '';
    this.embedCtrl.resetAndMount(null);
    this.requestUpdate();
  }

  private renderDerivedFallback(doc: EmbeddedDocumentRecord): TemplateResult {
    return renderOfflineDerivedPreview({
      docId: doc.id,
      docLabel: doc.label,
      derivedExports: doc.derivedExports,
      svgCache: this.svgCache,
      selectedActId: this.offlineActId,
      activeSection: this.offlineSection,
      colorMode: this.offlineColorMode,
      onSelectAct: (actId) => (this.offlineActId = actId),
      onSelectSection: (section) => (this.offlineSection = section),
      onColorMode: (mode) => (this.offlineColorMode = mode),
    });
  }

  protected override render() {
    const doc = this.documentRecord;
    const ctx = this.embedContext;
    if (!doc) return html``;

    const isSpeakerSim = doc.appKind === 'speakersim';
    const appEnvVar = isSpeakerSim ? 'SPEAKERSIM_APP_URL' : 'STAGEPLOT_APP_URL';
    const appLabel = isSpeakerSim ? 'Acoustic Sim' : 'Stage Plot';
    const defaultTitle = isSpeakerSim ? 'WebSpeakerSim Editor' : 'WebStagePlot Editor';
    const urlConfigured = Boolean(ctx && resolveEmbedAppUrl(ctx, doc.appKind).trim());
    const showOfflineOrFailed = this.offlineMode || this.iframeFailed;
    const showUnconfigured = !this.offlineMode && ctx !== null && !urlConfigured;
    const showToolbar =
      !this.hideToolbar &&
      (showOfflineOrFailed ||
        showUnconfigured ||
        this.embedCtrl.protocolMismatch ||
        !this.activeIframeSrc);

    return html`
      <div class="embed-shell ${this.fullscreen ? 'is-fullscreen' : ''}">
        ${
          showToolbar
            ? html`
                <div class="embed-toolbar">
                  <div class="embed-toolbar-left">
                    <strong>${doc.label}</strong>
                    <span class="badge">Rev ${doc.revision}</span>
                    ${
                      this.mode === 'view' && !showOfflineOrFailed && !showUnconfigured
                        ? html`<span class="badge">Read-Only</span>`
                        : ''
                    }
                  </div>
                </div>
              `
            : ''
        }
        ${
          this.embedCtrl.protocolMismatch
            ? html`
                <div class="embed-fallback" data-testid="embed-protocol-mismatch">
                  <div class="embed-banner embed-banner-danger">
                    <span>Embedded editor version mismatch — reload page to update.</span>
                    <button
                      type="button"
                      class="btn btn-sm btn-primary"
                      @click=${() => window.location.reload()}
                    >
                      Reload
                    </button>
                  </div>
                </div>
              `
            : showUnconfigured
              ? html`
                  <div class="embed-fallback" data-testid="embed-unconfigured">
                    <div class="embed-banner embed-banner-warn">
                      <span>
                        <code>${appEnvVar}</code> is not configured on this server. Showing
                        read-only stored exports.
                      </span>
                    </div>
                    ${this.renderDerivedFallback(doc)}
                  </div>
                `
              : showOfflineOrFailed
                ? html`
                    <div class="embed-fallback" data-testid="embed-offline-fallback">
                      <div class="embed-banner">
                        <span>
                          Offline preview — connect once to load the interactive ${appLabel} editor.
                        </span>
                        ${
                          !this.offlineMode
                            ? html`
                                <button
                                  type="button"
                                  class="btn btn-sm"
                                  @click=${() => this.handleRetryIframe()}
                                >
                                  Retry Editor
                                </button>
                              `
                            : ''
                        }
                      </div>
                      ${this.renderDerivedFallback(doc)}
                    </div>
                  `
                : this.activeIframeSrc
                  ? keyed(
                      this.activeHostKey,
                      html`
                        <iframe
                          class="embed-iframe"
                          title=${doc.label || defaultTitle}
                          src=${this.activeIframeSrc}
                          sandbox="allow-scripts allow-same-origin allow-downloads allow-modals allow-popups allow-popups-to-escape-sandbox"
                          allow="fullscreen; clipboard-write"
                          @error=${() => this.handleIframeError()}
                        ></iframe>
                      `,
                    )
                  : html`<div class="embed-fallback sm-muted-sm">Loading editor…</div>`
        }
      </div>
    `;
  }
}

if (!customElements.get('sm-embed-app-frame')) {
  customElements.define('sm-embed-app-frame', SmEmbedAppFrame);
}

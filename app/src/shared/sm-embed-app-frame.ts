// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable `<sm-embed-app-frame>` component hosting a sandboxed guest editor
 * (`WebStagePlot` / future `WebSpeakerSim`) via {@link EmbedHostController}.
 * Enforces origin/asset allowlists, fullscreen toggling, protocol mismatch
 * recovery, and offline SVG/patch fallback.
 */

import type {
  EmbeddedDocumentRecord,
  EventEmbedContextResponse,
  HostCatalogContext,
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
  resolveEmbedTarget,
  resolveEmbedTheme,
} from './embed-host-controller.js';
import { renderDerivedPatchActTables, renderDerivedPlotSvgImg } from './embedded-preview.js';
import { embedAppFrameStyles } from './sm-embed-app-frame.css.js';
import { SvgBlobUrlCache } from './svg-blob-url.js';

/**
 * Sandboxed `<iframe>` host for embedded stage editors (`<sm-embed-app-frame>`).
 *
 * @fires sm-embed-saved
 * @fires sm-embed-summary-updated
 * @fires sm-embed-dirty-changed
 * @fires sm-embed-asset-uploaded
 */
export class SmEmbedAppFrame extends LitElement {
  public static override styles = [baseControlStyles, embedAppFrameStyles];

  public static override properties = {
    store: { attribute: false },
    eventId: { type: String },
    documentRecord: { attribute: false },
    embedContext: { attribute: false },
    mode: { type: String },
    theme: { type: String },
    offlineMode: { type: Boolean },
    fullscreen: { state: true },
    iframeFailed: { state: true },
  };

  public store!: AppStateStore;
  public eventId = '';
  public documentRecord: EmbeddedDocumentRecord | null = null;
  public embedContext: EventEmbedContextResponse | null = null;
  public mode: EmbedMode = 'edit';
  public theme: EmbedTheme = 'light';
  public offlineMode = false;

  private fullscreen = false;
  private iframeFailed = false;
  private activeHostKey = '';
  private pendingMountOrigin = '';
  private activeIframeSrc = '';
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
    onToggleFullscreen: () => this.toggleFullscreen(),
    onEscapeFullscreen: () => {
      if (this.fullscreen) this.fullscreen = false;
    },
    onError: (msg) => emitToast(this, msg, 'error'),
  });

  /** Returns `true` when the embedded guest has reported unsaved edits. */
  public hasUnsavedChanges(): boolean {
    return this.embedCtrl.dirty;
  }

  /** Pushes an updated catalog context to the live guest without reloading the iframe. */
  public sendCatalogUpdated(catalogContext: HostCatalogContext): boolean {
    return this.embedCtrl.sendCatalogUpdated(catalogContext);
  }

  /** Requests the guest to save and resolves `true` when persistence completes (or already clean). */
  public saveNow(timeoutMs = 5000): Promise<boolean> {
    return this.embedCtrl.saveNow(timeoutMs);
  }

  /** Toggles fullscreen overlay mode for the embedded editor container. */
  public toggleFullscreen(): void {
    this.fullscreen = !this.fullscreen;
  }

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('documentRecord')) {
      this.embedCtrl.clearUploadedAssets();
    }

    const doc = this.documentRecord;
    const ctx = this.embedContext;
    const target =
      !this.offlineMode && !this.iframeFailed && doc && ctx
        ? resolveEmbedTarget(ctx.stageplotAppUrl, this.mode, this.theme)
        : null;
    const nextKey = target && doc ? `${doc.id}|${target.origin}|${this.mode}` : '';

    if (nextKey !== this.activeHostKey) {
      this.embedCtrl.dispose();
      this.activeHostKey = nextKey;
      this.activeIframeSrc = target?.src ?? '';
      this.pendingMountOrigin = target && doc ? target.origin : '';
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

  private async handleImportFile(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      if (!this.embedCtrl.sendImportDocument(file.name, text)) {
        emitToast(this, 'Editor is not connected yet — try again in a moment.', 'info');
        return;
      }
      emitToast(this, `Imported ${file.name} into stage plot`, 'success');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Failed to read file', 'error');
    }
  }

  private renderDerivedFallback(doc: EmbeddedDocumentRecord): TemplateResult {
    const exports = doc.derivedExports;
    const acts = exports?.patchSheet?.acts ?? [];
    const plotSvgs = exports?.plotSvgs ?? [];
    const activeKeys = new Set<string>();

    const svgCards = plotSvgs.map((p, idx) => {
      const key = `${doc.id}:${p.actId}:${p.colorMode}:${idx}`;
      activeKeys.add(key);
      return html`
        <div class="svg-preview-card">
          <div class="svg-preview-head">
            <span>${doc.label} — ${p.actName}</span>
            <span class="badge">${p.colorMode === 'print_bw' ? 'B&W' : 'Color'}</span>
          </div>
          ${renderDerivedPlotSvgImg(p, this.svgCache, key, `${doc.label} — ${p.actName}`)}
        </div>
      `;
    });
    this.svgCache.retainKeys(activeKeys);

    if (svgCards.length === 0 && acts.length === 0) {
      return html`<div class="sm-muted-sm">No stored plot snapshot or patch sheet yet.</div>`;
    }

    return html`
      ${svgCards}
      ${acts.map((act) =>
        renderDerivedPatchActTables(act, {
          includePower: true,
          includePatch: true,
          showActHeading: acts.length > 1,
        }),
      )}
    `;
  }

  protected override render() {
    const doc = this.documentRecord;
    const ctx = this.embedContext;
    if (!doc) return html``;

    const urlConfigured = Boolean(ctx?.stageplotAppUrl?.trim());
    const showOfflineOrFailed = this.offlineMode || this.iframeFailed;
    const showUnconfigured = !this.offlineMode && ctx !== null && !urlConfigured;

    return html`
      <div class="embed-shell ${this.fullscreen ? 'is-fullscreen' : ''}">
        <div class="embed-toolbar">
          <div class="embed-toolbar-left">
            <strong>${doc.label}</strong>
            <span class="badge">Rev ${doc.revision}</span>
            ${
              this.embedCtrl.dirty
                ? html`<span class="badge badge-warn" data-testid="embed-dirty-badge">
                    Unsaved changes
                  </span>`
                : ''
            }
            ${
              this.mode === 'view' && !showOfflineOrFailed && !showUnconfigured
                ? html`<span class="badge">Read-Only</span>`
                : ''
            }
          </div>
          <div class="embed-toolbar-right">
            ${
              this.mode === 'edit' && !showOfflineOrFailed && !showUnconfigured
                ? html`
                    <label class="btn btn-sm file-trigger">
                      Import .stageplot
                      <input
                        type="file"
                        accept=".stageplot,.json"
                        class="sr-only"
                        @change=${(e: Event) => void this.handleImportFile(e)}
                      />
                    </label>
                    <button
                      type="button"
                      class="btn btn-sm btn-primary"
                      ?disabled=${!this.embedCtrl.connected || this.embedCtrl.saving}
                      @click=${() => this.embedCtrl.requestSave()}
                    >
                      ${this.embedCtrl.saving ? 'Saving…' : 'Save'}
                    </button>
                  `
                : ''
            }
            ${
              !showOfflineOrFailed && !showUnconfigured && !this.embedCtrl.protocolMismatch
                ? html`
                    <button
                      type="button"
                      class="btn btn-sm"
                      @click=${() => this.toggleFullscreen()}
                    >
                      ${this.fullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                    </button>
                  `
                : ''
            }
          </div>
        </div>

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
                        <code>STAGEPLOT_APP_URL</code> is not configured on this server. Showing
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
                          Offline preview — connect once to load the interactive WebStagePlot
                          editor.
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
                          title=${doc.label || 'WebStagePlot Editor'}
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

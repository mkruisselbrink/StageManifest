// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Public unauthenticated read-only Share View (`/share/:token`, `<sm-share-view>`).
 * Displays filtered Catalog/Assets tables or Event/Single-Act Advancing packets
 * with zero sidebar/admin chrome and clean `410 Gone` / `404` handling.
 */

import type { ShareLinkScope } from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { SvgBlobUrlCache } from '../../shared/svg-blob-url.js';
import { collectEmbeddedShareActs } from './share-embedded-section.js';
import {
  renderSharedEventAdvancing,
  type SharedEventAdvancingPayload,
} from './share-event-section.js';
import {
  renderSharedInventorySection,
  type SharedInventoryPayload,
  type SharedModelSortKey,
  type SharedUnitSortKey,
} from './share-inventory-section.js';
import { shareViewStyles } from './sm-share-view.css.js';

interface PublicShareResponse {
  readonly meta: {
    readonly label: string;
    readonly targetKind: 'filtered_catalog' | 'filtered_assets' | 'event_advancing';
    readonly expiresAt: string | null;
    readonly companyName: string | null;
    readonly currency: string;
    readonly scope: ShareLinkScope;
  };
  readonly inventory?: SharedInventoryPayload;
  readonly eventAdvancing?: SharedEventAdvancingPayload;
}

/** Standalone public read-only view for `/share/:token`. */
export class SmShareView extends LitElement {
  public static override styles = [baseControlStyles, shareViewStyles];

  public static override properties = {
    token: { type: String },
    loading: { state: true },
    errorCode: { state: true },
    errorMessage: { state: true },
    payload: { state: true },
    searchQuery: { state: true },
    selectedActId: { state: true },
    activeTab: { state: true },
    embedColorMode: { state: true },
    modelSortKey: { state: true },
    modelSortDir: { state: true },
    unitSortKey: { state: true },
    unitSortDir: { state: true },
  };

  public token = '';
  private loading = true;
  private errorCode = 0;
  private errorMessage = '';
  private payload: PublicShareResponse | null = null;
  private searchQuery = '';
  private selectedActId = '';
  private activeTab: 'stage-plot' | 'power' | 'patch' | 'pack' = 'stage-plot';
  private embedColorMode: 'print_bw' | 'print_color' = 'print_bw';
  private readonly svgCache = new SvgBlobUrlCache(this);
  private modelSortKey: SharedModelSortKey = 'category';
  private modelSortDir: 'asc' | 'desc' = 'asc';
  private unitSortKey: SharedUnitSortKey = 'tag';
  private unitSortDir: 'asc' | 'desc' = 'asc';

  private toggleModelSort(key: SharedModelSortKey): void {
    if (this.modelSortKey === key) {
      this.modelSortDir = this.modelSortDir === 'asc' ? 'desc' : 'asc';
    } else {
      this.modelSortKey = key;
      this.modelSortDir = 'asc';
    }
  }

  private toggleUnitSort(key: SharedUnitSortKey): void {
    if (this.unitSortKey === key) {
      this.unitSortDir = this.unitSortDir === 'asc' ? 'desc' : 'asc';
    } else {
      this.unitSortKey = key;
      this.unitSortDir = 'asc';
    }
  }

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has('token') && this.token) {
      void this.load();
    }
  }

  private async load(): Promise<void> {
    this.loading = true;
    this.errorCode = 0;
    this.errorMessage = '';
    this.payload = null;
    try {
      const res = await fetch(`/api/share/${encodeURIComponent(this.token)}`, {
        cache: 'no-store',
      });
      const json = (await res.json()) as PublicShareResponse & {
        error?: { message?: string };
      };
      if (!res.ok) {
        this.errorCode = res.status;
        this.errorMessage = json.error?.message ?? 'Shared link unavailable.';
        return;
      }
      this.payload = json;
      if (json.eventAdvancing) {
        const sc = json.meta.scope;
        const entries = collectEmbeddedShareActs(json.eventAdvancing.embeddedStages ?? []);
        const first = entries[0];
        this.selectedActId = first?.actId ?? '';
        if ((sc.includeStagePlot ?? true) && (first?.plotSvgs.length ?? 0) > 0) {
          this.activeTab = 'stage-plot';
        } else if ((sc.includePowerSchedule ?? true) && first?.act) {
          this.activeTab = 'power';
        } else if ((sc.includePatchList ?? true) && first?.act) {
          this.activeTab = 'patch';
        } else if (sc.includePackList && json.eventAdvancing.packList) {
          this.activeTab = 'pack';
        } else {
          this.activeTab = 'stage-plot';
        }
      }
    } catch {
      this.errorCode = 500;
      this.errorMessage = 'Could not load shared link.';
    } finally {
      this.loading = false;
    }
  }

  protected override render() {
    if (this.loading) {
      return html`<div class="page"><div class="card">Loading shared view…</div></div>`;
    }
    if (this.errorMessage || !this.payload) {
      const isTransient = this.errorCode >= 500 || this.errorCode === 0;
      const isExpired = this.errorCode === 410 && /expired/i.test(this.errorMessage);
      const badgeLabel = isExpired
        ? 'Expired'
        : this.errorCode === 410
          ? 'Revoked'
          : isTransient
            ? 'Unavailable'
            : 'Not Found';
      return html`
        <div class="page">
          <header class="header">
            <div>
              <div class="share-company">StageManifest</div>
              <h1 class="share-title">Shared Advancing Link</h1>
            </div>
            <div class="share-header-actions">
              <span
                class="badge ${
                  isExpired
                    ? 'badge-warn'
                    : this.errorCode === 410
                      ? 'badge-danger'
                      : 'badge-danger'
                }"
              >
                ${badgeLabel}
              </span>
            </div>
          </header>
          <div class="card share-error-card">
            <h2 class="share-error-title">
              ${
                this.errorCode === 410
                  ? 'Shared Link Unavailable'
                  : isTransient
                    ? 'Unable to Load Shared Link'
                    : 'Shared Link Not Found'
              }
            </h2>
            <p class="sm-m-0 sm-muted">${this.errorMessage}</p>
            ${
              !isTransient
                ? html`
                    <p class="sm-m-0 sm-muted-sm">
                      Ask the production manager or event organizer for a new advancing link, or
                      sign in if you have a crew account.
                    </p>
                    <div>
                      <a class="btn btn-sm" href="/">Sign in to StageManifest →</a>
                    </div>
                  `
                : html`<div>
                    <button
                      type="button"
                      class="btn btn-primary btn-sm"
                      @click=${() => void this.load()}
                    >
                      Retry
                    </button>
                  </div>`
            }
          </div>
        </div>
      `;
    }

    const p = this.payload;
    return html`
      <div class="page">
        <header class="header">
          <div>
            <div class="share-company">${p.meta.companyName || 'StageManifest'}</div>
            <h1 class="share-title">${p.meta.label}</h1>
          </div>
          <div class="share-header-actions">
            <span class="badge badge-info">Read-Only Shared Link</span>
            ${
              p.meta.expiresAt
                ? html`<span class="badge">
                    Expires ${new Date(p.meta.expiresAt).toLocaleDateString()}
                  </span>`
                : ''
            }
            <button
              type="button"
              class="btn btn-sm no-print share-print-btn"
              @click=${() => window.print()}
            >
              Print
            </button>
          </div>
        </header>

        ${
          p.inventory
            ? renderSharedInventorySection({
                inventory: p.inventory,
                scope: p.meta.scope,
                currency: p.meta.currency,
                searchQuery: this.searchQuery,
                modelSortKey: this.modelSortKey,
                modelSortDir: this.modelSortDir,
                unitSortKey: this.unitSortKey,
                unitSortDir: this.unitSortDir,
                onSearch: (q) => (this.searchQuery = q),
                onToggleModelSort: (k) => this.toggleModelSort(k),
                onToggleUnitSort: (k) => this.toggleUnitSort(k),
              })
            : p.eventAdvancing
              ? renderSharedEventAdvancing({
                  data: p.eventAdvancing,
                  scope: p.meta.scope,
                  selectedActId: this.selectedActId,
                  activeTab: this.activeTab,
                  embedColorMode: this.embedColorMode,
                  svgCache: this.svgCache,
                  onSelectAct: (id) => (this.selectedActId = id),
                  onSelectTab: (tab) => (this.activeTab = tab),
                  onEmbedColorMode: (mode) => (this.embedColorMode = mode),
                })
              : ''
        }
      </div>
    `;
  }
}

if (!customElements.get('sm-share-view')) {
  customElements.define('sm-share-view', SmShareView);
}

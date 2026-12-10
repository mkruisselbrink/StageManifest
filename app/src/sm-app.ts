// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Top-level StageManifest PWA shell (`<sm-app>`) managing auth gate, client-side
 * route views, light/dark theme toggle, offline venue banner, and toast messages.
 */

import { clearManualCache } from '@stagemanifest/pwa/client';
import type { AppStateSnapshot, AppStateStore, ThemeMode } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import { appShellStyles } from './sm-app.css.js';
import './views/sm-catalog-view.js';
import './views/sm-containers-view.js';
import './views/sm-enrichment-view.js';
import './views/sm-event-detail-view.js';
import './views/sm-events-view.js';
import './views/sm-issues-view.js';
import './views/sm-kits-view.js';
import './views/sm-login-view.js';
import './views/sm-rf-view.js';
import './views/sm-settings-view.js';
import './views/sm-valuation-view.js';

type RouteId =
  | 'catalog'
  | 'containers'
  | 'kits'
  | 'events'
  | 'rf'
  | 'issues'
  | 'valuation'
  | 'enrichment'
  | 'settings';

/** Root StageManifest SPA element (`<sm-app>`). */
export class SmApp extends LitElement {
  public static override styles = [baseControlStyles, appShellStyles];

  public static override properties = {
    store: { attribute: false },
    state: { state: true },
    route: { state: true },
    activeEventId: { state: true },
    loginError: { state: true },
    loginSubmitting: { state: true },
    toastMessage: { state: true },
    toastVariant: { state: true },
  };

  public store!: AppStateStore;
  private state: AppStateSnapshot | null = null;
  private route: RouteId = 'catalog';
  private activeEventId: string | null = null;
  private loginError = '';
  private loginSubmitting = false;
  private toastMessage = '';
  private toastVariant: 'info' | 'success' | 'error' = 'info';
  private unsub: (() => void) | null = null;

  public override connectedCallback(): void {
    super.connectedCallback();
    this.bindStore();
    const savedTheme = (localStorage.getItem('sm-theme') as ThemeMode | null) ?? 'system';
    this.applyTheme(savedTheme);
  }

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('store')) {
      this.bindStore();
    }
  }

  private bindStore(): void {
    if (!this.store || this.unsub) return;
    this.state = this.store.getSnapshot();
    this.unsub = this.store.subscribe((next) => {
      this.state = next;
    });
  }

  public override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.unsub?.();
    this.unsub = null;
  }

  private applyTheme(theme: ThemeMode): void {
    localStorage.setItem('sm-theme', theme);
    if (theme === 'system') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', theme);
    }
  }

  private async handleLogin(e: CustomEvent<{ email: string; password: string }>): Promise<void> {
    this.loginSubmitting = true;
    this.loginError = '';
    try {
      await this.store.login(e.detail.email, e.detail.password);
    } catch (err) {
      this.loginError = err instanceof Error ? err.message : 'Login failed.';
    } finally {
      this.loginSubmitting = false;
    }
  }

  private renderView() {
    const s = this.state!;
    if (this.route === 'events' && this.activeEventId) {
      return html`
        <sm-event-detail-view
          .store=${this.store}
          .state=${s}
          .eventId=${this.activeEventId}
          @sm-back-events=${() => {
            this.activeEventId = null;
          }}
        ></sm-event-detail-view>
      `;
    }
    switch (this.route) {
      case 'catalog':
        return html`<sm-catalog-view .store=${this.store} .state=${s}></sm-catalog-view>`;
      case 'containers':
        return html`<sm-containers-view .state=${s}></sm-containers-view>`;
      case 'kits':
        return html`<sm-kits-view .store=${this.store} .state=${s}></sm-kits-view>`;
      case 'events':
        return html`
          <sm-events-view
            .store=${this.store}
            .state=${s}
            @sm-open-event=${(e: CustomEvent<{ eventId: string }>) => {
              this.activeEventId = e.detail.eventId;
            }}
          ></sm-events-view>
        `;
      case 'rf':
        return html`<sm-rf-view .store=${this.store}></sm-rf-view>`;
      case 'issues':
        return html`<sm-issues-view .store=${this.store} .state=${s}></sm-issues-view>`;
      case 'valuation':
        return html`<sm-valuation-view .store=${this.store}></sm-valuation-view>`;
      case 'enrichment':
        return html`<sm-enrichment-view .store=${this.store}></sm-enrichment-view>`;
      case 'settings':
        return html`
          <sm-settings-view
            .store=${this.store}
            .state=${s}
            @sm-theme-change=${(e: CustomEvent<{ theme: ThemeMode }>) =>
              this.applyTheme(e.detail.theme)}
          ></sm-settings-view>
        `;
    }
  }

  protected override render() {
    const s = this.state;
    if (!s || s.authLoading) {
      return html`<div style="padding:2rem;text-align:center">Loading StageManifest…</div>`;
    }

    if (!s.authenticated && !s.offlineMode) {
      return html`
        <sm-login-view
          ?hasUsers=${s.hasUsers}
          .errorMessage=${this.loginError}
          ?submitting=${this.loginSubmitting}
          @sm-login=${(e: CustomEvent<{ email: string; password: string }>) =>
            void this.handleLogin(e)}
        ></sm-login-view>
      `;
    }

    const isAdmin = s.user?.role === 'admin' && !s.offlineMode;
    const navItems: Array<{ id: RouteId; label: string; adminOnly?: boolean }> = [
      { id: 'catalog', label: 'Catalog' },
      { id: 'containers', label: 'Containers & Labels' },
      { id: 'kits', label: 'Kits' },
      { id: 'events', label: 'Events' },
      { id: 'rf', label: 'RF Overview' },
      { id: 'issues', label: 'Issues' },
      { id: 'valuation', label: 'Valuation', adminOnly: true },
      { id: 'enrichment', label: 'Enrichment', adminOnly: true },
      { id: 'settings', label: 'Settings' },
    ];

    return html`
      <div
        class="shell"
        @sm-toast=${(
          e: CustomEvent<{ message: string; variant?: 'info' | 'success' | 'error' }>,
        ) => {
          this.toastMessage = e.detail.message;
          this.toastVariant = e.detail.variant ?? 'info';
        }}
      >
        <aside class="sidebar" aria-label="Primary navigation">
          <div class="brand">StageManifest</div>
          ${navItems
            .filter((n) => !n.adminOnly || isAdmin)
            .map(
              (n) => html`
                <button
                  type="button"
                  class="nav-btn"
                  aria-current=${this.route === n.id ? 'page' : 'false'}
                  @click=${() => {
                    this.route = n.id;
                    this.activeEventId = null;
                  }}
                >
                  ${n.label}
                </button>
              `,
            )}
          <div class="sidebar-footer">
            <button
              type="button"
              class="btn btn-sm"
              @click=${() =>
                void this.store.logout(async () => {
                  await clearManualCache();
                })}
            >
              Sign out
            </button>
          </div>
        </aside>

        <div class="content-col">
          <sm-offline-banner
            ?offline=${s.offlineMode}
            synced-at=${s.lastSyncedAt ?? ''}
          ></sm-offline-banner>
          <main>${this.renderView()}</main>
        </div>

        <sm-toast
          .message=${this.toastMessage}
          .variant=${this.toastVariant}
          @sm-dismiss=${() => {
            this.toastMessage = '';
          }}
        ></sm-toast>
      </div>
    `;
  }
}

if (!customElements.get('sm-app')) {
  customElements.define('sm-app', SmApp);
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Top-level StageManifest PWA shell (`<sm-app>`) with History API deep routing,
 * grouped navigation sidebar, persistent global search/barcode jump bar,
 * light/dark theme persistence, offline venue banner, and toast notifications.
 */

import type { ParsedScannedCode } from '@stagemanifest/core';
import { clearManualCache } from '@stagemanifest/pwa/client';
import type { AppStateSnapshot, AppStateStore, ThemeMode } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import { formatDateTime, formatUserRole } from './formatters.js';
import { NAV_ENTRIES, type NavEntry } from './nav-config.js';
import { navigateTo, parseAppRoute, type AppRoute } from './router.js';
import { appShellStyles } from './sm-app.css.js';
import './views/sm-assets-view.js';
import './views/sm-bulk-view.js';
import './views/sm-catalog-view.js';
import './views/sm-containers-view.js';
import './views/sm-dashboard-view.js';
import './views/sm-enrichment-view.js';
import './views/sm-event-detail-view.js';
import './views/sm-events-view.js';
import './views/sm-issues-view.js';
import './views/sm-kits-view.js';
import './views/sm-login-view.js';
import './views/sm-model-detail-view.js';
import './views/sm-rf-view.js';
import './views/sm-settings-view.js';
import './views/sm-share-view.js';
import './views/sm-taxonomy-view.js';
import './views/sm-unit-detail-view.js';
import './views/sm-valuation-view.js';

/** Root StageManifest SPA element (`<sm-app>`). */
export class SmApp extends LitElement {
  public static override styles = [baseControlStyles, appShellStyles];

  public static override properties = {
    store: { attribute: false },
    state: { state: true },
    route: { state: true },
    loginError: { state: true },
    loginSubmitting: { state: true },
    toastMessage: { state: true },
    toastVariant: { state: true },
    toastSeq: { state: true },
    mobileNavOpen: { state: true },
    mobileSearchOpen: { state: true },
  };

  public store!: AppStateStore;
  private state: AppStateSnapshot | null = null;
  private route: AppRoute = parseAppRoute(window.location.pathname, window.location.search);
  private loginError = '';
  private loginSubmitting = false;
  private toastMessage = '';
  private toastVariant: 'info' | 'success' | 'error' = 'info';
  private toastSeq = 0;
  private mobileNavOpen = false;
  private mobileSearchOpen = false;
  private drawerPointerDownOnBackdrop = false;
  private unsub: (() => void) | null = null;

  private readonly onRouteChange = () => {
    this.route = parseAppRoute(window.location.pathname, window.location.search);
    this.toastMessage = '';
    this.mobileSearchOpen = false;
    this.closeMobileNav();
  };

  public override connectedCallback(): void {
    super.connectedCallback();
    this.bindStore();
    window.addEventListener('popstate', this.onRouteChange);
    window.addEventListener('sm-navigate', this.onRouteChange);
    const savedTheme = (localStorage.getItem('sm-theme') as ThemeMode | null) ?? 'system';
    this.applyTheme(savedTheme);
    const savedUnit = localStorage.getItem('sm-unit-system');
    if (this.store && (savedUnit === 'metric' || savedUnit === 'imperial')) {
      this.store.setUnitSystem(savedUnit);
    }
  }

  public override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('popstate', this.onRouteChange);
    window.removeEventListener('sm-navigate', this.onRouteChange);
    this.unsub?.();
    this.unsub = null;
  }

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('store')) this.bindStore();
  }

  private bindStore(): void {
    if (!this.store || this.unsub) return;
    const savedTheme = (localStorage.getItem('sm-theme') as ThemeMode | null) ?? 'system';
    this.store.setTheme(savedTheme);
    const savedUnit = localStorage.getItem('sm-unit-system');
    if (savedUnit === 'metric' || savedUnit === 'imperial') {
      this.store.setUnitSystem(savedUnit);
    }
    this.state = this.store.getSnapshot();
    this.unsub = this.store.subscribe((next) => {
      this.state = next;
    });
  }

  private applyTheme(theme: ThemeMode): void {
    localStorage.setItem('sm-theme', theme);
    this.store?.setTheme(theme);
    if (theme === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', theme);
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

  private handleGlobalScan(e: CustomEvent<ParsedScannedCode>): void {
    const parsed = e.detail;
    const s = this.state;
    if (!s) return;
    if (parsed.kind === 'snipeit_hardware_id') {
      window.location.assign(`/hardware/${encodeURIComponent(parsed.snipeitId)}`);
      return;
    }
    if (parsed.kind === 'asset_tag') {
      const q = parsed.assetTag.toLowerCase();
      const unit =
        s.units.find((u) => u.assetTag.toLowerCase() === q) ??
        s.units.find(
          (u) =>
            (u.serial && u.serial.toLowerCase() === q) || (u.name && u.name.toLowerCase() === q),
        );
      if (unit) {
        navigateTo(`/u/${encodeURIComponent(unit.assetTag)}`);
        return;
      }
      navigateTo(`/catalog?q=${encodeURIComponent(parsed.assetTag)}`);
    }
  }

  private async handleLogout(): Promise<void> {
    this.toastMessage = '';
    try {
      await this.store.logout(async () => {
        await clearManualCache();
      });
      this.toastMessage = '';
      navigateTo('/');
    } catch (err) {
      this.toastMessage = err instanceof Error ? err.message : 'Sign out failed.';
      this.toastVariant = 'error';
    }
  }

  private openMobileNav(): void {
    this.toastMessage = '';
    this.mobileNavOpen = true;
    void this.updateComplete.then(() => {
      if (!this.mobileNavOpen) return;
      const dlg = this.renderRoot.querySelector<HTMLDialogElement>('#mobile-nav-drawer');
      if (dlg && !dlg.open) dlg.showModal();
    });
  }

  private closeMobileNav(): void {
    this.mobileNavOpen = false;
    const dlg = this.renderRoot.querySelector<HTMLDialogElement>('#mobile-nav-drawer');
    if (dlg?.open) dlg.close();
  }

  private renderNavGroups(s: AppStateSnapshot, isAdmin: boolean) {
    const groups: Array<NavEntry['group']> = ['Overview', 'Inventory', 'Operations', 'Manage'];
    return groups.map((grp) => {
      const items = NAV_ENTRIES.filter((n) => n.group === grp && (!n.adminOnly || isAdmin));
      if (items.length === 0) return html``;
      return html`
        <div class="nav-group">${grp}</div>
        ${items.map((n) => {
          const cnt = n.count ? n.count(s) : null;
          return html`
            <button
              type="button"
              class="nav-btn"
              aria-current=${this.isNavActive(n.id) ? 'page' : 'false'}
              @click=${() => {
                this.closeMobileNav();
                navigateTo(n.path);
              }}
            >
              <span>${n.label}</span>
              ${cnt !== null ? html`<span class="nav-count">${cnt}</span>` : ''}
            </button>
          `;
        })}
      `;
    });
  }

  private isNavActive(id: AppRoute['name']): boolean {
    if (this.route.name === id) return true;
    if (id === 'catalog' && this.route.name === 'model-detail') return true;
    if (id === 'assets' && this.route.name === 'unit-detail') return true;
    if (id === 'events' && this.route.name === 'event-detail') return true;
    return false;
  }

  private renderView() {
    const s = this.state!;
    const isAdmin = s.user?.role === 'admin' && !s.offlineMode;
    const r = this.route;
    if (!isAdmin && (r.name === 'taxonomy' || r.name === 'valuation' || r.name === 'enrichment')) {
      queueMicrotask(() => navigateTo('/'));
      return html`<sm-dashboard-view .store=${this.store} .state=${s}></sm-dashboard-view>`;
    }
    switch (r.name) {
      case 'dashboard':
        return html`<sm-dashboard-view .store=${this.store} .state=${s}></sm-dashboard-view>`;
      case 'catalog':
        return html`<sm-catalog-view
          .store=${this.store}
          .state=${s}
          .initialCategoryId=${r.categoryId ?? ''}
          .initialQuery=${r.q ?? ''}
          ?initialMissingCost=${Boolean(r.missingCost)}
        ></sm-catalog-view>`;
      case 'model-detail':
        return html`<sm-model-detail-view
          .store=${this.store}
          .state=${s}
          .modelId=${r.modelId}
          .initialTab=${r.tab ?? 'overview'}
          ?initialEdit=${Boolean(r.edit)}
        ></sm-model-detail-view>`;
      case 'assets':
        return html`<sm-assets-view
          .store=${this.store}
          .state=${s}
          .initialCategoryId=${r.categoryId ?? ''}
          .initialStatus=${r.status ?? ''}
          .initialLocationId=${r.locationId ?? ''}
        ></sm-assets-view>`;
      case 'unit-detail':
        return html`<sm-unit-detail-view
          .store=${this.store}
          .state=${s}
          .idOrTag=${r.idOrTag}
        ></sm-unit-detail-view>`;
      case 'bulk':
        return html`<sm-bulk-view .store=${this.store} .state=${s}></sm-bulk-view>`;
      case 'containers':
        return html`<sm-containers-view
          .store=${this.store}
          .state=${s}
          ?initialLabels=${Boolean(r.labels)}
          .initialLabelUnitIds=${r.unitIds ?? []}
        ></sm-containers-view>`;
      case 'kits':
        return html`<sm-kits-view .store=${this.store} .state=${s}></sm-kits-view>`;
      case 'events':
        return html`<sm-events-view
          .store=${this.store}
          .state=${s}
          @sm-open-event=${(e: CustomEvent<{ eventId: string }>) =>
            navigateTo(`/events/${encodeURIComponent(e.detail.eventId)}`)}
        ></sm-events-view>`;
      case 'event-detail':
        return html`<sm-event-detail-view
          .store=${this.store}
          .state=${s}
          .eventId=${r.eventId}
          .initialTab=${r.tab ?? ''}
          @sm-back-events=${() => navigateTo('/events')}
        ></sm-event-detail-view>`;
      case 'rf':
        return html`<sm-rf-view .store=${this.store} .state=${s}></sm-rf-view>`;
      case 'issues':
        return html`<sm-issues-view .store=${this.store} .state=${s}></sm-issues-view>`;
      case 'taxonomy':
        return html`<sm-taxonomy-view
          .store=${this.store}
          .state=${s}
          .initialTab=${r.tab ?? ''}
        ></sm-taxonomy-view>`;
      case 'valuation':
        return html`<sm-valuation-view .store=${this.store}></sm-valuation-view>`;
      case 'enrichment':
        return html`<sm-enrichment-view .store=${this.store}></sm-enrichment-view>`;
      case 'settings':
        return html`<sm-settings-view
          .store=${this.store}
          .state=${s}
          @sm-theme-change=${(e: CustomEvent<{ theme: ThemeMode }>) =>
            this.applyTheme(e.detail.theme)}
        ></sm-settings-view>`;
      case 'share':
        return html`<sm-share-view .token=${r.token}></sm-share-view>`;
    }
  }

  protected override render() {
    if (this.route.name === 'share') {
      return html`<sm-share-view .token=${this.route.token}></sm-share-view>`;
    }
    const s = this.state;
    if (!s || s.authLoading) {
      return html`<div style="padding:2rem;text-align:center">Loading StageManifest…</div>`;
    }
    if (!s.authenticated && !s.offlineMode) {
      return html`
        <sm-login-view
          .hasUsers=${s.hasUsers}
          .errorMessage=${this.loginError}
          ?submitting=${this.loginSubmitting}
          @sm-login=${(e: CustomEvent<{ email: string; password: string }>) =>
            void this.handleLogin(e)}
        ></sm-login-view>
      `;
    }

    const isAdmin = s.user?.role === 'admin' && !s.offlineMode;

    return html`
      <div
        style="display:contents"
        @sm-modal-open=${() => {
          this.toastMessage = '';
        }}
        @sm-toast=${(
          e: CustomEvent<{ message: string; variant?: 'info' | 'success' | 'error' }>,
        ) => {
          this.toastMessage = e.detail.message;
          this.toastVariant = e.detail.variant ?? 'info';
          this.toastSeq += 1;
        }}
      >
        <div class="shell">
          <aside class="sidebar">
            <button type="button" class="brand" @click=${() => navigateTo('/')}>
              StageManifest
            </button>
            <nav class="sidebar-nav" aria-label="Primary navigation">
              ${this.renderNavGroups(s, isAdmin)}
            </nav>
            <div class="sidebar-footer">
              <div style="display:flex;gap:0.4rem">
                <button
                  type="button"
                  class="btn btn-sm"
                  style="flex:1"
                  title="Switch Light / Dark theme"
                  @click=${() => {
                    const isDark =
                      s.theme === 'dark' ||
                      (s.theme === 'system' &&
                        window.matchMedia('(prefers-color-scheme: dark)').matches);
                    this.applyTheme(isDark ? 'light' : 'dark');
                  }}
                >
                  ${
                    s.theme === 'dark' ||
                    (s.theme === 'system' &&
                      window.matchMedia('(prefers-color-scheme: dark)').matches)
                      ? '☀ Light'
                      : '☾ Dark'
                  }
                </button>
                <button type="button" class="btn btn-sm" @click=${() => void this.handleLogout()}>
                  Sign out
                </button>
              </div>
            </div>
          </aside>

          <div class="content-col">
            <sm-offline-banner
              ?offline=${s.offlineMode}
              synced-at=${s.lastSyncedAt ? formatDateTime(s.lastSyncedAt, s.instanceTimezone) : ''}
            ></sm-offline-banner>
            <header class="topbar">
              <div class="mobile-bar-left">
                <button
                  type="button"
                  class="btn btn-sm"
                  aria-label="Open navigation menu"
                  aria-expanded=${this.mobileNavOpen ? 'true' : 'false'}
                  aria-controls="mobile-nav-drawer"
                  @click=${() => this.openMobileNav()}
                >
                  ☰ Menu
                </button>
                <button type="button" class="brand mobile-brand" @click=${() => navigateTo('/')}>
                  StageManifest
                </button>
              </div>
              <button
                type="button"
                class="btn btn-sm mobile-search-toggle"
                aria-label="Search or scan asset tag"
                aria-expanded=${this.mobileSearchOpen ? 'true' : 'false'}
                @click=${() => {
                  this.mobileSearchOpen = !this.mobileSearchOpen;
                  if (this.mobileSearchOpen) {
                    void this.updateComplete.then(() => {
                      const scan = this.renderRoot.querySelector('sm-tag-scanner-input');
                      scan?.shadowRoot?.querySelector<HTMLInputElement>('input')?.focus();
                    });
                  }
                }}
              >
                ${this.mobileSearchOpen ? '✕' : '🔍'}
              </button>
              <div class="topbar-search ${this.mobileSearchOpen ? 'mobile-open' : ''}">
                <sm-tag-scanner-input
                  placeholder="Jump to tag, nickname, or model…"
                  button-label="Go / Scan"
                  @sm-scan=${this.handleGlobalScan}
                ></sm-tag-scanner-input>
              </div>
              <div class="topbar-user">
                ${s.user?.name ?? ''}
                <span class="badge"> ${s.user ? formatUserRole(s.user.role) : 'Offline'} </span>
              </div>
            </header>
            <main>${this.renderView()}</main>
          </div>
        </div>

        <dialog
          id="mobile-nav-drawer"
          class="mobile-drawer"
          closedby="any"
          aria-label="Mobile navigation"
          @close=${() => {
            this.mobileNavOpen = false;
          }}
          @pointerdown=${(e: PointerEvent) => {
            this.drawerPointerDownOnBackdrop = e.target === e.currentTarget;
          }}
          @click=${(e: MouseEvent) => {
            const wasBackdrop = this.drawerPointerDownOnBackdrop;
            this.drawerPointerDownOnBackdrop = false;
            if (wasBackdrop && e.target === e.currentTarget) this.closeMobileNav();
          }}
        >
          <div class="drawer-header">
            <strong style="font-size:1.05rem">StageManifest</strong>
            <button
              type="button"
              class="btn btn-sm"
              aria-label="Close navigation menu"
              autofocus
              @click=${() => this.closeMobileNav()}
            >
              ✕
            </button>
          </div>
          <nav class="drawer-nav" aria-label="Mobile menu">
            ${this.renderNavGroups(s, isAdmin)}
            <div class="sidebar-footer">
              <div class="drawer-user">
                <span>${s.user?.name ?? 'Offline session'}</span>
                <span class="badge">${s.user ? formatUserRole(s.user.role) : 'Offline'}</span>
              </div>
              <div style="display:flex;gap:0.4rem">
                <button
                  type="button"
                  class="btn btn-sm"
                  style="flex:1"
                  @click=${() => {
                    const isDark =
                      s.theme === 'dark' ||
                      (s.theme === 'system' &&
                        window.matchMedia('(prefers-color-scheme: dark)').matches);
                    this.applyTheme(isDark ? 'light' : 'dark');
                  }}
                >
                  ${
                    s.theme === 'dark' ||
                    (s.theme === 'system' &&
                      window.matchMedia('(prefers-color-scheme: dark)').matches)
                      ? '☀ Light'
                      : '☾ Dark'
                  }
                </button>
                <button
                  type="button"
                  class="btn btn-sm"
                  @click=${() => {
                    this.closeMobileNav();
                    void this.handleLogout();
                  }}
                >
                  Sign out
                </button>
              </div>
            </div>
          </nav>
        </dialog>

        <sm-toast
          .message=${this.toastMessage}
          .variant=${this.toastVariant}
          .seq=${this.toastSeq}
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

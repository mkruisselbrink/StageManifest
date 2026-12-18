// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Top-level StageManifest PWA shell (`<sm-app>`) with History API deep routing,
 * grouped navigation sidebar, persistent global search/barcode jump bar,
 * light/dark theme persistence, offline venue banner, and toast notifications.
 */

import type { ParsedScannedCode } from '@stagemanifest/core';
import { clearManualCache, observeServiceWorkerUpdate } from '@stagemanifest/pwa/client';
import type { AppStateSnapshot, AppStateStore, ThemeMode } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { readStorageJson, writeStorageJson } from 'stagebus/state';
import 'stagebus/define/sbus-status-banner';
import { ShellWindowController } from 'stagebus/ui/controllers';
import { dispatchKeyboardShortcut } from 'stagebus/ui/keyboard';
import { LAZY_LOAD_FALLBACK_MESSAGE, LazyElementController } from 'stagebus/ui/lazy-load';
import { ToastController } from 'stagebus/ui/toast-controller';
import { formatDateTime, formatUserRole } from '../lib/formatters.js';
import type { ToastVariant } from '../lib/toast.js';
import { renderAppHelpModal } from './app-help-modal.js';
import { NAV_ENTRIES, resolveGlobalScanTarget, type NavEntry } from './nav-config.js';
import { navigateTo, type AppRoute } from '../routing/router.js';
import { RouteLoaderController } from '../routing/route-controller.js';
import { prefetchRoute, renderRouteView } from '../routing/routes.js';
import { appShellStyles } from './sm-app.css.js';
import '../features/auth/sm-login-view.js';
import '@stagemanifest/ui/define/sm-offline-banner';
import '@stagemanifest/ui/define/sm-toast';
import '@stagemanifest/ui/define/sm-tag-scanner-input';

/** Root StageManifest SPA element (`<sm-app>`). */
export class SmApp extends LitElement {
  public static override styles = [baseControlStyles, appShellStyles];

  public static override properties = {
    store: { attribute: false },
    state: { state: true },
    loginError: { state: true },
    loginSubmitting: { state: true },
    mobileNavOpen: { state: true },
    mobileSearchOpen: { state: true },
    helpModalOpen: { state: true },
    updateBannerDismissed: { state: true },
  };

  public store!: AppStateStore;
  private state: AppStateSnapshot | null = null;
  private readonly toast = new ToastController(this);
  private readonly lazyHelp = new LazyElementController<'help-modal'>(this, {
    loaders: {
      'help-modal': () => import('stagebus/define/sbus-help-modal'),
    },
    onError: () => {
      this.helpModalOpen = false;
      this.toast.show(LAZY_LOAD_FALLBACK_MESSAGE, 'error');
    },
  });
  private readonly router = new RouteLoaderController(this, {
    getState: () => this.state,
    onNavigateReset: () => {
      this.toast.clear();
      this.mobileSearchOpen = false;
      this.closeMobileNav();
    },
  });
  private loginError = '';
  private loginSubmitting = false;
  private mobileNavOpen = false;
  private mobileSearchOpen = false;
  private helpModalOpen = false;
  private drawerPointerDownOnBackdrop = false;
  private updateBannerDismissed = false;
  private unsub: (() => void) | null = null;

  private openHelpModal(open = true): void {
    this.helpModalOpen = open;
    if (!open) return;
    if (this.lazyHelp.hasError('help-modal')) {
      void this.lazyHelp.retry('help-modal');
    } else {
      void this.lazyHelp.ensure('help-modal');
    }
  }

  private readonly onKeydown = (e: KeyboardEvent) => {
    dispatchKeyboardShortcut(e, {
      bindings: {
        '?': () => {
          this.openHelpModal(!this.helpModalOpen);
        },
      },
    });
  };

  private readonly shellWindow = new ShellWindowController(this, {
    onKeyDown: this.onKeydown,
    observeSwUpdate: observeServiceWorkerUpdate,
    handlePreloadError: true,
    disableNumberInputWheel: false,
  });

  public override connectedCallback(): void {
    super.connectedCallback();
    this.bindStore();
    const savedTheme = readStorageJson<ThemeMode>('sm-theme') ?? 'system';
    this.applyTheme(savedTheme);
    const savedUnit = readStorageJson<string>('sm-unit-system');
    if (this.store && (savedUnit === 'metric' || savedUnit === 'imperial')) {
      this.store.setUnitSystem(savedUnit);
    }
  }

  public override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.unsub?.();
    this.unsub = null;
  }

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('store')) this.bindStore();
  }

  private bindStore(): void {
    if (!this.store || this.unsub) return;
    const savedTheme = readStorageJson<ThemeMode>('sm-theme') ?? 'system';
    this.store.setTheme(savedTheme);
    const savedUnit = readStorageJson<string>('sm-unit-system');
    if (savedUnit === 'metric' || savedUnit === 'imperial') {
      this.store.setUnitSystem(savedUnit);
    }
    this.state = this.store.getSnapshot();
    this.router.handleStateChange(this.state);
    this.unsub = this.store.subscribe((next) => {
      this.state = next;
      this.router.handleStateChange(next);
    });
  }

  private applyTheme(theme: ThemeMode): void {
    writeStorageJson('sm-theme', theme);
    this.store?.setTheme(theme);
    if (theme === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', theme);
  }

  private isDarkTheme(theme: ThemeMode): boolean {
    return (
      theme === 'dark' ||
      (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    );
  }

  private renderThemeToggleButton(theme: ThemeMode) {
    const isDark = this.isDarkTheme(theme);
    return html`<button
      type="button"
      class="btn btn-sm"
      style="flex:1"
      title="Switch Light / Dark theme"
      @click=${() => this.applyTheme(isDark ? 'light' : 'dark')}
    >
      ${isDark ? '☀ Light' : '☾ Dark'}
    </button>`;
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
    if (!this.state) return;
    const target = resolveGlobalScanTarget(e.detail, this.state.units);
    if (!target) return;
    if (target.external) window.location.assign(target.path);
    else navigateTo(target.path);
  }

  private async handleLogout(): Promise<void> {
    this.toast.clear();
    try {
      await this.store.logout(async () => {
        await clearManualCache();
      });
      this.toast.clear();
      navigateTo('/');
    } catch (err) {
      this.toast.show(err instanceof Error ? err.message : 'Sign out failed.', 'error');
    }
  }

  private openMobileNav(): void {
    this.toast.clear();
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
              @pointerenter=${() => prefetchRoute(n.id)}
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
    const name = this.router.route.name;
    if (name === id) return true;
    if (id === 'catalog' && name === 'model-detail') return true;
    if (id === 'assets' && (name === 'unit-detail' || name === 'labels')) {
      return true;
    }
    if (id === 'events' && name === 'event-detail') return true;
    return false;
  }

  private renderView() {
    if (this.router.loadError) {
      return html`
        <div class="route-error-card" role="alert" data-testid="route-load-fallback">
          <span>${this.router.loadError}</span>
          <div style="display:flex;gap:0.5rem">
            <button
              type="button"
              class="btn btn-sm"
              data-testid="lazy-retry-btn"
              @click=${() => void this.router.retry()}
            >
              Retry
            </button>
            <button
              type="button"
              class="btn btn-sm btn-primary"
              data-testid="lazy-reload-btn"
              @click=${() => this.shellWindow.applyServiceWorkerUpdate()}
            >
              Reload to update
            </button>
          </div>
        </div>
      `;
    }
    return renderRouteView(this.router.route, {
      store: this.store,
      state: this.state!,
      onThemeChange: (theme) => this.applyTheme(theme),
    });
  }

  protected override render() {
    if (this.router.route.name === 'share') {
      return html`<sm-share-view .token=${this.router.route.token}></sm-share-view>`;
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
          this.toast.clear();
        }}
        @sm-toast=${(e: CustomEvent<{ message: string; variant?: ToastVariant }>) => {
          this.toast.show(e.detail.message, e.detail.variant ?? 'info');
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
                ${this.renderThemeToggleButton(s.theme)}
                <button type="button" class="btn btn-sm" @click=${() => void this.handleLogout()}>
                  Sign out
                </button>
                <button
                  type="button"
                  class="btn btn-sm"
                  data-testid="btn-help"
                  title="Help, Shortcuts &amp; About (?)"
                  aria-label="Help, Shortcuts &amp; About"
                  @pointerenter=${() => this.lazyHelp.prefetchHover('help-modal')}
                  @click=${() => this.openHelpModal(true)}
                >
                  ?
                </button>
              </div>
            </div>
          </aside>

          <div class="content-col">
            ${this.router.loading ? html`<div class="route-progress-bar" aria-hidden="true"></div>` : ''}
            <sm-offline-banner
              ?offline=${s.offlineMode}
              synced-at=${s.lastSyncedAt ? formatDateTime(s.lastSyncedAt, s.instanceTimezone) : ''}
            ></sm-offline-banner>
            ${
              this.shellWindow.swUpdateReady && !this.updateBannerDismissed
                ? html`<sbus-status-banner
                    .open=${true}
                    tone="info"
                    message="A newer version of StageManifest is ready."
                  >
                    <button
                      slot="actions"
                      type="button"
                      class="btn btn-sm btn-primary"
                      data-testid="btn-sw-reload"
                      @click=${() => this.shellWindow.applyServiceWorkerUpdate()}
                    >
                      Reload to update
                    </button>
                    <button
                      slot="actions"
                      type="button"
                      class="btn btn-sm"
                      data-testid="btn-sw-dismiss"
                      aria-label="Dismiss update banner"
                      @click=${() => {
                        this.updateBannerDismissed = true;
                      }}
                    >
                      Dismiss
                    </button>
                  </sbus-status-banner>`
                : ''
            }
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
                ${this.renderThemeToggleButton(s.theme)}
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
                <button
                  type="button"
                  class="btn btn-sm"
                  title="Help, Shortcuts &amp; About (?)"
                  aria-label="Help, Shortcuts &amp; About"
                  @pointerenter=${() => this.lazyHelp.prefetchHover('help-modal')}
                  @click=${() => {
                    this.closeMobileNav();
                    this.openHelpModal(true);
                  }}
                >
                  ?
                </button>
              </div>
            </div>
          </nav>
        </dialog>

        ${renderAppHelpModal({
          open: this.helpModalOpen,
          updateReady: this.shellWindow.swUpdateReady,
          onApplyUpdate: () => this.shellWindow.applyServiceWorkerUpdate(),
          onClose: () => {
            this.helpModalOpen = false;
          },
        })}

        <sm-toast
          .message=${this.toast.message}
          .variant=${this.toast.variant}
          .seq=${this.toast.seq}
          .durationMs=${this.toast.durationMs}
          @sm-dismiss=${() => {
            this.toast.clear();
          }}
        ></sm-toast>
      </div>
    `;
  }
}

if (!customElements.get('sm-app')) {
  customElements.define('sm-app', SmApp);
}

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
import {
  PRELOAD_OFFLINE_MESSAGE,
  ShellWindowController,
  SW_UPDATE_READY_MESSAGE,
} from 'stagebus/ui/controllers';
import { dispatchKeyboardShortcut } from 'stagebus/ui/keyboard';
import { LazyElementController, resolveLazyFallbackMessage } from 'stagebus/ui/lazy-load';
import { ToastController } from 'stagebus/ui/toast-controller';
import { formatUserRole } from '../lib/format/status.js';
import { formatDateTime } from '../lib/format/datetime.js';
import type { ToastVariant } from '../lib/toast.js';
import { renderAppHelpModal } from './app-help-modal.js';
import { resolveGlobalScanTarget } from './nav-config.js';
import { navigateTo } from '../routing/router.js';
import { RouteLoaderController } from '../routing/route-controller.js';
import { renderRouteView } from '../routing/routes.js';
import { appShellStyles } from './sm-app.css.js';
import './sm-app-nav.js';
import '../features/auth/sm-login-view.js';
import '@stagemanifest/ui/define/sm-offline-banner';
import '@stagemanifest/ui/define/sm-toast';
import '@stagemanifest/ui/define/sm-tag-scanner-input';

/** Lazy chunk loaders owned by `<sm-app>` (exposed for unit tests). */
export const SHELL_LAZY_LOADERS = {
  'help-modal': () => import('stagebus/define/sbus-help-modal'),
};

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
    offlinePreloadBannerDismissed: { state: true },
  };

  public store!: AppStateStore;
  private state: AppStateSnapshot | null = null;
  private readonly toast = new ToastController(this);
  private readonly lazyHelp = new LazyElementController<'help-modal'>(this, {
    loaders: {
      'help-modal': () => SHELL_LAZY_LOADERS['help-modal'](),
    },
    tags: {
      'help-modal': 'sbus-help-modal',
    },
    onError: () => {
      this.toast.show(resolveLazyFallbackMessage(), 'error');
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
  private updateBannerDismissed = false;
  private offlinePreloadBannerDismissed = false;
  private unsub: (() => void) | null = null;

  private async openHelpModal(open = true): Promise<void> {
    this.helpModalOpen = open;
    if (!open) return;
    const wasLoading = this.lazyHelp.isLoading('help-modal');
    if (this.lazyHelp.hasError('help-modal')) {
      await this.lazyHelp.retry('help-modal');
    } else {
      await this.lazyHelp.ensure('help-modal');
    }
    if (this.helpModalOpen && !this.lazyHelp.isReady('help-modal')) {
      if (!this.lazyHelp.hasError('help-modal')) {
        this.helpModalOpen = false;
      } else if (wasLoading) {
        this.toast.show(resolveLazyFallbackMessage(), 'error');
      }
    }
  }

  private readonly onKeydown = (e: KeyboardEvent) => {
    dispatchKeyboardShortcut(e, {
      bindings: {
        '?': () => {
          void this.openHelpModal(!this.helpModalOpen);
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
    if (!this.shellWindow.preloadErrorOffline && this.offlinePreloadBannerDismissed) {
      this.offlinePreloadBannerDismissed = false;
    }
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
  }

  private closeMobileNav(): void {
    this.mobileNavOpen = false;
  }

  private renderView() {
    if (this.router.loadError) {
      return html`
        <div class="route-error-card" role="alert" data-testid="route-load-fallback">
          <span>${this.router.loadError}</span>
          <div class="route-error-actions">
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
      return html`<div class="shell-loading">Loading StageManifest…</div>`;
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

    return html`
      <div
        class="shell-event-scope"
        @sm-modal-open=${() => {
          this.toast.clear();
        }}
        @sm-toast=${(e: CustomEvent<{ message: string; variant?: ToastVariant }>) => {
          this.toast.show(e.detail.message, e.detail.variant ?? 'info');
        }}
      >
        <div class="shell">
          <sm-app-nav
            .state=${s}
            .activeRoute=${this.router.route.name}
            ?mobileOpen=${this.mobileNavOpen}
            @sm-navigate=${(e: CustomEvent<{ path: string }>) => navigateTo(e.detail.path)}
            @sm-theme-toggle=${(e: CustomEvent<{ theme: ThemeMode }>) =>
              this.applyTheme(e.detail.theme)}
            @sm-logout=${() => void this.handleLogout()}
            @sm-help-hover=${() => this.lazyHelp.prefetchHover('help-modal')}
            @sm-help-open=${() => void this.openHelpModal(true)}
            @sm-mobile-close=${() => this.closeMobileNav()}
          ></sm-app-nav>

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
                : this.shellWindow.preloadErrorOffline && !this.offlinePreloadBannerDismissed
                  ? html`<sbus-status-banner
                      .open=${true}
                      tone="warning"
                      message=${this.shellWindow.updateOrOfflineMessage ?? PRELOAD_OFFLINE_MESSAGE}
                      data-testid="preload-offline-banner"
                    >
                      <button
                        slot="actions"
                        type="button"
                        class="btn btn-sm"
                        data-testid="btn-preload-offline-dismiss"
                        aria-label="Dismiss offline preload banner"
                        @click=${() => {
                          this.offlinePreloadBannerDismissed = true;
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

        ${
          this.helpModalOpen && this.lazyHelp.hasError('help-modal')
            ? html`
                <dialog
                  open
                  class="help-fallback-dialog"
                  aria-label="Help unavailable"
                  data-testid="help-modal-fallback"
                  closedby="any"
                  @close=${() => {
                    this.helpModalOpen = false;
                  }}
                >
                  <div class="help-fallback-header">
                    <h2 class="help-fallback-title">Help &amp; Updates</h2>
                    <button
                      type="button"
                      class="btn btn-sm"
                      aria-label="Close help fallback"
                      @click=${() => {
                        this.helpModalOpen = false;
                      }}
                    >
                      ✕
                    </button>
                  </div>
                  ${this.lazyHelp.renderFallback('help-modal', {
                    message: this.shellWindow.swUpdateReady
                      ? SW_UPDATE_READY_MESSAGE
                      : resolveLazyFallbackMessage(),
                    onRetry: () => void this.openHelpModal(true),
                    onReload: () => this.shellWindow.applyServiceWorkerUpdate(),
                  })}
                  <div class="help-fallback-footer">
                    ${
                      this.shellWindow.swUpdateReady
                        ? html`
                            <button
                              type="button"
                              class="btn btn-sm btn-primary"
                              data-testid="btn-help-apply-update"
                              @click=${() => this.shellWindow.applyServiceWorkerUpdate()}
                            >
                              Apply update &amp; reload
                            </button>
                          `
                        : ''
                    }
                    <button
                      type="button"
                      class="btn btn-sm"
                      @click=${() => {
                        this.helpModalOpen = false;
                      }}
                    >
                      Close
                    </button>
                  </div>
                </dialog>
              `
            : renderAppHelpModal({
                open: this.helpModalOpen,
                updateReady: this.shellWindow.swUpdateReady,
                onApplyUpdate: () => this.shellWindow.applyServiceWorkerUpdate(),
                onClose: () => {
                  this.helpModalOpen = false;
                },
              })
        }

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

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Primary grouped navigation sidebar and collapsible mobile `<dialog>` drawer
 * (`<sm-app-nav>`) for the StageManifest PWA shell.
 */

import type { AppStateSnapshot, ThemeMode } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { formatUserRole } from '../lib/format/status.js';
import type { AppRoute } from '../routing/router.js';
import { prefetchRoute } from '../routing/routes.js';
import { NAV_ENTRIES, type NavEntry } from './nav-config.js';
import { appNavStyles } from './sm-app-nav.css.js';

/** Desktop navigation sidebar and mobile top-layer navigation drawer (`<sm-app-nav>`). */
export class SmAppNav extends LitElement {
  public static override styles = [baseControlStyles, appNavStyles];

  public static override properties = {
    state: { attribute: false },
    activeRoute: { attribute: false },
    mobileOpen: { type: Boolean },
  };

  public state: AppStateSnapshot | null = null;
  public activeRoute: AppRoute['name'] = 'dashboard';
  public mobileOpen = false;
  private drawerPointerDownOnBackdrop = false;

  protected override updated(changed: Map<string, unknown>): void {
    if (!changed.has('mobileOpen')) return;
    const dlg = this.renderRoot.querySelector<HTMLDialogElement>('#mobile-nav-drawer');
    if (!dlg) return;
    if (this.mobileOpen && !dlg.open) dlg.showModal();
    else if (!this.mobileOpen && dlg.open) dlg.close();
  }

  private emit(name: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  private isDarkTheme(theme: ThemeMode): boolean {
    return (
      theme === 'dark' ||
      (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    );
  }

  private isNavActive(id: AppRoute['name']): boolean {
    const name = this.activeRoute;
    if (name === id) return true;
    if (id === 'catalog' && name === 'model-detail') return true;
    if (id === 'assets' && (name === 'unit-detail' || name === 'labels')) return true;
    if (id === 'events' && name === 'event-detail') return true;
    return false;
  }

  private closeMobileNav(): void {
    const dlg = this.renderRoot.querySelector<HTMLDialogElement>('#mobile-nav-drawer');
    if (dlg?.open) dlg.close();
    this.emit('sm-mobile-close');
  }

  private renderThemeToggleButton(theme: ThemeMode) {
    const isDark = this.isDarkTheme(theme);
    return html`<button
      type="button"
      class="btn btn-sm"
      style="flex:1"
      title="Switch Light / Dark theme"
      @click=${() => this.emit('sm-theme-toggle', { theme: isDark ? 'light' : 'dark' })}
    >
      ${isDark ? '☀ Light' : '☾ Dark'}
    </button>`;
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
                this.emit('sm-navigate', { path: n.path });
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

  protected override render() {
    const s = this.state;
    if (!s) return html``;
    const isAdmin = s.user?.role === 'admin' && !s.offlineMode;

    return html`
      <aside class="sidebar">
        <button type="button" class="brand" @click=${() => this.emit('sm-navigate', { path: '/' })}>
          StageManifest
        </button>
        <nav class="sidebar-nav" aria-label="Primary navigation">
          ${this.renderNavGroups(s, isAdmin)}
        </nav>
        <div class="sidebar-footer">
          <div style="display:flex;gap:0.4rem">
            ${this.renderThemeToggleButton(s.theme)}
            <button type="button" class="btn btn-sm" @click=${() => this.emit('sm-logout')}>
              Sign out
            </button>
            <button
              type="button"
              class="btn btn-sm"
              data-testid="btn-help"
              title="Help, Shortcuts &amp; About (?)"
              aria-label="Help, Shortcuts &amp; About"
              @pointerenter=${() => this.emit('sm-help-hover')}
              @click=${() => this.emit('sm-help-open')}
            >
              ?
            </button>
          </div>
        </div>
      </aside>

      <dialog
        id="mobile-nav-drawer"
        class="mobile-drawer"
        closedby="any"
        aria-label="Mobile navigation"
        @close=${() => this.emit('sm-mobile-close')}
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
                  this.emit('sm-logout');
                }}
              >
                Sign out
              </button>
              <button
                type="button"
                class="btn btn-sm"
                title="Help, Shortcuts &amp; About (?)"
                aria-label="Help, Shortcuts &amp; About"
                @pointerenter=${() => this.emit('sm-help-hover')}
                @click=${() => {
                  this.closeMobileNav();
                  this.emit('sm-help-open');
                }}
              >
                ?
              </button>
            </div>
          </div>
        </nav>
      </dialog>
    `;
  }
}

if (!customElements.get('sm-app-nav')) {
  customElements.define('sm-app-nav', SmAppNav);
}

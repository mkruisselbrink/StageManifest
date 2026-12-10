// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Settings & Admin view (`<sm-settings-view>`): theme & unit preferences,
 * password update, and admin API token management.
 */

import type { ApiTokenSummary, TokenScope, UnitSystem } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore, ThemeMode } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';

/** Application preferences and admin API token management (`<sm-settings-view>`). */
export class SmSettingsView extends LitElement {
  public static override styles = [baseControlStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    tokens: { state: true },
    newTokenName: { state: true },
    mintedToken: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  private tokens: readonly ApiTokenSummary[] = [];
  private newTokenName = '';
  private mintedToken = '';

  public override connectedCallback(): void {
    super.connectedCallback();
    if (this.state?.user?.role === 'admin' && !this.state.offlineMode) {
      void this.loadTokens();
    }
  }

  private async loadTokens(): Promise<void> {
    try {
      const res = await this.store.client.listTokens();
      this.tokens = res.tokens;
    } catch {
      this.tokens = [];
    }
  }

  private async handleCreateToken(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.newTokenName.trim()) return;
    const scopes: TokenScope[] = ['catalog:read', 'catalog:enrich', 'events:read'];
    const res = await this.store.client.createToken({
      name: this.newTokenName.trim(),
      scopes,
    });
    this.mintedToken = res.token;
    this.newTokenName = '';
    await this.loadTokens();
  }

  protected override render() {
    const s = this.state;
    const isAdmin = s.user?.role === 'admin' && !s.offlineMode;

    return html`
      <h1 style="margin:0 0 1rem;font-size:1.35rem">Settings &amp; Preferences</h1>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:1rem">
        <section class="card" style="display:flex;flex-direction:column;gap:0.85rem">
          <h2 style="margin:0;font-size:1.05rem">Display Preferences</h2>
          <div class="field">
            <label for="pref-theme">Theme</label>
            <select
              id="pref-theme"
              class="select"
              .value=${s.theme}
              @change=${(e: Event) => {
                const next = (e.target as HTMLSelectElement).value as ThemeMode;
                this.store.setTheme(next);
                this.dispatchEvent(
                  new CustomEvent('sm-theme-change', {
                    detail: { theme: next },
                    bubbles: true,
                    composed: true,
                  }),
                );
              }}
            >
              <option value="system">System default</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </div>
          <div class="field">
            <label for="pref-units">Weight Units</label>
            <select
              id="pref-units"
              class="select"
              .value=${s.unitSystem}
              @change=${(e: Event) => {
                this.store.setUnitSystem((e.target as HTMLSelectElement).value as UnitSystem);
              }}
            >
              <option value="imperial">Imperial (lb)</option>
              <option value="metric">Metric (kg)</option>
            </select>
          </div>
          <div style="font-size:0.85rem;color:var(--sm-text-muted)">
            Signed in as <strong>${s.user?.name}</strong> (${s.user?.email}) · Role:
            <span class="badge">${s.user?.role}</span>
          </div>
        </section>

        ${
          isAdmin
            ? html`
                <section class="card" style="display:flex;flex-direction:column;gap:0.85rem">
                  <h2 style="margin:0;font-size:1.05rem">MCP / CLI API Tokens</h2>
                  <form style="display:flex;gap:0.5rem" @submit=${this.handleCreateToken}>
                    <input
                      class="input"
                      placeholder="Token name (e.g. Claude MCP)"
                      .value=${this.newTokenName}
                      @input=${(e: Event) => {
                        this.newTokenName = (e.target as HTMLInputElement).value;
                      }}
                    />
                    <button type="submit" class="btn btn-primary">Mint</button>
                  </form>
                  ${
                    this.mintedToken
                      ? html`
                          <div
                            style="padding:0.65rem;border-radius:var(--sm-radius-sm);background:var(--sm-success-bg);border:1px solid var(--sm-success)"
                          >
                            <div style="font-size:0.8rem;font-weight:600">
                              Copy now (shown once):
                            </div>
                            <code class="mono" style="word-break:break-all"
                              >${this.mintedToken}</code
                            >
                          </div>
                        `
                      : ''
                  }
                  <div>
                    ${this.tokens.map(
                      (t) => html`
                        <div
                          style="display:flex;justify-content:space-between;align-items:center;padding:0.4rem 0;border-bottom:1px solid var(--sm-border)"
                        >
                          <div>
                            <strong>${t.name}</strong>
                            <span class="mono" style="font-size:0.8rem;color:var(--sm-text-muted)">
                              ${t.tokenPrefix}…
                            </span>
                          </div>
                          ${
                            t.revokedAt
                              ? html`<span class="badge badge-danger">Revoked</span>`
                              : html`<button
                                  type="button"
                                  class="btn btn-danger btn-sm"
                                  @click=${async () => {
                                    await this.store.client.revokeToken(t.id);
                                    await this.loadTokens();
                                  }}
                                >
                                  Revoke
                                </button>`
                          }
                        </div>
                      `,
                    )}
                  </div>
                </section>
              `
            : ''
        }
      </div>
    `;
  }
}

if (!customElements.get('sm-settings-view')) {
  customElements.define('sm-settings-view', SmSettingsView);
}

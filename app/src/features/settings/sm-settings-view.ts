// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Settings & Admin view (`<sm-settings-view>`): theme & measurement unit preferences,
 * password change form (all roles), and scoped/expiring admin API token management.
 */

import {
  DEFAULT_AUTO_TAG_FORMAT,
  type ApiTokenSummary,
  type AutoTagFormat,
  type TokenScope,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import { writeStorageJson } from 'stagebus/state';
import {
  formatDateTime,
  formatShortDate,
  parseDatetimeInputInTimezone,
  todayDateInTimeZone,
} from '../../lib/formatters.js';
import { navigateTo } from '../../routing/router.js';
import {
  ALL_TOKEN_SCOPES,
  renderApiTokenList,
  renderAutoTagFormatCard,
  renderChangePasswordCard,
  renderDisplayPreferencesCard,
  renderOfflineSyncCard,
  renderOrganizationBrandingCard,
} from './settings-branding.js';
import './sm-settings-share-links.js';
import { settingsStyles } from './sm-settings-view.css.js';

/** Application preferences, password update, and admin API token management (`<sm-settings-view>`). */
export class SmSettingsView extends LitElement {
  public static override styles = [baseControlStyles, settingsStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    tokens: { state: true },
    newTokenName: { state: true },
    selectedScopes: { state: true },
    newTokenExpiresDate: { state: true },
    mintedToken: { state: true },
    minting: { state: true },
    confirmRevokeId: { state: true },
    currentPassword: { state: true },
    newPassword: { state: true },
    confirmPassword: { state: true },
    changingPassword: { state: true },
    companyNameDraft: { state: true },
    savingCompanyName: { state: true },
    autoTagDraft: { state: true },
    savingAutoTag: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;

  private tokens: readonly ApiTokenSummary[] = [];
  private newTokenName = '';
  private selectedScopes: Set<TokenScope> = new Set([
    'catalog:read',
    'catalog:enrich',
    'events:read',
  ]);
  private newTokenExpiresDate = '';
  private mintedToken = '';
  private minting = false;
  private confirmRevokeId: string | null = null;
  private currentPassword = '';
  private newPassword = '';
  private confirmPassword = '';
  private changingPassword = false;
  private companyNameDraft = '';
  private savingCompanyName = false;
  private companyDirty = false;
  private autoTagDraft: AutoTagFormat = DEFAULT_AUTO_TAG_FORMAT;
  private savingAutoTag = false;
  private autoTagDirty = false;
  private wasOffline = false;

  public override connectedCallback(): void {
    super.connectedCallback();
    this.wasOffline = Boolean(this.state?.offlineMode);
    if (!this.companyDirty) {
      this.companyNameDraft = this.state?.companyName ?? '';
    }
    if (!this.autoTagDirty && this.state?.autoTagFormat) {
      this.autoTagDraft = this.state.autoTagFormat;
    }
    if (this.state?.user?.role === 'admin' && !this.wasOffline) {
      void this.loadTokens();
    }
  }

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('state')) {
      if (!this.companyDirty) {
        this.companyNameDraft = this.state?.companyName ?? '';
      }
      if (!this.autoTagDirty && this.state?.autoTagFormat) {
        this.autoTagDraft = this.state.autoTagFormat;
      }
    }
  }

  protected override updated(): void {
    const nowOffline = Boolean(this.state?.offlineMode);
    const reconnected = this.wasOffline && !nowOffline;
    this.wasOffline = nowOffline;
    if (reconnected && this.state?.user?.role === 'admin') {
      void this.loadTokens();
    }
  }

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private async loadTokens(): Promise<void> {
    try {
      const res = await this.store.client.listTokens();
      this.tokens = res.tokens;
    } catch {
      this.tokens = [];
    }
  }

  private toggleScope(scope: TokenScope): void {
    const next = new Set(this.selectedScopes);
    if (scope === 'admin') {
      if (next.has('admin')) next.delete('admin');
      else next.add('admin');
    } else if (!next.has('admin')) {
      if (next.has(scope)) next.delete(scope);
      else next.add(scope);
    }
    this.selectedScopes = next;
  }

  private async handleCreateToken(e: Event): Promise<void> {
    e.preventDefault();
    const trimmedName = this.newTokenName.trim();
    if (!trimmedName) {
      this.emitToast('Enter a token name.', 'error');
      return;
    }
    const scopes: TokenScope[] = this.selectedScopes.has('admin')
      ? ['admin']
      : [...this.selectedScopes];
    if (scopes.length === 0) {
      this.emitToast('Select at least one token scope.', 'error');
      return;
    }
    this.minting = true;
    try {
      const expiresAt = this.newTokenExpiresDate
        ? parseDatetimeInputInTimezone(
            `${this.newTokenExpiresDate}T23:59:59`,
            this.state.instanceTimezone,
          )
        : null;
      const res = await this.store.client.createToken({
        name: this.newTokenName.trim(),
        scopes,
        expiresAt,
      });
      this.mintedToken = res.token;
      this.newTokenName = '';
      this.newTokenExpiresDate = '';
      await this.loadTokens();
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to mint token', 'error');
    } finally {
      this.minting = false;
    }
  }

  private async handleCopyMinted(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.mintedToken);
      this.emitToast('Token copied to clipboard', 'success');
    } catch {
      this.emitToast('Clipboard unavailable — copy the token manually.', 'info');
    }
  }

  private async handleRevokeToken(tokenId: string): Promise<void> {
    try {
      await this.store.client.revokeToken(tokenId);
      await this.loadTokens();
      this.emitToast('API token revoked', 'info');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to revoke token', 'error');
    }
  }

  private async handleChangePassword(e: Event): Promise<void> {
    e.preventDefault();
    if (this.newPassword.length < 8) {
      this.emitToast('New password must be at least 8 characters.', 'error');
      return;
    }
    if (this.newPassword !== this.confirmPassword) {
      this.emitToast('New password and confirmation do not match.', 'error');
      return;
    }
    this.changingPassword = true;
    try {
      await this.store.client.changePassword(this.currentPassword, this.newPassword);
      this.currentPassword = '';
      this.newPassword = '';
      this.confirmPassword = '';
      this.emitToast('Password updated successfully', 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to update password', 'error');
    } finally {
      this.changingPassword = false;
    }
  }

  private async handleSaveCompanyName(e: Event): Promise<void> {
    e.preventDefault();
    this.savingCompanyName = true;
    try {
      const saved = await this.store.updateCompanyName(this.companyNameDraft.trim() || null);
      this.companyNameDraft = saved ?? '';
      this.companyDirty = false;
      this.emitToast(
        saved ? `Saved company name "${saved}"` : 'Reset print branding to StageManifest',
        'success',
      );
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to save settings', 'error');
    } finally {
      this.savingCompanyName = false;
    }
  }

  private async handleSaveAutoTagFormat(e: Event): Promise<void> {
    e.preventDefault();
    this.savingAutoTag = true;
    try {
      const saved = await this.store.updateAutoTagFormat(this.autoTagDraft);
      this.autoTagDraft = saved;
      this.autoTagDirty = false;
      this.emitToast('Saved asset tag auto-allocation format', 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to save tag format', 'error');
    } finally {
      this.savingAutoTag = false;
    }
  }

  protected override render() {
    const s = this.state;
    const isAdmin = s.user?.role === 'admin' && !s.offlineMode;
    const todayMin = todayDateInTimeZone(s.instanceTimezone);
    const fmtDate = (iso: string | null) =>
      iso ? formatShortDate(iso, s.instanceTimezone) : 'Never';
    const changePasswordCard = !s.offlineMode
      ? renderChangePasswordCard({
          currentPassword: this.currentPassword,
          newPassword: this.newPassword,
          confirmPassword: this.confirmPassword,
          changingPassword: this.changingPassword,
          onCurrentChange: (v) => (this.currentPassword = v),
          onNewChange: (v) => (this.newPassword = v),
          onConfirmChange: (v) => (this.confirmPassword = v),
          onSubmit: (e) => void this.handleChangePassword(e),
        })
      : '';

    return html`
      <h1 style="margin:0 0 1rem;font-size:1.35rem">Settings &amp; Preferences</h1>

      <div class="settings-grid ${isAdmin ? '' : 'single-col'}">
        <div style="display:flex;flex-direction:column;gap:1rem">
          ${renderDisplayPreferencesCard({
            theme: s.theme,
            unitSystem: s.unitSystem,
            userName: s.user?.name,
            userEmail: s.user?.email,
            userRole: s.user?.role,
            onThemeChange: (next) => {
              this.store.setTheme(next);
              this.dispatchEvent(
                new CustomEvent('sm-theme-change', {
                  detail: { theme: next },
                  bubbles: true,
                  composed: true,
                }),
              );
            },
            onUnitSystemChange: (next) => {
              writeStorageJson('sm-unit-system', next);
              this.store.setUnitSystem(next);
            },
          })}
          ${renderOfflineSyncCard({
            offlineMode: s.offlineMode,
            lastSyncedLabel: s.lastSyncedAt
              ? formatDateTime(s.lastSyncedAt, s.instanceTimezone)
              : '',
            pinnedCount: s.pinnedEventIds.length,
            onManageEvents: () => navigateTo('/events'),
          })}
          ${
            isAdmin
              ? html`
                  ${renderOrganizationBrandingCard({
                    companyNameDraft: this.companyNameDraft,
                    saving: this.savingCompanyName,
                    onInput: (val) => {
                      this.companyNameDraft = val;
                      this.companyDirty = true;
                    },
                    onSubmit: (e) => void this.handleSaveCompanyName(e),
                    onOpenLabels: () => navigateTo('/labels'),
                  })}
                  ${renderAutoTagFormatCard({
                    draft: this.autoTagDraft,
                    existingTags: s.units.map((u) => u.assetTag),
                    saving: this.savingAutoTag,
                    onChange: (patch) => {
                      this.autoTagDraft = { ...this.autoTagDraft, ...patch };
                      this.autoTagDirty = true;
                    },
                    onSubmit: (e) => void this.handleSaveAutoTagFormat(e),
                  })}
                `
              : ''
          }
          ${isAdmin ? '' : changePasswordCard}
        </div>

        ${
          isAdmin
            ? html`
                <div style="display:flex;flex-direction:column;gap:1rem">
                  <section class="card" style="display:flex;flex-direction:column;gap:0.85rem">
                    <h2 style="margin:0;font-size:1.05rem">MCP / CLI API Tokens</h2>
                    <form
                      style="display:flex;flex-direction:column;gap:0.65rem"
                      @submit=${this.handleCreateToken}
                    >
                      <div class="tok-form-row">
                        <div class="field">
                          <label for="tok-name">Token Name</label>
                          <input
                            id="tok-name"
                            class="input"
                            required
                            placeholder="e.g. Claude MCP or Backup Script"
                            .value=${this.newTokenName}
                            @input=${(e: Event) =>
                              (this.newTokenName = (e.target as HTMLInputElement).value)}
                          />
                        </div>
                        <div class="field">
                          <label for="tok-exp">Expires (optional)</label>
                          <input
                            id="tok-exp"
                            type="date"
                            class="input"
                            min=${todayMin}
                            .value=${this.newTokenExpiresDate}
                            @input=${(e: Event) =>
                              (this.newTokenExpiresDate = (e.target as HTMLInputElement).value)}
                          />
                        </div>
                      </div>

                      <div class="field">
                        <span id="tok-scopes-lbl" class="field-label">Token Scopes</span>
                        <div class="scope-grid" role="group" aria-labelledby="tok-scopes-lbl">
                          ${ALL_TOKEN_SCOPES.filter((s) => s.scope !== 'admin').map(
                            ({ scope, label }) => {
                              const isAdminChecked = this.selectedScopes.has('admin');
                              return html`
                                <label style=${isAdminChecked ? 'opacity:0.6' : ''}>
                                  <input
                                    type="checkbox"
                                    .checked=${isAdminChecked || this.selectedScopes.has(scope)}
                                    ?disabled=${isAdminChecked}
                                    @change=${() => this.toggleScope(scope)}
                                  />
                                  ${label}
                                </label>
                              `;
                            },
                          )}
                        </div>
                        <label
                          style="display:inline-flex;align-items:center;gap:0.35rem;font-size:0.84rem;font-weight:600;margin-top:0.45rem;padding-top:0.4rem;border-top:1px solid var(--sm-border);cursor:pointer"
                        >
                          <input
                            type="checkbox"
                            .checked=${this.selectedScopes.has('admin')}
                            @change=${() => this.toggleScope('admin')}
                          />
                          Full Admin
                        </label>
                        ${
                          this.selectedScopes.has('admin')
                            ? html`<div class="admin-warn" role="note">
                                <strong>Full Admin</strong> grants unrestricted access to all
                                catalog, event, user, and token endpoints. Prefer scoped permissions
                                for MCP or automation clients.
                              </div>`
                            : ''
                        }
                      </div>

                      <div>
                        <button
                          type="submit"
                          class="btn btn-primary btn-sm"
                          ?disabled=${this.minting}
                        >
                          ${this.minting ? 'Minting…' : 'Mint Token'}
                        </button>
                      </div>
                    </form>

                    ${
                      this.mintedToken
                        ? html`
                            <div
                              style="padding:0.7rem;border-radius:var(--sm-radius-sm);background:var(--sm-success-bg);border:1px solid var(--sm-success)"
                            >
                              <div
                                style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.3rem"
                              >
                                <span style="font-size:0.8rem;font-weight:600">
                                  Copy now (shown once):
                                </span>
                                <div style="display:flex;gap:0.35rem">
                                  <button
                                    type="button"
                                    class="btn btn-sm"
                                    @click=${() => void this.handleCopyMinted()}
                                  >
                                    Copy
                                  </button>
                                  <button
                                    type="button"
                                    class="btn btn-sm"
                                    @click=${() => (this.mintedToken = '')}
                                  >
                                    Dismiss
                                  </button>
                                </div>
                              </div>
                              <code class="mono" style="word-break:break-all;font-size:0.82rem"
                                >${this.mintedToken}</code
                              >
                            </div>
                          `
                        : ''
                    }
                    ${renderApiTokenList({
                      tokens: this.tokens,
                      formatDate: fmtDate,
                      onRequestRevoke: (id) => (this.confirmRevokeId = id),
                    })}
                  </section>
                  ${changePasswordCard}
                </div>
              `
            : ''
        }
      </div>

      ${
        isAdmin
          ? html`<div style="margin-top:1rem">
              <sm-settings-share-links .store=${this.store}></sm-settings-share-links>
            </div>`
          : ''
      }

      <sm-confirm-dialog
        heading="Revoke API Token?"
        message="Any CLI or MCP client using this token will immediately lose access."
        confirm-label="Revoke Token"
        danger
        ?open=${this.confirmRevokeId !== null}
        @sm-cancel=${() => (this.confirmRevokeId = null)}
        @sm-confirm=${() => {
          const id = this.confirmRevokeId;
          this.confirmRevokeId = null;
          if (id) void this.handleRevokeToken(id);
        }}
      ></sm-confirm-dialog>
    `;
  }
}

if (!customElements.get('sm-settings-view')) {
  customElements.define('sm-settings-view', SmSettingsView);
}

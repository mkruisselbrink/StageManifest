// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit render helper for the admin-only Organization & Print Branding card
 * inside `<sm-settings-view>`.
 */

import {
  allocateNextAssetTag,
  type ApiTokenSummary,
  type AutoTagFormat,
  type TokenScope,
  type UnitSystem,
} from '@stagemanifest/core';
import type { ThemeMode } from '@stagemanifest/state';
import { html, type TemplateResult } from 'lit';
import { formatUserRole } from '../../lib/format/status.js';

/** Renders the Display Preferences card (Theme + Measurement Units + Signed-in summary). */
export function renderDisplayPreferencesCard(p: {
  readonly theme: ThemeMode;
  readonly unitSystem: UnitSystem;
  readonly userName: string | undefined;
  readonly userEmail: string | undefined;
  readonly userRole: string | undefined;
  readonly onThemeChange: (next: ThemeMode) => void;
  readonly onUnitSystemChange: (next: UnitSystem) => void;
}): TemplateResult {
  return html`
    <section class="card settings-card-stack">
      <h2 class="sm-card-title">Display Preferences</h2>
      <div class="field">
        <label for="pref-theme">Theme</label>
        <select
          id="pref-theme"
          class="select"
          .value=${p.theme}
          @change=${(e: Event) => p.onThemeChange((e.target as HTMLSelectElement).value as ThemeMode)}
        >
          <option value="system">System default</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </div>
      <div class="field">
        <label for="pref-units">Measurement Units</label>
        <select
          id="pref-units"
          class="select"
          .value=${p.unitSystem}
          @change=${(e: Event) =>
            p.onUnitSystemChange((e.target as HTMLSelectElement).value as UnitSystem)}
        >
          <option value="imperial">Imperial (lb, ft)</option>
          <option value="metric">Metric (kg, m)</option>
        </select>
      </div>
      <div class="sm-muted-sm">
        ${
          p.userName
            ? html`Signed in as
                <strong>${p.userName}</strong>${p.userEmail ? ` (${p.userEmail})` : ''} · `
            : ''
        }Role:
        <span class="badge"> ${p.userRole ? formatUserRole(p.userRole) : 'Offline'} </span>
      </div>
    </section>
  `;
}

/** Supported API token scopes ordered in paired domain rows for the admin token minting form. */
export const ALL_TOKEN_SCOPES: readonly { readonly scope: TokenScope; readonly label: string }[] = [
  { scope: 'catalog:read', label: 'Catalog Read' },
  { scope: 'catalog:write', label: 'Catalog Write' },
  { scope: 'events:read', label: 'Events Read' },
  { scope: 'events:write', label: 'Events Write' },
  { scope: 'catalog:enrich', label: 'Enrichment Propose' },
  { scope: 'attachments:write', label: 'Attachments Write' },
  { scope: 'admin', label: 'Full Admin' },
];

/** Display labels for API token scopes (including legacy wildcard `'*'`). */
export const SCOPE_LABELS: ReadonlyMap<string, string> = new Map([
  ...ALL_TOKEN_SCOPES.map(({ scope, label }): readonly [string, string] => [scope, label]),
  ['*', 'Full Admin'],
]);

/** Renders the admin Company / Organization Name form and print utilities. */
export function renderOrganizationBrandingCard(props: {
  readonly companyNameDraft: string;
  readonly saving: boolean;
  readonly onInput: (value: string) => void;
  readonly onSubmit: (e: Event) => void;
  readonly onOpenLabels: () => void;
}): TemplateResult {
  return html`
    <section class="card">
      <h2 class="settings-title-spaced">Organization &amp; Print Branding</h2>
      <p class="settings-sub">
        Shown in the footer of printed Pack Sheets, Event Patch Sheets, and Advancing Packets. Leave
        blank to display <strong>StageManifest</strong>.
      </p>
      <form class="branding-form" @submit=${props.onSubmit}>
        <div class="field sm-flex-1-min">
          <label for="org-company-name">Company / Organization Name</label>
          <input
            id="org-company-name"
            class="input"
            type="text"
            maxlength="120"
            placeholder="e.g. Pacific Sound & Stage"
            .value=${props.companyNameDraft}
            @input=${(e: Event) => props.onInput((e.target as HTMLInputElement).value)}
          />
        </div>
        <button type="submit" class="btn btn-primary" ?disabled=${props.saving}>
          ${props.saving ? 'Saving…' : 'Save'}
        </button>
      </form>
      <div class="branding-footer">
        <span class="sm-muted-sm">
          Generate Standard Grid, Avery 5160, or Thermal Roll asset barcode sheets.
        </span>
        <button type="button" class="btn btn-sm" @click=${props.onOpenLabels}>
          Printable Code128 Labels →
        </button>
      </div>
    </section>
  `;
}

/** Renders the admin Asset Tag Auto-Allocation card (prefix, starting number, min digits + live preview). */
export function renderAutoTagFormatCard(props: {
  readonly draft: AutoTagFormat;
  readonly existingTags: readonly string[];
  readonly saving: boolean;
  readonly onChange: (patch: Partial<AutoTagFormat>) => void;
  readonly onSubmit: (e: Event) => void;
}): TemplateResult {
  const preview = allocateNextAssetTag(props.existingTags, props.draft);
  return html`
    <section class="card">
      <h2 class="settings-title-spaced">Asset Tag Auto-Allocation</h2>
      <p class="settings-sub">
        Format used when creating units without an explicit asset tag (manual or MCP proposals). Use
        a prefix like <code class="mono">TMP-</code> to avoid colliding with pre-printed numeric
        sticker sheets.
      </p>
      <form class="sm-stack-sm" @submit=${props.onSubmit}>
        <div class="autotag-grid">
          <div class="field">
            <label for="autotag-prefix">Prefix</label>
            <input
              id="autotag-prefix"
              class="input mono"
              type="text"
              maxlength="24"
              placeholder="e.g. TMP- (blank = numeric)"
              .value=${props.draft.prefix}
              @input=${(e: Event) =>
                props.onChange({ prefix: (e.target as HTMLInputElement).value })}
            />
          </div>
          <div class="field">
            <label for="autotag-start">Start #</label>
            <input
              id="autotag-start"
              class="input tabular"
              type="number"
              min="1"
              max="999999999"
              .value=${String(props.draft.start)}
              @input=${(e: Event) =>
                props.onChange({
                  start: Math.max(1, Math.floor(Number((e.target as HTMLInputElement).value) || 1)),
                })}
            />
          </div>
          <div class="field">
            <label for="autotag-width">Min Digits</label>
            <input
              id="autotag-width"
              class="input tabular"
              type="number"
              min="1"
              max="10"
              .value=${String(props.draft.width)}
              @input=${(e: Event) =>
                props.onChange({
                  width: Math.max(
                    1,
                    Math.min(10, Math.floor(Number((e.target as HTMLInputElement).value) || 4)),
                  ),
                })}
            />
          </div>
        </div>
        <div class="sm-row-between">
          <span class="sm-muted-xs">
            Next auto-assigned tag: <strong class="mono">${preview}</strong>
          </span>
          <button type="submit" class="btn btn-primary btn-sm" ?disabled=${props.saving}>
            ${props.saving ? 'Saving…' : 'Save Format'}
          </button>
        </div>
      </form>
    </section>
  `;
}

/** Renders the Change Password card for authenticated sessions. */
export function renderChangePasswordCard(props: {
  readonly currentPassword: string;
  readonly newPassword: string;
  readonly confirmPassword: string;
  readonly changingPassword: boolean;
  readonly onCurrentChange: (v: string) => void;
  readonly onNewChange: (v: string) => void;
  readonly onConfirmChange: (v: string) => void;
  readonly onSubmit: (e: Event) => void;
}): TemplateResult {
  return html`
    <section class="card">
      <h2 class="settings-title-lg">Change Password</h2>
      <form class="sm-stack" @submit=${props.onSubmit}>
        <div class="field">
          <label for="pw-cur">Current Password</label>
          <input
            id="pw-cur"
            type="password"
            class="input"
            autocomplete="current-password"
            required
            .value=${props.currentPassword}
            @input=${(e: Event) => props.onCurrentChange((e.target as HTMLInputElement).value)}
          />
        </div>
        <div class="field">
          <label for="pw-new">New Password (min 8 characters)</label>
          <input
            id="pw-new"
            type="password"
            class="input"
            autocomplete="new-password"
            minlength="8"
            required
            .value=${props.newPassword}
            @input=${(e: Event) => props.onNewChange((e.target as HTMLInputElement).value)}
          />
        </div>
        <div class="field">
          <label for="pw-confirm">Confirm New Password</label>
          <input
            id="pw-confirm"
            type="password"
            class="input"
            autocomplete="new-password"
            minlength="8"
            required
            .value=${props.confirmPassword}
            @input=${(e: Event) => props.onConfirmChange((e.target as HTMLInputElement).value)}
          />
        </div>
        <div>
          <button type="submit" class="btn btn-primary btn-sm" ?disabled=${props.changingPassword}>
            ${props.changingPassword ? 'Updating…' : 'Update Password'}
          </button>
        </div>
      </form>
    </section>
  `;
}

/** Renders the Offline & Sync status summary card for all roles. */
export function renderOfflineSyncCard(props: {
  readonly offlineMode: boolean;
  readonly lastSyncedLabel: string;
  readonly pinnedCount: number;
  readonly onManageEvents: () => void;
}): TemplateResult {
  return html`
    <section class="card settings-card-compact">
      <div class="sm-row-between">
        <h2 class="sm-card-title">Offline &amp; Sync</h2>
        <span class="badge ${props.offlineMode ? 'badge-warn' : 'badge-ok'}">
          ${props.offlineMode ? 'Offline (Read-Only)' : 'Online'}
        </span>
      </div>
      <div class="sm-muted-sm">
        Last synced: <strong class="tabular">${props.lastSyncedLabel || 'Not yet synced'}</strong> ·
        Pinned offline events: <strong class="tabular">${props.pinnedCount}</strong>
      </div>
      <div>
        <button type="button" class="btn btn-sm" @click=${props.onManageEvents}>
          Manage Pinned Events →
        </button>
      </div>
    </section>
  `;
}

/** Renders the minted API token list inside the Admin API Tokens card. */
export function renderApiTokenList(props: {
  readonly tokens: readonly ApiTokenSummary[];
  readonly formatDate: (iso: string | null) => string;
  readonly onRequestRevoke: (id: string) => void;
}): TemplateResult {
  if (props.tokens.length === 0) {
    return html`<p class="sm-m-0 sm-muted-sm">No API tokens minted yet.</p>`;
  }
  return html`
    <div>
      ${props.tokens.map((t) => {
        const isExpired = Boolean(
          !t.revokedAt && t.expiresAt && Date.parse(t.expiresAt) < Date.now(),
        );
        return html`
          <div class="tok-row">
            <div class="sm-min-w-0">
              <div>
                <strong>${t.name}</strong>
                <span class="mono tok-prefix"> ${t.tokenPrefix}… </span>
                ${isExpired ? html`<span class="badge badge-warn">Expired</span>` : ''}
              </div>
              <div class="tok-scopes">
                ${t.scopes.map(
                  (sc) =>
                    html`<span class="badge ${sc === 'admin' ? 'badge-warn' : ''}"
                      >${SCOPE_LABELS.get(sc) ?? sc}</span
                    >`,
                )}
              </div>
              <div class="tok-meta">
                Expires: ${props.formatDate(t.expiresAt)} · Last used:
                ${props.formatDate(t.lastUsedAt)}
              </div>
            </div>
            ${
              t.revokedAt
                ? html`<span class="badge badge-danger">Revoked</span>`
                : html`<button
                    type="button"
                    class="btn btn-danger btn-sm"
                    @click=${() => props.onRequestRevoke(t.id)}
                  >
                    Revoke
                  </button>`
            }
          </div>
        `;
      })}
    </div>
  `;
}

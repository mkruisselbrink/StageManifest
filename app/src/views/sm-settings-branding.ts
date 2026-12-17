// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit render helper for the admin-only Organization & Print Branding card
 * inside `<sm-settings-view>`.
 */

import type { ApiTokenSummary, TokenScope, UnitSystem } from '@stagemanifest/core';
import type { ThemeMode } from '@stagemanifest/state';
import { html, type TemplateResult } from 'lit';
import { formatUserRole } from '../formatters.js';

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
    <section class="card" style="display:flex;flex-direction:column;gap:0.85rem">
      <h2 style="margin:0;font-size:1.05rem">Display Preferences</h2>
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
      <div style="font-size:0.85rem;color:var(--sm-text-muted)">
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
      <h2 style="margin:0 0 0.4rem;font-size:1.05rem">Organization &amp; Print Branding</h2>
      <p style="margin:0 0 0.75rem;font-size:0.84rem;color:var(--sm-text-muted)">
        Shown in the footer of printed Pack Sheets, Event Patch Sheets, and Advancing Packets. Leave
        blank to display <strong>StageManifest</strong>.
      </p>
      <form
        style="display:flex;gap:0.5rem;align-items:flex-end;flex-wrap:wrap"
        @submit=${props.onSubmit}
      >
        <div class="field" style="flex:1;min-width:200px">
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
      <div
        style="margin-top:0.85rem;padding-top:0.75rem;border-top:1px solid var(--sm-border);display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap"
      >
        <span style="font-size:0.84rem;color:var(--sm-text-muted)">
          Generate Standard Grid, Avery 5160, or Thermal Roll asset barcode sheets.
        </span>
        <button type="button" class="btn btn-sm" @click=${props.onOpenLabels}>
          Printable Code128 Labels →
        </button>
      </div>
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
    <section class="card" style="display:flex;flex-direction:column;gap:0.55rem">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem">
        <h2 style="margin:0;font-size:1.05rem">Offline &amp; Sync</h2>
        <span class="badge ${props.offlineMode ? 'badge-warn' : 'badge-ok'}">
          ${props.offlineMode ? 'Offline (Read-Only)' : 'Online'}
        </span>
      </div>
      <div style="font-size:0.86rem;color:var(--sm-text-muted)">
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
    return html`<p style="margin:0;font-size:0.86rem;color:var(--sm-text-muted)">
      No API tokens minted yet.
    </p>`;
  }
  return html`
    <div>
      ${props.tokens.map((t) => {
        const isExpired = Boolean(
          !t.revokedAt && t.expiresAt && Date.parse(t.expiresAt) < Date.now(),
        );
        return html`
          <div class="tok-row">
            <div style="min-width:0">
              <div>
                <strong>${t.name}</strong>
                <span
                  class="mono"
                  style="font-size:0.8rem;color:var(--sm-text-muted);margin-left:0.35rem"
                >
                  ${t.tokenPrefix}…
                </span>
                ${isExpired ? html`<span class="badge badge-warn">Expired</span>` : ''}
              </div>
              <div style="display:flex;gap:0.25rem;flex-wrap:wrap;margin-top:0.25rem">
                ${t.scopes.map(
                  (sc) =>
                    html`<span class="badge ${sc === 'admin' ? 'badge-warn' : ''}"
                      >${SCOPE_LABELS.get(sc) ?? sc}</span
                    >`,
                )}
              </div>
              <div style="font-size:0.76rem;color:var(--sm-text-muted);margin-top:0.2rem">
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

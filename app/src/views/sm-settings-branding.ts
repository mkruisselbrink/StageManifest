// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit render helper for the admin-only Organization & Print Branding card
 * inside `<sm-settings-view>`.
 */

import type { TokenScope } from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';

/** Supported API token scopes for the admin token minting form. */
export const ALL_TOKEN_SCOPES: readonly { readonly scope: TokenScope; readonly label: string }[] = [
  { scope: 'catalog:read', label: 'Catalog Read' },
  { scope: 'catalog:write', label: 'Catalog Write' },
  { scope: 'catalog:enrich', label: 'Enrichment Propose' },
  { scope: 'attachments:write', label: 'Attachments Write' },
  { scope: 'events:read', label: 'Events Read' },
  { scope: 'events:write', label: 'Events Write' },
  { scope: 'admin', label: 'Full Admin' },
];

/** Display labels for API token scopes (including legacy wildcard `'*'`). */
export const SCOPE_LABELS: ReadonlyMap<string, string> = new Map([
  ...ALL_TOKEN_SCOPES.map(({ scope, label }): readonly [string, string] => [scope, label]),
  ['*', 'Full Admin'],
]);

/** Renders the admin Company / Organization Name form for print sheet footers. */
export function renderOrganizationBrandingCard(props: {
  readonly companyNameDraft: string;
  readonly saving: boolean;
  readonly onInput: (value: string) => void;
  readonly onSubmit: (e: Event) => void;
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
    </section>
  `;
}

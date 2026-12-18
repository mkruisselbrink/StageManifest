// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shared table link and filter-bar render helpers for `/taxonomy`. */

import { html, type TemplateResult } from 'lit';
import { handleSpaLinkClick, safeExternalHttpUrl } from '../../routing/router.js';

/** Renders a subtle clickable table-row SPA link for Taxonomy entity names. */
export function renderTaxonomyRowLink(href: string, label: string, title: string): TemplateResult {
  return html`<a
    class="entity-link-subtle"
    href=${href}
    title=${title}
    @click=${(e: MouseEvent) => handleSpaLinkClick(e, href)}
    ><strong>${label}</strong></a
  >`;
}

/** Renders an `http(s)://` URL as a clickable external link, or falls back to plain text. */
export function renderExternalUrl(
  raw: string | null | undefined,
  fallback: string,
): TemplateResult | string {
  const safe = safeExternalHttpUrl(raw);
  return safe
    ? html`<a class="entity-link" href=${safe} target="_blank" rel="noopener">${safe}</a>`
    : fallback;
}

/** Renders the taxonomy search input and Categories default-ports hint. */
export function renderTaxonomyFilterBar(p: {
  readonly isCategories: boolean;
  readonly searchQuery: string;
  readonly onSearch: (v: string) => void;
}): TemplateResult {
  return html`
    <div
      style="display:flex;justify-content:space-between;align-items:center;gap:0.65rem;flex-wrap:wrap;margin-bottom:0.65rem"
    >
      <input
        type="search"
        class="input"
        style="max-width:260px"
        aria-label="Filter taxonomy entries"
        placeholder="Filter by name…"
        .value=${p.searchQuery}
        @input=${(e: Event) => p.onSearch((e.target as HTMLInputElement).value)}
      />
      ${
        p.isCategories
          ? html`<span style="font-size:0.82rem;color:var(--sm-text-muted)">
              Tip: click <strong>Edit</strong> on a category to configure default I/O ports
              inherited by new models.
            </span>`
          : ''
      }
    </div>
  `;
}

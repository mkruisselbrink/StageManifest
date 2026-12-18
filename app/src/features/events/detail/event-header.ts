// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit load-error fallback renderer for `<sm-event-detail-view>`.
 */

import { html, type TemplateResult } from 'lit';

/** Renders the event loading/error fallback card when `detail` is not yet available. */
export function renderEventLoadFallback(p: {
  readonly loadError: string;
  readonly offlineMode: boolean;
  readonly onBack: () => void;
  readonly onRetry: () => void;
}): TemplateResult {
  if (!p.loadError) return html`<div class="card">Loading event…</div>`;
  return html`<div class="card">
    <p style="margin:0 0 0.75rem">${p.loadError}</p>
    <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
      <button type="button" class="btn btn-sm" @click=${p.onBack}>← All Events</button>
      ${
        !p.offlineMode
          ? html`<button type="button" class="btn btn-primary btn-sm" @click=${p.onRetry}>
              Retry
            </button>`
          : ''
      }
    </div>
  </div>`;
}

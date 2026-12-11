// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Read-only offline venue mode banner (`<sm-offline-banner>`). */

import { css, html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';

const bannerStyles = css`
  .banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.55rem 1rem;
    background: var(--sm-warning-bg);
    color: var(--sm-warning);
    border-bottom: 1px solid var(--sm-warning);
    font-size: 0.86rem;
    font-weight: 500;
  }
  @media print {
    :host {
      display: none !important;
    }
  }
`;

/** Banner displayed when the app is operating in read-only offline venue mode. */
export class SmOfflineBanner extends LitElement {
  public static override styles = [baseControlStyles, bannerStyles];

  public static override properties = {
    offline: { type: Boolean },
    syncedAt: { type: String, attribute: 'synced-at' },
  };

  public offline = false;
  public syncedAt = '';

  protected override render() {
    if (!this.offline) return html``;
    return html`
      <div class="banner" role="status">
        <span>
          Offline — Read-Only Venue Mode. Mutations are disabled until reconnected.
          ${this.syncedAt ? html`Last synced: ${this.syncedAt}` : ''}
        </span>
      </div>
    `;
  }
}

if (!customElements.get('sm-offline-banner')) {
  customElements.define('sm-offline-banner', SmOfflineBanner);
}

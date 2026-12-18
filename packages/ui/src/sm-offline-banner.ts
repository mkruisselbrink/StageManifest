// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Read-only offline venue mode banner (`<sm-offline-banner>`) built on `<sbus-status-banner>`. */

import { html, LitElement, nothing } from 'lit';
import 'stagebus/define/sbus-status-banner';

/** Banner displayed when the app is operating in read-only offline venue mode. */
export class SmOfflineBanner extends LitElement {
  public static override properties = {
    offline: { type: Boolean },
    syncedAt: { type: String, attribute: 'synced-at' },
  };

  public offline = false;
  public syncedAt = '';

  protected override render() {
    if (!this.offline) return nothing;
    const suffix = this.syncedAt ? ` Last synced: ${this.syncedAt}` : '';
    return html`
      <sbus-status-banner
        .open=${this.offline}
        tone="warning"
        message=${`Offline — Read-Only Venue Mode. Mutations are disabled until reconnected.${suffix}`}
      ></sbus-status-banner>
    `;
  }
}

if (!customElements.get('sm-offline-banner')) {
  customElements.define('sm-offline-banner', SmOfflineBanner);
}

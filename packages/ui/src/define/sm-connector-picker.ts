// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-connector-picker>`. */

import { SmConnectorPicker } from '../sm-pickers.js';

export { SmConnectorPicker };

/** Idempotently registers `<sm-connector-picker>` in `customElements`. */
export function defineSmConnectorPicker(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sm-connector-picker')) {
    customElements.define('sm-connector-picker', SmConnectorPicker);
  }
}

defineSmConnectorPicker();

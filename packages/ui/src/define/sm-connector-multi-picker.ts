// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-connector-multi-picker>`. */

import { SmConnectorMultiPicker } from '../sm-connector-multi-picker.js';

export { SmConnectorMultiPicker };

/** Idempotently registers `<sm-connector-multi-picker>` in `customElements`. */
export function defineSmConnectorMultiPicker(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sm-connector-multi-picker')) {
    customElements.define('sm-connector-multi-picker', SmConnectorMultiPicker);
  }
}

defineSmConnectorMultiPicker();

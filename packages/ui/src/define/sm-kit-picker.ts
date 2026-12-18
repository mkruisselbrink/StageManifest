// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-kit-picker>`. */

import { SmKitPicker } from '../sm-pickers.js';

export { SmKitPicker };

/** Idempotently registers `<sm-kit-picker>` in `customElements`. */
export function defineSmKitPicker(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sm-kit-picker')) {
    customElements.define('sm-kit-picker', SmKitPicker);
  }
}

defineSmKitPicker();

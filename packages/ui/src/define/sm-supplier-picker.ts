// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-supplier-picker>`. */

import { SmSupplierPicker } from '../sm-pickers.js';

export { SmSupplierPicker };

/** Idempotently registers `<sm-supplier-picker>` in `customElements`. */
export function defineSmSupplierPicker(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sm-supplier-picker')) {
    customElements.define('sm-supplier-picker', SmSupplierPicker);
  }
}

defineSmSupplierPicker();

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-manufacturer-picker>`. */

import { SmManufacturerPicker } from '../sm-pickers.js';

export { SmManufacturerPicker };

/** Idempotently registers `<sm-manufacturer-picker>` in `customElements`. */
export function defineSmManufacturerPicker(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sm-manufacturer-picker')) {
    customElements.define('sm-manufacturer-picker', SmManufacturerPicker);
  }
}

defineSmManufacturerPicker();

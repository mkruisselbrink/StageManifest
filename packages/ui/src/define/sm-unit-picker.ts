// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-unit-picker>`. */

import { SmUnitPicker } from '../sm-pickers.js';

export { SmUnitPicker };

/** Idempotently registers `<sm-unit-picker>` in `customElements`. */
export function defineSmUnitPicker(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sm-unit-picker')) {
    customElements.define('sm-unit-picker', SmUnitPicker);
  }
}

defineSmUnitPicker();

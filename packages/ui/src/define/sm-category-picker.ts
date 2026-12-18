// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-category-picker>`. */

import { SmCategoryPicker } from '../sm-pickers.js';

export { SmCategoryPicker };

/** Idempotently registers `<sm-category-picker>` in `customElements`. */
export function defineSmCategoryPicker(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sm-category-picker')) {
    customElements.define('sm-category-picker', SmCategoryPicker);
  }
}

defineSmCategoryPicker();

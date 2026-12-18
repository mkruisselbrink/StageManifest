// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-model-picker>`. */

import { SmModelPicker } from '../sm-pickers.js';

export { SmModelPicker };

/** Idempotently registers `<sm-model-picker>` in `customElements`. */
export function defineSmModelPicker(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sm-model-picker')) {
    customElements.define('sm-model-picker', SmModelPicker);
  }
}

defineSmModelPicker();

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-signal-multi-picker>`. */

import { SmSignalMultiPicker } from '../sm-signal-multi-picker.js';

export { SmSignalMultiPicker };

/** Idempotently registers `<sm-signal-multi-picker>` in `customElements`. */
export function defineSmSignalMultiPicker(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sm-signal-multi-picker')) {
    customElements.define('sm-signal-multi-picker', SmSignalMultiPicker);
  }
}

defineSmSignalMultiPicker();

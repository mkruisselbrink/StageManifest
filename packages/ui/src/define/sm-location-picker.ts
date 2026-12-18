// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-location-picker>`. */

import { SmLocationPicker } from '../sm-pickers.js';

export { SmLocationPicker };

/** Idempotently registers `<sm-location-picker>` in `customElements`. */
export function defineSmLocationPicker(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sm-location-picker')) {
    customElements.define('sm-location-picker', SmLocationPicker);
  }
}

defineSmLocationPicker();

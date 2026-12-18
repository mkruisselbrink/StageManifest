// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-unit-status-select>`. */

import { SmUnitStatusSelect } from '../sm-unit-status-select.js';

export { SmUnitStatusSelect };

/** Idempotently registers `<sm-unit-status-select>` in `customElements`. */
export function defineSmUnitStatusSelect(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sm-unit-status-select')) {
    customElements.define('sm-unit-status-select', SmUnitStatusSelect);
  }
}

defineSmUnitStatusSelect();

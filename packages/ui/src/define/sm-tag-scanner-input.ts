// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-tag-scanner-input>`. */

import { SmTagScannerInput } from '../sm-tag-scanner-input.js';

export { SmTagScannerInput };

/** Idempotently registers `<sm-tag-scanner-input>` in `customElements`. */
export function defineSmTagScannerInput(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sm-tag-scanner-input')) {
    customElements.define('sm-tag-scanner-input', SmTagScannerInput);
  }
}

defineSmTagScannerInput();

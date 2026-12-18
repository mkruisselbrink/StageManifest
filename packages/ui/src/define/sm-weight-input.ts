// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-weight-input>`. */

import { SmWeightInput } from '../sm-weight-input.js';

export { SmWeightInput };

/** Idempotently registers `<sm-weight-input>` in `customElements`. */
export function defineSmWeightInput(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sm-weight-input')) {
    customElements.define('sm-weight-input', SmWeightInput);
  }
}

defineSmWeightInput();

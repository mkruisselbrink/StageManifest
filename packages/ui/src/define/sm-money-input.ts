// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-money-input>`. */

import { SmMoneyInput } from '../sm-money-input.js';

export { SmMoneyInput };

/** Idempotently registers `<sm-money-input>` in `customElements`. */
export function defineSmMoneyInput(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sm-money-input')) {
    customElements.define('sm-money-input', SmMoneyInput);
  }
}

defineSmMoneyInput();

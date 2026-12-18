// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-tabs>`. */

import { SmTabs } from '../sm-tabs.js';

export { SmTabs, type SmTabItem } from '../sm-tabs.js';

/** Idempotently registers `<sm-tabs>` in `customElements`. */
export function defineSmTabs(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sm-tabs')) {
    customElements.define('sm-tabs', SmTabs);
  }
}

defineSmTabs();

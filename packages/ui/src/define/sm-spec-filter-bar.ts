// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-spec-filter-bar>`. */

import { SmSpecFilterBar } from '../sm-spec-filter-bar.js';

export { SmSpecFilterBar };

/** Idempotently registers `<sm-spec-filter-bar>` in `customElements`. */
export function defineSmSpecFilterBar(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sm-spec-filter-bar')) {
    customElements.define('sm-spec-filter-bar', SmSpecFilterBar);
  }
}

defineSmSpecFilterBar();

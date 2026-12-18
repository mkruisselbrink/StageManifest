// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-thumbnail>`. */

import { SmThumbnail } from '../sm-thumbnail.js';

export { SmThumbnail };

/** Idempotently registers `<sm-thumbnail>` in `customElements`. */
export function defineSmThumbnail(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sm-thumbnail')) {
    customElements.define('sm-thumbnail', SmThumbnail);
  }
}

defineSmThumbnail();

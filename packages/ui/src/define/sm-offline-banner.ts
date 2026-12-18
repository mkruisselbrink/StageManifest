// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-offline-banner>`. */

import 'stagebus/define/sbus-status-banner';
import { SmOfflineBanner } from '../sm-offline-banner.js';

export { SmOfflineBanner };

/** Idempotently registers `<sm-offline-banner>` in `customElements`. */
export function defineSmOfflineBanner(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sm-offline-banner')) {
    customElements.define('sm-offline-banner', SmOfflineBanner);
  }
}

defineSmOfflineBanner();

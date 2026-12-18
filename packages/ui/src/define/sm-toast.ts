// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-toast>`. */

import 'stagebus/define/sbus-toast';
import { SmToast } from '../sm-toast.js';

export { SmToast };

/** Idempotently registers `<sm-toast>` in `customElements`. */
export function defineSmToast(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sm-toast')) {
    customElements.define('sm-toast', SmToast);
  }
}

defineSmToast();

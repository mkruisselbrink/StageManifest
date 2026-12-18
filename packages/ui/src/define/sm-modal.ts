// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-modal>`. */

import 'stagebus/define/sbus-modal';
import { SmModal } from '../sm-modal.js';

export { getTopOpenModal, SmModal } from '../sm-modal.js';

/** Idempotently registers `<sm-modal>` in `customElements`. */
export function defineSmModal(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sm-modal')) {
    customElements.define('sm-modal', SmModal);
  }
}

defineSmModal();

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-confirm-dialog>` and `<sm-modal>`. */

import { SmConfirmDialog } from '../sm-confirm-dialog.js';
import { defineSmModal } from './sm-modal.js';

export { SmConfirmDialog };

/** Idempotently registers `<sm-modal>` and `<sm-confirm-dialog>` in `customElements`. */
export function defineSmConfirmDialog(): void {
  defineSmModal();
  if (typeof customElements !== 'undefined' && !customElements.get('sm-confirm-dialog')) {
    customElements.define('sm-confirm-dialog', SmConfirmDialog);
  }
}

defineSmConfirmDialog();

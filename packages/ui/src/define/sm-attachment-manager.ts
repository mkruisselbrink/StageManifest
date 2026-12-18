// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-attachment-manager>`. */

import { SmAttachmentManager } from '../sm-attachment-manager.js';
import { defineSmConfirmDialog } from './sm-confirm-dialog.js';
import { defineSmThumbnail } from './sm-thumbnail.js';

export { SmAttachmentManager };

/** Idempotently registers `<sm-attachment-manager>`, `<sm-confirm-dialog>`, and `<sm-thumbnail>`. */
export function defineSmAttachmentManager(): void {
  defineSmConfirmDialog();
  defineSmThumbnail();
  if (typeof customElements !== 'undefined' && !customElements.get('sm-attachment-manager')) {
    customElements.define('sm-attachment-manager', SmAttachmentManager);
  }
}

defineSmAttachmentManager();

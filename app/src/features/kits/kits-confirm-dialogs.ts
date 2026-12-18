// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Discard and delete confirmation dialogs for `<sm-kits-view>`. */

import { html, type TemplateResult } from 'lit';
import '@stagemanifest/ui/define/sm-confirm-dialog';

/** Renders the discard + delete confirm dialogs for `<sm-kits-view>`. */
export function renderKitsConfirmDialogs(p: {
  readonly discardOpen: boolean;
  readonly deleteName: string;
  readonly deleteOpen: boolean;
  readonly onCancelDiscard: () => void;
  readonly onConfirmDiscard: () => void;
  readonly onCancelDelete: () => void;
  readonly onConfirmDelete: () => void;
}): TemplateResult {
  return html`
    <sm-confirm-dialog
      heading="Discard Kit Changes?"
      message="You have unsaved edits in this kit. Discard them?"
      confirm-label="Discard"
      danger
      ?open=${p.discardOpen}
      @sm-cancel=${p.onCancelDiscard}
      @sm-confirm=${p.onConfirmDiscard}
    ></sm-confirm-dialog>
    <sm-confirm-dialog
      heading="Delete Gear Kit?"
      message=${
        p.deleteName
          ? `Delete "${p.deleteName}"? Existing events using gear from this kit are not affected.`
          : ''
      }
      confirm-label="Delete Kit"
      danger
      ?open=${p.deleteOpen}
      @sm-cancel=${p.onCancelDelete}
      @sm-confirm=${p.onConfirmDelete}
    ></sm-confirm-dialog>
  `;
}

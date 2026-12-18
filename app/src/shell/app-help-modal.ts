// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Pure template renderer for the lazy-loaded `<sbus-help-modal>` inside `<sm-app>`. */

import { html, type TemplateResult } from 'lit';
import {
  SM_GITHUB_REPO_URL,
  SM_HELP_FOOTER_NOTE,
  SM_HELP_RESOURCES,
  SM_HELP_SHORTCUTS,
  SM_HELP_SUMMARY,
} from './help-content.js';

/** Renders `<sbus-help-modal>` wired to StageManifest shortcuts, docs, and update state. */
export function renderAppHelpModal(p: {
  readonly open: boolean;
  readonly updateReady: boolean;
  readonly onApplyUpdate: () => void;
  readonly onClose: () => void;
}): TemplateResult {
  return html`
    <sbus-help-modal
      .open=${p.open}
      .updateReady=${p.updateReady}
      appName="StageManifest"
      .appSummary=${SM_HELP_SUMMARY}
      .resources=${SM_HELP_RESOURCES}
      .shortcuts=${SM_HELP_SHORTCUTS}
      .footerNote=${SM_HELP_FOOTER_NOTE}
      .repoUrl=${SM_GITHUB_REPO_URL}
      dialogTestId="help-modal"
      @apply-app-update=${p.onApplyUpdate}
      @close-modal=${p.onClose}
    ></sbus-help-modal>
  `;
}

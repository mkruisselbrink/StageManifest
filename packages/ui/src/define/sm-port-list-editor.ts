// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-port-list-editor>`. */

import { SmPortListEditor } from '../sm-port-list-editor.js';
import { defineSmConnectorPicker } from './sm-connector-picker.js';
import { defineSmSignalMultiPicker } from './sm-signal-multi-picker.js';

export { SmPortListEditor };

/** Idempotently registers `<sm-port-list-editor>` and its picker dependencies in `customElements`. */
export function defineSmPortListEditor(): void {
  defineSmConnectorPicker();
  defineSmSignalMultiPicker();
  if (typeof customElements !== 'undefined' && !customElements.get('sm-port-list-editor')) {
    customElements.define('sm-port-list-editor', SmPortListEditor);
  }
}

defineSmPortListEditor();

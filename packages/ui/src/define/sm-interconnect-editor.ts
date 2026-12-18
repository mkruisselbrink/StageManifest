// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-interconnect-editor>`. */

import { SmInterconnectEditor } from '../sm-interconnect-editor.js';
import { defineSmConnectorPicker } from './sm-connector-picker.js';
import { defineSmSignalMultiPicker } from './sm-signal-multi-picker.js';

export { SmInterconnectEditor };

/** Idempotently registers `<sm-interconnect-editor>` and its picker dependencies in `customElements`. */
export function defineSmInterconnectEditor(): void {
  defineSmConnectorPicker();
  defineSmSignalMultiPicker();
  if (typeof customElements !== 'undefined' && !customElements.get('sm-interconnect-editor')) {
    customElements.define('sm-interconnect-editor', SmInterconnectEditor);
  }
}

defineSmInterconnectEditor();

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-port-list-editor>`. */

import { defineSbusConnectorPicker } from 'stagebus/define/sbus-connector-picker';
import { defineSbusSignalMultiPicker } from 'stagebus/define/sbus-signal-multi-picker';
import { SmPortListEditor } from '../sm-port-list-editor.js';

export { SmPortListEditor };

/** Idempotently registers `<sm-port-list-editor>` and its picker dependencies in `customElements`. */
export function defineSmPortListEditor(): void {
  defineSbusConnectorPicker();
  defineSbusSignalMultiPicker();
  if (typeof customElements !== 'undefined' && !customElements.get('sm-port-list-editor')) {
    customElements.define('sm-port-list-editor', SmPortListEditor);
  }
}

defineSmPortListEditor();

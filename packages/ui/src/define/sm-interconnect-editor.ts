// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-interconnect-editor>`. */

import { defineSbusConnectorPicker } from 'stagebus/define/sbus-connector-picker';
import { defineSbusSignalMultiPicker } from 'stagebus/define/sbus-signal-multi-picker';
import { SmInterconnectEditor } from '../sm-interconnect-editor.js';

export { SmInterconnectEditor };

/** Idempotently registers `<sm-interconnect-editor>` and its picker dependencies in `customElements`. */
export function defineSmInterconnectEditor(): void {
  defineSbusConnectorPicker();
  defineSbusSignalMultiPicker();
  if (typeof customElements !== 'undefined' && !customElements.get('sm-interconnect-editor')) {
    customElements.define('sm-interconnect-editor', SmInterconnectEditor);
  }
}

defineSmInterconnectEditor();

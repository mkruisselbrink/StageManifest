// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shared toast notification event dispatcher for StageManifest Lit views and modals. */

import type { SbusToastVariant } from 'stagebus/ui/announce';

/** Visual tone for an application toast notification. */
export type ToastVariant = SbusToastVariant;

/** Event payload emitted by `emitToast` and handled by `<sm-app>`. */
export interface SmToastDetail {
  readonly message: string;
  readonly variant: ToastVariant;
}

/** Dispatches a composed, bubbling `sm-toast` custom event from `host`. */
export function emitToast(
  host: EventTarget,
  message: string,
  variant: ToastVariant = 'info',
): void {
  host.dispatchEvent(
    new CustomEvent<SmToastDetail>('sm-toast', {
      detail: { message, variant },
      bubbles: true,
      composed: true,
    }),
  );
}

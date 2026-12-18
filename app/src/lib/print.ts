// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shared print-sheet flush helper ensuring lazy print elements finish rendering before `window.print()`. */

import type { LitElement } from 'lit';

/** Awaits Lit `updateComplete` on event print overlays (and nested patch sheets) before `window.print()`. */
export async function flushEventPrintSheets(host: LitElement): Promise<void> {
  await host.updateComplete;
  const sheets = host.renderRoot.querySelectorAll<LitElement>(
    'sm-event-pack-sheet, sm-event-patch-sheet, sm-event-advancing-packet',
  );
  await Promise.all([...sheets].map((el) => el.updateComplete));
  const adv = host.renderRoot.querySelector<LitElement>('sm-event-advancing-packet');
  const nested = adv?.renderRoot.querySelector<LitElement>('sm-event-patch-sheet');
  if (nested) await nested.updateComplete;
}

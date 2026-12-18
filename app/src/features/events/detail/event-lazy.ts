// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Lazy chunk loaders for `<sm-event-detail-view>` tabs (`patch`, `stage-plot`, `pack`),
 * print sheets (`pack`, `patch`, `advancing`), and the Advancing Packet modal.
 */

import type { LitElement } from 'lit';
import { flushEventPrintSheets } from '../../../lib/print.js';

export type EventWorkspaceTab = 'plan' | 'patch' | 'stage-plot' | 'pack';
export type EventPrintTarget = 'pack' | 'patch' | 'stage-plot' | 'advancing';

/** Maps the active workspace tab to its default `@media print` sheet target. */
export function getEventPrintTargetForTab(tab: EventWorkspaceTab): EventPrintTarget {
  return tab === 'patch' ? 'patch' : tab === 'stage-plot' ? 'stage-plot' : 'pack';
}

/** Ensures the print sheet chunk is loaded, flushes Lit updates, and invokes `window.print()`. */
export async function printEventTarget(host: LitElement, target: EventPrintTarget): Promise<void> {
  await ensureEventPrintTargetLoaded(target);
  await flushEventPrintSheets(host);
  window.print();
}

/** Loads the custom element module for an event workspace tab (and prefetches its print sheet). */
export async function ensureEventTabLoaded(tab: EventWorkspaceTab): Promise<void> {
  if (tab === 'patch') {
    await import('../patch/sm-event-patch-tab.js');
    void ensureEventPrintTargetLoaded('patch');
  } else if (tab === 'stage-plot') {
    await import('../stage-plot/sm-event-stage-plot-tab.js');
    void ensureEventPrintTargetLoaded('stage-plot');
  } else if (tab === 'pack') {
    await import('../pack/sm-event-pack-tab.js');
    void ensureEventPrintTargetLoaded('pack');
  } else {
    void ensureEventPrintTargetLoaded('pack');
  }
}

/** Loads the custom element module for `<sm-advancing-packet-modal>`. */
export async function ensureAdvancingModalLoaded(): Promise<void> {
  await import('../stage-plot/sm-advancing-packet-modal.js');
}

/** Loads the custom element module(s) required for the requested event print target. */
export async function ensureEventPrintTargetLoaded(target: EventPrintTarget): Promise<void> {
  if (target === 'pack') {
    await import('../print/sm-event-pack-sheet.js');
  } else if (target === 'patch') {
    await import('../print/sm-event-patch-sheet.js');
  } else {
    await import('../print/sm-event-advancing-packet.js');
  }
}

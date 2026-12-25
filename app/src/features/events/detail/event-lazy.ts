// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Lazy chunk loaders for `<sm-event-detail-view>` tabs (`stage-plot`, `speakersim`, `pack`),
 * print sheets (`pack`, `advancing`), and the Advancing Packet modal.
 */

import type { LitElement } from 'lit';
import {
  loadOnce,
  resolveLazyFallbackMessage,
  type LazyLoadRetryOptions,
} from 'stagebus/ui/lazy-load';
import { flushEventPrintSheets } from '../../../lib/print.js';
import { emitToast } from '../../../lib/toast.js';

export type EventWorkspaceTab = 'plan' | 'stage-plot' | 'speakersim' | 'pack';
export type EventPrintTarget = 'pack' | 'stage-plot' | 'advancing';

export type EventLazyKey =
  | 'tab:stage-plot'
  | 'tab:speakersim'
  | 'tab:pack'
  | 'modal:advancing'
  | 'print:pack'
  | 'print:advancing';

/** Lazy chunk loaders keyed by `EventLazyKey` for `LazyElementController` and `loadOnce`. */
export const EVENT_LAZY_LOADERS: Record<EventLazyKey, () => Promise<unknown>> = {
  'tab:stage-plot': () => import('./sm-event-embedded-doc-host.js'),
  'tab:speakersim': () => import('./sm-event-embedded-doc-host.js'),
  'tab:pack': () => import('../pack/sm-event-pack-tab.js'),
  'modal:advancing': () => import('./sm-advancing-packet-modal.js'),
  'print:pack': () => import('../print/sm-event-pack-sheet.js'),
  'print:advancing': () => import('../print/sm-event-advancing-packet.js'),
};

/** Maps a lazy `EventWorkspaceTab` to its `EventLazyKey`, or `null` for eager `'plan'`. */
export function getEventTabLazyKey(tab: EventWorkspaceTab): EventLazyKey | null {
  if (tab === 'stage-plot') return 'tab:stage-plot';
  if (tab === 'speakersim') return 'tab:speakersim';
  if (tab === 'pack') return 'tab:pack';
  return null;
}

/** Maps an `EventPrintTarget` to its `EventLazyKey`. */
export function getEventPrintLazyKey(target: EventPrintTarget): EventLazyKey {
  return target === 'pack' ? 'print:pack' : 'print:advancing';
}

/** Maps the active workspace tab to its default `@media print` sheet target. */
export function getEventPrintTargetForTab(tab: EventWorkspaceTab): EventPrintTarget {
  if (tab === 'stage-plot') return 'stage-plot';
  if (tab === 'speakersim') return 'advancing';
  return 'pack';
}

/** Ensures the print sheet chunk is loaded, flushes Lit updates, and invokes `window.print()`. */
export async function printEventTarget(
  host: LitElement,
  target: EventPrintTarget,
  retryOptions?: LazyLoadRetryOptions,
): Promise<boolean> {
  try {
    await ensureEventPrintTargetLoaded(target, retryOptions);
  } catch {
    emitToast(host, resolveLazyFallbackMessage(), 'error');
    return false;
  }
  await flushEventPrintSheets(host);
  window.print();
  return true;
}

/** Loads the custom element module(s) required for the requested event print target. */
export async function ensureEventPrintTargetLoaded(
  target: EventPrintTarget,
  retryOptions?: LazyLoadRetryOptions,
): Promise<void> {
  const key = getEventPrintLazyKey(target);
  await loadOnce(key, () => EVENT_LAZY_LOADERS[key](), retryOptions);
}

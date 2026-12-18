// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Lazy chunk loaders for `<sm-event-detail-view>` tabs (`patch`, `stage-plot`, `pack`),
 * print sheets (`pack`, `patch`, `advancing`), and the Advancing Packet modal.
 */

import type { LitElement } from 'lit';
import {
  LAZY_LOAD_FALLBACK_MESSAGE,
  loadOnce,
  prefetchOnHover,
  type LazyLoadRetryOptions,
} from 'stagebus/ui/lazy-load';
import { flushEventPrintSheets } from '../../../lib/print.js';
import { emitToast } from '../../../lib/toast.js';

export type EventWorkspaceTab = 'plan' | 'patch' | 'stage-plot' | 'pack';
export type EventPrintTarget = 'pack' | 'patch' | 'stage-plot' | 'advancing';

export type EventLazyKey =
  | 'tab:patch'
  | 'tab:stage-plot'
  | 'tab:pack'
  | 'modal:advancing'
  | 'print:pack'
  | 'print:patch'
  | 'print:advancing';

/** Lazy chunk loaders keyed by `EventLazyKey` for `LazyElementController` and `loadOnce`. */
export const EVENT_LAZY_LOADERS: Record<EventLazyKey, () => Promise<unknown>> = {
  'tab:patch': () => import('../patch/sm-event-patch-tab.js'),
  'tab:stage-plot': () => import('../stage-plot/sm-event-stage-plot-tab.js'),
  'tab:pack': () => import('../pack/sm-event-pack-tab.js'),
  'modal:advancing': () => import('../stage-plot/sm-advancing-packet-modal.js'),
  'print:pack': () => import('../print/sm-event-pack-sheet.js'),
  'print:patch': () => import('../print/sm-event-patch-sheet.js'),
  'print:advancing': () => import('../print/sm-event-advancing-packet.js'),
};

/** Maps a lazy `EventWorkspaceTab` to its `EventLazyKey`, or `null` for eager `'plan'`. */
export function getEventTabLazyKey(tab: EventWorkspaceTab): EventLazyKey | null {
  if (tab === 'patch') return 'tab:patch';
  if (tab === 'stage-plot') return 'tab:stage-plot';
  if (tab === 'pack') return 'tab:pack';
  return null;
}

/** Maps an `EventPrintTarget` to its `EventLazyKey`. */
export function getEventPrintLazyKey(target: EventPrintTarget): EventLazyKey {
  if (target === 'pack') return 'print:pack';
  if (target === 'patch') return 'print:patch';
  return 'print:advancing';
}

/** Maps the active workspace tab to its default `@media print` sheet target. */
export function getEventPrintTargetForTab(tab: EventWorkspaceTab): EventPrintTarget {
  return tab === 'patch' ? 'patch' : tab === 'stage-plot' ? 'stage-plot' : 'pack';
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
    emitToast(host, LAZY_LOAD_FALLBACK_MESSAGE, 'error');
    return false;
  }
  await flushEventPrintSheets(host);
  window.print();
  return true;
}

/** Loads the custom element module for an event workspace tab (and prefetches its print sheet). */
export async function ensureEventTabLoaded(
  tab: EventWorkspaceTab,
  retryOptions?: LazyLoadRetryOptions,
): Promise<void> {
  const key = getEventTabLazyKey(tab);
  const printKey = getEventPrintLazyKey(getEventPrintTargetForTab(tab));
  if (key) {
    await loadOnce(key, () => EVENT_LAZY_LOADERS[key](), retryOptions);
  }
  prefetchOnHover(printKey, () => EVENT_LAZY_LOADERS[printKey](), retryOptions);
}

/** Loads the custom element module for `<sm-advancing-packet-modal>`. */
export async function ensureAdvancingModalLoaded(
  retryOptions?: LazyLoadRetryOptions,
): Promise<void> {
  await loadOnce('modal:advancing', () => EVENT_LAZY_LOADERS['modal:advancing'](), retryOptions);
}

/** Loads the custom element module(s) required for the requested event print target. */
export async function ensureEventPrintTargetLoaded(
  target: EventPrintTarget,
  retryOptions?: LazyLoadRetryOptions,
): Promise<void> {
  const key = getEventPrintLazyKey(target);
  await loadOnce(key, () => EVENT_LAZY_LOADERS[key](), retryOptions);
}

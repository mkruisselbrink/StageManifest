// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Lit `ReactiveController` synchronizing a view's filter/search/sort/tab state
 * into the current URL query string via `replaceRoute()` with optional search
 * debouncing and automatic flush on disconnect.
 */

import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { buildPathWithParams, registerPendingUrlSync, replaceRoute } from './router.js';

export type UrlParamEntries = Readonly<Record<string, string | boolean | undefined | null>>;

/** Keeps a view's active filters/sorts/tabs mirrored in `window.location.search`. */
export class UrlQuerySyncController implements ReactiveController {
  private readonly pathname: string;
  private readonly getEntries: () => UrlParamEntries;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private pending = false;
  private unregisterFlusher: (() => void) | null = null;

  private readonly flushIfPending = (): void => {
    if (!this.pending) return;
    this.syncNow();
  };

  constructor(host: ReactiveControllerHost, pathname: string, getEntries: () => UrlParamEntries) {
    this.pathname = pathname;
    this.getEntries = getEntries;
    host.addController(this);
  }

  public hostConnected(): void {
    this.unregisterFlusher = registerPendingUrlSync(this.flushIfPending);
  }

  public hostDisconnected(): void {
    this.unregisterFlusher?.();
    this.unregisterFlusher = null;
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.pending) {
      this.pending = false;
      this.writeNow();
    }
  }

  /** Immediately writes current filter entries to the URL if still on `pathname`. */
  public syncNow(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.pending = false;
    this.writeNow();
  }

  /** Schedules a debounced URL write (for text search inputs), flushed on disconnect. */
  public syncDebounced(delayMs = 200): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
    }
    this.pending = true;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.pending = false;
      this.writeNow();
    }, delayMs);
  }

  private writeNow(): void {
    if (typeof window === 'undefined' || window.location.pathname !== this.pathname) return;
    replaceRoute(buildPathWithParams(this.pathname, this.getEntries()));
  }
}

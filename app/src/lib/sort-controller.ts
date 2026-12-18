// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Lit `ReactiveController` managing single-column table sort key, direction,
 * toggle behavior, and WAI-ARIA `aria-sort` values.
 */

import type { ReactiveController, ReactiveControllerHost } from 'lit';

/** Sort order direction. */
export type SortDirection = 'asc' | 'desc';

/** Reusable table-sorting controller for Lit view components. */
export class SortController<K extends string> implements ReactiveController {
  public key: K;
  public dir: SortDirection;

  private readonly host: ReactiveControllerHost;
  private readonly defaultDirForKey?: (key: K) => SortDirection;

  constructor(
    host: ReactiveControllerHost,
    initialKey: K,
    initialDir: SortDirection = 'asc',
    options?: { readonly defaultDirForKey?: (key: K) => SortDirection },
  ) {
    this.host = host;
    this.key = initialKey;
    this.dir = initialDir;
    this.defaultDirForKey = options?.defaultDirForKey;
    host.addController(this);
  }

  public hostConnected(): void {
    // No external listeners required; state changes drive host.requestUpdate().
  }

  /** Toggles direction if `nextKey` is active, otherwise switches to `nextKey`. */
  public toggle(nextKey: K): void {
    if (this.key === nextKey) {
      this.dir = this.dir === 'asc' ? 'desc' : 'asc';
    } else {
      this.key = nextKey;
      this.dir = this.defaultDirForKey ? this.defaultDirForKey(nextKey) : 'asc';
    }
    this.host.requestUpdate();
  }

  /** Returns the WAI-ARIA `aria-sort` attribute value for column `col`. */
  public ariaSort(col: K): 'ascending' | 'descending' | 'none' {
    if (this.key !== col) return 'none';
    return this.dir === 'asc' ? 'ascending' : 'descending';
  }

  /** Returns `' ▲'` / `' ▼'` when `col` is the active sort column, otherwise `''`. */
  public arrow(col: K): string {
    if (this.key !== col) return '';
    return this.dir === 'asc' ? ' ▲' : ' ▼';
  }

  /** Returns `+1` for ascending or `-1` for descending comparator multiplication. */
  public factor(): 1 | -1 {
    return this.dir === 'asc' ? 1 : -1;
  }
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Lit `ReactiveController` owning SPA route state, admin-route guards,
 * lazy chunk loading with race/error protection, and idle prefetching.
 */

import type { AppStateSnapshot } from '@stagemanifest/state';
import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { parseAppRoute, type AppRoute } from './router.js';
import { isRouteLoaded, loadRouteChunk, prefetchRoute, ROUTES } from './routes.js';

const IDLE_PREFETCH_ROUTES: readonly AppRoute['name'][] = [
  'dashboard',
  'catalog',
  'assets',
  'events',
];

/** Reactive controller managing lazy-loaded SPA routes for `<sm-app>`. */
export class RouteLoaderController implements ReactiveController {
  public route: AppRoute = parseAppRoute(window.location.pathname, window.location.search);
  public loading = false;
  public loadError = '';

  private readonly host: ReactiveControllerHost;
  private readonly getState: () => AppStateSnapshot | null;
  private readonly onNavigateReset: () => void;
  private navSeq = 0;
  private idlePrefetchScheduled = false;

  private readonly onRouteChange = (): void => {
    this.onNavigateReset();
    void this.activate(parseAppRoute(window.location.pathname, window.location.search));
  };

  constructor(
    host: ReactiveControllerHost,
    options: {
      readonly getState: () => AppStateSnapshot | null;
      readonly onNavigateReset: () => void;
    },
  ) {
    this.host = host;
    this.getState = options.getState;
    this.onNavigateReset = options.onNavigateReset;
    host.addController(this);
  }

  public hostConnected(): void {
    window.addEventListener('popstate', this.onRouteChange);
    window.addEventListener('sm-navigate', this.onRouteChange);
    void this.activate(this.route);
  }

  public hostDisconnected(): void {
    window.removeEventListener('popstate', this.onRouteChange);
    window.removeEventListener('sm-navigate', this.onRouteChange);
  }

  /** Re-checks admin guards and schedules idle prefetch when auth state settles. */
  public handleStateChange(next: AppStateSnapshot): void {
    if (next.authLoading || (!next.authenticated && !next.offlineMode)) return;
    this.scheduleIdlePrefetch();
    const def = ROUTES[this.route.name];
    if ('adminOnly' in def && def.adminOnly && !this.isAdmin(next)) {
      window.history.replaceState({}, '', '/');
      void this.activate({ name: 'dashboard' });
    }
  }

  /** Resolves admin guards, loads the route chunk, and commits `route` if still current. */
  public async activate(candidate: AppRoute): Promise<void> {
    let target = candidate;
    const state = this.getState();
    const def = ROUTES[target.name];
    if (
      'adminOnly' in def &&
      def.adminOnly &&
      state &&
      !state.authLoading &&
      !this.isAdmin(state)
    ) {
      window.history.replaceState({}, '', '/');
      target = { name: 'dashboard' };
    }

    const seq = ++this.navSeq;
    this.loadError = '';
    if (!isRouteLoaded(target.name)) {
      this.loading = true;
      this.host.requestUpdate();
      try {
        await loadRouteChunk(target.name);
      } catch {
        if (seq !== this.navSeq) return;
        this.loading = false;
        this.loadError =
          'Unable to load this view. A newer version of StageManifest may be available.';
        this.host.requestUpdate();
        return;
      }
    }
    if (seq !== this.navSeq) return;
    this.route = target;
    this.loading = false;
    this.host.requestUpdate();
  }

  private isAdmin(s: AppStateSnapshot): boolean {
    return s.user?.role === 'admin' && !s.offlineMode;
  }

  private scheduleIdlePrefetch(): void {
    if (this.idlePrefetchScheduled) return;
    this.idlePrefetchScheduled = true;
    const run = () => {
      for (const name of IDLE_PREFETCH_ROUTES) {
        prefetchRoute(name);
      }
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    };
    if (typeof w.requestIdleCallback === 'function') {
      w.requestIdleCallback(run, { timeout: 2000 });
    } else {
      window.setTimeout(run, 800);
    }
  }
}

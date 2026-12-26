// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Lit `ReactiveController` owning SPA route state, admin-route guards,
 * lazy chunk loading with race/error protection, and idle prefetching.
 */

import type { AppStateSnapshot } from '@stagemanifest/state';
import type { ReactiveController, ReactiveControllerHost } from 'lit';
import {
  clearLazyLoadEntry,
  prefetchIdle,
  resolveLazyFallbackMessage,
  type LazyLoadRetryOptions,
} from 'stagebus/ui/lazy-load';
import { getCurrentHistoryScrollY, parseAppRoute, replaceRoute, type AppRoute } from './router.js';
import { isRouteLoaded, loadRouteChunk, ROUTES } from './routes.js';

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
  private readonly retryOptions?: LazyLoadRetryOptions;
  private navSeq = 0;
  private idlePrefetchScheduled = false;
  private readonly cancelIdlePrefetches: Array<() => void> = [];
  private failedRoute: AppRoute | null = null;

  private lastPathname = window.location.pathname;

  private readonly onForwardNavigate = (): void => {
    const nextPathname = window.location.pathname;
    const pathnameChanged = nextPathname !== this.lastPathname;
    this.lastPathname = nextPathname;
    this.onNavigateReset();
    void this.activate(parseAppRoute(nextPathname, window.location.search)).then(() => {
      if (pathnameChanged && typeof window.scrollTo === 'function') {
        window.scrollTo(0, 0);
      }
    });
  };

  private readonly onPopState = (): void => {
    this.lastPathname = window.location.pathname;
    const savedScrollY = getCurrentHistoryScrollY();
    this.onNavigateReset();
    void this.activate(parseAppRoute(window.location.pathname, window.location.search)).then(
      async () => {
        if (savedScrollY === null || typeof window.scrollTo !== 'function') return;
        await this.host.updateComplete;
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(() => window.scrollTo(0, savedScrollY));
        } else {
          window.scrollTo(0, savedScrollY);
        }
      },
    );
  };

  constructor(
    host: ReactiveControllerHost,
    options: {
      readonly getState: () => AppStateSnapshot | null;
      readonly onNavigateReset: () => void;
      readonly retry?: LazyLoadRetryOptions;
    },
  ) {
    this.host = host;
    this.getState = options.getState;
    this.onNavigateReset = options.onNavigateReset;
    this.retryOptions = options.retry;
    host.addController(this);
  }

  public hostConnected(): void {
    this.lastPathname = window.location.pathname;
    this.route = parseAppRoute(window.location.pathname, window.location.search);
    window.addEventListener('popstate', this.onPopState);
    window.addEventListener('sm-navigate', this.onForwardNavigate);
    void this.activate(this.route);
  }

  public hostDisconnected(): void {
    window.removeEventListener('popstate', this.onPopState);
    window.removeEventListener('sm-navigate', this.onForwardNavigate);
    for (const cancel of this.cancelIdlePrefetches) {
      cancel();
    }
    this.cancelIdlePrefetches.length = 0;
    this.idlePrefetchScheduled = false;
  }

  /** Re-checks admin guards and schedules idle prefetch when auth state settles. */
  public handleStateChange(next: AppStateSnapshot): void {
    if (next.authLoading || (!next.authenticated && !next.offlineMode)) return;
    this.scheduleIdlePrefetch();
    const def = ROUTES[this.route.name];
    if ('adminOnly' in def && def.adminOnly && !this.isAdmin(next)) {
      replaceRoute('/');
      void this.activate({ name: 'dashboard' });
    }
  }

  /** Retries loading the most recently failed route chunk. */
  public async retry(): Promise<void> {
    const target = this.failedRoute ?? this.route;
    clearLazyLoadEntry(`route:${target.name}`);
    await this.activate(target);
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
      replaceRoute('/');
      target = { name: 'dashboard' };
    }

    const seq = ++this.navSeq;
    this.loadError = '';
    this.failedRoute = null;
    if (!isRouteLoaded(target.name)) {
      this.loading = true;
      this.host.requestUpdate();
      try {
        await loadRouteChunk(target.name, this.retryOptions);
      } catch {
        if (seq !== this.navSeq) return;
        this.loading = false;
        this.failedRoute = target;
        this.loadError = resolveLazyFallbackMessage();
        this.host.requestUpdate();
        return;
      }
    }
    if (seq !== this.navSeq) return;
    this.route = target;
    this.loading = false;
    this.failedRoute = null;
    this.host.requestUpdate();
  }

  private isAdmin(s: AppStateSnapshot): boolean {
    return s.user?.role === 'admin' && !s.offlineMode;
  }

  private scheduleIdlePrefetch(): void {
    if (this.idlePrefetchScheduled) return;
    this.idlePrefetchScheduled = true;
    for (const name of IDLE_PREFETCH_ROUTES) {
      this.cancelIdlePrefetches.push(
        prefetchIdle(`route:${name}`, () => ROUTES[name].load(), {
          timeoutMs: 2000,
          retry: this.retryOptions,
        }),
      );
    }
  }
}

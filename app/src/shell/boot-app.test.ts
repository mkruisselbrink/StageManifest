// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * `happy-dom` tests for Share <-> App `popstate` transitions (`bootAppShell` +
 * `RouteLoaderController` re-mounting) and `vite:preloadError` fallback banner on `<sm-app>`.
 */

import { DEFAULT_AUTO_TAG_FORMAT } from '@stagemanifest/core';
import { AppStateStore, type AppStateSnapshot } from '@stagemanifest/state';
import { PRELOAD_OFFLINE_MESSAGE, SW_UPDATE_READY_MESSAGE } from 'stagebus/ui/controllers';
import { clearLazyLoadEntry, LAZY_LOAD_FALLBACK_MESSAGE } from 'stagebus/ui/lazy-load';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROUTES } from '../routing/routes.js';
import { bootAppShell, resetBootAppForTests } from './boot-app.js';
import './sm-app.js';
import { SHELL_LAZY_LOADERS, type SmApp } from './sm-app.js';

function createMockSnapshot(): AppStateSnapshot {
  return {
    authLoading: false,
    authenticated: true,
    hasUsers: true,
    user: { id: 'u1', email: 'tech@example.com', name: 'Tech', role: 'admin' },
    instanceCurrency: 'USD',
    instanceTimezone: 'UTC',
    companyName: 'StageCo',
    autoTagFormat: DEFAULT_AUTO_TAG_FORMAT,
    offlineMode: false,
    pinnedEventIds: [],
    categories: [],
    manufacturers: [],
    suppliers: [],
    locations: [],
    signalTypes: [],
    connectorTypes: [],
    standTypes: [],
    wirelessFamilies: [],
    models: [],
    allModels: [],
    units: [],
    bulkStock: [],
    kits: [],
    kitItems: [],
    issues: [],
    events: [],
    pendingEnrichmentCount: 0,
    unitSystem: 'imperial',
    theme: 'light',
    lastSyncedAt: null,
  };
}

describe('bootAppShell & <sm-app> resilience', () => {
  let origMatchMedia: unknown;

  beforeEach(() => {
    resetBootAppForTests();
    for (const name of Object.keys(ROUTES)) {
      clearLazyLoadEntry(`route:${name}`);
    }
    for (const key of Object.keys(SHELL_LAZY_LOADERS)) {
      clearLazyLoadEntry(key);
    }
    origMatchMedia = window.matchMedia;
    (window as unknown as { matchMedia: unknown }).matchMedia = vi.fn().mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    localStorage.setItem('sm-theme', JSON.stringify('light'));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
    localStorage.clear();
    window.history.replaceState({}, '', '/');
    (window as unknown as { matchMedia: unknown }).matchMedia = origMatchMedia;
  });

  it('re-mounts <sm-app> on /share/tok1 -> / -> /share/tok1 -> /events and activates /events', async () => {
    const initSpy = vi.spyOn(AppStateStore.prototype, 'init').mockResolvedValue(undefined);
    vi.spyOn(AppStateStore.prototype, 'getSnapshot').mockReturnValue(createMockSnapshot());
    const dashLoadSpy = vi.spyOn(ROUTES.dashboard, 'load').mockResolvedValue({});
    const eventsLoadSpy = vi.spyOn(ROUTES.events, 'load').mockResolvedValue({});

    // 1. Initial load on /share/tok1
    window.history.replaceState({}, '', '/share/tok1');
    const share1 = document.createElement('sm-share-view');
    document.body.replaceChildren(share1);
    expect(document.querySelector('sm-app')).toBeNull();

    // 2. Popstate to /
    window.history.replaceState({}, '', '/');
    bootAppShell();
    const app1 = document.querySelector('sm-app') as SmApp;
    expect(app1).toBeTruthy();
    expect(initSpy).toHaveBeenCalledTimes(1);
    await app1.updateComplete;
    expect(dashLoadSpy).toHaveBeenCalledTimes(1);

    // 3. Popstate back to /share/tok1 (replaces <sm-app> with <sm-share-view>)
    window.history.replaceState({}, '', '/share/tok1');
    const share2 = document.createElement('sm-share-view');
    app1.replaceWith(share2);
    expect(document.querySelector('sm-app')).toBeNull();

    // 4. Popstate to /events: bootAppShell re-mounts <sm-app> reusing store and activating /events
    window.history.replaceState({}, '', '/events');
    bootAppShell();
    const app2 = document.querySelector('sm-app') as SmApp;
    expect(app2).toBeTruthy();
    expect(app2.store).toBe(app1.store);
    expect(initSpy).toHaveBeenCalledTimes(1);
    await app2.updateComplete;
    await vi.waitFor(() => {
      expect(eventsLoadSpy).toHaveBeenCalledTimes(1);
      expect(app2.renderRoot.querySelector('sm-events-view')).toBeTruthy();
    });
  });

  it('shows update banner on vite:preloadError without a waiting SW and reloads on click', async () => {
    const reloadMock = vi.fn();
    const origLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        pathname: origLocation.pathname,
        search: origLocation.search,
        href: origLocation.href,
        origin: origLocation.origin,
        assign: origLocation.assign?.bind(origLocation),
        replace: origLocation.replace?.bind(origLocation),
        reload: reloadMock,
      },
    });

    try {
      const app = document.createElement('sm-app') as SmApp;
      app.store = {
        units: { listActivity: vi.fn().mockResolvedValue({ activity: [] }) },
        getSnapshot: () => createMockSnapshot(),
        subscribe: () => () => {},
        setTheme: vi.fn(),
        setUnitSystem: vi.fn(),
        logout: vi.fn().mockResolvedValue(undefined),
      } as unknown as AppStateStore;
      document.body.append(app);
      await app.updateComplete;

      expect(app.renderRoot.querySelector('[data-testid="btn-sw-reload"]')).toBeNull();

      const ev = new CustomEvent('vite:preloadError', { cancelable: true });
      window.dispatchEvent(ev);
      expect(ev.defaultPrevented).toBe(false);

      await app.updateComplete;
      const reloadBtn = app.renderRoot.querySelector<HTMLButtonElement>(
        '[data-testid="btn-sw-reload"]',
      );
      expect(reloadBtn).toBeTruthy();

      reloadBtn!.click();
      expect(reloadMock).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: origLocation,
      });
    }
  });

  it('lazy-loads stagebus/define/sbus-help-modal on Help button click', async () => {
    const app = document.createElement('sm-app') as SmApp;
    app.store = {
      units: { listActivity: vi.fn().mockResolvedValue({ activity: [] }) },
      getSnapshot: () => createMockSnapshot(),
      subscribe: () => () => {},
      setTheme: vi.fn(),
      setUnitSystem: vi.fn(),
      logout: vi.fn().mockResolvedValue(undefined),
    } as unknown as AppStateStore;
    document.body.append(app);
    await app.updateComplete;

    const nav = app.renderRoot.querySelector('sm-app-nav');
    const helpBtn = nav?.shadowRoot?.querySelector<HTMLButtonElement>('[data-testid="btn-help"]');
    expect(helpBtn).toBeTruthy();
    helpBtn!.click();
    await app.updateComplete;

    await vi.waitFor(() => {
      expect(customElements.get('sbus-help-modal')).toBeDefined();
    });
    const helpModal = app.renderRoot.querySelector('sbus-help-modal') as HTMLElement & {
      open: boolean;
    };
    expect(helpModal).toBeTruthy();
    expect(helpModal.open).toBe(true);
  });

  it('renders route-load-fallback in <sm-app> when a route chunk rejects and recovers on Retry', async () => {
    const dashSpy = vi
      .spyOn(ROUTES.dashboard, 'load')
      .mockRejectedValueOnce(new Error('Offline'))
      .mockRejectedValueOnce(new Error('Offline'))
      .mockRejectedValueOnce(new Error('Offline'));

    const app = document.createElement('sm-app') as SmApp;
    app.store = {
      units: { listActivity: vi.fn().mockResolvedValue({ activity: [] }) },
      getSnapshot: () => createMockSnapshot(),
      subscribe: () => () => {},
      setTheme: vi.fn(),
      setUnitSystem: vi.fn(),
      logout: vi.fn().mockResolvedValue(undefined),
    } as unknown as AppStateStore;
    document.body.append(app);

    await vi.waitFor(
      () => {
        const fb = app.renderRoot.querySelector('[data-testid="route-load-fallback"]');
        expect(fb).toBeTruthy();
      },
      { timeout: 3000 },
    );

    const fb = app.renderRoot.querySelector('[data-testid="route-load-fallback"]')!;
    expect(fb.textContent).toContain(LAZY_LOAD_FALLBACK_MESSAGE);

    const retryBtn = fb.querySelector<HTMLButtonElement>('[data-testid="lazy-retry-btn"]')!;
    retryBtn.click();

    await vi.waitFor(
      () => {
        expect(dashSpy).toHaveBeenCalledTimes(4);
        expect(app.renderRoot.querySelector('[data-testid="route-load-fallback"]')).toBeNull();
        expect(app.renderRoot.querySelector('sm-dashboard-view')).toBeTruthy();
      },
      { timeout: 3000 },
    );
  });

  it('closes help modal and shows error toast when an in-flight hover prefetch rejects after click', async () => {
    vi.spyOn(SHELL_LAZY_LOADERS, 'help-modal')
      .mockRejectedValueOnce(new Error('Chunk fetch error'))
      .mockRejectedValueOnce(new Error('Chunk fetch error'))
      .mockRejectedValueOnce(new Error('Chunk fetch error'));

    const app = document.createElement('sm-app') as SmApp;
    app.store = {
      units: { listActivity: vi.fn().mockResolvedValue({ activity: [] }) },
      getSnapshot: () => createMockSnapshot(),
      subscribe: () => () => {},
      setTheme: vi.fn(),
      setUnitSystem: vi.fn(),
      logout: vi.fn().mockResolvedValue(undefined),
    } as unknown as AppStateStore;
    document.body.append(app);
    await app.updateComplete;

    const nav = app.renderRoot.querySelector('sm-app-nav')!;
    const helpBtn = nav.shadowRoot!.querySelector<HTMLButtonElement>('[data-testid="btn-help"]')!;

    // Trigger in-flight hover prefetch, then click Help before it settles
    helpBtn.dispatchEvent(new PointerEvent('pointerenter', { bubbles: true, composed: true }));
    helpBtn.click();

    await vi.waitFor(
      () => {
        const toast = app.renderRoot.querySelector('sm-toast') as HTMLElement & {
          message?: string;
          variant?: string;
        };
        expect(toast?.message).toBe(LAZY_LOAD_FALLBACK_MESSAGE);
        expect(toast?.variant).toBe('error');
      },
      { timeout: 3000 },
    );
    await app.updateComplete;
    const helpModal = app.renderRoot.querySelector('sbus-help-modal') as HTMLElement & {
      open?: boolean;
    };
    expect(Boolean(helpModal?.open)).toBe(false);
  });

  it('shows preload-offline-banner on offline vite:preloadError, dismisses, and clears on online', async () => {
    const origOnLineDesc = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine');
    Object.defineProperty(Navigator.prototype, 'onLine', {
      configurable: true,
      get: () => false,
    });
    try {
      const app = document.createElement('sm-app') as SmApp;
      app.store = {
        units: { listActivity: vi.fn().mockResolvedValue({ activity: [] }) },
        getSnapshot: () => createMockSnapshot(),
        subscribe: () => () => {},
        setTheme: vi.fn(),
        setUnitSystem: vi.fn(),
        logout: vi.fn().mockResolvedValue(undefined),
      } as unknown as AppStateStore;
      document.body.append(app);
      await app.updateComplete;

      const ev = new CustomEvent('vite:preloadError', { cancelable: true });
      window.dispatchEvent(ev);
      expect(ev.defaultPrevented).toBe(false);
      await app.updateComplete;

      expect(app.renderRoot.querySelector('[data-testid="btn-sw-reload"]')).toBeNull();
      const banner = app.renderRoot.querySelector('[data-testid="preload-offline-banner"]');
      expect(banner).toBeTruthy();
      expect(banner?.getAttribute('message')).toBe(PRELOAD_OFFLINE_MESSAGE);

      const dismissBtn = app.renderRoot.querySelector<HTMLButtonElement>(
        '[data-testid="btn-preload-offline-dismiss"]',
      )!;
      dismissBtn.click();
      await app.updateComplete;
      expect(app.renderRoot.querySelector('[data-testid="preload-offline-banner"]')).toBeNull();

      Object.defineProperty(Navigator.prototype, 'onLine', {
        configurable: true,
        get: () => true,
      });
      window.dispatchEvent(new Event('online'));
      await app.updateComplete;
      expect(app.renderRoot.querySelector('[data-testid="preload-offline-banner"]')).toBeNull();
    } finally {
      if (origOnLineDesc) {
        Object.defineProperty(Navigator.prototype, 'onLine', origOnLineDesc);
      }
    }
  });

  it('renders help-modal-fallback with btn-help-apply-update when swUpdateReady is true and help fails to load', async () => {
    const reloadMock = vi.fn();
    const origLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        pathname: origLocation.pathname,
        search: origLocation.search,
        href: origLocation.href,
        origin: origLocation.origin,
        assign: origLocation.assign?.bind(origLocation),
        replace: origLocation.replace?.bind(origLocation),
        reload: reloadMock,
      },
    });
    try {
      vi.spyOn(SHELL_LAZY_LOADERS, 'help-modal')
        .mockRejectedValueOnce(new Error('Stale hash'))
        .mockRejectedValueOnce(new Error('Stale hash'))
        .mockRejectedValueOnce(new Error('Stale hash'));

      const app = document.createElement('sm-app') as SmApp;
      app.store = {
        units: { listActivity: vi.fn().mockResolvedValue({ activity: [] }) },
        getSnapshot: () => createMockSnapshot(),
        subscribe: () => () => {},
        setTheme: vi.fn(),
        setUnitSystem: vi.fn(),
        logout: vi.fn().mockResolvedValue(undefined),
      } as unknown as AppStateStore;
      document.body.append(app);
      await app.updateComplete;

      // Mark swUpdateReady via online vite:preloadError
      window.dispatchEvent(new CustomEvent('vite:preloadError', { cancelable: true }));
      await app.updateComplete;
      expect(app.renderRoot.querySelector('[data-testid="btn-sw-reload"]')).toBeTruthy();

      // Click Help button -> fails -> renders #help-modal-fallback with #btn-help-apply-update
      const nav = app.renderRoot.querySelector('sm-app-nav')!;
      const helpBtn = nav.shadowRoot!.querySelector<HTMLButtonElement>('[data-testid="btn-help"]')!;
      helpBtn.click();

      await vi.waitFor(
        () => {
          const fallbackDialog = app.renderRoot.querySelector(
            '[data-testid="help-modal-fallback"]',
          );
          expect(fallbackDialog).toBeTruthy();
        },
        { timeout: 3000 },
      );

      const fallbackDialog = app.renderRoot.querySelector('[data-testid="help-modal-fallback"]')!;
      expect(fallbackDialog.textContent).toContain(SW_UPDATE_READY_MESSAGE);
      const applyBtn = fallbackDialog.querySelector<HTMLButtonElement>(
        '[data-testid="btn-help-apply-update"]',
      );
      expect(applyBtn).toBeTruthy();
      applyBtn!.click();
      expect(reloadMock).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: origLocation,
      });
    }
  });
});

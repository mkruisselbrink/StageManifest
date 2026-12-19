// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Unit tests for `RouteLoaderController` and `routes.ts` verifying `stagebus/ui/lazy-load`
 * error fallback, retry recovery, and URL re-parsing on `hostConnected()`.
 */

import type { ReactiveControllerHost } from 'lit';
import {
  clearLazyLoadEntry,
  LAZY_LOAD_FALLBACK_MESSAGE,
  LAZY_LOAD_OFFLINE_MESSAGE,
} from 'stagebus/ui/lazy-load';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RouteLoaderController } from './route-controller.js';
import { ROUTES } from './routes.js';

describe('RouteLoaderController lazy-load resilience', () => {
  beforeEach(() => {
    clearLazyLoadEntry('route:dashboard');
    clearLazyLoadEntry('route:catalog');
    clearLazyLoadEntry('route:events');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState({}, '', '/');
  });

  it('surfaces fallback error when a route chunk rejects and recovers on retry()', async () => {
    const loadSpy = vi
      .spyOn(ROUTES.catalog, 'load')
      .mockRejectedValueOnce(new Error('Chunk 404'))
      .mockResolvedValueOnce({});

    const host: ReactiveControllerHost = {
      addController: vi.fn(),
      removeController: vi.fn(),
      requestUpdate: vi.fn(),
      updateComplete: Promise.resolve(true),
    };

    const controller = new RouteLoaderController(host, {
      getState: () => null,
      onNavigateReset: vi.fn(),
      retry: { maxRetries: 0, baseDelayMs: 0 },
    });

    await controller.activate({ name: 'catalog' });
    expect(controller.loading).toBe(false);
    expect(controller.loadError).toBe(LAZY_LOAD_FALLBACK_MESSAGE);
    expect(controller.route.name).toBe('dashboard');
    expect(loadSpy).toHaveBeenCalledTimes(1);

    await controller.retry();
    expect(controller.loading).toBe(false);
    expect(controller.loadError).toBe('');
    expect(controller.route.name).toBe('catalog');
    expect(loadSpy).toHaveBeenCalledTimes(2);
  });

  it('re-parses window.location on hostConnected()', async () => {
    vi.spyOn(ROUTES.events, 'load').mockResolvedValue({});

    const host: ReactiveControllerHost = {
      addController: vi.fn(),
      removeController: vi.fn(),
      requestUpdate: vi.fn(),
      updateComplete: Promise.resolve(true),
    };

    window.history.replaceState({}, '', '/');
    const controller = new RouteLoaderController(host, {
      getState: () => null,
      onNavigateReset: vi.fn(),
      retry: { maxRetries: 0, baseDelayMs: 0 },
    });
    expect(controller.route.name).toBe('dashboard');

    window.history.replaceState({}, '', '/events');
    controller.hostConnected();
    await new Promise((r) => setTimeout(r, 0));
    expect(controller.route.name).toBe('events');
    controller.hostDisconnected();
  });

  it('surfaces LAZY_LOAD_OFFLINE_MESSAGE when navigator.onLine is false and route chunk rejects', async () => {
    const origOnLineDesc = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine');
    Object.defineProperty(Navigator.prototype, 'onLine', {
      configurable: true,
      get: () => false,
    });
    try {
      vi.spyOn(ROUTES.catalog, 'load').mockRejectedValueOnce(new Error('Offline'));
      const host: ReactiveControllerHost = {
        addController: vi.fn(),
        removeController: vi.fn(),
        requestUpdate: vi.fn(),
        updateComplete: Promise.resolve(true),
      };
      const controller = new RouteLoaderController(host, {
        getState: () => null,
        onNavigateReset: vi.fn(),
        retry: { maxRetries: 0, baseDelayMs: 0 },
      });

      await controller.activate({ name: 'catalog' });
      expect(controller.loadError).toBe(LAZY_LOAD_OFFLINE_MESSAGE);
      expect(controller.route.name).toBe('dashboard');
    } finally {
      if (origOnLineDesc) {
        Object.defineProperty(Navigator.prototype, 'onLine', origOnLineDesc);
      }
    }
  });
});

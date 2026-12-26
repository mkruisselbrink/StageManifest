// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Unit tests for `router.ts` covering URL query-param parsing across all filtered
 * views, `buildPathWithParams`, `history.state.smNav` preservation across
 * `replaceRoute`, contextual `getBackTarget`/`navigateBack`, pending URL sync
 * flush before navigation, and scroll position stashing.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildPathWithParams,
  getBackTarget,
  getCurrentHistoryScrollY,
  getNavHistoryState,
  navigateBack,
  navigateTo,
  parseAppRoute,
  registerPendingUrlSync,
  replaceRoute,
} from './router.js';

describe('StageManifest router & contextual back navigation', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState({}, '', '/');
  });

  it('parses full filter, search, spec facet, and sort query params across all filtered views', () => {
    expect(
      parseAppRoute(
        '/catalog',
        '?category=cat-1&manufacturer=mfr-2&q=sm58&tracking=serialized&missingWeight=1&missingCost=1&containers=1&spec.pattern=cardioid&sort=cost&dir=desc',
      ),
    ).toEqual({
      name: 'catalog',
      categoryId: 'cat-1',
      manufacturerId: 'mfr-2',
      standType: undefined,
      signalType: undefined,
      connectorType: undefined,
      q: 'sm58',
      tracking: 'serialized',
      missingWeight: true,
      missingCost: true,
      containers: true,
      specFacets: { pattern: 'cardioid' },
      sort: 'cost',
      dir: 'desc',
    });

    expect(
      parseAppRoute(
        '/assets',
        '?category=cat-1&status=ready&q=mic&nesting=nested&sort=model&dir=asc',
      ),
    ).toEqual({
      name: 'assets',
      categoryId: 'cat-1',
      status: 'ready',
      locationId: undefined,
      supplierId: undefined,
      q: 'mic',
      nesting: 'nested',
      sort: 'model',
      dir: 'asc',
    });

    expect(
      parseAppRoute(
        '/bulk',
        '?holder=loc:loc-1&type=consumable&q=tape&hideZero=1&sort=qty&dir=desc',
      ),
    ).toEqual({
      name: 'bulk',
      locationId: undefined,
      holder: 'loc:loc-1',
      type: 'consumable',
      q: 'tape',
      hideZero: true,
      sort: 'qty',
      dir: 'desc',
    });

    expect(parseAppRoute('/events', '?kind=gig&q=festival')).toEqual({
      name: 'events',
      kind: 'gig',
      q: 'festival',
    });
    expect(parseAppRoute('/issues', '?status=resolved&severity=blocking&q=xlr')).toEqual({
      name: 'issues',
      status: 'resolved',
      severity: 'blocking',
      q: 'xlr',
    });
    expect(parseAppRoute('/containers', '?q=rack')).toEqual({ name: 'containers', q: 'rack' });
    expect(parseAppRoute('/rf', '?event=ev-1')).toEqual({ name: 'rf', eventId: 'ev-1' });
    expect(parseAppRoute('/taxonomy', '?tab=locations&q=bay')).toEqual({
      name: 'taxonomy',
      tab: 'locations',
      q: 'bay',
    });
  });

  it('builds clean query strings omitting empty, false, and undefined values', () => {
    expect(
      buildPathWithParams('/catalog', {
        category: 'mics',
        q: '',
        missingWeight: false,
        missingCost: true,
        sort: undefined,
      }),
    ).toBe('/catalog?category=mics&missingCost=1');

    expect(buildPathWithParams('/catalog', { q: '', missingCost: false })).toBe('/catalog');
  });

  it('tracks in-app origin across navigateTo, preserves smNav across replaceRoute, and pops via history.back()', () => {
    // Direct deep link has no smNav -> fallback
    window.history.replaceState({}, '', '/models/m-direct');
    expect(getBackTarget('/catalog', 'Catalog')).toEqual({
      label: 'Catalog',
      canPop: false,
      fallbackPath: '/catalog',
    });

    // Navigate from filtered Catalog -> Model Detail -> switch tab via replaceRoute
    window.history.replaceState({}, '', '/catalog?category=mics&q=shure');
    navigateTo('/models/m-1');

    expect(getNavHistoryState()).toEqual({
      idx: 1,
      fromPath: '/catalog?category=mics&q=shure',
      fromLabel: 'Catalog',
      scrollY: undefined,
    });
    expect(getBackTarget('/catalog', 'Catalog')).toEqual({
      label: 'Catalog',
      canPop: true,
      fallbackPath: '/catalog',
    });

    // replaceRoute must preserve smNav metadata
    replaceRoute('/models/m-1?tab=units');
    expect(window.location.search).toBe('?tab=units');
    expect(getBackTarget('/catalog', 'Catalog')).toEqual({
      label: 'Catalog',
      canPop: true,
      fallbackPath: '/catalog',
    });

    // Navigate Model -> Unit
    navigateTo('/u/MIC-01');
    expect(getBackTarget('/assets', 'Assets')).toEqual({
      label: 'Model',
      canPop: true,
      fallbackPath: '/assets',
    });

    const backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    navigateBack('/assets');
    expect(backSpy).toHaveBeenCalledTimes(1);
  });

  it('respects listOnly option in navigateBack when previous route is a detail view', () => {
    window.history.replaceState({}, '', '/models/m-1');
    navigateTo('/u/MIC-01');

    const backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    navigateBack('/assets', { listOnly: true });
    expect(backSpy).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/assets');
  });

  it('flushes pending debounced URL sync callbacks before capturing fromPath in navigateTo', () => {
    window.history.replaceState({}, '', '/catalog');
    const unreg = registerPendingUrlSync(() => {
      replaceRoute('/catalog?q=sm58');
    });
    try {
      navigateTo('/models/m-1');
      expect(getNavHistoryState()?.fromPath).toBe('/catalog?q=sm58');
    } finally {
      unreg();
    }
  });

  it('stashes outgoing scrollY on the current history entry before navigating away', () => {
    const origScrollY = Object.getOwnPropertyDescriptor(window, 'scrollY');
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => 340 });
    try {
      window.history.replaceState({}, '', '/catalog');
      const replaceSpy = vi.spyOn(window.history, 'replaceState');
      navigateTo('/models/m-1');
      const stashedCall = replaceSpy.mock.calls.find(([, , url]) => url === '/catalog');
      expect(stashedCall?.[0]).toMatchObject({ smNav: { idx: 0, scrollY: 340 } });

      // Simulate returning to that state
      window.history.replaceState(stashedCall?.[0], '', '/catalog');
      expect(getCurrentHistoryScrollY()).toBe(340);
    } finally {
      if (origScrollY) {
        Object.defineProperty(window, 'scrollY', origScrollY);
      }
    }
  });
});

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * `happy-dom` unit tests for `app/src/main.ts` verifying the `sessionStorage`
 * `'sm:preload-reloaded'` once-flag reload guard, offline bypass, clearing on
 * successful mount, and `renderRootBootstrapFallback()` on chunk failure.
 */

import { LAZY_LOAD_FALLBACK_MESSAGE, LAZY_LOAD_OFFLINE_MESSAGE } from 'stagebus/ui/lazy-load';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const PRELOAD_RELOAD_KEY = 'sm:preload-reloaded';

describe('main.ts preload error guard and bootstrap fallback', () => {
  let origLocation: Location;
  let origOnLineDesc: PropertyDescriptor | undefined;
  let origAddListener: typeof window.addEventListener;
  const addedListeners: Array<{
    type: string;
    listener: EventListenerOrEventListenerObject;
    options?: boolean | AddEventListenerOptions;
  }> = [];

  beforeEach(() => {
    vi.resetModules();
    sessionStorage.clear();
    document.body.replaceChildren();
    document.getElementById('sm-root-tokens')?.remove();
    window.history.replaceState({}, '', '/');

    origLocation = window.location;
    origOnLineDesc = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine');
    origAddListener = window.addEventListener.bind(window);
    window.addEventListener = ((
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions,
    ) => {
      addedListeners.push({ type, listener, options });
      origAddListener(type, listener, options);
    }) as typeof window.addEventListener;
  });

  afterEach(() => {
    window.addEventListener = origAddListener;
    for (const entry of addedListeners.splice(0)) {
      window.removeEventListener(entry.type, entry.listener, entry.options);
    }
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: origLocation,
    });
    if (origOnLineDesc) {
      Object.defineProperty(Navigator.prototype, 'onLine', origOnLineDesc);
    }
    vi.doUnmock('./shell/boot-app.js');
    vi.restoreAllMocks();
    sessionStorage.clear();
    document.body.replaceChildren();
  });

  function mockReload(): ReturnType<typeof vi.fn> {
    const reloadMock = vi.fn();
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
    return reloadMock;
  }

  function setOnline(online: boolean): void {
    Object.defineProperty(Navigator.prototype, 'onLine', {
      configurable: true,
      get: () => online,
    });
  }

  it('clears sm:preload-reloaded on mount and skips reload guard once root has booted', async () => {
    const reloadMock = mockReload();
    setOnline(true);
    sessionStorage.setItem(PRELOAD_RELOAD_KEY, '1');

    vi.doMock('./shell/boot-app.js', () => ({
      bootAppShell: vi.fn(),
    }));

    await import('./main.js');
    await vi.waitFor(() => {
      expect(sessionStorage.getItem(PRELOAD_RELOAD_KEY)).toBeNull();
    });

    const evAfterBoot = new CustomEvent('vite:preloadError', { cancelable: true });
    window.dispatchEvent(evAfterBoot);
    expect(evAfterBoot.defaultPrevented).toBe(false);
    expect(reloadMock).not.toHaveBeenCalled();
  });

  it('reloads once on vite:preloadError before root boots even with static <sm-app> placeholder', async () => {
    const reloadMock = mockReload();
    setOnline(true);
    // Match app/index.html static un-upgraded placeholder element
    document.body.append(document.createElement('sm-app'));

    vi.doMock('./shell/boot-app.js', () => {
      throw new Error('Chunk load interrupted');
    });

    await import('./main.js');
    await vi.waitFor(() => {
      expect(document.body.querySelector('[role="alert"]')).toBeTruthy();
    });

    // First preloadError before root has booted reloads once and sets sm:preload-reloaded
    const ev1 = new CustomEvent('vite:preloadError', { cancelable: true });
    window.dispatchEvent(ev1);
    expect(ev1.defaultPrevented).toBe(true);
    expect(sessionStorage.getItem(PRELOAD_RELOAD_KEY)).toBe('1');
    expect(reloadMock).toHaveBeenCalledTimes(1);

    // Second preloadError while flag is still set must NOT preventDefault or reload again
    const ev2 = new CustomEvent('vite:preloadError', { cancelable: true });
    window.dispatchEvent(ev2);
    expect(ev2.defaultPrevented).toBe(false);
    expect(reloadMock).toHaveBeenCalledTimes(1);
  });

  it('does not reload when offline and renders offline bootstrap fallback when chunk import rejects', async () => {
    const reloadMock = mockReload();
    setOnline(false);

    vi.doMock('./shell/boot-app.js', () => {
      throw new Error('Failed to fetch dynamically imported module');
    });

    await import('./main.js');

    await vi.waitFor(() => {
      const alert = document.body.querySelector('[role="alert"]');
      expect(alert).toBeTruthy();
      expect(alert?.textContent).toContain(LAZY_LOAD_OFFLINE_MESSAGE);
    });

    const ev = new CustomEvent('vite:preloadError', { cancelable: true });
    window.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
    expect(sessionStorage.getItem(PRELOAD_RELOAD_KEY)).toBeNull();
    expect(reloadMock).not.toHaveBeenCalled();

    const reloadBtn = document.body.querySelector<HTMLButtonElement>('[role="alert"] button');
    expect(reloadBtn?.textContent).toBe('Reload');
    reloadBtn!.click();
    expect(reloadMock).toHaveBeenCalledTimes(1);
  });

  it('renders online bootstrap fallback when sm:preload-reloaded is already set and chunk fails', async () => {
    const reloadMock = mockReload();
    setOnline(true);
    sessionStorage.setItem(PRELOAD_RELOAD_KEY, '1');

    vi.doMock('./shell/boot-app.js', () => {
      throw new Error('Chunk 404 after reload');
    });

    await import('./main.js');

    await vi.waitFor(() => {
      const alert = document.body.querySelector('[role="alert"]');
      expect(alert).toBeTruthy();
      expect(alert?.textContent).toContain(LAZY_LOAD_FALLBACK_MESSAGE);
    });

    const ev = new CustomEvent('vite:preloadError', { cancelable: true });
    window.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
    expect(reloadMock).not.toHaveBeenCalled();
  });
});

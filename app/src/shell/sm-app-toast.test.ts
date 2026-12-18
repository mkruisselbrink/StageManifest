// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * `happy-dom` integration tests verifying `emitToast` + `<sm-app>` `ToastController` +
 * `announce()` (`document.ariaNotify`), including `sm-toast` binding, `sm-dismiss` clearing,
 * and `sm-modal-open` clearing.
 */

import { DEFAULT_AUTO_TAG_FORMAT } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import type { SmToast } from '@stagemanifest/ui/define/sm-toast';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emitToast } from '../lib/toast.js';
import './sm-app.js';
import type { SmApp } from './sm-app.js';
import '@stagemanifest/ui/define/sm-toast';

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

function createMockStore(snapshot: AppStateSnapshot): AppStateStore {
  return {
    client: {
      units: {
        listActivity: vi.fn().mockResolvedValue({ activity: [] }),
      },
    },
    getSnapshot: () => snapshot,
    subscribe: () => () => {},
    setTheme: vi.fn(),
    setUnitSystem: vi.fn(),
    logout: vi.fn().mockResolvedValue(undefined),
  } as unknown as AppStateStore;
}

describe('<sm-app> ToastController integration', () => {
  let origAriaNotify: unknown;
  let origMatchMedia: unknown;

  beforeEach(() => {
    origAriaNotify = (document as unknown as { ariaNotify?: unknown }).ariaNotify;
    origMatchMedia = window.matchMedia;
    (window as unknown as { matchMedia: unknown }).matchMedia = vi.fn().mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    localStorage.setItem('sm-theme', JSON.stringify('light'));
  });

  afterEach(() => {
    document.body.replaceChildren();
    localStorage.clear();
    if (origAriaNotify === undefined) {
      delete (document as unknown as { ariaNotify?: unknown }).ariaNotify;
    } else {
      (document as unknown as { ariaNotify?: unknown }).ariaNotify = origAriaNotify;
    }
    (window as unknown as { matchMedia: unknown }).matchMedia = origMatchMedia;
  });

  it('routes sm-toast into <sm-toast>, calls document.ariaNotify, and clears on sm-dismiss and sm-modal-open', async () => {
    const ariaNotifySpy = vi.fn();
    (document as unknown as { ariaNotify: unknown }).ariaNotify = ariaNotifySpy;

    const app = document.createElement('sm-app') as SmApp;
    app.store = createMockStore(createMockSnapshot());
    document.body.append(app);
    await app.updateComplete;

    const toastEl = app.renderRoot.querySelector<SmToast>('sm-toast')!;
    expect(toastEl).toBeTruthy();
    expect(toastEl.message).toBe('');

    const contentArea = app.renderRoot.querySelector('main')!;
    emitToast(contentArea, 'Saved item', 'success');
    await app.updateComplete;
    await toastEl.updateComplete;

    expect(toastEl.message).toBe('Saved item');
    expect(toastEl.variant).toBe('success');
    expect(toastEl.seq).toBe(1);
    expect(toastEl.durationMs).toBe(0);
    expect(ariaNotifySpy).toHaveBeenCalledWith('Saved item', { priority: 'normal' });

    // Dismissing clears ToastController state
    toastEl.dispatchEvent(new CustomEvent('sm-dismiss', { bubbles: true, composed: true }));
    await app.updateComplete;
    expect(toastEl.message).toBe('');

    // Error variant announces with high priority and clears on sm-modal-open
    emitToast(contentArea, 'Save failed', 'error');
    await app.updateComplete;
    await toastEl.updateComplete;

    expect(toastEl.message).toBe('Save failed');
    expect(toastEl.variant).toBe('error');
    expect(toastEl.seq).toBe(2);
    expect(ariaNotifySpy).toHaveBeenCalledWith('Save failed', { priority: 'high' });

    contentArea.dispatchEvent(new CustomEvent('sm-modal-open', { bubbles: true, composed: true }));
    await app.updateComplete;
    expect(toastEl.message).toBe('');
  });
});

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Authenticated PWA shell bootstrap (loaded for all non-`/share/:token` routes). */

import { registerServiceWorker, subscribeOnlineStatus } from '@stagemanifest/pwa/client';
import { AppStateStore } from '@stagemanifest/state';
import './sm-app.js';
import type { SmApp } from './sm-app.js';

let appStore: AppStateStore | null = null;
let swRegistered = false;

/** Resets module-level bootstrap state (intended for unit tests only). */
export function resetBootAppForTests(): void {
  appStore = null;
  swRegistered = false;
}

/** Initializes the offline-capable `AppStateStore`, service worker, and `<sm-app>` shell. */
export function bootAppShell(): void {
  if (!appStore) {
    appStore = new AppStateStore();
    subscribeOnlineStatus((online) => appStore?.setOnline(online));
    void appStore.init();
  }
  if (!swRegistered) {
    swRegistered = true;
    void registerServiceWorker('/sw.js');
  }

  let appEl = document.querySelector('sm-app') as SmApp | null;
  if (!appEl) {
    document.body.replaceChildren();
    appEl = document.createElement('sm-app') as SmApp;
    document.body.append(appEl);
  }
  appEl.store = appStore;
  if (appEl.isConnected) {
    appEl.requestUpdate();
  }
}

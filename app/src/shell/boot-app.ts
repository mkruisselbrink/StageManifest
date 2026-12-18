// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Authenticated PWA shell bootstrap (loaded for all non-`/share/:token` routes). */

import { registerServiceWorker, subscribeOnlineStatus } from '@stagemanifest/pwa/client';
import { AppStateStore } from '@stagemanifest/state';
import './sm-app.js';
import type { SmApp } from './sm-app.js';

let booted = false;

/** Initializes the offline-capable `AppStateStore`, service worker, and `<sm-app>` shell. */
export function bootAppShell(): void {
  if (booted) return;
  booted = true;

  const store = new AppStateStore();
  subscribeOnlineStatus((online) => store.setOnline(online));
  void registerServiceWorker('/sw.js');

  let appEl = document.querySelector('sm-app') as SmApp | null;
  if (!appEl) {
    document.body.replaceChildren();
    appEl = document.createElement('sm-app') as SmApp;
    document.body.append(appEl);
  }
  appEl.store = store;
  if (appEl.isConnected) {
    appEl.requestUpdate();
  }

  void store.init();
}

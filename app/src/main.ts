// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Application bootstrap for the StageManifest PWA. */

import './styles.css';
import '@stagemanifest/ui';
import { registerServiceWorker, subscribeOnlineStatus } from '@stagemanifest/pwa/client';
import { AppStateStore } from '@stagemanifest/state';
import { SmApp } from './sm-app.js';

const store = new AppStateStore();
subscribeOnlineStatus((online) => store.setOnline(online));
void registerServiceWorker('/sw.js');

const appEl = document.querySelector('sm-app') as SmApp | null;
if (appEl) {
  appEl.store = store;
  if (appEl.isConnected) {
    appEl.requestUpdate();
  }
}

void store.init();

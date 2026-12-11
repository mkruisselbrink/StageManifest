// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Application bootstrap for the StageManifest PWA. */

import './styles.css';
import { ROOT_TOKENS_CSS } from '@stagemanifest/ui';
import { registerServiceWorker, subscribeOnlineStatus } from '@stagemanifest/pwa/client';
import { AppStateStore } from '@stagemanifest/state';
import { SmApp } from './sm-app.js';

if (!document.getElementById('sm-root-tokens')) {
  const styleEl = document.createElement('style');
  styleEl.id = 'sm-root-tokens';
  styleEl.textContent = ROOT_TOKENS_CSS;
  document.head.prepend(styleEl);
}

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

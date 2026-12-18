// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Lightweight StageManifest entry bootstrap.
 * Branches on `/share/:token` before importing the authenticated PWA shell,
 * `AppStateStore`, or service worker so public share links load minimal JS.
 */

import './styles.css';
import { ROOT_TOKENS_CSS } from '@stagemanifest/ui/styles';
import type { SmShareView } from './features/share/sm-share-view.js';

if (!document.getElementById('sm-root-tokens')) {
  const styleEl = document.createElement('style');
  styleEl.id = 'sm-root-tokens';
  styleEl.textContent = ROOT_TOKENS_CSS;
  document.head.prepend(styleEl);
}

function parseShareToken(pathname: string): string | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const match = /^\/share\/([^/]+)$/.exec(clean);
  return match ? decodeURIComponent(match[1]) : null;
}

async function mountPublicShare(token: string): Promise<void> {
  await import('./features/share/sm-share-view.js');
  const existing = document.querySelector('sm-share-view') as SmShareView | null;
  if (existing) {
    existing.token = token;
    return;
  }
  const shareEl = document.createElement('sm-share-view') as SmShareView;
  shareEl.token = token;
  const host = document.querySelector('sm-app');
  if (host) {
    host.replaceWith(shareEl);
  } else {
    document.body.replaceChildren(shareEl);
  }
}

const initialShareToken = parseShareToken(window.location.pathname);

if (initialShareToken) {
  void mountPublicShare(initialShareToken);
  window.addEventListener('popstate', () => {
    const nextToken = parseShareToken(window.location.pathname);
    if (nextToken) {
      void mountPublicShare(nextToken);
    } else {
      void import('./shell/boot-app.js').then(({ bootAppShell }) => bootAppShell());
    }
  });
} else {
  void import('./shell/boot-app.js').then(({ bootAppShell }) => bootAppShell());
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Lightweight StageManifest entry bootstrap.
 * Branches on `/share/:token` before importing the authenticated PWA shell,
 * `AppStateStore`, or service worker so public share links load minimal JS.
 */

import './styles.css';
import { ROOT_TOKENS_CSS } from '@stagemanifest/ui/styles';
import { resolveLazyFallbackMessage, loadOnce } from 'stagebus/ui/lazy-load';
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

const PRELOAD_RELOAD_KEY = 'sm:preload-reloaded';

let rootNavSeq = 0;
let hasBootedRoot = false;

function clearPreloadReloadFlag(): void {
  try {
    sessionStorage.removeItem(PRELOAD_RELOAD_KEY);
  } catch {
    // Ignore unavailable sessionStorage (private mode / restricted context).
  }
}

function renderRootBootstrapFallback(): void {
  const wrap = document.createElement('div');
  wrap.setAttribute('role', 'alert');
  wrap.style.cssText =
    'padding:2rem;text-align:center;display:grid;gap:0.75rem;justify-items:center';
  const msg = document.createElement('span');
  msg.textContent = resolveLazyFallbackMessage();
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'Reload';
  btn.addEventListener('click', () => window.location.reload());
  wrap.append(msg, btn);
  document.body.replaceChildren(wrap);
}

async function mountPublicShare(token: string, seq: number): Promise<void> {
  await loadOnce('route:share', () => import('./features/share/sm-share-view.js'), {
    expectedTag: 'sm-share-view',
  });
  if (seq !== rootNavSeq) return;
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

async function syncRootViewForLocation(): Promise<void> {
  const seq = ++rootNavSeq;
  const nextToken = parseShareToken(window.location.pathname);
  try {
    if (nextToken) {
      await mountPublicShare(nextToken, seq);
      if (seq === rootNavSeq) {
        hasBootedRoot = true;
        clearPreloadReloadFlag();
      }
    } else {
      const { bootAppShell } = await import('./shell/boot-app.js');
      if (seq !== rootNavSeq) return;
      bootAppShell();
      hasBootedRoot = true;
      clearPreloadReloadFlag();
    }
  } catch {
    if (seq === rootNavSeq) renderRootBootstrapFallback();
  }
}

window.addEventListener('vite:preloadError', (ev) => {
  if (hasBootedRoot || customElements.get('sm-app')) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  let canReloadOnce = false;
  try {
    if (sessionStorage.getItem(PRELOAD_RELOAD_KEY) !== '1') {
      sessionStorage.setItem(PRELOAD_RELOAD_KEY, '1');
      canReloadOnce = true;
    }
  } catch {
    canReloadOnce = false;
  }
  if (!canReloadOnce) return;
  ev.preventDefault();
  window.location.reload();
});

window.addEventListener('popstate', () => {
  void syncRootViewForLocation();
});

void syncRootViewForLocation();

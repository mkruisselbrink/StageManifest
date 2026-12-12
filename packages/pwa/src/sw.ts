// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure URL classification helpers and cache bucket constants for
 * StageManifest's read-only venue offline PWA service worker (`app/public/sw.js`).
 */

/** Cache Storage bucket for static app-shell assets. */
export const SHELL_CACHE_NAME = 'sm-shell-v1';

/** Cache Storage bucket for explicitly pinned venue manuals and photos. */
export const MANUALS_CACHE_NAME = 'sm-manuals-v1';

/**
 * Returns `true` if a request MUST NEVER be cached by the service worker
 * (all `/api/*` endpoints including auth/valuation/tokens, and any non-GET request).
 */
export function isNeverCacheRequest(method: string, pathname: string): boolean {
  if (method.toUpperCase() !== 'GET') return true;
  if (pathname.startsWith('/api/')) return true;
  return false;
}

/** Returns `true` if `pathname` is an attachment file eligible for `'sm-manuals-v1'` lookup. */
export function isAttachmentFilePath(pathname: string): boolean {
  return pathname.startsWith('/api/attachments/') && pathname.endsWith('/file');
}

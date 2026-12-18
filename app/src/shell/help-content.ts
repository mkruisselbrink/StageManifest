// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Help & About dialog summary, external documentation links, and keyboard shortcut catalog.
 */

import type { HelpResourceLink, HelpShortcutItem } from 'stagebus/ui/help-modal';

/** Canonical GitHub repository URL for StageManifest. */
export const SM_GITHUB_REPO_URL = 'https://github.com/mkruisselbrink/StageManifest';

/** GitHub issue tracker URL for reporting StageManifest bugs and feature requests. */
export const SM_GITHUB_ISSUES_URL = `${SM_GITHUB_REPO_URL}/issues`;

/** Canonical URL to the StageManifest self-hosting and deployment guide. */
export const SM_SELF_HOSTING_URL = `${SM_GITHUB_REPO_URL}/blob/main/docs/self-hosting.md`;

/** Canonical URL to the StageManifest REST API reference. */
export const SM_REST_API_URL = `${SM_GITHUB_REPO_URL}/blob/main/docs/api/rest-api.md`;

/** Brief overview copy displayed at the top of the Help dialog. */
export const SM_HELP_SUMMARY =
  'Live-sound inventory, asset tracking, event pack-out, RF coordination, patch lists, and interactive stage plot workspace for production teams.';

/** Runtime and hosting note displayed in the Help dialog footer. */
export const SM_HELP_FOOTER_NOTE =
  'Self-hosted inventory and production management — your catalog, assets, and show data stay on your own server with offline PWA caching.';

/** External documentation, issue tracker, and repository links for the Help dialog. */
export const SM_HELP_RESOURCES: readonly HelpResourceLink[] = [
  {
    title: 'Self-Hosting & Deployment Guide',
    description:
      'Docker, reverse proxy, SQLite backup, and production deployment instructions for StageManifest.',
    href: SM_SELF_HOSTING_URL,
  },
  {
    title: 'REST API Reference',
    description:
      'Endpoints, authentication, catalog/inventory schemas, and automation hooks for your instance.',
    href: SM_REST_API_URL,
  },
  {
    title: 'Report a Bug / Request Feature',
    description:
      'File an issue, report inventory or stage plot quirks, or request features on GitHub Issues.',
    href: SM_GITHUB_ISSUES_URL,
    testId: 'help-link-issues',
  },
  {
    title: 'GitHub Source Repository',
    description: 'Browse, fork, or self-host the StageManifest TypeScript repository (MIT).',
    href: SM_GITHUB_REPO_URL,
    testId: 'help-link-source',
  },
];

/** Keyboard shortcut reference items displayed in the Help dialog. */
export const SM_HELP_SHORTCUTS: readonly HelpShortcutItem[] = [
  { keys: '?', action: 'Open or close this Help & About dialog' },
  { keys: 'Escape', action: 'Close open dialog or navigation drawer' },
];

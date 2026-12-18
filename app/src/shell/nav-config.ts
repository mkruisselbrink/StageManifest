// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Primary sidebar and mobile drawer navigation registry for `<sm-app>`. */

import type { AssetUnit, ParsedScannedCode } from '@stagemanifest/core';
import type { AppStateSnapshot } from '@stagemanifest/state';
import type { AppRoute } from '../routing/router.js';

/** Sidebar navigation entry definition. */
export interface NavEntry {
  readonly id: AppRoute['name'];
  readonly path: string;
  readonly label: string;
  readonly group: 'Overview' | 'Inventory' | 'Operations' | 'Manage';
  readonly adminOnly?: boolean;
  readonly count?: (s: AppStateSnapshot) => number | null;
}

/** Ordered primary navigation entries grouped by workspace area. */
export const NAV_ENTRIES: readonly NavEntry[] = [
  { id: 'dashboard', path: '/', label: 'Dashboard', group: 'Overview' },
  {
    id: 'catalog',
    path: '/catalog',
    label: 'Catalog (Models)',
    group: 'Inventory',
    count: (s) => s.models.length,
  },
  {
    id: 'assets',
    path: '/assets',
    label: 'Assets (Units)',
    group: 'Inventory',
    count: (s) => s.units.length,
  },
  {
    id: 'bulk',
    path: '/bulk',
    label: 'Bulk & Consumables',
    group: 'Inventory',
    count: (s) => s.bulkStock.reduce((acc, b) => acc + b.quantity, 0),
  },
  {
    id: 'containers',
    path: '/containers',
    label: 'Containers',
    group: 'Inventory',
    count: (s) => {
      const containerModelIds = new Set(s.allModels.filter((m) => m.isContainer).map((m) => m.id));
      const parentIds = new Set<string>();
      for (const u of s.units) {
        if (u.parentUnitId && u.mountKind !== 'attached') parentIds.add(u.parentUnitId);
      }
      for (const b of s.bulkStock) if (b.containerUnitId) parentIds.add(b.containerUnitId);
      return s.units.filter(
        (u) => !u.parentUnitId && (containerModelIds.has(u.modelId) || parentIds.has(u.id)),
      ).length;
    },
  },
  { id: 'kits', path: '/kits', label: 'Kits', group: 'Inventory', count: (s) => s.kits.length },
  {
    id: 'events',
    path: '/events',
    label: 'Events',
    group: 'Operations',
    count: (s) =>
      s.events.filter((e) => e.status !== 'returned' && e.status !== 'cancelled').length,
  },
  { id: 'rf', path: '/rf', label: 'RF Overview', group: 'Operations' },
  {
    id: 'issues',
    path: '/issues',
    label: 'Issues',
    group: 'Operations',
    count: (s) => s.issues.filter((i) => i.status === 'open').length || null,
  },
  { id: 'taxonomy', path: '/taxonomy', label: 'Taxonomy', group: 'Manage', adminOnly: true },
  { id: 'valuation', path: '/valuation', label: 'Valuation', group: 'Manage', adminOnly: true },
  {
    id: 'enrichment',
    path: '/enrichment',
    label: 'Enrichment',
    group: 'Manage',
    adminOnly: true,
    count: (s) => s.pendingEnrichmentCount || null,
  },
  { id: 'settings', path: '/settings', label: 'Settings', group: 'Manage' },
];

/** Resolves a scanned barcode/tag into either an external hardware URL or an SPA path. */
export function resolveGlobalScanTarget(
  parsed: ParsedScannedCode,
  units: readonly AssetUnit[],
): { readonly external: boolean; readonly path: string } | null {
  if (parsed.kind === 'snipeit_hardware_id') {
    return { external: true, path: `/hardware/${encodeURIComponent(parsed.snipeitId)}` };
  }
  if (parsed.kind === 'asset_tag') {
    const q = parsed.assetTag.toLowerCase();
    const unit =
      units.find((u) => u.assetTag.toLowerCase() === q) ??
      units.find(
        (u) => (u.serial && u.serial.toLowerCase() === q) || (u.name && u.name.toLowerCase() === q),
      );
    return {
      external: false,
      path: unit
        ? `/u/${encodeURIComponent(unit.assetTag)}`
        : `/catalog?q=${encodeURIComponent(parsed.assetTag)}`,
    };
  }
  return null;
}

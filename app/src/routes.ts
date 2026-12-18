// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Lazy route table (`ROUTES`) mapping each `AppRoute` to its dynamic chunk loader,
 * admin-guard flag, and pure Lit template renderer.
 */

import type { AppStateSnapshot, AppStateStore, ThemeMode } from '@stagemanifest/state';
import { html, type TemplateResult } from 'lit';
import { navigateTo, type AppRoute } from './router.js';

/** Context passed to each route's Lit view renderer. */
export interface ViewCtx {
  readonly store: AppStateStore;
  readonly state: AppStateSnapshot;
  readonly onThemeChange: (theme: ThemeMode) => void;
}

/** Definition for a single lazy-loaded SPA route. */
export interface RouteDef<N extends AppRoute['name']> {
  readonly name: N;
  readonly adminOnly?: boolean;
  readonly load: () => Promise<unknown>;
  readonly render: (route: Extract<AppRoute, { name: N }>, ctx: ViewCtx) => TemplateResult;
}

/** Exhaustive lazy route registry keyed by `AppRoute['name']`. */
export const ROUTES = {
  dashboard: {
    name: 'dashboard',
    load: () => import('./views/sm-dashboard-view.js'),
    render: (_r, c) =>
      html`<sm-dashboard-view .store=${c.store} .state=${c.state}></sm-dashboard-view>`,
  },
  catalog: {
    name: 'catalog',
    load: () => import('./views/sm-catalog-view.js'),
    render: (r, c) =>
      html`<sm-catalog-view
        .store=${c.store}
        .state=${c.state}
        .initialCategoryId=${r.categoryId ?? ''}
        .initialManufacturerId=${r.manufacturerId ?? ''}
        .initialStandType=${r.standType ?? ''}
        .initialSignalType=${r.signalType ?? ''}
        .initialConnectorType=${r.connectorType ?? ''}
        .initialQuery=${r.q ?? ''}
        ?initialMissingCost=${Boolean(r.missingCost)}
      ></sm-catalog-view>`,
  },
  'model-detail': {
    name: 'model-detail',
    load: () => import('./views/sm-model-detail-view.js'),
    render: (r, c) =>
      html`<sm-model-detail-view
        .store=${c.store}
        .state=${c.state}
        .modelId=${r.modelId}
        .initialTab=${r.tab ?? 'overview'}
        ?initialEdit=${Boolean(r.edit)}
      ></sm-model-detail-view>`,
  },
  assets: {
    name: 'assets',
    load: () => import('./views/sm-assets-view.js'),
    render: (r, c) =>
      html`<sm-assets-view
        .store=${c.store}
        .state=${c.state}
        .initialCategoryId=${r.categoryId ?? ''}
        .initialStatus=${r.status ?? ''}
        .initialLocationId=${r.locationId ?? ''}
        .initialSupplierId=${r.supplierId ?? ''}
      ></sm-assets-view>`,
  },
  'unit-detail': {
    name: 'unit-detail',
    load: () => import('./views/sm-unit-detail-view.js'),
    render: (r, c) =>
      html`<sm-unit-detail-view
        .store=${c.store}
        .state=${c.state}
        .idOrTag=${r.idOrTag}
      ></sm-unit-detail-view>`,
  },
  bulk: {
    name: 'bulk',
    load: () => import('./views/sm-bulk-view.js'),
    render: (r, c) =>
      html`<sm-bulk-view
        .store=${c.store}
        .state=${c.state}
        .initialLocationId=${r.locationId ?? ''}
      ></sm-bulk-view>`,
  },
  containers: {
    name: 'containers',
    load: () => import('./views/sm-containers-view.js'),
    render: (_r, c) =>
      html`<sm-containers-view .store=${c.store} .state=${c.state}></sm-containers-view>`,
  },
  labels: {
    name: 'labels',
    load: () => import('./views/sm-labels-view.js'),
    render: (r, c) =>
      html`<sm-labels-view
        .state=${c.state}
        .initialLabelUnitIds=${r.unitIds ?? []}
      ></sm-labels-view>`,
  },
  kits: {
    name: 'kits',
    load: () => import('./views/sm-kits-view.js'),
    render: (_r, c) => html`<sm-kits-view .store=${c.store} .state=${c.state}></sm-kits-view>`,
  },
  events: {
    name: 'events',
    load: () => import('./views/sm-events-view.js'),
    render: (_r, c) =>
      html`<sm-events-view
        .store=${c.store}
        .state=${c.state}
        @sm-open-event=${(e: CustomEvent<{ eventId: string }>) =>
          navigateTo(`/events/${encodeURIComponent(e.detail.eventId)}`)}
      ></sm-events-view>`,
  },
  'event-detail': {
    name: 'event-detail',
    load: () => import('./views/sm-event-detail-view.js'),
    render: (r, c) =>
      html`<sm-event-detail-view
        .store=${c.store}
        .state=${c.state}
        .eventId=${r.eventId}
        .initialTab=${r.tab ?? ''}
        @sm-back-events=${() => navigateTo('/events')}
      ></sm-event-detail-view>`,
  },
  rf: {
    name: 'rf',
    load: () => import('./views/sm-rf-view.js'),
    render: (_r, c) => html`<sm-rf-view .store=${c.store} .state=${c.state}></sm-rf-view>`,
  },
  issues: {
    name: 'issues',
    load: () => import('./views/sm-issues-view.js'),
    render: (_r, c) => html`<sm-issues-view .store=${c.store} .state=${c.state}></sm-issues-view>`,
  },
  taxonomy: {
    name: 'taxonomy',
    adminOnly: true,
    load: () => import('./views/sm-taxonomy-view.js'),
    render: (r, c) =>
      html`<sm-taxonomy-view
        .store=${c.store}
        .state=${c.state}
        .initialTab=${r.tab ?? ''}
      ></sm-taxonomy-view>`,
  },
  valuation: {
    name: 'valuation',
    adminOnly: true,
    load: () => import('./views/sm-valuation-view.js'),
    render: (_r, c) => html`<sm-valuation-view .store=${c.store}></sm-valuation-view>`,
  },
  enrichment: {
    name: 'enrichment',
    adminOnly: true,
    load: () => import('./views/sm-enrichment-view.js'),
    render: (_r, c) => html`<sm-enrichment-view .store=${c.store}></sm-enrichment-view>`,
  },
  settings: {
    name: 'settings',
    load: () => import('./views/sm-settings-view.js'),
    render: (_r, c) =>
      html`<sm-settings-view
        .store=${c.store}
        .state=${c.state}
        @sm-theme-change=${(e: CustomEvent<{ theme: ThemeMode }>) => c.onThemeChange(e.detail.theme)}
      ></sm-settings-view>`,
  },
  share: {
    name: 'share',
    load: () => import('./views/sm-share-view.js'),
    render: (r) => html`<sm-share-view .token=${r.token}></sm-share-view>`,
  },
} satisfies { [N in AppRoute['name']]: RouteDef<N> };

const loadedRoutes = new Set<AppRoute['name']>();

/** Returns whether the JS chunk for `name` has already finished loading. */
export function isRouteLoaded(name: AppRoute['name']): boolean {
  return loadedRoutes.has(name);
}

/** Loads the JS chunk for `name`, caching completion for synchronous future checks. */
export async function loadRouteChunk(name: AppRoute['name']): Promise<void> {
  if (loadedRoutes.has(name)) return;
  await ROUTES[name].load();
  loadedRoutes.add(name);
}

/** Best-effort background prefetch for a route chunk (never throws). */
export function prefetchRoute(name: AppRoute['name']): void {
  if (loadedRoutes.has(name)) return;
  void loadRouteChunk(name).catch(() => {
    // Ignore speculative prefetch failures; actual navigation handles errors visibly.
  });
}

/** Renders the active `AppRoute` template using the lazy `ROUTES` registry. */
export function renderRouteView(route: AppRoute, ctx: ViewCtx): TemplateResult {
  const def = ROUTES[route.name] as RouteDef<AppRoute['name']>;
  return def.render(route, ctx);
}

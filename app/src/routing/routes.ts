// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Lazy route table (`ROUTES`) mapping each `AppRoute` to its dynamic chunk loader,
 * admin-guard flag, and pure Lit template renderer.
 */

import type { AppStateSnapshot, AppStateStore, ThemeMode } from '@stagemanifest/state';
import { html, type TemplateResult } from 'lit';
import {
  clearLazyLoadEntry,
  getLazyLoadState,
  loadOnce,
  prefetchOnHover,
  type LazyLoadRetryOptions,
} from 'stagebus/ui/lazy-load';
import { navigateBack, navigateTo, type AppRoute } from './router.js';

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
export const ROUTES: { [N in AppRoute['name']]: RouteDef<N> } = {
  dashboard: {
    name: 'dashboard',
    load: () => import('../features/dashboard/sm-dashboard-view.js'),
    render: (_r, c) =>
      html`<sm-dashboard-view .store=${c.store} .state=${c.state}></sm-dashboard-view>`,
  },
  catalog: {
    name: 'catalog',
    load: () => import('../features/catalog/sm-catalog-view.js'),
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
        .initialTracking=${r.tracking ?? ''}
        ?initialMissingWeight=${Boolean(r.missingWeight)}
        ?initialMissingCost=${Boolean(r.missingCost)}
        ?initialContainers=${Boolean(r.containers)}
        .initialSpecFacets=${r.specFacets ?? {}}
        .initialSortKey=${r.sort ?? ''}
        .initialSortDir=${r.dir ?? ''}
      ></sm-catalog-view>`,
  },
  'model-detail': {
    name: 'model-detail',
    load: () => import('../features/models/sm-model-detail-view.js'),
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
    load: () => import('../features/assets/sm-assets-view.js'),
    render: (r, c) =>
      html`<sm-assets-view
        .store=${c.store}
        .state=${c.state}
        .initialCategoryId=${r.categoryId ?? ''}
        .initialStatus=${r.status ?? ''}
        .initialLocationId=${r.locationId ?? ''}
        .initialSupplierId=${r.supplierId ?? ''}
        .initialQuery=${r.q ?? ''}
        .initialNesting=${r.nesting ?? 'all'}
        .initialSortKey=${r.sort ?? ''}
        .initialSortDir=${r.dir ?? ''}
      ></sm-assets-view>`,
  },
  'unit-detail': {
    name: 'unit-detail',
    load: () => import('../features/units/sm-unit-detail-view.js'),
    render: (r, c) =>
      html`<sm-unit-detail-view
        .store=${c.store}
        .state=${c.state}
        .idOrTag=${r.idOrTag}
      ></sm-unit-detail-view>`,
  },
  bulk: {
    name: 'bulk',
    load: () => import('../features/bulk/sm-bulk-view.js'),
    render: (r, c) =>
      html`<sm-bulk-view
        .store=${c.store}
        .state=${c.state}
        .initialLocationId=${r.locationId ?? ''}
        .initialHolder=${r.holder ?? ''}
        .initialType=${r.type ?? ''}
        .initialQuery=${r.q ?? ''}
        ?initialHideZero=${Boolean(r.hideZero)}
        .initialSortKey=${r.sort ?? ''}
        .initialSortDir=${r.dir ?? ''}
      ></sm-bulk-view>`,
  },
  containers: {
    name: 'containers',
    load: () => import('../features/containers/sm-containers-view.js'),
    render: (r, c) =>
      html`<sm-containers-view
        .store=${c.store}
        .state=${c.state}
        .initialQuery=${r.q ?? ''}
      ></sm-containers-view>`,
  },
  labels: {
    name: 'labels',
    load: () => import('../features/labels/sm-labels-view.js'),
    render: (r, c) =>
      html`<sm-labels-view
        .state=${c.state}
        .initialLabelUnitIds=${r.unitIds ?? []}
      ></sm-labels-view>`,
  },
  kits: {
    name: 'kits',
    load: () => import('../features/kits/sm-kits-view.js'),
    render: (_r, c) => html`<sm-kits-view .store=${c.store} .state=${c.state}></sm-kits-view>`,
  },
  events: {
    name: 'events',
    load: () => import('../features/events/sm-events-view.js'),
    render: (r, c) =>
      html`<sm-events-view
        .store=${c.store}
        .state=${c.state}
        .initialKind=${r.kind ?? ''}
        .initialQuery=${r.q ?? ''}
        @sm-open-event=${(e: CustomEvent<{ eventId: string }>) =>
          navigateTo(`/events/${encodeURIComponent(e.detail.eventId)}`)}
      ></sm-events-view>`,
  },
  'event-detail': {
    name: 'event-detail',
    load: () => import('../features/events/detail/sm-event-detail-view.js'),
    render: (r, c) =>
      html`<sm-event-detail-view
        .store=${c.store}
        .state=${c.state}
        .eventId=${r.eventId}
        .initialTab=${r.tab ?? ''}
        @sm-back-events=${() => navigateBack('/events')}
      ></sm-event-detail-view>`,
  },
  rf: {
    name: 'rf',
    load: () => import('../features/rf/sm-rf-view.js'),
    render: (r, c) =>
      html`<sm-rf-view
        .store=${c.store}
        .state=${c.state}
        .initialEventId=${r.eventId ?? ''}
      ></sm-rf-view>`,
  },
  issues: {
    name: 'issues',
    load: () => import('../features/issues/sm-issues-view.js'),
    render: (r, c) =>
      html`<sm-issues-view
        .store=${c.store}
        .state=${c.state}
        .initialStatus=${r.status ?? ''}
        .initialSeverity=${r.severity ?? ''}
        .initialQuery=${r.q ?? ''}
      ></sm-issues-view>`,
  },
  taxonomy: {
    name: 'taxonomy',
    adminOnly: true,
    load: () => import('../features/taxonomy/sm-taxonomy-view.js'),
    render: (r, c) =>
      html`<sm-taxonomy-view
        .store=${c.store}
        .state=${c.state}
        .initialTab=${r.tab ?? ''}
        .initialQuery=${r.q ?? ''}
      ></sm-taxonomy-view>`,
  },
  valuation: {
    name: 'valuation',
    adminOnly: true,
    load: () => import('../features/valuation/sm-valuation-view.js'),
    render: (_r, c) => html`<sm-valuation-view .store=${c.store}></sm-valuation-view>`,
  },
  enrichment: {
    name: 'enrichment',
    adminOnly: true,
    load: () => import('../features/enrichment/sm-enrichment-view.js'),
    render: (_r, c) => html`<sm-enrichment-view .store=${c.store}></sm-enrichment-view>`,
  },
  settings: {
    name: 'settings',
    load: () => import('../features/settings/sm-settings-view.js'),
    render: (_r, c) =>
      html`<sm-settings-view
        .store=${c.store}
        .state=${c.state}
        @sm-theme-change=${(e: CustomEvent<{ theme: ThemeMode }>) => c.onThemeChange(e.detail.theme)}
      ></sm-settings-view>`,
  },
  share: {
    name: 'share',
    load: () => import('../features/share/sm-share-view.js'),
    render: (r) => html`<sm-share-view .token=${r.token}></sm-share-view>`,
  },
};

function routeLazyKey(name: AppRoute['name']): string {
  return `route:${name}`;
}

/** Returns whether the JS chunk for `name` has already finished loading. */
export function isRouteLoaded(name: AppRoute['name']): boolean {
  return getLazyLoadState(routeLazyKey(name)).status === 'loaded';
}

/** Loads the JS chunk for `name`, caching completion for synchronous future checks. */
export async function loadRouteChunk(
  name: AppRoute['name'],
  retryOptions?: LazyLoadRetryOptions,
): Promise<void> {
  const def = ROUTES[name] as RouteDef<AppRoute['name']>;
  await loadOnce(routeLazyKey(name), () => def.load(), retryOptions);
}

/** Clears any failed lazy-load state for `name` and retries loading its chunk. */
export async function retryRouteChunk(
  name: AppRoute['name'],
  retryOptions?: LazyLoadRetryOptions,
): Promise<void> {
  clearLazyLoadEntry(routeLazyKey(name));
  await loadRouteChunk(name, retryOptions);
}

/** Best-effort background prefetch for a route chunk (never throws). */
export function prefetchRoute(name: AppRoute['name']): void {
  const def = ROUTES[name] as RouteDef<AppRoute['name']>;
  prefetchOnHover(routeLazyKey(name), () => def.load());
}

/** Renders the active `AppRoute` template using the lazy `ROUTES` registry. */
export function renderRouteView(route: AppRoute, ctx: ViewCtx): TemplateResult {
  const def = ROUTES[route.name] as RouteDef<AppRoute['name']>;
  return def.render(route, ctx);
}

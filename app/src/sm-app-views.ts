// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit render helper dispatching the active `AppRoute` to its view element for `<sm-app>`.
 */

import type { AppStateSnapshot, AppStateStore, ThemeMode } from '@stagemanifest/state';
import { html, type TemplateResult } from 'lit';
import { navigateTo, type AppRoute } from './router.js';
import './views/sm-assets-view.js';
import './views/sm-bulk-view.js';
import './views/sm-catalog-view.js';
import './views/sm-containers-view.js';
import './views/sm-dashboard-view.js';
import './views/sm-enrichment-view.js';
import './views/sm-event-detail-view.js';
import './views/sm-events-view.js';
import './views/sm-issues-view.js';
import './views/sm-kits-view.js';
import './views/sm-labels-view.js';
import './views/sm-model-detail-view.js';
import './views/sm-rf-view.js';
import './views/sm-settings-view.js';
import './views/sm-share-view.js';
import './views/sm-taxonomy-view.js';
import './views/sm-unit-detail-view.js';
import './views/sm-valuation-view.js';

/** Renders the main workspace view corresponding to `route`, guarding admin-only routes. */
export function renderAppRouteView(
  route: AppRoute,
  store: AppStateStore,
  state: AppStateSnapshot,
  onThemeChange: (theme: ThemeMode) => void,
): TemplateResult {
  const isAdmin = state.user?.role === 'admin' && !state.offlineMode;
  if (
    !isAdmin &&
    (route.name === 'taxonomy' || route.name === 'valuation' || route.name === 'enrichment')
  ) {
    queueMicrotask(() => navigateTo('/'));
    return html`<sm-dashboard-view .store=${store} .state=${state}></sm-dashboard-view>`;
  }
  switch (route.name) {
    case 'dashboard':
      return html`<sm-dashboard-view .store=${store} .state=${state}></sm-dashboard-view>`;
    case 'catalog':
      return html`<sm-catalog-view
        .store=${store}
        .state=${state}
        .initialCategoryId=${route.categoryId ?? ''}
        .initialManufacturerId=${route.manufacturerId ?? ''}
        .initialStandType=${route.standType ?? ''}
        .initialSignalType=${route.signalType ?? ''}
        .initialConnectorType=${route.connectorType ?? ''}
        .initialQuery=${route.q ?? ''}
        ?initialMissingCost=${Boolean(route.missingCost)}
      ></sm-catalog-view>`;
    case 'model-detail':
      return html`<sm-model-detail-view
        .store=${store}
        .state=${state}
        .modelId=${route.modelId}
        .initialTab=${route.tab ?? 'overview'}
        ?initialEdit=${Boolean(route.edit)}
      ></sm-model-detail-view>`;
    case 'assets':
      return html`<sm-assets-view
        .store=${store}
        .state=${state}
        .initialCategoryId=${route.categoryId ?? ''}
        .initialStatus=${route.status ?? ''}
        .initialLocationId=${route.locationId ?? ''}
        .initialSupplierId=${route.supplierId ?? ''}
      ></sm-assets-view>`;
    case 'unit-detail':
      return html`<sm-unit-detail-view
        .store=${store}
        .state=${state}
        .idOrTag=${route.idOrTag}
      ></sm-unit-detail-view>`;
    case 'bulk':
      return html`<sm-bulk-view
        .store=${store}
        .state=${state}
        .initialLocationId=${route.locationId ?? ''}
      ></sm-bulk-view>`;
    case 'containers':
      return html`<sm-containers-view .store=${store} .state=${state}></sm-containers-view>`;
    case 'labels':
      return html`<sm-labels-view
        .state=${state}
        .initialLabelUnitIds=${route.unitIds ?? []}
      ></sm-labels-view>`;
    case 'kits':
      return html`<sm-kits-view .store=${store} .state=${state}></sm-kits-view>`;
    case 'events':
      return html`<sm-events-view
        .store=${store}
        .state=${state}
        @sm-open-event=${(e: CustomEvent<{ eventId: string }>) =>
          navigateTo(`/events/${encodeURIComponent(e.detail.eventId)}`)}
      ></sm-events-view>`;
    case 'event-detail':
      return html`<sm-event-detail-view
        .store=${store}
        .state=${state}
        .eventId=${route.eventId}
        .initialTab=${route.tab ?? ''}
        @sm-back-events=${() => navigateTo('/events')}
      ></sm-event-detail-view>`;
    case 'rf':
      return html`<sm-rf-view .store=${store} .state=${state}></sm-rf-view>`;
    case 'issues':
      return html`<sm-issues-view .store=${store} .state=${state}></sm-issues-view>`;
    case 'taxonomy':
      return html`<sm-taxonomy-view
        .store=${store}
        .state=${state}
        .initialTab=${route.tab ?? ''}
      ></sm-taxonomy-view>`;
    case 'valuation':
      return html`<sm-valuation-view .store=${store}></sm-valuation-view>`;
    case 'enrichment':
      return html`<sm-enrichment-view .store=${store}></sm-enrichment-view>`;
    case 'settings':
      return html`<sm-settings-view
        .store=${store}
        .state=${state}
        @sm-theme-change=${(e: CustomEvent<{ theme: ThemeMode }>) => onThemeChange(e.detail.theme)}
      ></sm-settings-view>`;
    case 'share':
      return html`<sm-share-view .token=${route.token}></sm-share-view>`;
  }
}

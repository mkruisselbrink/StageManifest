// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Browser History API router (`parseAppRoute` / `navigateTo`) supporting deep links
 * for Dashboard, Catalog, Model Detail, Assets, Unit Detail (`/u/:tag`), Bulk,
 * Containers, Kits, Events, RF, Issues, Taxonomy, Valuation, Enrichment, and Settings.
 */

/** Top-level route identifiers for StageManifest. */
export type AppRoute =
  | { readonly name: 'dashboard' }
  | {
      readonly name: 'catalog';
      readonly categoryId?: string;
      readonly manufacturerId?: string;
      readonly standType?: string;
      readonly signalType?: string;
      readonly connectorType?: string;
      readonly q?: string;
      readonly missingCost?: boolean;
    }
  | {
      readonly name: 'model-detail';
      readonly modelId: string;
      readonly tab?: 'overview' | 'units' | 'specs' | 'files';
      readonly edit?: boolean;
    }
  | {
      readonly name: 'assets';
      readonly categoryId?: string;
      readonly status?: string;
      readonly locationId?: string;
      readonly supplierId?: string;
    }
  | { readonly name: 'unit-detail'; readonly idOrTag: string }
  | { readonly name: 'bulk'; readonly locationId?: string }
  | { readonly name: 'containers' }
  | { readonly name: 'labels'; readonly unitIds?: readonly string[] }
  | { readonly name: 'kits' }
  | { readonly name: 'events' }
  | {
      readonly name: 'event-detail';
      readonly eventId: string;
      readonly tab?: 'plan' | 'stage-plot' | 'speakersim' | 'pack';
    }
  | { readonly name: 'rf' }
  | { readonly name: 'issues' }
  | { readonly name: 'taxonomy'; readonly tab?: string }
  | { readonly name: 'valuation' }
  | { readonly name: 'enrichment' }
  | { readonly name: 'settings' }
  | { readonly name: 'share'; readonly token: string };

/** Parses `pathname` + `search` into a typed `AppRoute`. */
export function parseAppRoute(pathname: string, search = ''): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);

  if (clean === '/' || clean === '/dashboard') return { name: 'dashboard' };
  const shareMatch = /^\/share\/([^/]+)$/.exec(clean);
  if (shareMatch) return { name: 'share', token: decodeURIComponent(shareMatch[1]) };
  if (clean === '/catalog') {
    return {
      name: 'catalog',
      categoryId: params.get('category') ?? undefined,
      manufacturerId: params.get('manufacturer') ?? undefined,
      standType: params.get('standType') ?? undefined,
      signalType: params.get('signal') ?? undefined,
      connectorType: params.get('connector') ?? undefined,
      q: params.get('q') ?? undefined,
      missingCost: params.get('missingCost') === '1',
    };
  }
  const modelMatch = /^\/models\/([^/]+)$/.exec(clean);
  if (modelMatch) {
    const rawTab = params.get('tab');
    const tab =
      rawTab === 'overview' || rawTab === 'units' || rawTab === 'specs' || rawTab === 'files'
        ? rawTab
        : undefined;
    return {
      name: 'model-detail',
      modelId: decodeURIComponent(modelMatch[1]),
      tab,
      edit: params.get('edit') === '1',
    };
  }

  if (clean === '/assets') {
    return {
      name: 'assets',
      categoryId: params.get('category') ?? undefined,
      status: params.get('status') ?? undefined,
      locationId: params.get('location') ?? undefined,
      supplierId: params.get('supplier') ?? undefined,
    };
  }
  const unitTagMatch = /^\/u\/([^/]+)$/.exec(clean);
  if (unitTagMatch) return { name: 'unit-detail', idOrTag: decodeURIComponent(unitTagMatch[1]) };
  const unitIdMatch = /^\/units\/([^/]+)$/.exec(clean);
  if (unitIdMatch) return { name: 'unit-detail', idOrTag: decodeURIComponent(unitIdMatch[1]) };

  if (clean === '/bulk') {
    return { name: 'bulk', locationId: params.get('location') ?? undefined };
  }
  if (clean === '/labels') {
    const unitsParam = params.get('units');
    const unitIds = unitsParam
      ? unitsParam
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined;
    return { name: 'labels', unitIds };
  }
  if (clean === '/containers') {
    const unitsParam = params.get('units');
    const unitIds = unitsParam
      ? unitsParam
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined;
    if (params.get('labels') === '1' || Boolean(unitIds?.length)) {
      return { name: 'labels', unitIds };
    }
    return { name: 'containers' };
  }
  if (clean === '/kits') return { name: 'kits' };
  if (clean === '/events') return { name: 'events' };
  const eventMatch = /^\/events\/([^/]+)$/.exec(clean);
  if (eventMatch) {
    const rawTab = params.get('tab');
    const tab =
      rawTab === 'patch'
        ? 'stage-plot'
        : rawTab === 'acoustic-sim'
          ? 'speakersim'
          : rawTab === 'plan' ||
              rawTab === 'stage-plot' ||
              rawTab === 'speakersim' ||
              rawTab === 'pack'
            ? rawTab
            : undefined;
    return { name: 'event-detail', eventId: decodeURIComponent(eventMatch[1]), tab };
  }

  if (clean === '/rf') return { name: 'rf' };
  if (clean === '/issues') return { name: 'issues' };
  if (clean === '/taxonomy') return { name: 'taxonomy', tab: params.get('tab') ?? undefined };
  if (clean === '/valuation') return { name: 'valuation' };
  if (clean === '/enrichment') return { name: 'enrichment' };
  if (clean === '/settings') return { name: 'settings' };

  return { name: 'dashboard' };
}

/** Pushes a new browser history entry and emits a `sm-navigate` event on `window`. */
export function navigateTo(path: string): void {
  if (window.location.pathname + window.location.search !== path) {
    window.history.pushState({}, '', path);
  }
  window.dispatchEvent(new CustomEvent('sm-navigate'));
}

/** Replaces the current browser history entry without triggering a full route reload. */
export function replaceRoute(path: string): void {
  if (window.location.pathname + window.location.search !== path) {
    window.history.replaceState({}, '', path);
  }
}

/**
 * Intercepts unmodified primary clicks on native `<a href="...">` SPA links to
 * perform client-side navigation while allowing Cmd/Ctrl/middle-click to open
 * a new browser tab natively.
 */
export function handleSpaLinkClick(
  e: MouseEvent,
  path: string,
  guard?: (fn: () => void) => void,
): void {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
    return;
  }
  e.preventDefault();
  if (guard) guard(() => navigateTo(path));
  else navigateTo(path);
}

/** Returns `raw` trimmed if it is a safe `http://` or `https://` URL, otherwise `null`. */
export function safeExternalHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/^https?:\/\/\S+/i.test(trimmed)) return null;
  return trimmed;
}

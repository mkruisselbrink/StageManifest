// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Browser History API router (`parseAppRoute`, `navigateTo`, `replaceRoute`,
 * `getBackTarget`, `navigateBack`) supporting deep links, URL-synced list
 * filters/sorts, contextual in-app back navigation, and scroll restoration.
 */

/** Sort direction parsed from URL query params. */
export type RouteSortDir = 'asc' | 'desc';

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
      readonly tracking?: string;
      readonly missingWeight?: boolean;
      readonly missingCost?: boolean;
      readonly containers?: boolean;
      readonly specFacets?: Readonly<Record<string, string>>;
      readonly sort?: string;
      readonly dir?: RouteSortDir;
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
      readonly q?: string;
      readonly nesting?: 'all' | 'top' | 'nested';
      readonly sort?: string;
      readonly dir?: RouteSortDir;
    }
  | { readonly name: 'unit-detail'; readonly idOrTag: string }
  | {
      readonly name: 'bulk';
      readonly locationId?: string;
      readonly holder?: string;
      readonly type?: string;
      readonly q?: string;
      readonly hideZero?: boolean;
      readonly sort?: string;
      readonly dir?: RouteSortDir;
    }
  | { readonly name: 'containers'; readonly q?: string }
  | { readonly name: 'labels'; readonly unitIds?: readonly string[] }
  | { readonly name: 'kits' }
  | { readonly name: 'events'; readonly kind?: string; readonly q?: string }
  | {
      readonly name: 'event-detail';
      readonly eventId: string;
      readonly tab?: 'plan' | 'stage-plot' | 'speakersim' | 'pack';
    }
  | { readonly name: 'rf'; readonly eventId?: string }
  | {
      readonly name: 'issues';
      readonly status?: 'open' | 'resolved' | 'all';
      readonly severity?: string;
      readonly q?: string;
    }
  | { readonly name: 'taxonomy'; readonly tab?: string; readonly q?: string }
  | { readonly name: 'valuation' }
  | { readonly name: 'enrichment' }
  | { readonly name: 'settings' }
  | { readonly name: 'share'; readonly token: string };

/** In-app navigation metadata stored inside `window.history.state.smNav`. */
export interface SmNavHistoryState {
  readonly idx: number;
  readonly fromPath?: string;
  readonly fromLabel?: string;
  readonly scrollY?: number;
}

/** Resolved contextual back button target. */
export interface BackTarget {
  readonly label: string;
  readonly canPop: boolean;
  readonly fallbackPath: string;
}

const ROUTE_LABELS: Readonly<Record<AppRoute['name'], string>> = {
  dashboard: 'Dashboard',
  catalog: 'Catalog',
  'model-detail': 'Model',
  assets: 'Assets',
  'unit-detail': 'Unit',
  bulk: 'Bulk',
  containers: 'Containers',
  labels: 'Labels',
  kits: 'Kits',
  events: 'Events',
  'event-detail': 'Event',
  rf: 'RF Overview',
  issues: 'Issues',
  taxonomy: 'Taxonomy',
  valuation: 'Valuation',
  enrichment: 'Enrichment',
  settings: 'Settings',
  share: 'Share',
};

const DETAIL_ROUTE_NAMES = new Set<AppRoute['name']>([
  'model-detail',
  'unit-detail',
  'event-detail',
  'labels',
]);

const pendingUrlSyncFlushers = new Set<() => void>();

/** Registers a callback to flush any debounced URL query-param write before navigation. */
export function registerPendingUrlSync(flush: () => void): () => void {
  pendingUrlSyncFlushers.add(flush);
  return () => {
    pendingUrlSyncFlushers.delete(flush);
  };
}

function flushPendingUrlSync(): void {
  for (const flush of [...pendingUrlSyncFlushers]) {
    flush();
  }
}

function parseSortDir(raw: string | null): RouteSortDir | undefined {
  return raw === 'asc' || raw === 'desc' ? raw : undefined;
}

function parseCatalogRoute(params: URLSearchParams): Extract<AppRoute, { name: 'catalog' }> {
  const specFacets: Record<string, string> = {};
  for (const [key, val] of params.entries()) {
    if (key.startsWith('spec.') && val) {
      const facetKey = key.slice(5);
      if (facetKey) specFacets[facetKey] = val;
    }
  }
  return {
    name: 'catalog',
    categoryId: params.get('category') ?? undefined,
    manufacturerId: params.get('manufacturer') ?? undefined,
    standType: params.get('standType') ?? undefined,
    signalType: params.get('signal') ?? undefined,
    connectorType: params.get('connector') ?? undefined,
    q: params.get('q') ?? undefined,
    tracking: params.get('tracking') ?? undefined,
    missingWeight: params.get('missingWeight') === '1',
    missingCost: params.get('missingCost') === '1',
    containers: params.get('containers') === '1',
    specFacets: Object.keys(specFacets).length > 0 ? specFacets : undefined,
    sort: params.get('sort') ?? undefined,
    dir: parseSortDir(params.get('dir')),
  };
}

function parseAssetsRoute(params: URLSearchParams): Extract<AppRoute, { name: 'assets' }> {
  const rawNesting = params.get('nesting');
  const nesting =
    rawNesting === 'top' || rawNesting === 'nested' || rawNesting === 'all'
      ? rawNesting
      : undefined;
  return {
    name: 'assets',
    categoryId: params.get('category') ?? undefined,
    status: params.get('status') ?? undefined,
    locationId: params.get('location') ?? undefined,
    supplierId: params.get('supplier') ?? undefined,
    q: params.get('q') ?? undefined,
    nesting,
    sort: params.get('sort') ?? undefined,
    dir: parseSortDir(params.get('dir')),
  };
}

function parseBulkRoute(params: URLSearchParams): Extract<AppRoute, { name: 'bulk' }> {
  return {
    name: 'bulk',
    locationId: params.get('location') ?? undefined,
    holder: params.get('holder') ?? undefined,
    type: params.get('type') ?? undefined,
    q: params.get('q') ?? undefined,
    hideZero: params.get('hideZero') === '1',
    sort: params.get('sort') ?? undefined,
    dir: parseSortDir(params.get('dir')),
  };
}

function parseIssuesRoute(params: URLSearchParams): Extract<AppRoute, { name: 'issues' }> {
  const rawStatus = params.get('status');
  const status =
    rawStatus === 'open' || rawStatus === 'resolved' || rawStatus === 'all' ? rawStatus : undefined;
  return {
    name: 'issues',
    status,
    severity: params.get('severity') ?? undefined,
    q: params.get('q') ?? undefined,
  };
}

function parseUnitIdsParam(params: URLSearchParams): readonly string[] | undefined {
  const unitsParam = params.get('units');
  return unitsParam
    ? unitsParam
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;
}

/** Returns a concise human-readable label for a parsed `AppRoute`. */
export function getRouteLabel(route: AppRoute): string {
  return ROUTE_LABELS[route.name];
}

/** Parses `pathname` + `search` into a typed `AppRoute`. */
export function parseAppRoute(pathname: string, search = ''): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);

  if (clean === '/' || clean === '/dashboard') return { name: 'dashboard' };
  const shareMatch = /^\/share\/([^/]+)$/.exec(clean);
  if (shareMatch) return { name: 'share', token: decodeURIComponent(shareMatch[1]) };
  if (clean === '/catalog') return parseCatalogRoute(params);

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

  if (clean === '/assets') return parseAssetsRoute(params);
  const unitTagMatch = /^\/u\/([^/]+)$/.exec(clean);
  if (unitTagMatch) return { name: 'unit-detail', idOrTag: decodeURIComponent(unitTagMatch[1]) };
  const unitIdMatch = /^\/units\/([^/]+)$/.exec(clean);
  if (unitIdMatch) return { name: 'unit-detail', idOrTag: decodeURIComponent(unitIdMatch[1]) };

  if (clean === '/bulk') return parseBulkRoute(params);
  if (clean === '/labels') return { name: 'labels', unitIds: parseUnitIdsParam(params) };
  if (clean === '/containers') {
    const unitIds = parseUnitIdsParam(params);
    if (params.get('labels') === '1' || Boolean(unitIds?.length)) {
      return { name: 'labels', unitIds };
    }
    return { name: 'containers', q: params.get('q') ?? undefined };
  }
  if (clean === '/kits') return { name: 'kits' };
  if (clean === '/events') {
    return {
      name: 'events',
      kind: params.get('kind') ?? undefined,
      q: params.get('q') ?? undefined,
    };
  }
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

  if (clean === '/rf') return { name: 'rf', eventId: params.get('event') ?? undefined };
  if (clean === '/issues') return parseIssuesRoute(params);
  if (clean === '/taxonomy') {
    return {
      name: 'taxonomy',
      tab: params.get('tab') ?? undefined,
      q: params.get('q') ?? undefined,
    };
  }
  if (clean === '/valuation') return { name: 'valuation' };
  if (clean === '/enrichment') return { name: 'enrichment' };
  if (clean === '/settings') return { name: 'settings' };

  return { name: 'dashboard' };
}

/** Builds a pathname + query string, omitting empty, false, or undefined entries. */
export function buildPathWithParams(
  pathname: string,
  entries: Readonly<Record<string, string | boolean | undefined | null>>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(entries)) {
    if (value === undefined || value === null || value === false || value === '') continue;
    params.set(key, value === true ? '1' : value);
  }
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

function readRawHistoryState(): Record<string, unknown> {
  const raw = window.history.state;
  return raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
}

/** Reads StageManifest's navigation metadata from `window.history.state`, if present. */
export function getNavHistoryState(): SmNavHistoryState | null {
  const raw = readRawHistoryState().smNav;
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<SmNavHistoryState>;
  if (typeof candidate.idx !== 'number' || !Number.isFinite(candidate.idx)) return null;
  return {
    idx: candidate.idx,
    fromPath: typeof candidate.fromPath === 'string' ? candidate.fromPath : undefined,
    fromLabel: typeof candidate.fromLabel === 'string' ? candidate.fromLabel : undefined,
    scrollY: typeof candidate.scrollY === 'number' ? candidate.scrollY : undefined,
  };
}

/** Returns the saved `scrollY` stored on the current history entry, if any. */
export function getCurrentHistoryScrollY(): number | null {
  const nav = getNavHistoryState();
  return typeof nav?.scrollY === 'number' && Number.isFinite(nav.scrollY) ? nav.scrollY : null;
}

/**
 * Resolves the contextual back target for a detail view: uses the recorded
 * in-app origin when navigated from inside StageManifest, or falls back safely
 * to `fallbackPath` / `fallbackLabel` on direct deep links.
 */
export function getBackTarget(fallbackPath: string, fallbackLabel: string): BackTarget {
  const nav = getNavHistoryState();
  if (nav && nav.idx > 0 && nav.fromLabel) {
    return { label: nav.fromLabel, canPop: true, fallbackPath };
  }
  return { label: fallbackLabel, canPop: false, fallbackPath };
}

/** Pushes a new browser history entry with in-app origin metadata and stashes current scrollY. */
export function navigateTo(path: string): void {
  flushPendingUrlSync();
  const currentPath = window.location.pathname + window.location.search;
  if (currentPath !== path) {
    const existingState = readRawHistoryState();
    const currentNav = getNavHistoryState();
    const currentIdx = currentNav?.idx ?? 0;
    const scrollY =
      typeof window.scrollY === 'number' ? Math.max(0, Math.round(window.scrollY)) : 0;

    // Stash outgoing scrollY on the current history entry before pushing.
    window.history.replaceState(
      {
        ...existingState,
        smNav: {
          ...(currentNav ?? { idx: currentIdx }),
          scrollY,
        },
      },
      '',
      currentPath,
    );

    const fromRoute = parseAppRoute(window.location.pathname, window.location.search);
    const nextNav: SmNavHistoryState = {
      idx: currentIdx + 1,
      fromPath: currentPath,
      fromLabel: getRouteLabel(fromRoute),
    };
    window.history.pushState({ smNav: nextNav }, '', path);
  }
  window.dispatchEvent(new CustomEvent('sm-navigate'));
}

/**
 * Navigates back one hop via `window.history.back()` when an in-app origin exists,
 * otherwise navigates to `fallbackPath`. When `listOnly` is true (e.g. after deleting
 * an entity), only pops back if the previous route is not a detail view.
 */
export function navigateBack(
  fallbackPath: string,
  options?: { readonly listOnly?: boolean },
): void {
  const nav = getNavHistoryState();
  if (nav && nav.idx > 0) {
    if (options?.listOnly && nav.fromPath) {
      const [fromPathname, fromSearch = ''] = nav.fromPath.split('?');
      const fromRoute = parseAppRoute(fromPathname, fromSearch ? `?${fromSearch}` : '');
      if (DETAIL_ROUTE_NAMES.has(fromRoute.name)) {
        navigateTo(fallbackPath);
        return;
      }
    }
    window.history.back();
    return;
  }
  navigateTo(fallbackPath);
}

/** Replaces the current browser history entry while preserving `window.history.state`. */
export function replaceRoute(path: string): void {
  if (window.location.pathname + window.location.search !== path) {
    window.history.replaceState(window.history.state, '', path);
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

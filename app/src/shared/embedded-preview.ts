// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Safe read-only renderers for `EmbeddedDerivedExports` (`plotSvgs` via `<img src="blob:...">`
 * and `patchSheet` input/output/node/power tables), shared across `<sm-embed-app-frame>`,
 * `<sm-event-advancing-packet>`, and `<sm-share-view>`.
 */

import type {
  DerivedPatchActExport,
  EmbeddedDerivedExports,
  EmbeddedPlotSvgExport,
} from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import type { SvgBlobUrlCache } from './svg-blob-url.js';

function formatCircuitRole(role: string): string {
  switch (role) {
    case 'pa':
      return 'PA';
    case 'audio_iso':
      return 'Audio Iso';
    case 'backline':
      return 'Backline';
    default:
      return role
        .split(/[_-]+/)
        .filter(Boolean)
        .map((w) => w[0]!.toUpperCase() + w.slice(1))
        .join(' ');
  }
}

function formatPatchOwner(owner: string): string {
  switch (owner) {
    case 'ours':
      return 'Ours';
    case 'artist':
      return 'Artist';
    case 'venue':
      return 'Venue';
    default:
      return owner;
  }
}

function formatRoutingArrows(chain: string | null | undefined): string {
  if (!chain?.trim()) return '—';
  return chain.replace(/\s*->\s*/g, ' → ');
}

const SHORT_ORPHAN_TOKEN_RE =
  /(\b(?:Ch|Out)\s+\d+(?:-\d+)?|-?\d+(?:\.\d+)?\s+(?:dB|Hz|kHz|ft|m|A|W|V)\b|\bTall\s+Boom\b)/g;

function renderNoOrphanText(text: string | null | undefined): TemplateResult | string {
  if (!text) return '—';
  const parts = text.split(SHORT_ORPHAN_TOKEN_RE);
  if (parts.length === 1) return text;
  return html`<span
    >${parts.map((part, idx) =>
      idx % 2 === 1 ? html`<span class="sm-nowrap">${part}</span>` : part,
    )}</span
  >`;
}

/** Handles WAI-ARIA ArrowLeft/ArrowRight/Home/End navigation across a `role="tablist"`. */
export function handleTabListKeydown<T extends string>(
  e: KeyboardEvent,
  ids: readonly T[],
  current: T,
  onSelect: (id: T) => void,
  focusPrefix?: string,
): void {
  if (ids.length <= 1) return;
  const idx = ids.indexOf(current);
  let nextIdx = -1;
  if (e.key === 'ArrowRight') nextIdx = (idx + 1) % ids.length;
  else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + ids.length) % ids.length;
  else if (e.key === 'Home') nextIdx = 0;
  else if (e.key === 'End') nextIdx = ids.length - 1;
  if (nextIdx < 0) return;

  e.preventDefault();
  const nextId = ids[nextIdx]!;
  onSelect(nextId);
  if (focusPrefix) {
    const root = (e.currentTarget as HTMLElement | null)?.getRootNode() as
      Document | ShadowRoot | null;
    requestAnimationFrame(() => {
      root?.getElementById(`${focusPrefix}${nextId}`)?.focus();
    });
  }
}

/** Renders a stored SVG snapshot safely inside `<img src="blob:...">` (zero raw SVG DOM injection). */
export function renderDerivedPlotSvgImg(
  plotSvg: EmbeddedPlotSvgExport,
  svgCache: SvgBlobUrlCache,
  cacheKey: string,
  altLabel: string,
): TemplateResult {
  const blobUrl = svgCache.getUrl(cacheKey, plotSvg.svg);
  if (!blobUrl) {
    return html`<div class="sm-muted-sm">Plot SVG preview unavailable.</div>`;
  }
  return html` <img class="embedded-svg-img" src=${blobUrl} alt=${altLabel} loading="lazy" /> `;
}

/** Selects the preferred stored SVG snapshot for an act (`print_bw` / `print_color` with fallback). */
export function pickPlotSvgForAct(
  plotSvgs: readonly EmbeddedPlotSvgExport[],
  actId: string,
  preferredMode: 'print_bw' | 'print_color' = 'print_bw',
): EmbeddedPlotSvgExport | null {
  const forAct = plotSvgs.filter((p) => p.actId === actId);
  if (forAct.length === 0) return null;
  return forAct.find((p) => p.colorMode === preferredMode) ?? forAct[0] ?? null;
}

/** Renders read-only AC power circuit schedule and/or input/output patch tables for one derived act. */
export function renderDerivedPatchActTables(
  act: DerivedPatchActExport,
  options: {
    readonly includePower: boolean;
    readonly includePatch: boolean;
    readonly showActHeading?: boolean;
  },
): TemplateResult {
  return html`
    <div class="derived-act-block">
      ${options.showActHeading ? html`<h3>${act.actName}</h3>` : ''}
      ${
        options.includePower
          ? html`
              <h4>AC Power Circuit Schedule</h4>
              <div class="mobile-scroll-hint sm-muted-xs">
                Swipe table horizontally for Load &amp; Downstream Gear →
              </div>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Circuit</th>
                      <th>Role</th>
                      <th>Breaker</th>
                      <th>Load</th>
                      <th class="sm-text-right">Utilization</th>
                      <th>Downstream Gear</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${
                      act.powerCircuits.length === 0
                        ? html`<tr>
                            <td colspan="6" class="sm-text-center sm-muted">
                              No AC power circuits configured.
                            </td>
                          </tr>`
                        : act.powerCircuits.map(
                            (c) => html`
                              <tr>
                                <td data-label="Circuit"><strong>${c.label}</strong></td>
                                <td data-label="Role">${formatCircuitRole(c.role)}</td>
                                <td data-label="Breaker" class="tabular sm-nowrap">
                                  ${c.breakerAmps}A / ${c.voltage}V
                                </td>
                                <td data-label="Load" class="tabular sm-nowrap">
                                  ${c.totalAmps.toFixed(1)}A · ${Math.round(c.totalWatts)}W
                                </td>
                                <td data-label="Utilization" class="tabular sm-text-right">
                                  <span
                                    class="badge ${c.loadPercent >= 100 ? 'badge-danger' : c.loadPercent >= 80 ? 'badge-warn' : ''}"
                                  >
                                    ${Math.round(c.loadPercent)}%
                                  </span>
                                </td>
                                <td data-label="Downstream Gear">
                                  ${c.downstreamLabels.join(', ') || '—'}
                                </td>
                              </tr>
                            `,
                          )
                    }
                  </tbody>
                </table>
              </div>
            `
          : ''
      }
      ${
        options.includePatch
          ? html`
              <h4>Input Patch (${act.inputs.length})</h4>
              <div class="mobile-scroll-hint sm-muted-xs">
                Swipe table horizontally for Routing &amp; Notes →
              </div>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Ch</th>
                      <th>Source</th>
                      <th>Mic / DI</th>
                      <th>Stand</th>
                      <th class="sm-text-center">48V</th>
                      <th>Routing</th>
                      <th>Owner</th>
                      <th>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${
                      act.inputs.length === 0
                        ? html`<tr>
                            <td colspan="8" class="sm-text-center sm-muted">
                              No input channels patched.
                            </td>
                          </tr>`
                        : act.inputs.map(
                            (row) => html`
                              <tr>
                                <td data-label="Ch" class="tabular"><strong>${row.ch}</strong></td>
                                <td data-label="Source">${row.source || '—'}</td>
                                <td data-label="Mic / DI">${row.micType || '—'}</td>
                                <td data-label="Stand">${renderNoOrphanText(row.stand)}</td>
                                <td data-label="48V" class="sm-text-center">
                                  ${row.phantom48v ? html`<span class="badge">48V</span>` : '—'}
                                </td>
                                <td data-label="Routing">
                                  ${renderNoOrphanText(formatRoutingArrows(row.nodeHop))}
                                </td>
                                <td data-label="Owner">${formatPatchOwner(row.owner)}</td>
                                <td data-label="Notes">${renderNoOrphanText(row.notes)}</td>
                              </tr>
                            `,
                          )
                    }
                  </tbody>
                </table>
              </div>
              ${
                act.outputs.length > 0
                  ? html`
                      <h4>Output Patch (${act.outputs.length})</h4>
                      <div class="mobile-scroll-hint sm-muted-xs">
                        Swipe table horizontally for Routing &amp; Notes →
                      </div>
                      <div class="table-wrap">
                        <table>
                          <thead>
                            <tr>
                              <th>Out</th>
                              <th>Bus</th>
                              <th>Format</th>
                              <th>Destination</th>
                              <th>Routing</th>
                              <th>Owner</th>
                              <th>Notes</th>
                            </tr>
                          </thead>
                          <tbody>
                            ${act.outputs.map(
                              (out) => html`
                                <tr>
                                  <td data-label="Out" class="tabular sm-nowrap">
                                    <strong>${out.out}</strong>
                                  </td>
                                  <td data-label="Bus">${out.busName || '—'}</td>
                                  <td data-label="Format">${out.format || '—'}</td>
                                  <td data-label="Destination">${out.destination || '—'}</td>
                                  <td data-label="Routing">
                                    ${renderNoOrphanText(formatRoutingArrows(out.nodeHop))}
                                  </td>
                                  <td data-label="Owner">${formatPatchOwner(out.owner)}</td>
                                  <td data-label="Notes">${renderNoOrphanText(out.notes)}</td>
                                </tr>
                              `,
                            )}
                          </tbody>
                        </table>
                      </div>
                    `
                  : ''
              }
            `
          : ''
      }
    </div>
  `;
}

/** Renders tabbed offline/unconfigured preview for one document's `derivedExports`. */
export function renderOfflineDerivedPreview(p: {
  readonly docId: string;
  readonly docLabel: string;
  readonly derivedExports: EmbeddedDerivedExports | null;
  readonly svgCache: SvgBlobUrlCache;
  readonly selectedActId: string;
  readonly activeSection: 'plot' | 'power' | 'patch';
  readonly colorMode: 'print_bw' | 'print_color';
  readonly onSelectAct: (actId: string) => void;
  readonly onSelectSection: (section: 'plot' | 'power' | 'patch') => void;
  readonly onColorMode: (mode: 'print_bw' | 'print_color') => void;
}): TemplateResult {
  const plotSvgs = p.derivedExports?.plotSvgs ?? [];
  const acts = p.derivedExports?.patchSheet?.acts ?? [];
  const actIds = Array.from(
    new Set<string>([...plotSvgs.map((s) => s.actId), ...acts.map((a) => a.actId)]),
  );
  if (actIds.length === 0) {
    p.svgCache.retainKeys(new Set());
    return html`<div class="sm-muted-sm">No stored plot snapshot or patch sheet yet.</div>`;
  }

  const resolvedActId = actIds.includes(p.selectedActId) ? p.selectedActId : actIds[0]!;
  const actObj = acts.find((a) => a.actId === resolvedActId) ?? null;
  const actSvgs = plotSvgs.filter((s) => s.actId === resolvedActId);
  const hasBw = actSvgs.some((s) => s.colorMode === 'print_bw');
  const hasColor = actSvgs.some((s) => s.colorMode === 'print_color');
  const activeSvg = pickPlotSvgForAct(actSvgs, resolvedActId, p.colorMode);

  const hasPlot = Boolean(activeSvg);
  const hasPower = Boolean(actObj);
  const hasPatch = Boolean(actObj);
  const activeSection =
    p.activeSection === 'power' && hasPower
      ? 'power'
      : p.activeSection === 'patch' && hasPatch
        ? 'patch'
        : hasPlot
          ? 'plot'
          : hasPower
            ? 'power'
            : 'patch';

  const activeKeys = new Set<string>();
  const cacheKey = activeSvg ? `${p.docId}:${resolvedActId}:${activeSvg.colorMode}` : '';
  if (cacheKey) activeKeys.add(cacheKey);
  p.svgCache.retainKeys(activeKeys);

  const availableSections = (
    [
      hasPlot ? ('plot' as const) : null,
      hasPower ? ('power' as const) : null,
      hasPatch ? ('patch' as const) : null,
    ] as const
  ).filter((s): s is 'plot' | 'power' | 'patch' => s !== null);

  return html`
    <div class="offline-preview-controls">
      ${
        actIds.length > 1
          ? html`
              <div class="offline-act-pills" role="group" aria-label="Stage acts">
                ${actIds.map((id) => {
                  const name =
                    acts.find((a) => a.actId === id)?.actName ??
                    plotSvgs.find((s) => s.actId === id)?.actName ??
                    id;
                  return html`
                    <button
                      type="button"
                      class="btn btn-sm offline-act-pill ${id === resolvedActId ? 'active' : ''}"
                      @click=${() => p.onSelectAct(id)}
                    >
                      Act: ${name}
                    </button>
                  `;
                })}
              </div>
            `
          : ''
      }
      <div
        class="offline-section-tabs"
        role="tablist"
        aria-label="Offline preview sections"
        @keydown=${(e: KeyboardEvent) =>
          handleTabListKeydown(
            e,
            availableSections,
            activeSection,
            p.onSelectSection,
            `${p.docId}-offtab-`,
          )}
      >
        ${
          hasPlot
            ? html`<button
                id="${p.docId}-offtab-plot"
                type="button"
                role="tab"
                aria-selected=${activeSection === 'plot'}
                aria-controls="${p.docId}-offpanel"
                tabindex=${activeSection === 'plot' ? '0' : '-1'}
                class="offline-tab ${activeSection === 'plot' ? 'active' : ''}"
                @click=${() => p.onSelectSection('plot')}
              >
                Stage Plot
              </button>`
            : ''
        }
        ${
          hasPower
            ? html`<button
                id="${p.docId}-offtab-power"
                type="button"
                role="tab"
                aria-selected=${activeSection === 'power'}
                aria-controls="${p.docId}-offpanel"
                tabindex=${activeSection === 'power' ? '0' : '-1'}
                class="offline-tab ${activeSection === 'power' ? 'active' : ''}"
                @click=${() => p.onSelectSection('power')}
              >
                AC Power Schedule
              </button>`
            : ''
        }
        ${
          hasPatch
            ? html`<button
                id="${p.docId}-offtab-patch"
                type="button"
                role="tab"
                aria-selected=${activeSection === 'patch'}
                aria-controls="${p.docId}-offpanel"
                tabindex=${activeSection === 'patch' ? '0' : '-1'}
                class="offline-tab ${activeSection === 'patch' ? 'active' : ''}"
                @click=${() => p.onSelectSection('patch')}
              >
                Patch List
              </button>`
            : ''
        }
      </div>
    </div>
    <div
      id="${p.docId}-offpanel"
      role="tabpanel"
      aria-labelledby="${p.docId}-offtab-${activeSection}"
    >
      ${
        activeSection === 'plot' && activeSvg
          ? html`
              <div class="svg-preview-card">
                <div class="svg-preview-head">
                  <span
                    >${p.docLabel}${p.docLabel !== activeSvg.actName ? ` — ${activeSvg.actName}` : ''}</span
                  >
                  ${
                    hasBw && hasColor
                      ? html`
                          <div class="seg-group" role="group" aria-label="Plot color mode">
                            <button
                              type="button"
                              class="seg-btn ${p.colorMode === 'print_bw' ? 'active' : ''}"
                              @click=${() => p.onColorMode('print_bw')}
                            >
                              B&amp;W
                            </button>
                            <button
                              type="button"
                              class="seg-btn ${p.colorMode === 'print_color' ? 'active' : ''}"
                              @click=${() => p.onColorMode('print_color')}
                            >
                              Color
                            </button>
                          </div>
                        `
                      : ''
                  }
                </div>
                ${renderDerivedPlotSvgImg(
                  activeSvg,
                  p.svgCache,
                  cacheKey,
                  `${p.docLabel} — ${activeSvg.actName}`,
                )}
              </div>
            `
          : ''
      }
      ${
        activeSection === 'power' && actObj
          ? renderDerivedPatchActTables(actObj, { includePower: true, includePatch: false })
          : ''
      }
      ${
        activeSection === 'patch' && actObj
          ? renderDerivedPatchActTables(actObj, { includePower: false, includePatch: true })
          : ''
      }
    </div>
  `;
}

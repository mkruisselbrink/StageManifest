// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Safe read-only renderers for `EmbeddedDerivedExports` (`plotSvgs` via `<img src="blob:...">`
 * and `patchSheet` input/output/node/power tables), shared across `<sm-embed-app-frame>`,
 * `<sm-event-advancing-packet>`, and `<sm-share-view>`.
 */

import type { DerivedPatchActExport, EmbeddedPlotSvgExport } from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import type { SvgBlobUrlCache } from './svg-blob-url.js';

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
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Circuit</th>
                      <th>Role</th>
                      <th class="sm-text-right">Breaker</th>
                      <th class="sm-text-right">Load</th>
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
                                <td><strong>${c.label}</strong></td>
                                <td>${c.role}</td>
                                <td class="tabular sm-text-right">
                                  ${c.breakerAmps}A / ${c.voltage}V
                                </td>
                                <td class="tabular sm-text-right">
                                  ${c.totalAmps.toFixed(1)}A · ${Math.round(c.totalWatts)}W
                                </td>
                                <td class="tabular sm-text-right">
                                  <span
                                    class="badge ${c.loadPercent >= 100 ? 'badge-danger' : c.loadPercent >= 80 ? 'badge-warn' : ''}"
                                  >
                                    ${Math.round(c.loadPercent)}%
                                  </span>
                                </td>
                                <td>${c.downstreamLabels.join(', ') || '—'}</td>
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
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Ch</th>
                      <th>Source</th>
                      <th>Mic / DI</th>
                      <th>Stand</th>
                      <th>48V</th>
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
                                <td class="tabular"><strong>${row.ch}</strong></td>
                                <td>${row.source || '—'}</td>
                                <td>${row.micType || '—'}</td>
                                <td>${row.stand || '—'}</td>
                                <td>
                                  ${row.phantom48v ? html`<span class="badge">48V</span>` : '—'}
                                </td>
                                <td class="sm-muted-sm">${row.nodeHop || '—'}</td>
                                <td>${row.owner}</td>
                                <td>${row.notes || '—'}</td>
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
                                  <td class="tabular"><strong>${out.out}</strong></td>
                                  <td>${out.busName || '—'}</td>
                                  <td>${out.format || '—'}</td>
                                  <td>${out.destination || '—'}</td>
                                  <td class="sm-muted-sm">${out.nodeHop || '—'}</td>
                                  <td>${out.owner}</td>
                                  <td>${out.notes || '—'}</td>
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

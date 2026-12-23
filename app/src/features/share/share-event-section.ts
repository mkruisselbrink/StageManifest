// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Read-only Event / Single-Act Advancing renderer for `<sm-share-view>`
 * displaying Stage Plot SVG (+ Export SVG + layer toggle), AC Power Schedule,
 * Patch List, and Pack List according to the share link's redaction scope.
 */

import {
  formatPatchStandDisplay,
  renderStagePlotSvg,
  type EffectiveInputPatch,
  type EffectiveOutputPatch,
  type EffectiveStagePlot,
  type EventPatchDevice,
  type PowerCircuitSummary,
  type ShareLinkScope,
} from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import { downloadTextFile } from 'stagebus/utils';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import type { SvgBlobUrlCache } from '../../shared/svg-blob-url.js';
import {
  renderSharedEmbeddedAdvancing,
  type SharedEmbeddedStagePayload,
} from './share-embedded-section.js';

/** Shape of one act block returned by `GET /api/share/:token` for `event_advancing`. */
export interface SharedActPayload {
  readonly act: {
    readonly id: string;
    readonly name: string;
    readonly actKind: string;
    readonly startAt: string | null;
    readonly endAt: string | null;
    readonly notes: string;
  };
  readonly patch: {
    readonly effectiveInputs: readonly EffectiveInputPatch[];
    readonly effectiveOutputs: readonly EffectiveOutputPatch[];
  } | null;
  readonly stagePlot: EffectiveStagePlot | null;
  readonly powerSchedule: { readonly circuits: readonly PowerCircuitSummary[] } | null;
}

/** Shape of `eventAdvancing` returned by `GET /api/share/:token`. */
export interface SharedEventAdvancingPayload {
  readonly event: {
    readonly id: string;
    readonly name: string;
    readonly venue: string;
    readonly startAt: string;
    readonly endAt: string;
    readonly status: string;
    readonly notes: string;
  };
  readonly singleActOnly: boolean;
  readonly devices: readonly EventPatchDevice[];
  readonly acts: readonly SharedActPayload[];
  readonly embeddedStages?: readonly SharedEmbeddedStagePayload[];
  readonly packList:
    | readonly {
        readonly modelName: string;
        readonly categoryName: string;
        readonly quantity: number;
        readonly notes: string;
      }[]
    | null;
}

function downloadSvg(svgMarkup: string, filename: string): void {
  downloadTextFile(svgMarkup, filename, 'image/svg+xml;charset=utf-8');
}

/** Renders the Event / Single-Act Advancing sections for a public read-only share link. */
export function renderSharedEventAdvancing(p: {
  readonly data: SharedEventAdvancingPayload;
  readonly scope: ShareLinkScope;
  readonly selectedActId: string;
  readonly activeTab: 'stage-plot' | 'power' | 'patch' | 'pack';
  readonly plotMode: 'combined' | 'stage_setup' | 'power_backbone';
  readonly embedColorMode?: 'print_bw' | 'print_color';
  readonly svgCache?: SvgBlobUrlCache;
  readonly onSelectAct: (actId: string) => void;
  readonly onSelectTab: (tab: 'stage-plot' | 'power' | 'patch' | 'pack') => void;
  readonly onPlotMode: (mode: 'combined' | 'stage_setup' | 'power_backbone') => void;
  readonly onEmbedColorMode?: (mode: 'print_bw' | 'print_color') => void;
}): TemplateResult {
  const { data, scope } = p;
  const startDate = new Date(data.event.startAt).toLocaleDateString();
  const endDate = new Date(data.event.endAt).toLocaleDateString();
  const dateDisplay = startDate === endDate ? startDate : `${startDate} – ${endDate}`;

  if (data.embeddedStages && data.embeddedStages.length > 0 && p.svgCache) {
    return renderSharedEmbeddedAdvancing({
      eventName: data.event.name,
      stages: data.embeddedStages,
      scope,
      selectedActId: p.selectedActId,
      activeTab: p.activeTab,
      colorMode: p.embedColorMode ?? 'print_bw',
      svgCache: p.svgCache,
      onSelectAct: p.onSelectAct,
      onSelectTab: p.onSelectTab,
      onColorMode: (mode) => p.onEmbedColorMode?.(mode),
      packList: data.packList,
      singleActOnly: data.singleActOnly,
      eventVenue: data.event.venue,
      dateDisplay,
      eventNotes: data.event.notes,
    });
  }

  const currentAct = data.acts.find((a) => a.act.id === p.selectedActId) ?? data.acts[0] ?? null;

  const hasPlot = (scope.includeStagePlot ?? true) && Boolean(currentAct?.stagePlot);
  const hasPower = (scope.includePowerSchedule ?? true) && Boolean(currentAct?.powerSchedule);
  const hasPatch = (scope.includePatchList ?? true) && Boolean(currentAct?.patch);
  const hasPack = Boolean(scope.includePackList && data.packList);
  const actBadgeLabel = currentAct
    ? /^act\b/i.test(currentAct.act.name.trim())
      ? currentAct.act.name
      : `Act: ${currentAct.act.name}`
    : '';
  const slugify = (v: string) =>
    v
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

  const svgMarkup =
    hasPlot && currentAct?.stagePlot
      ? renderStagePlotSvg(currentAct.stagePlot, { plotMode: p.plotMode })
      : '';

  return html`
    <div class="card adv-header-card">
      <div class="sm-row-between sm-row-start">
        <div>
          <h2 class="adv-title">${data.event.name}</h2>
          <div class="sm-muted-sm sm-mt-xs">
            ${data.event.venue || 'Venue TBD'} · ${dateDisplay}
          </div>
        </div>
        ${
          data.singleActOnly && currentAct
            ? html`<span class="badge badge-info">${actBadgeLabel}</span>`
            : data.acts.length > 1
              ? html`<div class="no-print sm-row-sm sm-row-wrap">
                  ${data.acts.map(
                    (a) => html`
                      <button
                        type="button"
                        class="btn btn-sm ${currentAct?.act.id === a.act.id ? 'btn-primary' : ''}"
                        @click=${() => p.onSelectAct(a.act.id)}
                      >
                        ${a.act.name}
                      </button>
                    `,
                  )}
                </div>`
              : ''
        }
      </div>
      ${data.event.notes ? html`<p class="sm-m-0 sm-text-sm">${data.event.notes}</p>` : ''}
      ${
        currentAct?.act.notes
          ? html`<p class="sm-m-0 sm-muted-sm">
              <strong>${currentAct.act.name} Notes:</strong> ${currentAct.act.notes}
            </p>`
          : ''
      }
    </div>

    <div class="share-tabs no-print" role="tablist" aria-label="Advancing sections">
      ${
        hasPlot
          ? html`<button
              type="button"
              role="tab"
              aria-selected=${p.activeTab === 'stage-plot'}
              class="share-tab ${p.activeTab === 'stage-plot' ? 'active' : ''}"
              @click=${() => p.onSelectTab('stage-plot')}
            >
              Stage Plot
            </button>`
          : ''
      }
      ${
        hasPower
          ? html`<button
              type="button"
              role="tab"
              aria-selected=${p.activeTab === 'power'}
              class="share-tab ${p.activeTab === 'power' ? 'active' : ''}"
              @click=${() => p.onSelectTab('power')}
            >
              AC Power Schedule
            </button>`
          : ''
      }
      ${
        hasPatch
          ? html`<button
              type="button"
              role="tab"
              aria-selected=${p.activeTab === 'patch'}
              class="share-tab ${p.activeTab === 'patch' ? 'active' : ''}"
              @click=${() => p.onSelectTab('patch')}
            >
              Patch List
            </button>`
          : ''
      }
      ${
        hasPack
          ? html`<button
              type="button"
              role="tab"
              aria-selected=${p.activeTab === 'pack'}
              class="share-tab ${p.activeTab === 'pack' ? 'active' : ''}"
              @click=${() => p.onSelectTab('pack')}
            >
              Pack List (${data.packList?.length ?? 0})
            </button>`
          : ''
      }
    </div>

    ${
      hasPlot && currentAct?.stagePlot
        ? html`
            <div class="card print-section ${p.activeTab === 'stage-plot' ? '' : 'is-hidden'}">
              <h3 class="print-only-heading">Stage Plot</h3>
              <div class="no-print sm-row-between">
                <div class="seg-group" role="group" aria-label="Stage plot layer">
                  <button
                    type="button"
                    class="seg-btn ${p.plotMode === 'combined' ? 'active' : ''}"
                    @click=${() => p.onPlotMode('combined')}
                  >
                    Combined
                  </button>
                  <button
                    type="button"
                    class="seg-btn ${p.plotMode === 'stage_setup' ? 'active' : ''}"
                    @click=${() => p.onPlotMode('stage_setup')}
                  >
                    Stage Setup
                  </button>
                  <button
                    type="button"
                    class="seg-btn ${p.plotMode === 'power_backbone' ? 'active' : ''}"
                    @click=${() => p.onPlotMode('power_backbone')}
                  >
                    Power & Backbone
                  </button>
                </div>
                <button
                  type="button"
                  class="btn btn-sm"
                  @click=${() =>
                    downloadSvg(
                      svgMarkup,
                      `${slugify(data.event.name) || 'event'}-${slugify(currentAct.act.name) || 'act'}-stage-plot.svg`,
                    )}
                >
                  Export SVG
                </button>
              </div>
              <div class="svg-frame">${unsafeHTML(svgMarkup)}</div>
            </div>
          `
        : ''
    }
    ${
      hasPower && currentAct?.powerSchedule
        ? html`
            <div class="card print-section ${p.activeTab === 'power' ? '' : 'is-hidden'}">
              <h3 class="adv-section-title">AC Power Circuit Schedule</h3>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Circuit Drop</th>
                      <th class="sm-text-right">Breaker</th>
                      <th class="sm-text-right">Load (A)</th>
                      <th class="sm-text-right">Load (W)</th>
                      <th class="sm-text-right">Utilization</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${
                      currentAct.powerSchedule.circuits.length === 0
                        ? html`<tr>
                            <td colspan="5" class="sm-text-center sm-muted">
                              No AC power drops configured for this act.
                            </td>
                          </tr>`
                        : currentAct.powerSchedule.circuits.map(
                            (c) => html`
                              <tr>
                                <td><strong>${c.label}</strong></td>
                                <td class="tabular sm-text-right">
                                  ${c.breakerAmps}A · ${c.voltage}V
                                </td>
                                <td class="tabular sm-text-right">${c.totalAmps.toFixed(1)}A</td>
                                <td class="tabular sm-text-right">${Math.round(c.totalWatts)}W</td>
                                <td class="tabular sm-text-right">
                                  <span
                                    class="badge ${c.status === 'overload_100pct' ? 'badge-danger' : c.status === 'warning_80pct' ? 'badge-warn' : ''}"
                                  >
                                    ${Math.round(c.loadPercent)}%
                                  </span>
                                </td>
                              </tr>
                            `,
                          )
                    }
                  </tbody>
                </table>
              </div>
            </div>
          `
        : ''
    }
    ${
      hasPatch && currentAct?.patch
        ? html`
            <div class="card print-section ${p.activeTab === 'patch' ? '' : 'is-hidden'}">
              <h3 class="adv-section-title">
                Input Patch (${currentAct.patch.effectiveInputs.length})
              </h3>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Ch</th>
                      <th>Source</th>
                      <th>48V</th>
                      <th>Stand / Mount</th>
                      <th>Routing</th>
                      <th class="sm-text-right">Cable</th>
                      ${scope.includeNotes ? html`<th>Notes</th>` : ''}
                    </tr>
                  </thead>
                  <tbody>
                    ${
                      currentAct.patch.effectiveInputs.length === 0
                        ? html`<tr>
                            <td colspan="7" class="sm-text-center sm-muted">
                              No input channels patched for this act.
                            </td>
                          </tr>`
                        : currentAct.patch.effectiveInputs.map(
                            (ei) => html`
                              <tr>
                                <td class="tabular"><strong>${ei.patch.channelNumber}</strong></td>
                                <td>${ei.patch.sourceName}</td>
                                <td>
                                  ${
                                    ei.patch.phantom48v ? html`<span class="badge">48V</span>` : '—'
                                  }
                                </td>
                                <td>
                                  ${formatPatchStandDisplay(
                                    ei.patch,
                                    currentAct.patch!.effectiveInputs,
                                  )}
                                </td>
                                <td class="sm-muted-sm">${ei.chain.summary || '—'}</td>
                                <td class="tabular sm-text-right">
                                  ${ei.patch.cableLengthFt ? `${ei.patch.cableLengthFt} ft` : '—'}
                                </td>
                                ${scope.includeNotes ? html`<td>${ei.patch.notes || '—'}</td>` : ''}
                              </tr>
                            `,
                          )
                    }
                  </tbody>
                </table>
              </div>
              ${
                currentAct.patch.effectiveOutputs.length > 0
                  ? html`
                      <h3 class="adv-output-title">
                        Output Patch (${currentAct.patch.effectiveOutputs.length})
                      </h3>
                      <div class="table-wrap">
                        <table>
                          <thead>
                            <tr>
                              <th>Out</th>
                              <th>Bus / Destination</th>
                              <th>Routing</th>
                              <th class="sm-text-right">Cable</th>
                              ${scope.includeNotes ? html`<th>Notes</th>` : ''}
                            </tr>
                          </thead>
                          <tbody>
                            ${currentAct.patch.effectiveOutputs.map(
                              (eo) => html`
                                <tr>
                                  <td class="tabular">
                                    <strong>${eo.patch.outputNumber}</strong>
                                  </td>
                                  <td>
                                    ${
                                      [eo.patch.busName, eo.patch.destinationLabel]
                                        .filter(Boolean)
                                        .join(' · ') || '—'
                                    }
                                  </td>
                                  <td class="sm-muted-sm">${eo.chain.summary || '—'}</td>
                                  <td class="tabular sm-text-right">
                                    ${eo.patch.cableLengthFt ? `${eo.patch.cableLengthFt} ft` : '—'}
                                  </td>
                                  ${
                                    scope.includeNotes
                                      ? html`<td>${eo.patch.notes || '—'}</td>`
                                      : ''
                                  }
                                </tr>
                              `,
                            )}
                          </tbody>
                        </table>
                      </div>
                    `
                  : ''
              }
            </div>
          `
        : ''
    }
    ${
      hasPack && data.packList
        ? html`
            <div class="card print-section ${p.activeTab === 'pack' ? '' : 'is-hidden'}">
              <h3 class="adv-section-title">Event Pack List (${data.packList.length})</h3>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Equipment Model</th>
                      <th>Category</th>
                      <th class="sm-text-right">Qty</th>
                      ${scope.includeNotes ? html`<th>Notes</th>` : ''}
                    </tr>
                  </thead>
                  <tbody>
                    ${
                      data.packList.length === 0
                        ? html`<tr>
                            <td colspan="4" class="sm-text-center sm-muted">
                              No planned equipment items on this event.
                            </td>
                          </tr>`
                        : data.packList.map(
                            (it) => html`
                              <tr>
                                <td><strong>${it.modelName}</strong></td>
                                <td>${it.categoryName}</td>
                                <td class="tabular sm-text-right">${it.quantity}</td>
                                ${scope.includeNotes ? html`<td>${it.notes || '—'}</td>` : ''}
                              </tr>
                            `,
                          )
                    }
                  </tbody>
                </table>
              </div>
            </div>
          `
        : ''
    }
  `;
}

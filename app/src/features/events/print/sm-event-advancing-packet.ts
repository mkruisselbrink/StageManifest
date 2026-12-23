// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Printable `@media print` Advancing Packet (`<sm-event-advancing-packet>`)
 * rendering stored embedded stage plot SVGs (`<img src="blob:...">`) + derived
 * AC Power & Patch Sheet tables across all stage documents (with legacy fallback).
 */

import {
  DEFAULT_CONNECTOR_TYPES,
  filterStagePlotForMode,
  renderStagePlotSvg,
  type EmbeddedDocumentRecord,
  type EmbeddedDocumentSummaryResponse,
  type EventPatchSheetPayload,
  type ItemModel,
  type StageEvent,
} from '@stagemanifest/core';
import type { AppStateSnapshot, EventStagePlotsResponse } from '@stagemanifest/state';
import { html, LitElement, type TemplateResult } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { formatDateRange } from '../../../lib/format/datetime.js';
import {
  pickPlotSvgForAct,
  renderDerivedPatchActTables,
  renderDerivedPlotSvgImg,
} from '../../../shared/embedded-preview.js';
import { SvgBlobUrlCache } from '../../../shared/svg-blob-url.js';
import { eventAdvancingPacketStyles } from './sm-event-advancing-packet.css.js';
import './sm-event-patch-sheet.js';

/** Multi-page `@media print` Advancing Packet (`<sm-event-advancing-packet>`). */
export class SmEventAdvancingPacket extends LitElement {
  public static override styles = [eventAdvancingPacketStyles];

  public static override properties = {
    active: { type: Boolean, reflect: true },
    state: { attribute: false },
    event: { attribute: false },
    models: { attribute: false },
    stagePlotsData: { attribute: false },
    embeddedDocs: { attribute: false },
    patchSheet: { attribute: false },
    selectedActId: { type: String },
    includeStagePlot: { type: Boolean },
    includeBackbonePlot: { type: Boolean },
    includePowerSchedule: { type: Boolean },
    includePatchSheet: { type: Boolean },
  };

  public active = false;
  public state!: AppStateSnapshot;
  public event: StageEvent | null = null;
  public models: readonly ItemModel[] = [];
  public stagePlotsData: EventStagePlotsResponse | null = null;
  public embeddedDocs: readonly (EmbeddedDocumentRecord | EmbeddedDocumentSummaryResponse)[] = [];
  public patchSheet: EventPatchSheetPayload | null = null;
  public selectedActId = '';
  public includeStagePlot = true;
  public includeBackbonePlot = false;
  public includePowerSchedule = true;
  public includePatchSheet = true;

  private readonly svgCache = new SvgBlobUrlCache(this);

  private renderEmbeddedPacket(
    dateLine: string,
    footerBrand: string,
  ): TemplateResult | readonly TemplateResult[] {
    const stageDocs = this.embeddedDocs.filter(
      (d) => d.appKind === 'stageplot' && d.derivedExports,
    );
    const activeKeys = new Set<string>();
    const pages: TemplateResult[] = [];

    for (const doc of stageDocs) {
      const exports = doc.derivedExports!;
      const acts = exports.patchSheet?.acts ?? [];
      const plotSvgs = exports.plotSvgs ?? [];
      const actIds = new Set<string>([
        ...acts.map((a) => a.actId),
        ...plotSvgs.map((p) => p.actId),
      ]);
      const targetActIds =
        this.selectedActId && actIds.has(this.selectedActId)
          ? [this.selectedActId]
          : Array.from(actIds);

      for (const actId of targetActIds) {
        const actObj = acts.find((a) => a.actId === actId) ?? null;
        const svgObj = this.includeStagePlot
          ? pickPlotSvgForAct(plotSvgs, actId, 'print_bw')
          : null;
        const actLabel = actObj?.actName ?? svgObj?.actName ?? doc.label;
        const stageHeading = `${doc.label}${actLabel !== doc.label ? ` — ${actLabel}` : ''}`;

        if (svgObj || (actObj && this.includePowerSchedule)) {
          const cacheKey = `pkt:${doc.id}:${actId}:${svgObj?.colorMode ?? 'none'}`;
          if (svgObj) activeKeys.add(cacheKey);
          pages.push(html`
            <section class="packet-page">
              <div class="packet-header">
                <h1>${this.event!.name} — ${stageHeading}</h1>
                <div class="packet-meta">
                  <div>${dateLine}</div>
                  ${this.event!.venue ? html`<div>${this.event!.venue}</div>` : ''}
                </div>
              </div>
              ${
                svgObj
                  ? html`<div class="svg-frame">
                      ${renderDerivedPlotSvgImg(svgObj, this.svgCache, cacheKey, stageHeading)}
                    </div>`
                  : ''
              }
              ${
                actObj && this.includePowerSchedule
                  ? renderDerivedPatchActTables(actObj, {
                      includePower: true,
                      includePatch: false,
                    })
                  : ''
              }
              <div class="footer-bar">
                <span>${footerBrand} · ${doc.label}</span>
                <span>${this.event!.name}</span>
              </div>
            </section>
          `);
        }

        if (actObj && this.includePatchSheet) {
          pages.push(html`
            <section class="packet-page">
              <div class="packet-header">
                <h1>${this.event!.name} — Patch Sheet (${stageHeading})</h1>
                <div class="packet-meta">
                  <div>${dateLine}</div>
                  ${this.event!.venue ? html`<div>${this.event!.venue}</div>` : ''}
                </div>
              </div>
              ${renderDerivedPatchActTables(actObj, {
                includePower: false,
                includePatch: true,
              })}
              <div class="footer-bar">
                <span>${footerBrand} · Patch Sheet</span>
                <span>${this.event!.name}</span>
              </div>
            </section>
          `);
        }
      }
    }

    this.svgCache.retainKeys(activeKeys);
    return pages;
  }

  protected override render() {
    if (!this.active || !this.event) return html``;

    const dateLine = formatDateRange(
      this.event.startAt,
      this.event.endAt,
      this.state?.instanceTimezone ?? 'UTC',
    );
    const footerBrand = this.state?.companyName?.trim() || 'StageManifest';

    const hasEmbeddedExports = this.embeddedDocs.some(
      (d) =>
        d.appKind === 'stageplot' &&
        ((d.derivedExports?.plotSvgs?.length ?? 0) > 0 ||
          (d.derivedExports?.patchSheet?.acts.length ?? 0) > 0),
    );
    if (hasEmbeddedExports) {
      return this.renderEmbeddedPacket(dateLine, footerBrand);
    }

    const effPlots = this.stagePlotsData?.effectivePlots ?? [];
    const targetPlot = effPlots.find((p) => p.actId === this.selectedActId) ?? effPlots[0] ?? null;
    const circuits = (this.stagePlotsData?.verification.circuits ?? []).filter(
      (c) => !targetPlot || c.actId === targetPlot.actId,
    );
    const runs = (this.stagePlotsData?.verification.runs ?? []).filter(
      (r) => !targetPlot || r.actId === targetPlot.actId,
    );
    const connLabelById = new Map(
      (this.state?.connectorTypes?.length
        ? this.state.connectorTypes
        : DEFAULT_CONNECTOR_TYPES
      ).map((c) => [c.id, c.label.replace(/\s*\((Male|Female)\)$/i, '')]),
    );

    const splitPlots = this.includeStagePlot && this.includeBackbonePlot;
    const mixerDeviceIds = new Set(
      (this.patchSheet?.devices ?? []).filter((d) => d.role === 'mixer').map((d) => d.id),
    );
    const runVerById = new Map(runs.map((r) => [r.runId, r]));
    const nodesById = new Map((targetPlot?.nodes ?? []).map((n) => [n.id, n]));
    const signalBackbone = targetPlot
      ? filterStagePlotForMode(targetPlot, 'signal_backbone')
      : null;
    const hasPowerPlot = Boolean(
      targetPlot &&
      (targetPlot.powerDrops.length > 0 || targetPlot.cableRuns.some((r) => r.kind === 'power')),
    );

    const renderHeader = (title: string) => html`
      <div class="packet-header">
        <h1>${this.event!.name} — ${title}${targetPlot ? ` (${targetPlot.actName})` : ''}</h1>
        <div class="packet-meta">
          <div>${dateLine}</div>
          ${this.event!.venue ? html`<div>${this.event!.venue}</div>` : ''}
        </div>
      </div>
    `;

    const renderSignalBackboneTable = () => {
      if (!signalBackbone || signalBackbone.visibleRuns.length === 0) return '';
      return html`
        <h2>Signal Backbone Runs</h2>
        <table>
          <thead>
            <tr>
              <th>From</th>
              <th>To</th>
              <th>Signal</th>
              <th>Length</th>
              <th>Matched Cable</th>
            </tr>
          </thead>
          <tbody>
            ${signalBackbone.visibleRuns.map((run) => {
              const fromLabel =
                run.fromEndpoint.kind === 'node'
                  ? (nodesById.get(run.fromEndpoint.id)?.label ?? run.label)
                  : run.label;
              const toLabel = nodesById.get(run.toEndpoint.id)?.label ?? '—';
              const ver = runVerById.get(run.id);
              return html`
                <tr>
                  <td><strong>${fromLabel}</strong></td>
                  <td>${toLabel}</td>
                  <td>
                    ${run.signalType === 'audio-analog-cat' ? 'Cat6 (Analog)' : run.signalType}
                  </td>
                  <td>${ver ? `${ver.length.roundedUpFt} ft` : '—'}</td>
                  <td>${ver?.matchResult?.matchedModelName ?? '—'}</td>
                </tr>
              `;
            })}
          </tbody>
        </table>
      `;
    };

    const renderPowerTable = () => html`
      <h2>AC Power Circuit Schedule</h2>
      <table>
        <thead>
          <tr>
            <th>Venue Drop</th>
            <th>Breaker</th>
            <th>Outlets</th>
            <th>Load</th>
            <th>Continuous Draw</th>
            <th>Downstream Gear</th>
          </tr>
        </thead>
        <tbody>
          ${circuits.map(
            (c) => html`
              <tr>
                <td>
                  <strong>${c.label}</strong>
                  ${
                    c.circuitLabel
                      ? html`<div class="packet-circuit-label">${c.circuitLabel}</div>`
                      : ''
                  }
                </td>
                <td>${c.breakerAmps}A / ${c.voltage}V</td>
                <td>
                  ${c.directUsedOutlets} / ${c.outletCount}
                  (${connLabelById.get(c.connectorType) ?? c.connectorType})
                </td>
                <td
                  class="packet-load-cell ${
                    c.status === 'overload_100pct'
                      ? 'load-overload'
                      : c.status === 'warning_80pct'
                        ? 'load-warn'
                        : ''
                  }"
                >
                  ${c.loadPercent.toFixed(0)}%${
                    c.status === 'overload_100pct'
                      ? ' ✕ >100%'
                      : c.status === 'warning_80pct'
                        ? ' ⚠ >80%'
                        : ''
                  }
                </td>
                <td>${c.totalAmps.toFixed(1)}A · ${Math.round(c.totalWatts)}W</td>
                <td>${c.downstreamLabels.join(', ') || '—'}</td>
              </tr>
            `,
          )}
        </tbody>
      </table>
    `;

    return html`
      ${
        this.includeStagePlot && targetPlot
          ? html`
              <section class="packet-page">
                ${renderHeader(splitPlots ? 'Stage & Mic Setup Plot' : 'Stage Plot')}
                <div class="svg-frame">
                  ${unsafeHTML(
                    renderStagePlotSvg(targetPlot, {
                      plotMode: splitPlots ? 'stage_setup' : 'combined',
                      cableLabelMode: 'compact',
                      mixerDeviceIds,
                      runVerifications: runs,
                      circuits,
                    }),
                  )}
                </div>
                ${!this.includeBackbonePlot && this.includePowerSchedule && circuits.length > 0 ? renderPowerTable() : ''}
                <div class="footer-bar">
                  <span>${footerBrand} · ${splitPlots ? 'Stage & Mic Setup' : 'Stage Plot'}</span>
                  <span>${this.event.name}</span>
                </div>
              </section>
            `
          : ''
      }
      ${
        this.includeBackbonePlot && targetPlot
          ? html`
              <section class="packet-page">
                ${renderHeader('Signal Backbone')}
                <div class="svg-frame">
                  ${unsafeHTML(
                    renderStagePlotSvg(targetPlot, {
                      plotMode: 'signal_backbone',
                      cableLabelMode: 'compact',
                      mixerDeviceIds,
                      runVerifications: runs,
                      circuits,
                    }),
                  )}
                </div>
                ${renderSignalBackboneTable()}
                <div class="footer-bar">
                  <span>${footerBrand} · Signal Backbone</span>
                  <span>${this.event.name}</span>
                </div>
              </section>
            `
          : ''
      }
      ${
        this.includePowerSchedule && (hasPowerPlot || circuits.length > 0)
          ? html`
              <section class="packet-page">
                ${renderHeader(hasPowerPlot ? 'AC Power Plot & Circuit Schedule' : 'AC Power Circuit Schedule')}
                ${
                  hasPowerPlot && targetPlot
                    ? html`
                        <div class="svg-frame">
                          ${unsafeHTML(
                            renderStagePlotSvg(targetPlot, {
                              plotMode: 'power_only',
                              cableLabelMode: 'compact',
                              mixerDeviceIds,
                              runVerifications: runs,
                              circuits,
                            }),
                          )}
                        </div>
                      `
                    : ''
                }
                ${circuits.length > 0 ? renderPowerTable() : ''}
                <div class="footer-bar">
                  <span>${footerBrand} · AC Power</span>
                  <span>${this.event.name}</span>
                </div>
              </section>
            `
          : ''
      }
      ${
        this.includePatchSheet && this.patchSheet
          ? html`
              <section class="packet-page">
                <sm-event-patch-sheet
                  active
                  footerLabel="Advancing Packet"
                  .state=${this.state}
                  .models=${this.models}
                  .event=${this.event}
                  .sheet=${this.patchSheet}
                  .selectedActId=${this.selectedActId}
                ></sm-event-patch-sheet>
              </section>
            `
          : ''
      }
    `;
  }
}

if (!customElements.get('sm-event-advancing-packet')) {
  customElements.define('sm-event-advancing-packet', SmEventAdvancingPacket);
}

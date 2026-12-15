// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Printable `@media print` Advancing Packet (`<sm-event-advancing-packet>`)
 * combining vector Stage Plot SVG(s), AC Power Circuit Schedule, and optional
 * Input/Output Patch Sheet with clean page breaks.
 */

import {
  DEFAULT_CONNECTOR_TYPES,
  renderStagePlotSvg,
  type EventPatchSheetPayload,
  type ItemModel,
  type StageEvent,
} from '@stagemanifest/core';
import type { AppStateSnapshot, EventStagePlotsResponse } from '@stagemanifest/state';
import { css, html, LitElement } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { formatDateRange } from '../../formatters.js';
import '../sm-event-patch-sheet.js';

/** Multi-page `@media print` Advancing Packet (`<sm-event-advancing-packet>`). */
export class SmEventAdvancingPacket extends LitElement {
  public static override styles = css`
    :host {
      display: none;
    }
    @media print {
      :host([active]) {
        display: block;
        color: #0f172a;
        background: #ffffff;
        font-family:
          system-ui,
          -apple-system,
          sans-serif;
      }
      .packet-page {
        page-break-after: always;
        break-after: page;
      }
      .packet-page + .packet-page {
        margin-top: 1.5rem;
      }
      .packet-page:last-child {
        page-break-after: auto;
        break-after: auto;
      }
      .load-warn {
        background: #fef3c7;
        font-weight: 700;
      }
      .load-overload {
        background: #fee2e2;
        font-weight: 700;
      }
      .packet-header {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        border-bottom: 2px solid #0f172a;
        padding-bottom: 0.35rem;
        margin-bottom: 0.65rem;
      }
      .packet-header h1 {
        margin: 0;
        font-size: 1.05rem;
        line-height: 1.25;
      }
      .packet-meta {
        font-size: 0.78rem;
        color: #475569;
        text-align: right;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .svg-frame {
        border: 1px solid #cbd5e1;
        border-radius: 4px;
        padding: 0.35rem;
        margin-bottom: 0.75rem;
      }
      .svg-frame svg {
        width: 100%;
        height: auto;
        max-height: 6.5in;
        display: block;
      }
      table {
        width: 100%;
        border-collapse: separate;
        border-spacing: 0;
        border: 1px solid #94a3b8;
        font-size: 0.76rem;
        font-variant-numeric: tabular-nums;
      }
      th,
      td {
        padding: 0.3rem 0.45rem;
        border-bottom: 1px solid #cbd5e1;
        border-right: 1px solid #cbd5e1;
        text-align: left;
      }
      th:last-child,
      td:last-child {
        border-right: none;
      }
      tr:last-child td {
        border-bottom: none;
      }
      th {
        background: #f1f5f9;
        font-weight: 700;
        text-transform: uppercase;
        font-size: 0.68rem;
      }
      h2 {
        margin: 0.65rem 0 0.3rem;
        font-size: 0.9rem;
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }
      .footer-bar {
        display: flex;
        justify-content: space-between;
        margin-top: 0.85rem;
        padding-top: 0.45rem;
        border-top: 1px solid #94a3b8;
        font-size: 0.75rem;
        color: #475569;
      }
    }
  `;

  public static override properties = {
    active: { type: Boolean, reflect: true },
    state: { attribute: false },
    event: { attribute: false },
    models: { attribute: false },
    stagePlotsData: { attribute: false },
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
  public patchSheet: EventPatchSheetPayload | null = null;
  public selectedActId = '';
  public includeStagePlot = true;
  public includeBackbonePlot = false;
  public includePowerSchedule = true;
  public includePatchSheet = true;

  protected override render() {
    if (!this.active || !this.event) return html``;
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

    const dateLine = formatDateRange(
      this.event.startAt,
      this.event.endAt,
      this.state?.instanceTimezone ?? 'UTC',
    );
    const footerBrand = this.state?.companyName?.trim() || 'StageManifest';
    const splitPlots = this.includeStagePlot && this.includeBackbonePlot;
    const renderHeader = (title: string) => html`
      <div class="packet-header">
        <h1>${this.event!.name} — ${title}${targetPlot ? ` (${targetPlot.actName})` : ''}</h1>
        <div class="packet-meta">
          <div>${dateLine}</div>
          ${this.event!.venue ? html`<div>${this.event!.venue}</div>` : ''}
        </div>
      </div>
    `;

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
                      ? html`<div style="font-size:0.7rem;color:#475569">${c.circuitLabel}</div>`
                      : ''
                  }
                </td>
                <td>${c.breakerAmps}A / ${c.voltage}V</td>
                <td>
                  ${c.directUsedOutlets} / ${c.outletCount}
                  (${connLabelById.get(c.connectorType) ?? c.connectorType})
                </td>
                <td
                  style="white-space:nowrap"
                  class=${
                    c.status === 'overload_100pct'
                      ? 'load-overload'
                      : c.status === 'warning_80pct'
                        ? 'load-warn'
                        : ''
                  }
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
        (this.includeBackbonePlot && targetPlot) ||
        (!this.includeStagePlot && this.includePowerSchedule && circuits.length > 0)
          ? (() => {
              const title =
                this.includeBackbonePlot && targetPlot
                  ? 'Power & Signal Backbone'
                  : 'AC Power Circuit Schedule';
              return html`
                <section class="packet-page">
                  ${renderHeader(title)}
                  ${
                    this.includeBackbonePlot && targetPlot
                      ? html`
                          <div class="svg-frame">
                            ${unsafeHTML(
                              renderStagePlotSvg(targetPlot, {
                                plotMode: 'power_backbone',
                                runVerifications: runs,
                                circuits,
                              }),
                            )}
                          </div>
                        `
                      : ''
                  }
                  ${this.includePowerSchedule && circuits.length > 0 ? renderPowerTable() : ''}
                  <div class="footer-bar">
                    <span>${footerBrand} · ${title}</span>
                    <span>${this.event.name}</span>
                  </div>
                </section>
              `;
            })()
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

/** Awaits Lit `updateComplete` on print overlays (and nested patch sheets) before `window.print()`. */
export async function flushEventPrintSheets(host: LitElement): Promise<void> {
  await host.updateComplete;
  const sheets = host.renderRoot.querySelectorAll<LitElement>(
    'sm-event-pack-sheet, sm-event-patch-sheet, sm-event-advancing-packet',
  );
  await Promise.all([...sheets].map((el) => el.updateComplete));
  const adv = host.renderRoot.querySelector<LitElement>('sm-event-advancing-packet');
  const nested = adv?.renderRoot.querySelector<LitElement>('sm-event-patch-sheet');
  if (nested) await nested.updateComplete;
}

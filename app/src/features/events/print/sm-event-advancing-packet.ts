// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Printable `@media print` Advancing Packet (`<sm-event-advancing-packet>`)
 * rendering stored embedded stage plot & acoustic sim SVGs (`<img src="blob:...">`) +
 * derived AC Power & Patch Sheet tables across all embedded stage documents.
 */

import type {
  EmbeddedDocumentRecord,
  EmbeddedDocumentSummaryResponse,
  StageEvent,
} from '@stagemanifest/core';
import type { AppStateSnapshot } from '@stagemanifest/state';
import { layoutUtilityStyles } from '@stagemanifest/ui/styles';
import { html, LitElement, type TemplateResult } from 'lit';
import { formatDateRange } from '../../../lib/format/datetime.js';
import {
  pickPlotSvgForAct,
  renderDerivedPatchActTables,
  renderDerivedPlotSvgImg,
} from '../../../shared/embedded-preview.js';
import { SvgBlobUrlCache } from '../../../shared/svg-blob-url.js';
import { eventAdvancingPacketStyles } from './sm-event-advancing-packet.css.js';

/** Multi-page `@media print` Advancing Packet (`<sm-event-advancing-packet>`). */
export class SmEventAdvancingPacket extends LitElement {
  public static override styles = [layoutUtilityStyles, eventAdvancingPacketStyles];

  public static override properties = {
    active: { type: Boolean, reflect: true },
    state: { attribute: false },
    event: { attribute: false },
    embeddedDocs: { attribute: false },
    selectedActId: { type: String },
    includeStagePlot: { type: Boolean },
    includePowerSchedule: { type: Boolean },
    includePatchSheet: { type: Boolean },
  };

  public active = false;
  public state!: AppStateSnapshot;
  public event: StageEvent | null = null;
  public embeddedDocs: readonly (EmbeddedDocumentRecord | EmbeddedDocumentSummaryResponse)[] = [];
  public selectedActId = '';
  public includeStagePlot = true;
  public includePowerSchedule = true;
  public includePatchSheet = true;

  private readonly svgCache = new SvgBlobUrlCache(this);

  protected override render() {
    const ev = this.event;
    if (!this.active || !ev) return html``;

    const dateLine = formatDateRange(ev.startAt, ev.endAt, this.state?.instanceTimezone ?? 'UTC');
    const footerBrand = this.state?.companyName?.trim() || 'StageManifest';
    const stageDocs = this.embeddedDocs.filter(
      (d) => (d.appKind === 'stageplot' || d.appKind === 'speakersim') && d.derivedExports,
    );
    const activeKeys = new Set<string>();
    const pages: Array<{
      readonly heading: string;
      readonly footerLeft: string;
      readonly body: TemplateResult;
    }> = [];

    const sepIdx = this.selectedActId.indexOf('::');
    const selectedDocId = sepIdx >= 0 ? this.selectedActId.slice(0, sepIdx) : '';
    const selectedActKey = sepIdx >= 0 ? this.selectedActId.slice(sepIdx + 2) : this.selectedActId;

    for (const doc of stageDocs) {
      if (selectedDocId && doc.id !== selectedDocId) continue;

      const exports = doc.derivedExports!;
      const acts = exports.patchSheet?.acts ?? [];
      const plotSvgs = exports.plotSvgs ?? [];
      const actIds = new Set<string>([
        ...acts.map((a) => a.actId),
        ...plotSvgs.map((p) => p.actId),
      ]);
      if (selectedActKey && !actIds.has(selectedActKey)) continue;
      const targetActIds = selectedActKey ? [selectedActKey] : Array.from(actIds);
      const revLabel = `Rev ${doc.revision}`;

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
          pages.push({
            heading: `${ev.name} — ${stageHeading}`,
            footerLeft: `${footerBrand} · ${doc.label} (${revLabel})`,
            body: html`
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
            `,
          });
        }

        if (actObj && this.includePatchSheet) {
          pages.push({
            heading: `${ev.name} — Patch List (${stageHeading})`,
            footerLeft: `${footerBrand} · ${doc.label} (${revLabel}) · Patch List`,
            body: html`
              ${renderDerivedPatchActTables(actObj, {
                includePower: false,
                includePatch: true,
              })}
            `,
          });
        }
      }
    }

    this.svgCache.retainKeys(activeKeys);

    if (pages.length === 0) {
      return html`
        <section class="packet-page">
          <div class="packet-header">
            <h1>${ev.name} — Advancing Packet</h1>
            <div class="packet-meta">
              <div>${dateLine}</div>
              ${ev.venue ? html`<div>${ev.venue}</div>` : ''}
            </div>
          </div>
          <p>No saved stage plots or derived patch exports yet for this event.</p>
        </section>
      `;
    }

    const totalPages = pages.length;
    return pages.map(
      (pg, idx) => html`
        <section class="packet-page">
          <div class="packet-header">
            <h1>${pg.heading}</h1>
            <div class="packet-meta">
              <div>${dateLine}</div>
              ${ev.venue ? html`<div>${ev.venue}</div>` : ''}
            </div>
          </div>
          ${pg.body}
          <div class="footer-bar">
            <span>${pg.footerLeft}</span>
            <span>${ev.name} · Page ${idx + 1} of ${totalPages}</span>
          </div>
        </section>
      `,
    );
  }
}

if (!customElements.get('sm-event-advancing-packet')) {
  customElements.define('sm-event-advancing-packet', SmEventAdvancingPacket);
}

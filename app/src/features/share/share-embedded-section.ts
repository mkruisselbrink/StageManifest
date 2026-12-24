// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Read-only embedded Stage Plot, AC Power Schedule, and Patch List renderer for
 * `<sm-share-view>` when `event_embedded_documents` derived exports are present.
 */

import type {
  DerivedPatchActExport,
  EmbedAppKind,
  EmbeddedPlotSvgExport,
  ShareLinkScope,
} from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import { downloadTextFile } from 'stagebus/utils';
import {
  handleTabListKeydown,
  pickPlotSvgForAct,
  renderDerivedPatchActTables,
  renderDerivedPlotSvgImg,
} from '../../shared/embedded-preview.js';
import type { SvgBlobUrlCache } from '../../shared/svg-blob-url.js';

/** Shape of one embedded stage document block returned by `GET /api/share/:token`. */
export interface SharedEmbeddedStagePayload {
  readonly documentId: string;
  readonly label: string;
  readonly appKind: EmbedAppKind;
  readonly acts: readonly DerivedPatchActExport[];
  readonly plotSvgs: readonly EmbeddedPlotSvgExport[];
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'plot'
  );
}

/** Collects selectable `(stageLabel, actId, actName)` options from embedded stages. */
export function collectEmbeddedShareActs(stages: readonly SharedEmbeddedStagePayload[]): Array<{
  readonly stageId: string;
  readonly stageLabel: string;
  readonly actId: string;
  readonly actName: string;
  readonly act: DerivedPatchActExport | null;
  readonly plotSvgs: readonly EmbeddedPlotSvgExport[];
}> {
  const out: Array<{
    readonly stageId: string;
    readonly stageLabel: string;
    readonly actId: string;
    readonly actName: string;
    readonly act: DerivedPatchActExport | null;
    readonly plotSvgs: readonly EmbeddedPlotSvgExport[];
  }> = [];
  for (const st of stages) {
    const ids = new Set<string>([
      ...st.acts.map((a) => a.actId),
      ...st.plotSvgs.map((p) => p.actId),
    ]);
    for (const actId of ids) {
      const act = st.acts.find((a) => a.actId === actId) ?? null;
      const svgs = st.plotSvgs.filter((p) => p.actId === actId);
      const actName = act?.actName ?? svgs[0]?.actName ?? st.label;
      out.push({
        stageId: st.documentId,
        stageLabel: st.label,
        actId,
        actName,
        act,
        plotSvgs: svgs,
      });
    }
  }
  return out;
}

/** Renders the embedded stage plot, power schedule, and patch sections for `<sm-share-view>`. */
export function renderSharedEmbeddedAdvancing(p: {
  readonly eventName: string;
  readonly stages: readonly SharedEmbeddedStagePayload[];
  readonly scope: ShareLinkScope;
  readonly selectedActId: string;
  readonly activeTab: 'stage-plot' | 'power' | 'patch' | 'pack';
  readonly colorMode: 'print_bw' | 'print_color';
  readonly svgCache: SvgBlobUrlCache;
  readonly onSelectAct: (actId: string) => void;
  readonly onSelectTab: (tab: 'stage-plot' | 'power' | 'patch' | 'pack') => void;
  readonly onColorMode: (mode: 'print_bw' | 'print_color') => void;
  readonly packList:
    | readonly {
        readonly modelName: string;
        readonly categoryName: string;
        readonly quantity: number;
        readonly notes: string;
      }[]
    | null;
  readonly singleActOnly: boolean;
  readonly eventVenue: string;
  readonly dateDisplay: string;
  readonly eventNotes: string;
}): TemplateResult {
  const entries = collectEmbeddedShareActs(p.stages);
  const current = entries.find((e) => e.actId === p.selectedActId) ?? entries[0] ?? null;

  const hasBw = Boolean(current?.plotSvgs.some((s) => s.colorMode === 'print_bw'));
  const hasColor = Boolean(current?.plotSvgs.some((s) => s.colorMode === 'print_color'));
  const activeSvg = current
    ? pickPlotSvgForAct(current.plotSvgs, current.actId, p.colorMode)
    : null;

  const hasPlot = (p.scope.includeStagePlot ?? true) && Boolean(activeSvg);
  const hasPower = (p.scope.includePowerSchedule ?? true) && Boolean(current?.act);
  const hasPatch = (p.scope.includePatchList ?? true) && Boolean(current?.act);
  const hasPack = Boolean(p.scope.includePackList && p.packList);

  const cacheKeys = new Set<string>();
  const svgKey =
    current && activeSvg ? `share:${current.stageId}:${current.actId}:${activeSvg.colorMode}` : '';
  if (svgKey) cacheKeys.add(svgKey);
  p.svgCache.retainKeys(cacheKeys);

  const shareTabs = (
    [
      hasPlot ? ('stage-plot' as const) : null,
      hasPower ? ('power' as const) : null,
      hasPatch ? ('patch' as const) : null,
      hasPack ? ('pack' as const) : null,
    ] as const
  ).filter((t): t is 'stage-plot' | 'power' | 'patch' | 'pack' => t !== null);

  return html`
    <div class="card adv-header-card">
      <div class="sm-row-between sm-row-start">
        <div>
          <h2 class="adv-title">${p.eventName}</h2>
          <div class="sm-muted-sm sm-mt-xs">${p.eventVenue || 'Venue TBD'} · ${p.dateDisplay}</div>
        </div>
        ${
          p.singleActOnly && current
            ? html`<span class="badge badge-info">
                ${
                  p.stages.length > 1 || current.stageLabel !== current.actName
                    ? `${current.stageLabel} — ${current.actName}`
                    : current.actName
                }
              </span>`
            : entries.length > 1
              ? html`
                  <div class="no-print sm-row-sm sm-row-wrap">
                    ${entries.map((entry) => {
                      const label =
                        p.stages.length > 1 && entry.stageLabel !== entry.actName
                          ? `${entry.stageLabel}: ${entry.actName}`
                          : entry.actName;
                      return html`
                        <button
                          type="button"
                          class="btn btn-sm ${current?.actId === entry.actId ? 'btn-primary' : ''}"
                          @click=${() => p.onSelectAct(entry.actId)}
                        >
                          ${label}
                        </button>
                      `;
                    })}
                  </div>
                `
              : ''
        }
      </div>
      ${p.eventNotes ? html`<p class="sm-m-0 sm-text-sm">${p.eventNotes}</p>` : ''}
    </div>

    <div
      class="share-tabs no-print"
      role="tablist"
      aria-label="Advancing sections"
      @keydown=${(e: KeyboardEvent) =>
        handleTabListKeydown(e, shareTabs, p.activeTab, p.onSelectTab, 'share-tab-')}
    >
      ${
        hasPlot
          ? html`<button
              id="share-tab-stage-plot"
              type="button"
              role="tab"
              aria-selected=${p.activeTab === 'stage-plot'}
              aria-controls="share-tabpanel"
              tabindex=${p.activeTab === 'stage-plot' ? '0' : '-1'}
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
              id="share-tab-power"
              type="button"
              role="tab"
              aria-selected=${p.activeTab === 'power'}
              aria-controls="share-tabpanel"
              tabindex=${p.activeTab === 'power' ? '0' : '-1'}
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
              id="share-tab-patch"
              type="button"
              role="tab"
              aria-selected=${p.activeTab === 'patch'}
              aria-controls="share-tabpanel"
              tabindex=${p.activeTab === 'patch' ? '0' : '-1'}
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
              id="share-tab-pack"
              type="button"
              role="tab"
              aria-selected=${p.activeTab === 'pack'}
              aria-controls="share-tabpanel"
              tabindex=${p.activeTab === 'pack' ? '0' : '-1'}
              class="share-tab ${p.activeTab === 'pack' ? 'active' : ''}"
              @click=${() => p.onSelectTab('pack')}
            >
              Pack List (${p.packList?.length ?? 0})
            </button>`
          : ''
      }
    </div>

    <div id="share-tabpanel" role="tabpanel" aria-labelledby="share-tab-${p.activeTab}">
      ${
        hasPlot && current && activeSvg
          ? html`
              <div class="print-section ${p.activeTab === 'stage-plot' ? '' : 'is-hidden'}">
                <h3 class="print-only-heading">
                  ${current.stageLabel}${
                    current.stageLabel !== current.actName ? ` — ${current.actName}` : ''
                  }
                </h3>
                <div class="svg-frame">
                  <div
                    class="no-print svg-frame-head ${hasBw && hasColor ? '' : 'svg-frame-head--compact'}"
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
                                B&amp;W Print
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
                    <button
                      type="button"
                      class="btn btn-sm"
                      @click=${() =>
                        downloadTextFile(
                          activeSvg.svg,
                          `${slugify(p.eventName)}-${slugify(current.stageLabel)}-${slugify(current.actName)}.svg`,
                          'image/svg+xml;charset=utf-8',
                        )}
                    >
                      Export SVG
                    </button>
                  </div>
                  ${renderDerivedPlotSvgImg(
                    activeSvg,
                    p.svgCache,
                    svgKey,
                    `${p.eventName} — ${current.stageLabel} (${current.actName})`,
                  )}
                </div>
              </div>
            `
          : ''
      }
      ${
        hasPower && current?.act
          ? html`
              <div class="card print-section ${p.activeTab === 'power' ? '' : 'is-hidden'}">
                ${renderDerivedPatchActTables(current.act, {
                  includePower: true,
                  includePatch: false,
                })}
              </div>
            `
          : ''
      }
      ${
        hasPatch && current?.act
          ? html`
              <div class="card print-section ${p.activeTab === 'patch' ? '' : 'is-hidden'}">
                ${renderDerivedPatchActTables(current.act, {
                  includePower: false,
                  includePatch: true,
                })}
              </div>
            `
          : ''
      }
      ${
        hasPack && p.packList
          ? html`
              <div class="card print-section ${p.activeTab === 'pack' ? '' : 'is-hidden'}">
                <h3 class="adv-section-title">Event Pack List (${p.packList.length})</h3>
                <div class="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Equipment Model</th>
                        <th>Category</th>
                        <th class="sm-text-center">Qty</th>
                        ${p.scope.includeNotes ? html`<th>Notes</th>` : ''}
                      </tr>
                    </thead>
                    <tbody>
                      ${
                        p.packList.length === 0
                          ? html`<tr>
                              <td colspan="4" class="sm-text-center sm-muted">
                                No planned equipment items on this event.
                              </td>
                            </tr>`
                          : p.packList.map(
                              (it) => html`
                                <tr>
                                  <td data-label="Equipment Model">
                                    <strong>${it.modelName}</strong>
                                  </td>
                                  <td data-label="Category">${it.categoryName}</td>
                                  <td data-label="Qty" class="tabular sm-text-center">
                                    ${it.quantity}
                                  </td>
                                  ${
                                    p.scope.includeNotes
                                      ? html`<td data-label="Notes">${it.notes || '—'}</td>`
                                      : ''
                                  }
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
    </div>
  `;
}

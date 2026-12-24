// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure render helpers for embedded stage-document readiness sections
 * (`embeddedPreflight`, `embeddedModelDemands`, `embeddedCableRuns`, and
 * `embeddedAdvisories`) inside `<sm-event-readiness-panel>`.
 */

import type {
  EmbeddedCableRunStatus,
  EmbeddedModelDemandStatus,
  EventReadinessReport,
} from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';

function cableRunBadge(run: EmbeddedCableRunStatus): {
  readonly cls: string;
  readonly text: string;
} {
  if (run.status === 'missing') return { cls: 'badge-danger', text: 'Missing' };
  if (run.status === 'too_short') return { cls: 'badge-danger', text: 'Too Short' };
  if (run.status === 'oversized_warning' || run.connectorWarning) {
    return { cls: 'badge-warn', text: run.connectorWarning ? 'Adapter' : 'Oversized' };
  }
  return { cls: 'badge-ok', text: 'OK' };
}

function formatDomainGroupLabel(group: string): string {
  switch (group) {
    case 'pa_speakers':
      return 'PA Speakers';
    case 'stage_monitors':
      return 'Stage Monitors';
    case 'subwoofers':
      return 'Subwoofers';
    default:
      return group
        .split(/[_-]+/)
        .filter(Boolean)
        .map((w) => w[0]!.toUpperCase() + w.slice(1))
        .join(' ');
  }
}

function formatConnectorSlug(slug: string): string {
  const map: Record<string, string> = {
    'xlr-3m': 'XLR-3M',
    'xlr-3f': 'XLR-3F',
    'xlr-combo-f': 'XLR/TRS Combo F',
    'trs-14': 'TRS 1/4"',
    'ts-14': 'TS 1/4"',
    nl4: 'NL4',
    nl2: 'NL2',
    'ethercon-m': 'EtherCON M',
    'ethercon-f': 'EtherCON F',
    'rj45-m': 'RJ45 M',
    'rj45-f': 'RJ45 F',
    'iec-c13-f': 'IEC C13',
    'iec-c14-m': 'IEC C14',
    'nema-5-15-m': 'NEMA 5-15P',
    'nema-5-15-f': 'NEMA 5-15R',
    'powercon-blue': 'powerCON Blue',
    'powercon-white': 'powerCON White',
    'powercon-true1-m': 'powerCON TRUE1 M',
    'powercon-true1-f': 'powerCON TRUE1 F',
  };
  if (map[slug]) return map[slug]!;
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => (/^[a-z0-9]+$/i.test(part) && part.length <= 4 ? part.toUpperCase() : part))
    .join('-');
}

interface GroupedCableRun {
  readonly sample: EmbeddedCableRunStatus;
  readonly count: number;
}

function groupCableRuns(runs: readonly EmbeddedCableRunStatus[]): readonly GroupedCableRun[] {
  const groups = new Map<string, { sample: EmbeddedCableRunStatus; count: number }>();
  for (const run of runs) {
    const key = [
      run.docId,
      run.label,
      run.requiredLengthFt,
      run.sourceConnectorType,
      run.destinationConnectorType,
      run.status,
      run.connectorWarning ?? '',
      run.matchedModelName ?? '',
      run.allocatedLengthFt ?? '',
      run.longestAvailableFt ?? '',
    ].join('|');
    const existing = groups.get(key);
    if (existing) existing.count += 1;
    else groups.set(key, { sample: run, count: 1 });
  }
  return Array.from(groups.values());
}

/** Renders the `embeddedPreflight` summary row with a link to the Stage Plot tab. */
export function renderEmbeddedPreflightRow(
  readiness: EventReadinessReport,
  onOpenStagePlot: () => void,
): TemplateResult | '' {
  const pf = readiness.embeddedPreflight;
  if (!pf) return '';
  const pillCls =
    pf.errorCount > 0 ? 'badge-danger' : pf.warningCount > 0 ? 'badge-warn' : 'badge-ok';
  const pillLabel =
    pf.errorCount > 0
      ? `${pf.errorCount} error${pf.errorCount === 1 ? '' : 's'}`
      : pf.warningCount > 0
        ? `${pf.warningCount} warning${pf.warningCount === 1 ? '' : 's'}`
        : 'Pre-Flight OK';

  const errLabel = `${pf.errorCount} error${pf.errorCount === 1 ? '' : 's'}`;
  const warnLabel = `${pf.warningCount} warning${pf.warningCount === 1 ? '' : 's'}`;

  return html`
    <div class="item-row patch-verified-row" data-testid="embedded-preflight-summary">
      <div class="patch-verified-head">
        <div class="sm-min-w-0 sm-flex-1">
          <strong>Stage Plot Pre-Flight</strong>
          <div class="patch-verified-note">
            ${pf.documentCount} embedded stage document${pf.documentCount === 1 ? '' : 's'}
            ${
              pf.errorCount > 0 || pf.warningCount > 0
                ? ` · ${errLabel}, ${warnLabel}`
                : ' · No Pre-Flight errors or warnings.'
            }
          </div>
        </div>
        <div class="patch-verified-actions">
          <span class="badge ${pillCls}">${pillLabel}</span>
          <button type="button" class="btn btn-sm no-print" @click=${onOpenStagePlot}>
            Open Stage Plot →
          </button>
        </div>
      </div>
      ${
        pf.highlights.length > 0
          ? html`
              <div class="embedded-sublist">
                ${pf.highlights.slice(0, 4).map((h) => {
                  const sevCls =
                    h.severity === 'error'
                      ? 'badge-danger'
                      : h.severity === 'warning'
                        ? 'badge-warn'
                        : '';
                  const sevLabel =
                    h.severity === 'error'
                      ? 'Error'
                      : h.severity === 'warning'
                        ? 'Warning'
                        : 'Notice';
                  return html`
                    <div class="embedded-highlight-row sm-muted-xs">
                      <span class="badge ${sevCls}">${sevLabel}</span>
                      <span class="badge sm-nowrap">
                        <strong>${h.docLabel}</strong>${h.actName ? ` · ${h.actName}` : ''}
                      </span>
                      <span>${h.title}</span>
                    </div>
                  `;
                })}
                ${
                  pf.highlights.length > 4
                    ? html`<div class="sm-muted-xs">
                        +${pf.highlights.length - 4} more
                        highlight${pf.highlights.length - 4 === 1 ? '' : 's'}
                      </div>`
                    : ''
                }
              </div>
            `
          : ''
      }
    </div>
  `;
}

/** Renders reconciled `embeddedModelDemands`, `embeddedCableRuns`, and `embeddedAdvisories`. */
export function renderEmbeddedReadinessSections(p: {
  readonly readiness: EventReadinessReport;
  readonly isAdmin: boolean;
  readonly onAddModelShortfall: (demand: EmbeddedModelDemandStatus) => void;
  readonly onOpenStagePlot: () => void;
}): TemplateResult {
  const { readiness, isAdmin, onAddModelShortfall, onOpenStagePlot } = p;
  const modelDemands = readiness.embeddedModelDemands ?? [];
  const cableRuns = groupCableRuns(readiness.embeddedCableRuns ?? []);
  const advisories = readiness.embeddedAdvisories ?? [];

  return html`
    ${
      modelDemands.length > 0
        ? html`
            <div class="embedded-subblock" data-testid="embedded-model-demands">
              <h3 class="embedded-subhead">Stage Plot Model Demands</h3>
              ${modelDemands.map(
                (m) => html`
                  <div class="item-row">
                    <div class="sm-min-w-0 sm-flex-1">
                      <strong>${m.modelName}</strong>
                      <div class="tabular sm-muted-xs">
                        Planned ${m.packedQuantity} / ${m.requiredQuantity}
                        needed${m.domainGroup ? ` · Group: ${formatDomainGroupLabel(m.domainGroup)}` : ''}
                      </div>
                    </div>
                    <div class="readiness-badge-col">
                      <span class="badge ${m.shortfall === 0 ? 'badge-ok' : 'badge-danger'}">
                        ${m.shortfall === 0 ? 'OK' : `Short ${m.shortfall}`}
                      </span>
                      ${
                        isAdmin && m.shortfall > 0
                          ? html`
                              <button
                                type="button"
                                class="btn btn-sm no-print"
                                @click=${() => onAddModelShortfall(m)}
                              >
                                + Add ${m.shortfall} to Event
                              </button>
                            `
                          : ''
                      }
                    </div>
                  </div>
                `,
              )}
            </div>
          `
        : ''
    }
    ${
      cableRuns.length > 0
        ? html`
            <div class="embedded-subblock" data-testid="embedded-cable-runs">
              <h3 class="embedded-subhead">Length-Verified Stage Cable Runs</h3>
              ${cableRuns.map(({ sample: run, count }) => {
                const badge = cableRunBadge(run);
                return html`
                  <div class="item-row">
                    <div class="sm-min-w-0 sm-flex-1">
                      <strong>
                        ${run.label}${count > 1 ? html` <span class="badge">×${count}</span>` : ''}
                      </strong>
                      <div class="tabular sm-muted-xs">
                        ${run.docLabel} · ${run.requiredLengthFt} ft
                        (${formatConnectorSlug(run.sourceConnectorType)} →
                        ${formatConnectorSlug(run.destinationConnectorType)})
                      </div>
                      <div class="sm-muted-xs">
                        ${
                          run.matchedModelName
                            ? `Matched: ${run.matchedModelName}${run.allocatedLengthFt !== null ? ` (${run.allocatedLengthFt} ft)` : ''}`
                            : run.longestAvailableFt !== null
                              ? `Longest packed: ${run.longestAvailableFt} ft`
                              : 'No matching cable packed on event'
                        }
                      </div>
                    </div>
                    <div class="readiness-badge-col-tight">
                      <span class="badge ${badge.cls}">${badge.text}</span>
                      ${
                        run.status === 'too_short' || run.status === 'missing'
                          ? html`
                              <button
                                type="button"
                                class="link-btn sm-text-xs no-print"
                                @click=${onOpenStagePlot}
                              >
                                Edit Run in Plot →
                              </button>
                            `
                          : ''
                      }
                    </div>
                  </div>
                `;
              })}
            </div>
          `
        : ''
    }
    ${
      advisories.length > 0
        ? html`
            <div class="embedded-subblock" data-testid="embedded-advisories">
              <h3 class="embedded-subhead">Stage Plot Advisories (${advisories.length})</h3>
              ${advisories.map(
                (adv) => html`
                  <div class="item-row">
                    <div class="sm-min-w-0 sm-flex-1">
                      <strong>${adv.label}</strong>
                      <div class="sm-muted-xs">
                        ${adv.docLabel}${adv.actName ? ` · ${adv.actName}` : ''}${
                          adv.reason
                            ? html` —
                              ${adv.reason.replace(/\bcatalog model\b/i, 'catalog\u00A0model')}`
                            : ''
                        }
                      </div>
                    </div>
                    <div class="readiness-badge-col-tight">
                      <span class="badge badge-warn">Unlinked Gear</span>
                      <button
                        type="button"
                        class="link-btn sm-text-xs no-print"
                        @click=${onOpenStagePlot}
                      >
                        Link model →
                      </button>
                    </div>
                  </div>
                `,
              )}
            </div>
          `
        : ''
    }
  `;
}

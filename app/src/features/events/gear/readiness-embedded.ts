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
        : 'Preflight OK';

  return html`
    <div class="item-row patch-verified-row" data-testid="embedded-preflight-summary">
      <div class="sm-min-w-0 sm-flex-1">
        <strong>Stage Plot Pre-Flight</strong>
        <div class="patch-verified-note">
          ${pf.documentCount} embedded stage document${pf.documentCount === 1 ? '' : 's'}
          ${
            pf.errorCount > 0 || pf.warningCount > 0
              ? ` · ${pf.errorCount} errors, ${pf.warningCount} warnings`
              : ' · No pre-flight errors or warnings.'
          }
        </div>
        ${
          pf.highlights.length > 0
            ? html`
                <div class="embedded-sublist">
                  ${pf.highlights
                    .slice(0, 4)
                    .map(
                      (h) => html`
                        <div class="sm-muted-xs">
                          [${h.docLabel}${h.actName ? ` · ${h.actName}` : ''}] ${h.title}
                        </div>
                      `,
                    )}
                </div>
              `
            : ''
        }
      </div>
      <div class="readiness-badge-col-tight">
        <span class="badge ${pillCls}">${pillLabel}</span>
        <button type="button" class="btn btn-sm no-print" @click=${onOpenStagePlot}>
          Open Stage Plot →
        </button>
      </div>
    </div>
  `;
}

/** Renders reconciled `embeddedModelDemands`, `embeddedCableRuns`, and `embeddedAdvisories`. */
export function renderEmbeddedReadinessSections(p: {
  readonly readiness: EventReadinessReport;
  readonly isAdmin: boolean;
  readonly onAddModelShortfall: (demand: EmbeddedModelDemandStatus) => void;
}): TemplateResult {
  const { readiness, isAdmin, onAddModelShortfall } = p;
  const modelDemands = readiness.embeddedModelDemands ?? [];
  const cableRuns = readiness.embeddedCableRuns ?? [];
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
                      ${
                        isAdmin && m.shortfall > 0
                          ? html`
                              <div class="no-print readiness-suggest-row">
                                <button
                                  type="button"
                                  class="btn btn-sm"
                                  @click=${() => onAddModelShortfall(m)}
                                >
                                  + Add ${m.shortfall} to Event
                                </button>
                              </div>
                            `
                          : ''
                      }
                    </div>
                    <span class="badge ${m.shortfall === 0 ? 'badge-ok' : 'badge-danger'}">
                      ${m.shortfall === 0 ? 'OK' : `Short ${m.shortfall}`}
                    </span>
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
              ${cableRuns.map((run) => {
                const badge = cableRunBadge(run);
                return html`
                  <div class="item-row">
                    <div class="sm-min-w-0 sm-flex-1">
                      <strong>${run.label}</strong>
                      <div class="tabular sm-muted-xs">
                        ${run.docLabel} · ${run.requiredLengthFt} ft (${run.sourceConnectorType} →
                        ${run.destinationConnectorType})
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
                    <span class="badge ${badge.cls}">${badge.text}</span>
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
                          adv.quantity ? ` · Qty ${adv.quantity}` : ''
                        }
                      </div>
                      ${adv.reason ? html`<div class="sm-muted-xs">${adv.reason}</div>` : ''}
                    </div>
                    <span class="badge badge-warn">
                      ${adv.kind === 'unknown_capability' ? 'Unknown Capability' : 'Unlinked Gear'}
                    </span>
                  </div>
                `,
              )}
            </div>
          `
        : ''
    }
  `;
}

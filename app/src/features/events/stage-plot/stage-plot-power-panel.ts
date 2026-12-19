// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit render helper for the Stage Plot AC Power Circuit Schedule and
 * electrical/cable validation alerts panel.
 */

import {
  DEFAULT_CONNECTOR_TYPES,
  type ConnectorTypeRecord,
  type PowerCircuitSummary,
  type StagePlotValidationIssue,
} from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';

/** Renders the Power Circuit Schedule table and live validation issues for the active act. */
export function renderStagePlotPowerPanel(props: {
  readonly actId: string;
  readonly circuits: readonly PowerCircuitSummary[];
  readonly issues: readonly StagePlotValidationIssue[];
  readonly connectorTypes?: readonly ConnectorTypeRecord[];
  readonly missingPowerCount?: number;
  readonly canSyncPower?: boolean;
  readonly onSyncPower?: () => void;
  readonly onSelectDrop?: (dropId: string) => void;
}): TemplateResult {
  const actCircuits = props.circuits.filter((c) => c.actId === props.actId);
  const actIssues = props.issues
    .filter((i) => i.actId === props.actId)
    .sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1));
  const errorCount = actIssues.filter((i) => i.severity === 'error').length;
  const warnCount = actIssues.filter((i) => i.severity === 'warning').length;
  const connLabelById = new Map(
    (props.connectorTypes?.length ? props.connectorTypes : DEFAULT_CONNECTOR_TYPES).map((c) => [
      c.id,
      c.label.replace(/\s*\((Male|Female)\)$/i, ''),
    ]),
  );

  return html`
    <section class="power-panel" aria-label="Power Circuit Schedule and Verification">
      <div class="sp-power-head">
        <h3 class="sp-power-title">AC Power Schedule &amp; Cable Verification</h3>
        <div class="sp-power-badges">
          <span class="badge tabular"
            >${actCircuits.length} circuit${actCircuits.length === 1 ? '' : 's'}</span
          >
          ${
            errorCount > 0
              ? html`<span class="badge badge-danger tabular"
                  >${errorCount} error${errorCount === 1 ? '' : 's'}</span
                >`
              : ''
          }
          ${
            warnCount > 0
              ? html`<span class="badge badge-warn tabular"
                  >${warnCount} warning${warnCount === 1 ? '' : 's'}</span
                >`
              : ''
          }
          ${
            errorCount === 0 && warnCount === 0 && actCircuits.length > 0
              ? html`<span class="badge badge-ok">All circuits &amp; runs OK</span>`
              : ''
          }
          ${
            props.canSyncPower && (props.missingPowerCount ?? 0) > 0 && props.onSyncPower
              ? html`<button type="button" class="btn btn-sm" @click=${props.onSyncPower}>
                  + Sync ${props.missingPowerCount} Power
                  Item${props.missingPowerCount === 1 ? '' : 's'} to Pack
                </button>`
              : ''
          }
        </div>
      </div>

      ${
        actCircuits.length === 0
          ? html`<p class="sp-power-empty">
              No venue power drops placed yet. Add a Venue Power Drop from the right-hand panel to
              track circuit load (80% amber / 100% red breaker alerts) and AC cord verification.
            </p>`
          : html`
              <div class="sp-power-table-wrap">
                <table class="power-table">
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
                    ${actCircuits.map((c) => {
                      const pct = Math.min(100, Math.max(0, c.loadPercent));
                      return html`
                        <tr
                          class=${props.onSelectDrop ? 'sp-cursor-pointer' : ''}
                          title=${props.onSelectDrop ? 'Click to highlight this venue power drop on the stage plot' : ''}
                          @click=${() => props.onSelectDrop?.(c.powerDropId)}
                        >
                          <td data-label="Venue Drop">
                            <div>
                              <strong>${c.label}</strong>
                              ${
                                c.circuitLabel
                                  ? html`<div class="sp-power-sub">${c.circuitLabel}</div>`
                                  : ''
                              }
                            </div>
                          </td>
                          <td data-label="Breaker" class="tabular">
                            ${c.breakerAmps}A / ${c.voltage}V
                          </td>
                          <td data-label="Outlets" class="tabular">
                            <span>
                              ${c.directUsedOutlets} / ${c.outletCount}
                              <span class="sp-power-conn">
                                (${connLabelById.get(c.connectorType) ?? c.connectorType})
                              </span>
                            </span>
                          </td>
                          <td data-label="Load" class="tabular">
                            <span>
                              <span class="load-bar" aria-hidden="true">
                                <span class="load-fill ${c.status}" style="width:${pct}%"></span>
                              </span>
                              <strong>${c.loadPercent.toFixed(0)}%</strong>
                            </span>
                          </td>
                          <td data-label="Continuous Draw" class="tabular">
                            ${c.totalAmps.toFixed(1)}A · ${Math.round(c.totalWatts)}W
                          </td>
                          <td data-label="Downstream Gear" class="sp-power-gear">
                            ${c.downstreamLabels.length > 0 ? c.downstreamLabels.join(', ') : '—'}
                          </td>
                        </tr>
                      `;
                    })}
                  </tbody>
                </table>
              </div>
            `
      }
      ${
        actIssues.length > 0
          ? html`
              <ul class="issue-list">
                ${actIssues.map(
                  (issue) => html`
                    <li class="issue-row ${issue.severity}">
                      <strong>${issue.severity === 'error' ? '✕' : '⚠'}</strong> ${issue.message}
                    </li>
                  `,
                )}
              </ul>
            `
          : ''
      }
    </section>
  `;
}

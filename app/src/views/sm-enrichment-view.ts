// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Admin AI Enrichment Review Queue (`<sm-enrichment-view>`) with 3-way stale check,
 * per-field approval checkboxes (`approvedFields`), and friendly field labels.
 */

import type { EnrichmentDiffResult, EnrichmentProposal } from '@stagemanifest/core';
import type { AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import { navigateTo } from '../router.js';

interface ProposalRowItem {
  readonly proposal: EnrichmentProposal;
  readonly modelName: string | null;
  readonly diff: EnrichmentDiffResult | null;
}

const enrichCss = css`
  .link-btn {
    background: none;
    border: none;
    padding: 0;
    color: var(--sm-accent);
    cursor: pointer;
    font: inherit;
    font-weight: 700;
    text-align: left;
  }
  .link-btn:hover {
    text-decoration: underline;
  }
`;

function humanFieldPath(path: string): string {
  const known: Record<string, string> = {
    weightGrams: 'Weight (grams)',
    defaultReplacementCostCents: 'Default Replacement Cost (cents)',
    modelNumber: 'Model / Part Number',
    'specs.maxSplDb': 'Max SPL (dB)',
    'specs.coverageH': 'Horizontal Coverage (°)',
    'specs.coverageV': 'Vertical Coverage (°)',
    'specs.coverage': 'Coverage',
    'specs.powered': 'Powered / Active',
    'specs.role': 'Speaker Role',
    'specs.preampCount': 'Mic Preamps',
    'specs.monoInputs': 'Mono Inputs',
    'specs.stereoInputs': 'Stereo Inputs',
    'specs.outputCount': 'Outputs',
    'specs.band': 'RF Band',
    'specs.systemFamily': 'Wireless Family',
    'specs.radioFrequencyRange': 'RF Frequency Range',
    'specs.interconnect': 'Interconnect Spec',
  };
  if (known[path]) return known[path];
  return path
    .replace(/^specs\./, '')
    .replace(/([A-Z])/g, ' $1')
    .replace(/[_.-]+/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase());
}

function formatDiffValue(val: unknown, connectorLabels: ReadonlyMap<string, string>): string {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'number') return String(val);
  if (typeof val === 'string') {
    if (!val.trim()) return '—';
    const connName = connectorLabels.get(val);
    return connName ? `${connName} (${val})` : val;
  }
  if (Array.isArray(val)) {
    if (val.length === 0) return '—';
    if (val.every((item) => item === null || typeof item !== 'object')) {
      return val.map((item) => formatDiffValue(item, connectorLabels)).join(', ');
    }
    return JSON.stringify(val);
  }
  return JSON.stringify(val);
}

/** AI enrichment proposal review queue (`<sm-enrichment-view>`). */
export class SmEnrichmentView extends LitElement {
  public static override styles = [baseControlStyles, enrichCss];

  public static override properties = {
    store: { attribute: false },
    items: { state: true },
    loading: { state: true },
    selectedFieldsById: { state: true },
  };

  public store!: AppStateStore;
  private items: readonly ProposalRowItem[] = [];
  private loading = true;
  private selectedFieldsById: Record<string, Set<string>> = {};

  public override connectedCallback(): void {
    super.connectedCallback();
    void this.load();
  }

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private async load(): Promise<void> {
    this.loading = true;
    try {
      const res = await this.store.client.listEnrichmentProposals('pending');
      this.items = res.proposals;
      const sel: Record<string, Set<string>> = {};
      for (const item of res.proposals) {
        sel[item.proposal.id] = new Set(item.diff?.changes.map((c) => c.fieldPath) ?? []);
      }
      this.selectedFieldsById = sel;
    } catch {
      this.items = [];
    } finally {
      this.loading = false;
    }
  }

  private toggleField(proposalId: string, fieldPath: string): void {
    const cur = new Set(this.selectedFieldsById[proposalId] ?? []);
    if (cur.has(fieldPath)) cur.delete(fieldPath);
    else cur.add(fieldPath);
    this.selectedFieldsById = { ...this.selectedFieldsById, [proposalId]: cur };
  }

  protected override render() {
    const connectorLabels = new Map(
      this.store.getSnapshot().connectorTypes.map((c) => [c.id, c.label]),
    );
    return html`
      <h1 style="margin:0 0 1rem;font-size:1.35rem">AI Enrichment Review Queue</h1>
      ${
        this.loading
          ? html`<div class="card">Loading pending proposals…</div>`
          : this.items.length === 0
            ? html`<div class="card" style="color:var(--sm-text-muted)">
                No pending AI enrichment proposals.
              </div>`
            : html`
                <div style="display:flex;flex-direction:column;gap:0.85rem">
                  ${this.items.map((item) => {
                    const allFields = item.diff?.changes.map((c) => c.fieldPath) ?? [];
                    const selected =
                      this.selectedFieldsById[item.proposal.id] ?? new Set(allFields);
                    const allChecked = allFields.length > 0 && selected.size === allFields.length;
                    return html`
                      <section class="card">
                        <div
                          style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap"
                        >
                          <div>
                            <button
                              type="button"
                              class="link-btn"
                              @click=${() =>
                                navigateTo(`/models/${encodeURIComponent(item.proposal.modelId)}`)}
                            >
                              ${item.modelName ?? item.proposal.modelId}
                            </button>
                            ${
                              item.diff?.isStale
                                ? html`<span class="badge badge-warning"
                                    >Stale (edited since proposal)</span
                                  >`
                                : ''
                            }
                          </div>
                          <div style="display:flex;gap:0.45rem">
                            <button
                              type="button"
                              class="btn btn-primary btn-sm"
                              ?disabled=${selected.size === 0}
                              @click=${async () => {
                                try {
                                  await this.store.client.approveEnrichmentProposal(
                                    item.proposal.id,
                                    [...selected],
                                    Boolean(item.diff?.isStale),
                                  );
                                  await this.store.refreshAll();
                                  await this.load();
                                  this.emitToast(
                                    `Approved ${selected.size} field(s) for ${item.modelName ?? 'model'}`,
                                    'success',
                                  );
                                } catch (err) {
                                  this.emitToast(
                                    err instanceof Error ? err.message : 'Approval failed',
                                    'error',
                                  );
                                }
                              }}
                            >
                              ${
                                allChecked
                                  ? 'Approve All'
                                  : `Approve Selected (${selected.size} of ${allFields.length})`
                              }
                            </button>
                            <button
                              type="button"
                              class="btn btn-danger btn-sm"
                              @click=${async () => {
                                await this.store.client.rejectEnrichmentProposal(item.proposal.id);
                                await this.load();
                                this.emitToast('Rejected proposal', 'info');
                              }}
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                        <p style="font-size:0.85rem;color:var(--sm-text-muted);margin:0.4rem 0">
                          ${item.proposal.sourceSummary || 'No source summary provided.'}
                        </p>
                        ${
                          item.diff
                            ? html`
                                <div class="table-wrap" tabindex="0">
                                  <table>
                                    <thead>
                                      <tr>
                                        <th scope="col" style="width:32px">Apply</th>
                                        <th scope="col">Field</th>
                                        <th scope="col">Current</th>
                                        <th scope="col">Proposed</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      ${item.diff.changes.map(
                                        (c) => html`
                                          <tr>
                                            <td>
                                              <input
                                                type="checkbox"
                                                aria-label="Approve ${humanFieldPath(c.fieldPath)}"
                                                .checked=${selected.has(c.fieldPath)}
                                                @change=${() =>
                                                  this.toggleField(item.proposal.id, c.fieldPath)}
                                              />
                                            </td>
                                            <td>
                                              <strong>${humanFieldPath(c.fieldPath)}</strong>
                                              <div
                                                class="mono"
                                                style="font-size:0.74rem;color:var(--sm-text-muted)"
                                              >
                                                ${c.fieldPath}
                                              </div>
                                            </td>
                                            <td>
                                              ${formatDiffValue(c.currentValue, connectorLabels)}
                                            </td>
                                            <td>
                                              <strong>
                                                ${formatDiffValue(c.proposedValue, connectorLabels)}
                                              </strong>
                                            </td>
                                          </tr>
                                        `,
                                      )}
                                    </tbody>
                                  </table>
                                </div>
                              `
                            : ''
                        }
                      </section>
                    `;
                  })}
                </div>
              `
      }
    `;
  }
}

if (!customElements.get('sm-enrichment-view')) {
  customElements.define('sm-enrichment-view', SmEnrichmentView);
}

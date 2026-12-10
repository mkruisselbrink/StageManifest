// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Admin AI Enrichment Review Queue (`<sm-enrichment-view>`) with 3-way stale check. */

import type { EnrichmentDiffResult, EnrichmentProposal } from '@stagemanifest/core';
import type { AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';

interface ProposalRowItem {
  readonly proposal: EnrichmentProposal;
  readonly modelName: string | null;
  readonly diff: EnrichmentDiffResult | null;
}

/** AI enrichment proposal review queue (`<sm-enrichment-view>`). */
export class SmEnrichmentView extends LitElement {
  public static override styles = [baseControlStyles];

  public static override properties = {
    store: { attribute: false },
    items: { state: true },
    loading: { state: true },
  };

  public store!: AppStateStore;
  private items: readonly ProposalRowItem[] = [];
  private loading = true;

  public override connectedCallback(): void {
    super.connectedCallback();
    void this.load();
  }

  private async load(): Promise<void> {
    this.loading = true;
    try {
      const res = await this.store.client.listEnrichmentProposals('pending');
      this.items = res.proposals;
    } catch {
      this.items = [];
    } finally {
      this.loading = false;
    }
  }

  protected override render() {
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
                  ${this.items.map(
                    (item) => html`
                      <section class="card">
                        <div
                          style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap"
                        >
                          <div>
                            <strong>${item.modelName ?? item.proposal.modelId}</strong>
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
                              @click=${async () => {
                                const fields = item.diff?.changes.map((c) => c.fieldPath) ?? [];
                                await this.store.client.approveEnrichmentProposal(
                                  item.proposal.id,
                                  fields,
                                  Boolean(item.diff?.isStale),
                                );
                                await this.store.refreshAll();
                                await this.load();
                              }}
                            >
                              Approve All
                            </button>
                            <button
                              type="button"
                              class="btn btn-danger btn-sm"
                              @click=${async () => {
                                await this.store.client.rejectEnrichmentProposal(item.proposal.id);
                                await this.load();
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
                                        <th scope="col">Field</th>
                                        <th scope="col">Current</th>
                                        <th scope="col">Proposed</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      ${item.diff.changes.map(
                                        (c) => html`
                                          <tr>
                                            <td class="mono">${c.fieldPath}</td>
                                            <td>${JSON.stringify(c.currentValue)}</td>
                                            <td>
                                              <strong>${JSON.stringify(c.proposedValue)}</strong>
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
                    `,
                  )}
                </div>
              `
      }
    `;
  }
}

if (!customElements.get('sm-enrichment-view')) {
  customElements.define('sm-enrichment-view', SmEnrichmentView);
}

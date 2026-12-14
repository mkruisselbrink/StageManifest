// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Admin AI Enrichment Review Queue (`<sm-enrichment-view>`) with 3-way stale check,
 * per-field approval checkboxes (`approvedFields`), staged attachment previews &
 * checkboxes (`approvedAttachmentIds`), and friendly field labels.
 */

import type {
  EnrichmentDiffResult,
  EnrichmentProposal,
  StagedProposalAttachment,
  UnitSystem,
} from '@stagemanifest/core';
import { ApiError, type AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import { formatAttachmentKind } from '../formatters.js';
import { navigateTo } from '../router.js';
import {
  formatByteSize,
  formatDiffValue,
  formatPortListLines,
  formatSourceHost,
  humanFieldPath,
} from './enrichment-formatters.js';

interface ProposalRowItem {
  readonly proposal: EnrichmentProposal;
  readonly modelName: string | null;
  readonly diff: EnrichmentDiffResult | null;
  readonly stagedAttachments: readonly StagedProposalAttachment[];
}

function renderDiffCell(
  fieldPath: string,
  val: unknown,
  connectorLabels: ReadonlyMap<string, string>,
  signalLabels: ReadonlyMap<string, string>,
  unitSystem: UnitSystem,
  currency: string,
  emphasize: boolean,
) {
  if (fieldPath === 'ports') {
    const lines = formatPortListLines(val, connectorLabels, signalLabels);
    if (lines !== null) {
      if (lines.length === 0) return html`—`;
      return html`
        <ul
          style=${`margin:0;padding-left:1.1rem;display:flex;flex-direction:column;gap:0.2rem;${emphasize ? 'font-weight:500;' : ''}`}
        >
          ${lines.map((line) => html`<li>${line}</li>`)}
        </ul>
      `;
    }
  }
  const text = formatDiffValue(fieldPath, val, connectorLabels, signalLabels, unitSystem, currency);
  return emphasize ? html`<strong>${text}</strong>` : text;
}

const enrichCss = css`
  @media (max-width: 640px) {
    .diff-table thead {
      display: none;
    }
    .diff-table tr {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      padding: 0.6rem;
      border-bottom: 1px solid var(--sm-border);
    }
    .diff-table td {
      border: none;
      padding: 0.1rem 0;
    }
  }
`;

/** AI enrichment proposal review queue (`<sm-enrichment-view>`). */
export class SmEnrichmentView extends LitElement {
  public static override styles = [baseControlStyles, enrichCss];

  public static override properties = {
    store: { attribute: false },
    items: { state: true },
    loading: { state: true },
    selectedFieldsById: { state: true },
    selectedAttachmentsById: { state: true },
    confirmRejectItem: { state: true },
    confirmStaleApprove: { state: true },
  };

  public store!: AppStateStore;
  private items: readonly ProposalRowItem[] = [];
  private loading = true;
  private selectedFieldsById: Record<string, Set<string>> = {};
  private selectedAttachmentsById: Record<string, Set<string>> = {};
  private confirmRejectItem: ProposalRowItem | null = null;
  private confirmStaleApprove: {
    readonly item: ProposalRowItem;
    readonly fields: ReadonlySet<string>;
    readonly attachments: ReadonlySet<string>;
  } | null = null;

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
      const selFields: Record<string, Set<string>> = {};
      const selAtts: Record<string, Set<string>> = {};
      for (const item of res.proposals) {
        selFields[item.proposal.id] = new Set(item.diff?.changes.map((c) => c.fieldPath) ?? []);
        selAtts[item.proposal.id] = new Set(item.stagedAttachments.map((a) => a.id));
      }
      this.selectedFieldsById = selFields;
      this.selectedAttachmentsById = selAtts;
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

  private setAllFields(proposalId: string, fields: readonly string[], checked: boolean): void {
    this.selectedFieldsById = {
      ...this.selectedFieldsById,
      [proposalId]: checked ? new Set(fields) : new Set(),
    };
  }

  private toggleAttachment(proposalId: string, attachmentId: string): void {
    const cur = new Set(this.selectedAttachmentsById[proposalId] ?? []);
    if (cur.has(attachmentId)) cur.delete(attachmentId);
    else cur.add(attachmentId);
    this.selectedAttachmentsById = { ...this.selectedAttachmentsById, [proposalId]: cur };
  }

  private setAllAttachments(proposalId: string, ids: readonly string[], checked: boolean): void {
    this.selectedAttachmentsById = {
      ...this.selectedAttachmentsById,
      [proposalId]: checked ? new Set(ids) : new Set(),
    };
  }

  private async handleApprove(
    item: ProposalRowItem,
    selectedFields: ReadonlySet<string>,
    selectedAttachments: ReadonlySet<string>,
    confirmedStale = false,
  ): Promise<void> {
    if (item.diff?.isStale && selectedFields.size > 0 && !confirmedStale) {
      this.confirmStaleApprove = { item, fields: selectedFields, attachments: selectedAttachments };
      return;
    }
    try {
      await this.store.client.approveEnrichmentProposal(
        item.proposal.id,
        [...selectedFields],
        Boolean(item.diff?.isStale && confirmedStale),
        [...selectedAttachments],
      );
      await this.store.refreshAll();
      await this.load();
      const parts: string[] = [];
      if (selectedFields.size > 0) parts.push(`${selectedFields.size} field(s)`);
      if (selectedAttachments.size > 0) parts.push(`${selectedAttachments.size} attachment(s)`);
      this.emitToast(
        `Approved ${parts.join(' and ') || 'proposal'} for ${item.modelName ?? 'model'}`,
        'success',
      );
    } catch (err) {
      if (err instanceof ApiError && err.code === 'proposal_stale') {
        await this.load();
      }
      this.emitToast(err instanceof Error ? err.message : 'Approval failed', 'error');
    }
  }

  private async handleReject(proposalId: string): Promise<void> {
    try {
      await this.store.client.rejectEnrichmentProposal(proposalId);
      await this.load();
      this.emitToast('Rejected proposal', 'info');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Rejection failed', 'error');
    }
  }

  private renderStagedAttachmentsSection(item: ProposalRowItem, selectedAtts: ReadonlySet<string>) {
    if (item.stagedAttachments.length === 0) return '';
    const allIds = item.stagedAttachments.map((a) => a.id);
    const allChecked = allIds.length > 0 && selectedAtts.size === allIds.length;
    return html`
      <div style="margin-top:0.85rem">
        <div
          style="font-size:0.82rem;font-weight:600;color:var(--sm-text-muted);margin-bottom:0.4rem"
        >
          Proposed Attachments (${item.stagedAttachments.length})
        </div>
        <div class="table-wrap" tabindex="0">
          <table>
            <thead>
              <tr>
                <th scope="col" style="width:42px">
                  <input
                    type="checkbox"
                    aria-label="Select all attachments for ${item.modelName ?? item.proposal.modelId}"
                    .checked=${allChecked}
                    @change=${(e: Event) =>
                      this.setAllAttachments(
                        item.proposal.id,
                        allIds,
                        (e.target as HTMLInputElement).checked,
                      )}
                  />
                </th>
                <th scope="col">File</th>
                <th scope="col">Type</th>
                <th scope="col">Size</th>
                <th scope="col">Preview</th>
              </tr>
            </thead>
            <tbody>
              ${item.stagedAttachments.map((att) => {
                const previewUrl = this.store.client.stagedAttachmentFileUrl(att.id);
                const host = formatSourceHost(att.sourceUrl);
                return html`
                  <tr>
                    <td>
                      <input
                        type="checkbox"
                        aria-label="Approve attachment ${att.filename}"
                        .checked=${selectedAtts.has(att.id)}
                        @change=${() => this.toggleAttachment(item.proposal.id, att.id)}
                      />
                    </td>
                    <td>
                      <div style="display:flex;align-items:center;gap:0.55rem">
                        ${
                          att.kind === 'photo'
                            ? html`<img
                                src=${previewUrl}
                                alt=""
                                style="width:36px;height:36px;object-fit:cover;border-radius:6px;border:1px solid var(--sm-border);flex-shrink:0"
                              />`
                            : ''
                        }
                        <div style="min-width:0">
                          <strong>${att.filename}</strong>
                          ${
                            att.sourceUrl
                              ? html`
                                  <div style="font-size:0.76rem;color:var(--sm-text-muted)">
                                    Source:
                                    <a
                                      href=${att.sourceUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      style="color:var(--sm-accent);text-decoration:none"
                                    >
                                      ${host ?? att.sourceUrl}
                                    </a>
                                  </div>
                                `
                              : ''
                          }
                        </div>
                      </div>
                    </td>
                    <td><span class="badge">${formatAttachmentKind(att.kind)}</span></td>
                    <td class="tabular">${formatByteSize(att.byteSize)}</td>
                    <td>
                      <a
                        href=${previewUrl}
                        target="_blank"
                        rel="noopener"
                        class="btn btn-sm"
                        style="text-decoration:none"
                      >
                        Preview ↗
                      </a>
                    </td>
                  </tr>
                `;
              })}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  protected override render() {
    const snap = this.store.getSnapshot();
    const connectorLabels = new Map(snap.connectorTypes.map((c) => [c.id, c.label]));
    const signalLabels = new Map(snap.signalTypes.map((s) => [s.id, s.label]));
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
                    const selectedFields =
                      this.selectedFieldsById[item.proposal.id] ?? new Set(allFields);
                    const allAttIds = item.stagedAttachments.map((a) => a.id);
                    const selectedAtts =
                      this.selectedAttachmentsById[item.proposal.id] ?? new Set(allAttIds);
                    const allFieldsChecked =
                      allFields.length > 0 && selectedFields.size === allFields.length;
                    const totalItems = allFields.length + allAttIds.length;
                    const selectedTotal = selectedFields.size + selectedAtts.size;
                    const allSelected = totalItems > 0 && selectedTotal === totalItems;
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
                              item.diff?.isStale && allFields.length > 0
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
                              ?disabled=${selectedTotal === 0}
                              @click=${() =>
                                void this.handleApprove(item, selectedFields, selectedAtts)}
                            >
                              ${
                                allSelected
                                  ? 'Approve All'
                                  : `Approve Selected (${selectedTotal} of ${totalItems})`
                              }
                            </button>
                            <button
                              type="button"
                              class="btn btn-danger btn-sm"
                              @click=${() => (this.confirmRejectItem = item)}
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                        <p style="font-size:0.85rem;color:var(--sm-text-muted);margin:0.4rem 0">
                          ${item.proposal.sourceSummary || 'No source summary provided.'}
                        </p>
                        ${
                          item.diff && item.diff.changes.length > 0
                            ? html`
                                <div class="table-wrap" tabindex="0">
                                  <table class="diff-table">
                                    <thead>
                                      <tr>
                                        <th scope="col" style="width:42px">
                                          <input
                                            type="checkbox"
                                            aria-label="Select all fields for ${item.modelName ?? item.proposal.modelId}"
                                            .checked=${allFieldsChecked}
                                            @change=${(e: Event) =>
                                              this.setAllFields(
                                                item.proposal.id,
                                                allFields,
                                                (e.target as HTMLInputElement).checked,
                                              )}
                                          />
                                        </th>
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
                                                .checked=${selectedFields.has(c.fieldPath)}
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
                                              ${renderDiffCell(
                                                c.fieldPath,
                                                c.currentValue,
                                                connectorLabels,
                                                signalLabels,
                                                snap.unitSystem,
                                                snap.instanceCurrency,
                                                false,
                                              )}
                                            </td>
                                            <td>
                                              ${renderDiffCell(
                                                c.fieldPath,
                                                c.proposedValue,
                                                connectorLabels,
                                                signalLabels,
                                                snap.unitSystem,
                                                snap.instanceCurrency,
                                                true,
                                              )}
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
                        ${this.renderStagedAttachmentsSection(item, selectedAtts)}
                      </section>
                    `;
                  })}
                </div>
              `
      }
      <sm-confirm-dialog
        heading="Overwrite Newer Manual Edits?"
        message=${
          this.confirmStaleApprove
            ? `"${this.confirmStaleApprove.item.modelName ?? this.confirmStaleApprove.item.proposal.modelId}" was edited after this AI proposal was generated. Force-apply the selected fields anyway?`
            : ''
        }
        confirm-label="Force Approve"
        danger
        ?open=${this.confirmStaleApprove !== null}
        @sm-cancel=${() => (this.confirmStaleApprove = null)}
        @sm-confirm=${() => {
          const pending = this.confirmStaleApprove;
          this.confirmStaleApprove = null;
          if (pending) {
            void this.handleApprove(pending.item, pending.fields, pending.attachments, true);
          }
        }}
      ></sm-confirm-dialog>
      <sm-confirm-dialog
        heading="Reject Enrichment Proposal?"
        message=${
          this.confirmRejectItem
            ? `Reject proposed updates for "${this.confirmRejectItem.modelName ?? this.confirmRejectItem.proposal.modelId}"?`
            : ''
        }
        confirm-label="Reject"
        danger
        ?open=${this.confirmRejectItem !== null}
        @sm-cancel=${() => (this.confirmRejectItem = null)}
        @sm-confirm=${() => {
          const id = this.confirmRejectItem?.proposal.id;
          this.confirmRejectItem = null;
          if (id) void this.handleReject(id);
        }}
      ></sm-confirm-dialog>
    `;
  }
}

if (!customElements.get('sm-enrichment-view')) {
  customElements.define('sm-enrichment-view', SmEnrichmentView);
}

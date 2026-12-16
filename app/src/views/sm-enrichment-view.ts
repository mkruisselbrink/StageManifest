// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Admin AI Enrichment Review Queue (`<sm-enrichment-view>`) with 3-way stale check,
 * per-field approval checkboxes (`approvedFields`), staged attachment previews &
 * checkboxes (`approvedAttachmentIds`), and friendly field labels.
 */

import { ApiError, type AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import { renderModelProposalCard, type ProposalRowItem } from './sm-enrichment-model-card.js';
import {
  renderEnrichmentFilterAndBatchBar,
  renderUnitProposalCard,
  type UnitProposalRowItem,
} from './sm-enrichment-unit-card.js';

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
    unitItems: { state: true },
    filterTab: { state: true },
    loading: { state: true },
    batchBusy: { state: true },
    selectedBatchModelIds: { state: true },
    selectedBatchUnitIds: { state: true },
    selectedFieldsById: { state: true },
    selectedAttachmentsById: { state: true },
    confirmRejectItem: { state: true },
    confirmRejectUnit: { state: true },
    confirmBatchReject: { state: true },
    confirmStaleApprove: { state: true },
    confirmStaleUnitApprove: { state: true },
  };

  public store!: AppStateStore;
  private items: readonly ProposalRowItem[] = [];
  private unitItems: readonly UnitProposalRowItem[] = [];
  private filterTab: 'all' | 'models' | 'units' = 'all';
  private loading = true;
  private batchBusy = false;
  private selectedBatchModelIds = new Set<string>();
  private selectedBatchUnitIds = new Set<string>();
  private selectedFieldsById: Record<string, Set<string>> = {};
  private selectedAttachmentsById: Record<string, Set<string>> = {};
  private confirmRejectItem: ProposalRowItem | null = null;
  private confirmRejectUnit: UnitProposalRowItem | null = null;
  private confirmBatchReject = false;
  private confirmStaleApprove: {
    readonly item: ProposalRowItem;
    readonly fields: ReadonlySet<string>;
    readonly attachments: ReadonlySet<string>;
  } | null = null;
  private confirmStaleUnitApprove: {
    readonly item: UnitProposalRowItem;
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
      const [mRes, uRes] = await Promise.all([
        this.store.client.listEnrichmentProposals('pending'),
        this.store.client.listUnitEnrichmentProposals('pending'),
      ]);
      this.items = mRes.proposals;
      this.unitItems = uRes.proposals;
      const liveModelIds = new Set(mRes.proposals.map((p) => p.proposal.id));
      const liveUnitIds = new Set(uRes.proposals.map((p) => p.proposal.id));
      this.selectedBatchModelIds = new Set(
        [...this.selectedBatchModelIds].filter((id) => liveModelIds.has(id)),
      );
      this.selectedBatchUnitIds = new Set(
        [...this.selectedBatchUnitIds].filter((id) => liveUnitIds.has(id)),
      );
      const selFields: Record<string, Set<string>> = {};
      const selAtts: Record<string, Set<string>> = {};
      for (const item of [...mRes.proposals, ...uRes.proposals]) {
        const pid = item.proposal.id;
        const validFields = new Set(item.diff?.changes.map((c) => c.fieldPath) ?? []);
        const validAtts = new Set(item.stagedAttachments.map((a) => a.id));
        const prevFields = this.selectedFieldsById[pid];
        const prevAtts = this.selectedAttachmentsById[pid];
        selFields[pid] = prevFields
          ? new Set([...prevFields].filter((f) => validFields.has(f)))
          : validFields;
        selAtts[pid] = prevAtts
          ? new Set([...prevAtts].filter((a) => validAtts.has(a)))
          : validAtts;
      }
      this.selectedFieldsById = selFields;
      this.selectedAttachmentsById = selAtts;
    } catch {
      this.items = [];
      this.unitItems = [];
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

  private async handleApproveUnit(
    item: UnitProposalRowItem,
    selectedFields: ReadonlySet<string>,
    selectedAttachments: ReadonlySet<string>,
    confirmedStale = false,
  ): Promise<void> {
    if (item.diff?.isStale && selectedFields.size > 0 && !confirmedStale) {
      this.confirmStaleUnitApprove = {
        item,
        fields: selectedFields,
        attachments: selectedAttachments,
      };
      return;
    }
    try {
      await this.store.client.approveUnitEnrichmentProposal(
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
        `Approved ${parts.join(' and ') || 'proposal'} for unit ${item.unitAssetTag ?? item.proposal.unitId}`,
        'success',
      );
    } catch (err) {
      if (err instanceof ApiError && err.code === 'proposal_stale') {
        await this.load();
      }
      this.emitToast(err instanceof Error ? err.message : 'Unit approval failed', 'error');
    }
  }

  private async handleRejectUnit(proposalId: string): Promise<void> {
    try {
      await this.store.client.rejectUnitEnrichmentProposal(proposalId);
      await this.load();
      this.emitToast('Rejected unit proposal', 'info');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Rejection failed', 'error');
    }
  }

  private async handleBatchReview(action: 'approve' | 'reject'): Promise<void> {
    const modelProposalIds = [...this.selectedBatchModelIds];
    const unitProposalIds = [...this.selectedBatchUnitIds];
    if (modelProposalIds.length === 0 && unitProposalIds.length === 0) return;
    this.batchBusy = true;
    try {
      const selectedFieldsByProposalId: Record<string, string[]> = {};
      const selectedAttachmentIdsByProposalId: Record<string, string[]> = {};
      if (action === 'approve') {
        for (const id of [...modelProposalIds, ...unitProposalIds]) {
          if (this.selectedFieldsById[id]) {
            selectedFieldsByProposalId[id] = [...this.selectedFieldsById[id]];
          }
          if (this.selectedAttachmentsById[id]) {
            selectedAttachmentIdsByProposalId[id] = [...this.selectedAttachmentsById[id]];
          }
        }
      }
      const res = await this.store.client.batchReviewEnrichmentProposals({
        action,
        modelProposalIds,
        unitProposalIds,
        ...(action === 'approve'
          ? { selectedFieldsByProposalId, selectedAttachmentIdsByProposalId }
          : {}),
      });
      await this.store.refreshAll();
      await this.load();
      const staleNote =
        res.skippedStaleIds.length > 0
          ? ` (${res.skippedStaleIds.length} stale skipped — review individually)`
          : '';
      const count = action === 'approve' ? res.approvedCount : res.rejectedCount;
      this.emitToast(
        `${action === 'approve' ? 'Approved' : 'Rejected'} ${count} proposal${count === 1 ? '' : 's'}${staleNote}.`,
        res.skippedStaleIds.length > 0 ? 'info' : 'success',
      );
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Batch review failed', 'error');
    } finally {
      this.batchBusy = false;
    }
  }

  protected override render() {
    const snap = this.store.getSnapshot();
    const connectorLabels = new Map(snap.connectorTypes.map((c) => [c.id, c.label]));
    const signalLabels = new Map(snap.signalTypes.map((s) => [s.id, s.label]));
    const showModels = this.filterTab === 'all' || this.filterTab === 'models';
    const showUnits = this.filterTab === 'all' || this.filterTab === 'units';
    const visibleModels = showModels ? this.items : [];
    const visibleUnits = showUnits ? this.unitItems : [];
    const visibleCount = visibleModels.length + visibleUnits.length;
    const selectedBatchCount = this.selectedBatchModelIds.size + this.selectedBatchUnitIds.size;
    const allVisibleSelected =
      visibleCount > 0 &&
      visibleModels.every((m) => this.selectedBatchModelIds.has(m.proposal.id)) &&
      visibleUnits.every((u) => this.selectedBatchUnitIds.has(u.proposal.id));

    return html`
      <h1 style="margin:0 0 0.75rem;font-size:1.35rem">AI Enrichment Review Queue</h1>
      ${
        !this.loading
          ? renderEnrichmentFilterAndBatchBar({
              filterTab: this.filterTab,
              modelCount: this.items.length,
              unitCount: this.unitItems.length,
              visibleCount,
              selectedBatchCount,
              allVisibleSelected,
              batchBusy: this.batchBusy,
              onFilterChange: (tab) => {
                this.filterTab = tab;
                this.selectedBatchModelIds = new Set();
                this.selectedBatchUnitIds = new Set();
              },
              onToggleAllVisible: (checked) => {
                this.selectedBatchModelIds = checked
                  ? new Set(visibleModels.map((m) => m.proposal.id))
                  : new Set();
                this.selectedBatchUnitIds = checked
                  ? new Set(visibleUnits.map((u) => u.proposal.id))
                  : new Set();
              },
              onBatchApprove: () => void this.handleBatchReview('approve'),
              onBatchReject: () => (this.confirmBatchReject = true),
              onClearBatch: () => {
                this.selectedBatchModelIds = new Set();
                this.selectedBatchUnitIds = new Set();
              },
            })
          : ''
      }
      ${
        this.loading
          ? html`<div class="card">Loading pending proposals…</div>`
          : visibleCount === 0
            ? html`<div class="card" style="color:var(--sm-text-muted)">
                No pending AI enrichment proposals.
              </div>`
            : html`
                <div style="display:flex;flex-direction:column;gap:0.85rem">
                  ${visibleUnits.map((item) => {
                    const allFields = item.diff?.changes.map((c) => c.fieldPath) ?? [];
                    const selectedFields =
                      this.selectedFieldsById[item.proposal.id] ?? new Set(allFields);
                    const allAttIds = item.stagedAttachments.map((a) => a.id);
                    const selectedAtts =
                      this.selectedAttachmentsById[item.proposal.id] ?? new Set(allAttIds);
                    return renderUnitProposalCard({
                      item,
                      batchChecked: this.selectedBatchUnitIds.has(item.proposal.id),
                      selectedFields,
                      selectedAttachments: selectedAtts,
                      connectorLabels,
                      signalLabels,
                      unitSystem: snap.unitSystem,
                      currency: snap.instanceCurrency,
                      onToggleBatch: (checked) => {
                        const next = new Set(this.selectedBatchUnitIds);
                        if (checked) next.add(item.proposal.id);
                        else next.delete(item.proposal.id);
                        this.selectedBatchUnitIds = next;
                      },
                      onSetAllFields: (fields, checked) =>
                        this.setAllFields(item.proposal.id, fields, checked),
                      onToggleField: (fp) => this.toggleField(item.proposal.id, fp),
                      onToggleAttachment: (aid) => this.toggleAttachment(item.proposal.id, aid),
                      onApprove: () =>
                        void this.handleApproveUnit(item, selectedFields, selectedAtts),
                      onReject: () => (this.confirmRejectUnit = item),
                    });
                  })}
                  ${visibleModels.map((item) => {
                    const allFields = item.diff?.changes.map((c) => c.fieldPath) ?? [];
                    const selectedFields =
                      this.selectedFieldsById[item.proposal.id] ?? new Set(allFields);
                    const allAttIds = item.stagedAttachments.map((a) => a.id);
                    const selectedAtts =
                      this.selectedAttachmentsById[item.proposal.id] ?? new Set(allAttIds);
                    const snap = this.store.getSnapshot();
                    return renderModelProposalCard({
                      item,
                      batchChecked: this.selectedBatchModelIds.has(item.proposal.id),
                      selectedFields,
                      selectedAttachments: selectedAtts,
                      connectorLabels,
                      signalLabels,
                      manufacturerLabels: new Map(snap.manufacturers.map((m) => [m.id, m.name])),
                      categoryLabels: new Map(snap.categories.map((c) => [c.id, c.name])),
                      unitSystem: snap.unitSystem,
                      currency: snap.instanceCurrency,
                      fileUrlOf: (id) => this.store.client.stagedAttachmentFileUrl(id),
                      onToggleBatch: (checked) => {
                        const next = new Set(this.selectedBatchModelIds);
                        if (checked) next.add(item.proposal.id);
                        else next.delete(item.proposal.id);
                        this.selectedBatchModelIds = next;
                      },
                      onSetAllFields: (fields, checked) =>
                        this.setAllFields(item.proposal.id, fields, checked),
                      onToggleField: (fp) => this.toggleField(item.proposal.id, fp),
                      onSetAllAttachments: (ids, checked) =>
                        this.setAllAttachments(item.proposal.id, ids, checked),
                      onToggleAttachment: (aid) => this.toggleAttachment(item.proposal.id, aid),
                      onApprove: () => void this.handleApprove(item, selectedFields, selectedAtts),
                      onReject: () => (this.confirmRejectItem = item),
                    });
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
      <sm-confirm-dialog
        heading="Overwrite Newer Manual Unit Edits?"
        message=${
          this.confirmStaleUnitApprove
            ? `Unit "${this.confirmStaleUnitApprove.item.unitAssetTag ?? this.confirmStaleUnitApprove.item.proposal.unitId}" was edited after this AI proposal was generated. Force-apply the selected overrides anyway?`
            : ''
        }
        confirm-label="Force Approve"
        danger
        ?open=${this.confirmStaleUnitApprove !== null}
        @sm-cancel=${() => (this.confirmStaleUnitApprove = null)}
        @sm-confirm=${() => {
          const pending = this.confirmStaleUnitApprove;
          this.confirmStaleUnitApprove = null;
          if (pending) {
            void this.handleApproveUnit(pending.item, pending.fields, pending.attachments, true);
          }
        }}
      ></sm-confirm-dialog>
      <sm-confirm-dialog
        heading="Reject Unit Enrichment Proposal?"
        message=${
          this.confirmRejectUnit
            ? `Reject proposed updates for unit "${this.confirmRejectUnit.unitAssetTag ?? this.confirmRejectUnit.proposal.unitId}"?`
            : ''
        }
        confirm-label="Reject"
        danger
        ?open=${this.confirmRejectUnit !== null}
        @sm-cancel=${() => (this.confirmRejectUnit = null)}
        @sm-confirm=${() => {
          const id = this.confirmRejectUnit?.proposal.id;
          this.confirmRejectUnit = null;
          if (id) void this.handleRejectUnit(id);
        }}
      ></sm-confirm-dialog>
      <sm-confirm-dialog
        heading="Reject Selected Proposals?"
        message=${`Reject ${selectedBatchCount} selected enrichment proposal${selectedBatchCount === 1 ? '' : 's'} and discard any staged attachments?`}
        confirm-label="Reject Selected"
        danger
        ?open=${this.confirmBatchReject}
        @sm-cancel=${() => (this.confirmBatchReject = false)}
        @sm-confirm=${() => {
          this.confirmBatchReject = false;
          void this.handleBatchReview('reject');
        }}
      ></sm-confirm-dialog>
    `;
  }
}

if (!customElements.get('sm-enrichment-view')) {
  customElements.define('sm-enrichment-view', SmEnrichmentView);
}

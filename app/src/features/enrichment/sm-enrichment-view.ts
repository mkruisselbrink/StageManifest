// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Admin AI Enrichment Review Queue (`<sm-enrichment-view>`) with 3-way stale check,
 * per-field approval checkboxes (`approvedFields`), staged attachment previews &
 * checkboxes (`approvedAttachmentIds`), and friendly field labels.
 */

import { ApiError, type AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { StoreSubscriptionController } from 'stagebus/ui/controllers';
import { buildEnrichmentLabelMaps, selectEnrichmentStoreSlice } from './enrichment-formatters.js';
import './sm-enrichment-creations.js';
import { renderEnrichmentConfirmDialogs } from './enrichment-confirm-dialogs.js';
import { executeChunkedBatchReview } from './enrichment.actions.js';
import { enrichmentViewCss } from './sm-enrichment-view.css.js';
import { renderModelProposalCard, type ProposalRowItem } from './enrichment-model-card.js';
import {
  renderEnrichmentFilterAndBatchBar,
  renderUnitProposalCard,
  type UnitProposalRowItem,
} from './enrichment-unit-card.js';
import { emitToast } from '../../lib/toast.js';

/** AI enrichment proposal review queue (`<sm-enrichment-view>`). */
export class SmEnrichmentView extends LitElement {
  public static override styles = [baseControlStyles, enrichmentViewCss];

  public static override properties = {
    store: { attribute: false },
    items: { state: true },
    unitItems: { state: true },
    creationCount: { state: true },
    filterTab: { state: true },
    loading: { state: true },
    batchBusy: { state: true },
    selectedBatchModelIds: { state: true },
    selectedBatchUnitIds: { state: true },
    selectedFieldsById: { state: true },
    selectedAttachmentsById: { state: true },
    selectedReclassificationsById: { state: true },
    confirmRejectItem: { state: true },
    confirmRejectUnit: { state: true },
    confirmBatchReject: { state: true },
    confirmStaleApprove: { state: true },
    confirmStaleUnitApprove: { state: true },
  };

  public store!: AppStateStore;
  private items: readonly ProposalRowItem[] = [];
  private unitItems: readonly UnitProposalRowItem[] = [];
  private creationCount = 0;
  private filterTab: 'all' | 'models' | 'units' | 'creations' = 'all';
  private loading = true;
  private batchBusy = false;
  private selectedBatchModelIds = new Set<string>();
  private selectedBatchUnitIds = new Set<string>();
  private selectedFieldsById: Record<string, Set<string>> = {};
  private selectedAttachmentsById: Record<string, Set<string>> = {};
  private selectedReclassificationsById: Record<string, Set<string>> = {};
  private confirmRejectItem: ProposalRowItem | null = null;
  private confirmRejectUnit: UnitProposalRowItem | null = null;
  private confirmBatchReject = false;
  private confirmStaleApprove: {
    readonly item: ProposalRowItem;
    readonly fields: ReadonlySet<string>;
    readonly attachments: ReadonlySet<string>;
    readonly reclassifications: ReadonlySet<string>;
  } | null = null;
  private confirmStaleUnitApprove: {
    readonly item: UnitProposalRowItem;
    readonly fields: ReadonlySet<string>;
    readonly attachments: ReadonlySet<string>;
  } | null = null;

  private readonly storeSub = new StoreSubscriptionController(this, null, {
    select: () => selectEnrichmentStoreSlice(this.store.getSnapshot()),
  });

  public override connectedCallback(): void {
    super.connectedCallback();
    this.storeSub.setSource(this.store ?? null);
    void this.load();
  }

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('store')) {
      this.storeSub.setSource(this.store ?? null);
    }
  }

  private async load(): Promise<void> {
    this.loading = true;
    try {
      const [mRes, uRes] = await Promise.all([
        this.store.enrichment.listEnrichmentProposals('pending'),
        this.store.enrichment.listUnitEnrichmentProposals('pending'),
      ]);
      this.items = mRes.proposals;
      this.unitItems = uRes.proposals;
      this.store.setPendingEnrichmentCount(
        mRes.proposals.length + uRes.proposals.length + this.creationCount,
      );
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
      const selReclass: Record<string, Set<string>> = {};
      for (const item of [...mRes.proposals, ...uRes.proposals]) {
        const pid = item.proposal.id;
        const vf = new Set(item.diff?.changes.map((c) => c.fieldPath) ?? []);
        const va = new Set(item.stagedAttachments.map((a) => a.id));
        selFields[pid] = this.selectedFieldsById[pid]
          ? new Set([...this.selectedFieldsById[pid]!].filter((f) => vf.has(f)))
          : vf;
        selAtts[pid] = this.selectedAttachmentsById[pid]
          ? new Set([...this.selectedAttachmentsById[pid]!].filter((a) => va.has(a)))
          : va;
      }
      for (const item of mRes.proposals) {
        const pid = item.proposal.id;
        const vr = new Set((item.reclassifications ?? []).map((r) => r.attachmentId));
        selReclass[pid] = this.selectedReclassificationsById[pid]
          ? new Set([...this.selectedReclassificationsById[pid]!].filter((a) => vr.has(a)))
          : vr;
      }
      this.selectedFieldsById = selFields;
      this.selectedAttachmentsById = selAtts;
      this.selectedReclassificationsById = selReclass;
    } catch {
      this.items = [];
      this.unitItems = [];
    } finally {
      this.loading = false;
    }
  }

  private toggleInMap(
    prop: 'selectedFieldsById' | 'selectedAttachmentsById' | 'selectedReclassificationsById',
    proposalId: string,
    key: string,
  ): void {
    const cur = new Set(this[prop][proposalId] ?? []);
    if (cur.has(key)) cur.delete(key);
    else cur.add(key);
    this[prop] = { ...this[prop], [proposalId]: cur };
  }

  private setAllInMap(
    prop: 'selectedFieldsById' | 'selectedAttachmentsById' | 'selectedReclassificationsById',
    proposalId: string,
    keys: readonly string[],
    checked: boolean,
  ): void {
    this[prop] = { ...this[prop], [proposalId]: checked ? new Set(keys) : new Set() };
  }

  private async handleApprove(
    item: ProposalRowItem,
    selectedFields: ReadonlySet<string>,
    selectedAttachments: ReadonlySet<string>,
    selectedReclassifications: ReadonlySet<string>,
    confirmedStale = false,
  ): Promise<void> {
    if (item.diff?.isStale && selectedFields.size > 0 && !confirmedStale) {
      this.confirmStaleApprove = {
        item,
        fields: selectedFields,
        attachments: selectedAttachments,
        reclassifications: selectedReclassifications,
      };
      return;
    }
    try {
      await this.store.enrichment.approveEnrichmentProposal(
        item.proposal.id,
        [...selectedFields],
        Boolean(item.diff?.isStale && confirmedStale),
        [...selectedAttachments],
        [...selectedReclassifications],
      );
      await this.store.refresh('models', 'units', 'enrichmentCount');
      await this.load();
      const parts: string[] = [];
      if (selectedFields.size > 0) parts.push(`${selectedFields.size} field(s)`);
      if (selectedAttachments.size > 0) parts.push(`${selectedAttachments.size} attachment(s)`);
      if (selectedReclassifications.size > 0) {
        parts.push(`${selectedReclassifications.size} reclassification(s)`);
      }
      emitToast(
        this,
        `Approved ${parts.join(' and ') || 'proposal'} for ${item.modelName ?? 'model'}`,
        'success',
      );
    } catch (err) {
      if (err instanceof ApiError && err.code === 'proposal_stale') {
        await this.load();
      }
      emitToast(this, err instanceof Error ? err.message : 'Approval failed', 'error');
    }
  }

  private async handleReject(kind: 'model' | 'unit', proposalId: string): Promise<void> {
    try {
      if (kind === 'model') await this.store.enrichment.rejectEnrichmentProposal(proposalId);
      else await this.store.enrichment.rejectUnitEnrichmentProposal(proposalId);
      await this.load();
      emitToast(this, `Rejected ${kind === 'unit' ? 'unit ' : ''}proposal`, 'info');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Rejection failed', 'error');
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
      await this.store.enrichment.approveUnitEnrichmentProposal(
        item.proposal.id,
        [...selectedFields],
        Boolean(item.diff?.isStale && confirmedStale),
        [...selectedAttachments],
      );
      await this.store.refresh('models', 'units', 'enrichmentCount');
      await this.load();
      const parts: string[] = [];
      if (selectedFields.size > 0) parts.push(`${selectedFields.size} field(s)`);
      if (selectedAttachments.size > 0) parts.push(`${selectedAttachments.size} attachment(s)`);
      emitToast(
        this,
        `Approved ${parts.join(' and ') || 'proposal'} for unit ${item.unitAssetTag ?? item.proposal.unitId}`,
        'success',
      );
    } catch (err) {
      if (err instanceof ApiError && err.code === 'proposal_stale') {
        await this.load();
      }
      emitToast(this, err instanceof Error ? err.message : 'Unit approval failed', 'error');
    }
  }

  private async handleBatchReview(action: 'approve' | 'reject'): Promise<void> {
    const modelProposalIds = [...this.selectedBatchModelIds];
    const unitProposalIds = [...this.selectedBatchUnitIds];
    if (modelProposalIds.length === 0 && unitProposalIds.length === 0) return;
    this.batchBusy = true;
    try {
      const { approvedCount, rejectedCount, skippedStaleIds } = await executeChunkedBatchReview(
        this.store,
        {
          action,
          modelProposalIds,
          unitProposalIds,
          selectedFieldsById: this.selectedFieldsById,
          selectedAttachmentsById: this.selectedAttachmentsById,
          selectedReclassificationsById: this.selectedReclassificationsById,
        },
      );
      await this.store.refresh('models', 'units', 'enrichmentCount');
      await this.load();
      const staleNote = skippedStaleIds.length
        ? ` (${skippedStaleIds.length} stale skipped — review individually)`
        : '';
      const count = action === 'approve' ? approvedCount : rejectedCount;
      emitToast(
        this,
        `${action === 'approve' ? 'Approved' : 'Rejected'} ${count} proposal${count === 1 ? '' : 's'}${staleNote}.`,
        skippedStaleIds.length > 0 ? 'info' : 'success',
      );
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Batch review failed', 'error');
    } finally {
      this.batchBusy = false;
    }
  }

  protected override render() {
    const snap = this.store.getSnapshot();
    const labels = buildEnrichmentLabelMaps(snap);
    const showModels = this.filterTab === 'all' || this.filterTab === 'models';
    const showUnits = this.filterTab === 'all' || this.filterTab === 'units';
    const showCreations = this.filterTab === 'all' || this.filterTab === 'creations';
    const visibleModels = showModels ? this.items : [];
    const visibleUnits = showUnits ? this.unitItems : [];
    const visibleCount = visibleModels.length + visibleUnits.length;
    const totalVisible = visibleCount + (showCreations ? this.creationCount : 0);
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
              creationCount: this.creationCount,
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
      <sm-enrichment-creations
        .store=${this.store}
        ?visible=${!this.loading && showCreations}
        @sm-creations-loaded=${(e: CustomEvent<{ count: number }>) => {
          this.creationCount = e.detail.count;
          this.store.setPendingEnrichmentCount(
            this.items.length + this.unitItems.length + e.detail.count,
          );
        }}
      ></sm-enrichment-creations>
      ${
        this.loading
          ? html`<div class="card">Loading pending proposals…</div>`
          : totalVisible === 0
            ? html`<div class="card" style="color:var(--sm-text-muted)">
                No pending AI enrichment proposals.
              </div>`
            : visibleCount === 0
              ? ''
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
                        connectorLabels: labels.connectorLabels,
                        signalLabels: labels.signalLabels,
                        supplierLabels: labels.supplierLabels,
                        unitLabels: labels.unitLabels,
                        unitSystem: snap.unitSystem,
                        currency: snap.instanceCurrency,
                        onToggleBatch: (checked) => {
                          const next = new Set(this.selectedBatchUnitIds);
                          if (checked) next.add(item.proposal.id);
                          else next.delete(item.proposal.id);
                          this.selectedBatchUnitIds = next;
                        },
                        onSetAllFields: (fields, checked) =>
                          this.setAllInMap('selectedFieldsById', item.proposal.id, fields, checked),
                        onToggleField: (fp) =>
                          this.toggleInMap('selectedFieldsById', item.proposal.id, fp),
                        onToggleAttachment: (aid) =>
                          this.toggleInMap('selectedAttachmentsById', item.proposal.id, aid),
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
                      const allReclassIds = (item.reclassifications ?? []).map(
                        (r) => r.attachmentId,
                      );
                      const selectedReclass =
                        this.selectedReclassificationsById[item.proposal.id] ??
                        new Set(allReclassIds);
                      return renderModelProposalCard({
                        item,
                        batchChecked: this.selectedBatchModelIds.has(item.proposal.id),
                        selectedFields,
                        selectedAttachments: selectedAtts,
                        selectedReclassifications: selectedReclass,
                        connectorLabels: labels.connectorLabels,
                        signalLabels: labels.signalLabels,
                        manufacturerLabels: labels.manufacturerLabels,
                        categoryLabels: labels.categoryLabels,
                        unitSystem: snap.unitSystem,
                        currency: snap.instanceCurrency,
                        fileUrlOf: (id) => this.store.stagedAttachmentFileUrl(id),
                        onToggleBatch: (checked) => {
                          const next = new Set(this.selectedBatchModelIds);
                          if (checked) next.add(item.proposal.id);
                          else next.delete(item.proposal.id);
                          this.selectedBatchModelIds = next;
                        },
                        onSetAllFields: (fields, checked) =>
                          this.setAllInMap('selectedFieldsById', item.proposal.id, fields, checked),
                        onToggleField: (fp) =>
                          this.toggleInMap('selectedFieldsById', item.proposal.id, fp),
                        onSetAllAttachments: (ids, checked) =>
                          this.setAllInMap(
                            'selectedAttachmentsById',
                            item.proposal.id,
                            ids,
                            checked,
                          ),
                        onToggleAttachment: (aid) =>
                          this.toggleInMap('selectedAttachmentsById', item.proposal.id, aid),
                        onSetAllReclassifications: (ids, checked) =>
                          this.setAllInMap(
                            'selectedReclassificationsById',
                            item.proposal.id,
                            ids,
                            checked,
                          ),
                        onToggleReclassification: (aid) =>
                          this.toggleInMap('selectedReclassificationsById', item.proposal.id, aid),
                        onApprove: () =>
                          void this.handleApprove(
                            item,
                            selectedFields,
                            selectedAtts,
                            selectedReclass,
                          ),
                        onReject: () => (this.confirmRejectItem = item),
                      });
                    })}
                  </div>
                `
      }
      ${renderEnrichmentConfirmDialogs({
        confirmStaleApprove: this.confirmStaleApprove,
        confirmRejectItem: this.confirmRejectItem,
        confirmStaleUnitApprove: this.confirmStaleUnitApprove,
        confirmRejectUnit: this.confirmRejectUnit,
        confirmBatchReject: this.confirmBatchReject,
        selectedBatchCount,
        onCancelStale: () => (this.confirmStaleApprove = null),
        onConfirmStale: () => {
          const pending = this.confirmStaleApprove;
          this.confirmStaleApprove = null;
          if (pending) {
            void this.handleApprove(
              pending.item,
              pending.fields,
              pending.attachments,
              pending.reclassifications,
              true,
            );
          }
        },
        onCancelReject: () => (this.confirmRejectItem = null),
        onConfirmReject: () => {
          const id = this.confirmRejectItem?.proposal.id;
          this.confirmRejectItem = null;
          if (id) void this.handleReject('model', id);
        },
        onCancelStaleUnit: () => (this.confirmStaleUnitApprove = null),
        onConfirmStaleUnit: () => {
          const pending = this.confirmStaleUnitApprove;
          this.confirmStaleUnitApprove = null;
          if (pending) {
            void this.handleApproveUnit(pending.item, pending.fields, pending.attachments, true);
          }
        },
        onCancelRejectUnit: () => (this.confirmRejectUnit = null),
        onConfirmRejectUnit: () => {
          const id = this.confirmRejectUnit?.proposal.id;
          this.confirmRejectUnit = null;
          if (id) void this.handleReject('unit', id);
        },
        onCancelBatchReject: () => (this.confirmBatchReject = false),
        onConfirmBatchReject: () => {
          this.confirmBatchReject = false;
          void this.handleBatchReview('reject');
        },
      })}
    `;
  }
}

if (!customElements.get('sm-enrichment-view')) {
  customElements.define('sm-enrichment-view', SmEnrichmentView);
}

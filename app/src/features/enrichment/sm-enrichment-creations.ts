// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Self-contained Creation Proposals section (`<sm-enrichment-creations>`) embedded inside
 * `<sm-enrichment-view>`, grouping linked unit/bulk cards directly underneath their parent
 * `New Model` card with `<sm-confirm-dialog>` reject safeguards and offline mode guards.
 */

import type { AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement, type TemplateResult } from 'lit';
import { StoreSubscriptionController } from 'stagebus/ui/controllers';
import { buildEnrichmentUnitLabels, selectEnrichmentStoreSlice } from './enrichment-formatters.js';
import {
  renderModelCreationCard,
  renderUnitCreationCard,
  type BulkCreationDraft,
  type BulkCreationRow,
  type ModelCreationDraft,
  type ModelCreationRow,
  type UnitCreationDraft,
  type UnitCreationRow,
} from './enrichment-creation-cards.js';
import { creationsCss } from './enrichment-creation-details.js';
import {
  renderBulkCreationCard,
  renderKitProposalCard,
  type KitCreationRow,
} from './enrichment-kit-card.js';
import { emitToast } from '../../lib/toast.js';
import '@stagemanifest/ui/define/sm-confirm-dialog';

type ConfirmRejectTarget =
  | { readonly kind: 'model'; readonly row: ModelCreationRow; readonly cascade: boolean }
  | { readonly kind: 'unit'; readonly row: UnitCreationRow }
  | { readonly kind: 'bulk'; readonly row: BulkCreationRow }
  | { readonly kind: 'kit'; readonly row: KitCreationRow };

/** Pending New Model / New Unit / Bulk Stock / Kit proposals queue (`<sm-enrichment-creations>`). */
export class SmEnrichmentCreations extends LitElement {
  public static override styles = [baseControlStyles, creationsCss];

  public static override properties = {
    store: { attribute: false },
    visible: { type: Boolean },
    modelRows: { state: true },
    unitRows: { state: true },
    bulkRows: { state: true },
    kitRows: { state: true },
    modelDrafts: { state: true },
    unitDrafts: { state: true },
    bulkDrafts: { state: true },
    confirmReject: { state: true },
    busy: { state: true },
  };

  public store!: AppStateStore;
  public visible = true;

  private modelRows: readonly ModelCreationRow[] = [];
  private unitRows: readonly UnitCreationRow[] = [];
  private bulkRows: readonly BulkCreationRow[] = [];
  private kitRows: readonly KitCreationRow[] = [];
  private modelDrafts: Record<string, ModelCreationDraft> = {};
  private unitDrafts: Record<string, UnitCreationDraft> = {};
  private bulkDrafts: Record<string, BulkCreationDraft> = {};
  private confirmReject: ConfirmRejectTarget | null = null;
  private busy = false;

  private readonly storeSub = new StoreSubscriptionController(this, null, {
    select: () => selectEnrichmentStoreSlice(this.store.getSnapshot()),
  });

  public override connectedCallback(): void {
    super.connectedCallback();
    this.storeSub.setSource(this.store ?? null);
    void this.reload();
  }

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('store')) {
      this.storeSub.setSource(this.store ?? null);
    }
  }

  /** Reloads pending creation proposals from `/api/creation-proposals` and notifies parent of total count. */
  public async reload(): Promise<void> {
    try {
      const res = await this.store.enrichment.listCreationProposals('pending');
      this.modelRows = res.modelProposals;
      this.unitRows = res.unitProposals;
      this.bulkRows = res.bulkProposals;
      this.kitRows = res.kitProposals ?? [];

      const mDrafts: Record<string, ModelCreationDraft> = {};
      for (const r of res.modelProposals) {
        mDrafts[r.proposal.id] = this.modelDrafts[r.proposal.id] ?? {
          name: r.proposal.name,
          categoryId: r.proposal.categoryId,
          manufacturerId: r.proposal.manufacturerId ?? '',
          trackingMode: r.proposal.trackingMode,
        };
      }
      const uDrafts: Record<string, UnitCreationDraft> = {};
      for (const r of res.unitProposals) {
        uDrafts[r.proposal.id] = this.unitDrafts[r.proposal.id] ?? {
          assetTag: r.proposal.assetTag ?? '',
          quantity: r.proposal.quantity,
          homeLocationId: r.proposal.homeLocationId ?? '',
        };
      }
      const bDrafts: Record<string, BulkCreationDraft> = {};
      for (const r of res.bulkProposals) {
        bDrafts[r.proposal.id] = this.bulkDrafts[r.proposal.id] ?? {
          mode: r.proposal.mode,
          quantity: r.proposal.quantity,
          locationId: r.proposal.locationId ?? '',
        };
      }
      this.modelDrafts = mDrafts;
      this.unitDrafts = uDrafts;
      this.bulkDrafts = bDrafts;
      const total =
        res.modelProposals.length +
        res.unitProposals.length +
        res.bulkProposals.length +
        (res.kitProposals?.length ?? 0);
      this.dispatchEvent(
        new CustomEvent('sm-creations-loaded', {
          detail: { count: total },
          bubbles: true,
          composed: true,
        }),
      );
    } catch {
      this.modelRows = [];
      this.unitRows = [];
      this.bulkRows = [];
      this.kitRows = [];
      this.dispatchEvent(
        new CustomEvent('sm-creations-loaded', {
          detail: { count: 0 },
          bubbles: true,
          composed: true,
        }),
      );
    }
  }

  private async approveModel(row: ModelCreationRow, approveLinked: boolean): Promise<void> {
    const d = this.modelDrafts[row.proposal.id];
    this.busy = true;
    try {
      const res = await this.store.enrichment.approveModelCreationProposal(row.proposal.id, {
        name: d?.name.trim() || row.proposal.name,
        categoryId: d?.categoryId || row.proposal.categoryId,
        ...(d?.manufacturerId ? { manufacturerId: d.manufacturerId } : {}),
        trackingMode: d?.trackingMode ?? row.proposal.trackingMode,
        approveLinked,
      });
      await this.store.refresh('models', 'units', 'bulkStock', 'kits', 'enrichmentCount');
      await this.reload();
      const extra =
        res.createdUnits.length > 0 || res.updatedBulkStock.length > 0
          ? ` (+ ${res.createdUnits.length} unit(s), ${res.updatedBulkStock.length} bulk pool(s))`
          : '';
      emitToast(this, `Created model "${res.model.name}"${extra}`, 'success');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Approval failed', 'error');
    } finally {
      this.busy = false;
    }
  }

  private async retargetModel(row: ModelCreationRow, targetModelId: string): Promise<void> {
    this.busy = true;
    try {
      const res = await this.store.enrichment.retargetModelCreationProposal(
        row.proposal.id,
        targetModelId,
      );
      await this.store.refresh('models', 'units', 'bulkStock', 'kits', 'enrichmentCount');
      await this.reload();
      emitToast(
        this,
        `Linked to existing model (re-pointed ${res.retargetedUnits} unit & ${res.retargetedBulks} bulk proposals)`,
        'success',
      );
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Retarget failed', 'error');
    } finally {
      this.busy = false;
    }
  }

  private async executeReject(target: ConfirmRejectTarget): Promise<void> {
    this.busy = true;
    try {
      if (target.kind === 'model') {
        await this.store.enrichment.rejectModelCreationProposal(
          target.row.proposal.id,
          target.cascade,
        );
        emitToast(this, `Rejected model proposal "${target.row.proposal.name}"`, 'info');
      } else if (target.kind === 'unit') {
        await this.store.enrichment.rejectUnitCreationProposal(target.row.proposal.id);
        emitToast(this, 'Rejected unit creation proposal', 'info');
      } else if (target.kind === 'kit') {
        await this.store.enrichment.rejectKitProposal(target.row.proposal.id);
        emitToast(this, `Rejected kit proposal "${target.row.proposal.name}"`, 'info');
      } else {
        await this.store.enrichment.rejectBulkStockProposal(target.row.proposal.id);
        emitToast(this, 'Rejected bulk stock proposal', 'info');
      }
      await this.store.refresh('models', 'units', 'bulkStock', 'kits', 'enrichmentCount');
      await this.reload();
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Reject failed', 'error');
    } finally {
      this.busy = false;
    }
  }

  private async approveUnit(row: UnitCreationRow): Promise<void> {
    const d = this.unitDrafts[row.proposal.id];
    this.busy = true;
    try {
      const res = await this.store.enrichment.approveUnitCreationProposal(row.proposal.id, {
        quantity: d?.quantity ?? row.proposal.quantity,
        assetTag: d?.assetTag.trim() || null,
        homeLocationId: d?.homeLocationId || null,
      });
      await this.store.refresh('models', 'units', 'bulkStock', 'kits', 'enrichmentCount');
      await this.reload();
      const tags = res.units.map((u) => u.assetTag).join(', ');
      emitToast(this, `Created ${res.units.length} unit(s): ${tags}`, 'success');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Unit approval failed', 'error');
    } finally {
      this.busy = false;
    }
  }

  private async approveBulk(row: BulkCreationRow): Promise<void> {
    const d = this.bulkDrafts[row.proposal.id];
    this.busy = true;
    try {
      const res = await this.store.enrichment.approveBulkStockProposal(row.proposal.id, {
        mode: d?.mode ?? row.proposal.mode,
        quantity: d?.quantity ?? row.proposal.quantity,
        locationId: d?.locationId || null,
      });
      await this.store.refresh('models', 'units', 'bulkStock', 'kits', 'enrichmentCount');
      await this.reload();
      emitToast(this, `Updated bulk stock pool (qty ${res.bulkStock.quantity})`, 'success');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Bulk approval failed', 'error');
    } finally {
      this.busy = false;
    }
  }

  private async approveKit(row: KitCreationRow): Promise<void> {
    this.busy = true;
    try {
      const res = await this.store.enrichment.approveKitProposal(row.proposal.id);
      await this.store.refresh('models', 'units', 'bulkStock', 'kits', 'enrichmentCount');
      await this.reload();
      emitToast(
        this,
        row.proposal.kitId ? `Updated kit "${res.kit.name}"` : `Created kit "${res.kit.name}"`,
        'success',
      );
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Kit approval failed', 'error');
    } finally {
      this.busy = false;
    }
  }

  private renderUnit(row: UnitCreationRow, nested: boolean): TemplateResult {
    const snap = this.store.getSnapshot();
    const disabled = this.busy || snap.offlineMode;
    return renderUnitCreationCard({
      row,
      nested,
      draft: this.unitDrafts[row.proposal.id] ?? {
        assetTag: row.proposal.assetTag ?? '',
        quantity: row.proposal.quantity,
        homeLocationId: row.proposal.homeLocationId ?? '',
      },
      locations: snap.locations,
      suppliers: snap.suppliers,
      unitsById: new Map(snap.units.map((u) => [u.id, u])),
      fieldCtx: {
        connectorLabels: new Map(snap.connectorTypes.map((c) => [c.id, c.label])),
        signalLabels: new Map(snap.signalTypes.map((s) => [s.id, s.label])),
        unitLabels: buildEnrichmentUnitLabels(snap.units, snap.allModels),
        unitSystem: snap.unitSystem,
        currency: snap.instanceCurrency,
      },
      busy: disabled,
      onDraftChange: (patch) => {
        const cur = this.unitDrafts[row.proposal.id]!;
        this.unitDrafts = { ...this.unitDrafts, [row.proposal.id]: { ...cur, ...patch } };
      },
      onApprove: () => void this.approveUnit(row),
      onReject: () => (this.confirmReject = { kind: 'unit', row }),
    });
  }

  private renderBulk(row: BulkCreationRow, nested: boolean): TemplateResult {
    const snap = this.store.getSnapshot();
    const disabled = this.busy || snap.offlineMode;
    return renderBulkCreationCard({
      row,
      nested,
      draft: this.bulkDrafts[row.proposal.id] ?? {
        mode: row.proposal.mode,
        quantity: row.proposal.quantity,
        locationId: row.proposal.locationId ?? '',
      },
      locations: snap.locations,
      busy: disabled,
      onDraftChange: (patch) => {
        const cur = this.bulkDrafts[row.proposal.id]!;
        this.bulkDrafts = { ...this.bulkDrafts, [row.proposal.id]: { ...cur, ...patch } };
      },
      onApprove: () => void this.approveBulk(row),
      onReject: () => (this.confirmReject = { kind: 'bulk', row }),
    });
  }

  protected override render() {
    if (!this.visible) return '';
    const total =
      this.modelRows.length + this.unitRows.length + this.bulkRows.length + this.kitRows.length;
    if (total === 0) return '';
    const snap = this.store.getSnapshot();
    const disabled = this.busy || snap.offlineMode;
    const standaloneUnits = this.unitRows.filter((u) => !u.proposal.modelCreationProposalId);
    const standaloneBulks = this.bulkRows.filter((b) => !b.proposal.modelCreationProposalId);

    const confirmMsg = this.confirmReject
      ? this.confirmReject.kind === 'model'
        ? this.confirmReject.cascade
          ? `Reject "${this.confirmReject.row.proposal.name}" and discard ${this.confirmReject.row.linkedUnitCount + this.confirmReject.row.linkedBulkCount} linked unit/bulk proposal(s) and staged files?`
          : `Reject proposed new model "${this.confirmReject.row.proposal.name}" and discard any staged files?`
        : this.confirmReject.kind === 'unit'
          ? 'Reject this proposed new unit and discard any staged receipts/photos?'
          : this.confirmReject.kind === 'kit'
            ? `Reject kit proposal "${this.confirmReject.row.proposal.name}"?`
            : 'Reject this proposed bulk stock update?'
      : '';

    return html`
      <div style="display:flex;flex-direction:column;gap:0.85rem;margin-bottom:0.85rem">
        ${this.modelRows.map((row) => {
          const childUnits = this.unitRows.filter(
            (u) => u.proposal.modelCreationProposalId === row.proposal.id,
          );
          const childBulks = this.bulkRows.filter(
            (b) => b.proposal.modelCreationProposalId === row.proposal.id,
          );
          const linkedUnitQty = childUnits.reduce((acc, u) => acc + u.proposal.quantity, 0);
          return html`
            ${renderModelCreationCard({
              row,
              linkedUnitQty,
              draft: this.modelDrafts[row.proposal.id] ?? {
                name: row.proposal.name,
                categoryId: row.proposal.categoryId,
                manufacturerId: row.proposal.manufacturerId ?? '',
                trackingMode: row.proposal.trackingMode,
              },
              categories: snap.categories,
              manufacturers: snap.manufacturers,
              fieldCtx: {
                connectorLabels: new Map(snap.connectorTypes.map((c) => [c.id, c.label])),
                signalLabels: new Map(snap.signalTypes.map((s) => [s.id, s.label])),
                unitSystem: snap.unitSystem,
                currency: snap.instanceCurrency,
              },
              busy: disabled,
              onDraftChange: (patch) => {
                const cur = this.modelDrafts[row.proposal.id]!;
                this.modelDrafts = { ...this.modelDrafts, [row.proposal.id]: { ...cur, ...patch } };
              },
              onApprove: (linked) => void this.approveModel(row, linked),
              onRetarget: (targetId) => void this.retargetModel(row, targetId),
              onReject: (cascade) => (this.confirmReject = { kind: 'model', row, cascade }),
            })}
            ${childUnits.map((u) => this.renderUnit(u, true))}
            ${childBulks.map((b) => this.renderBulk(b, true))}
          `;
        })}
        ${standaloneUnits.map((u) => this.renderUnit(u, false))}
        ${standaloneBulks.map((b) => this.renderBulk(b, false))}
        ${this.kitRows.map((row) =>
          renderKitProposalCard({
            row,
            busy: disabled,
            onApprove: () => void this.approveKit(row),
            onReject: () => (this.confirmReject = { kind: 'kit', row }),
          }),
        )}
      </div>
      <sm-confirm-dialog
        heading="Reject Creation Proposal?"
        message=${confirmMsg}
        confirm-label="Reject"
        danger
        ?open=${this.confirmReject !== null}
        @sm-cancel=${() => (this.confirmReject = null)}
        @sm-confirm=${() => {
          const target = this.confirmReject;
          this.confirmReject = null;
          if (target) void this.executeReject(target);
        }}
      ></sm-confirm-dialog>
    `;
  }
}

if (!customElements.get('sm-enrichment-creations')) {
  customElements.define('sm-enrichment-creations', SmEnrichmentCreations);
}

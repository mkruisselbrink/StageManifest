// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Self-contained Creation Proposals section (`<sm-enrichment-creations>`) embedded inside
 * `<sm-enrichment-view>`, grouping linked unit/bulk cards directly underneath their parent
 * `New Model` card with `<sm-confirm-dialog>` reject safeguards and offline mode guards.
 */

import type { BulkStockProposalMode, Location } from '@stagemanifest/core';
import type { AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement, type TemplateResult } from 'lit';
import { buildEnrichmentUnitLabels } from './enrichment-formatters.js';
import {
  renderModelCreationCard,
  renderUnitCreationCard,
  type BulkCreationDraft,
  type BulkCreationRow,
  type ModelCreationDraft,
  type ModelCreationRow,
  type UnitCreationDraft,
  type UnitCreationRow,
} from './sm-enrichment-creation-cards.js';
import { creationsCss } from './sm-enrichment-creation-details.js';

function renderBulkCreationCard(p: {
  readonly row: BulkCreationRow;
  readonly draft: BulkCreationDraft;
  readonly locations: readonly Location[];
  readonly busy: boolean;
  readonly nested?: boolean;
  readonly onDraftChange: (patch: Partial<BulkCreationDraft>) => void;
  readonly onApprove: () => void;
  readonly onReject: () => void;
}): TemplateResult {
  const { proposal, model, linkedModelProposal } = p.row;
  const waitingForParent = !proposal.modelId && Boolean(linkedModelProposal);
  return html`
    <section class="card ${p.nested ? 'linked-child-card' : ''}" data-testid="creation-bulk-card">
      <div
        style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.75rem;flex-wrap:wrap;margin-bottom:0.65rem"
      >
        <div style="flex:1 1 300px;min-width:0">
          <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap">
            <span class="badge badge-ok">
              Bulk Stock
              (${p.draft.mode === 'add' ? `+${p.draft.quantity}` : `=${p.draft.quantity}`})
            </span>
            <strong>${model?.name ?? linkedModelProposal?.name ?? 'Unknown Model'}</strong>
            ${
              waitingForParent
                ? html`<span class="badge badge-warn">
                    Linked to New Model above (approve parent first to customize)
                  </span>`
                : ''
            }
          </div>
          ${
            proposal.sourceSummary
              ? html`<div style="font-size:0.82rem;color:var(--sm-text-muted);margin-top:0.2rem">
                  Source: ${proposal.sourceSummary}
                </div>`
              : ''
          }
        </div>
        <div style="display:flex;gap:0.4rem;flex-shrink:0;margin-left:auto">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            ?disabled=${p.busy || waitingForParent}
            @click=${p.onApprove}
          >
            Approve Bulk Stock
          </button>
          <button
            type="button"
            class="btn btn-danger btn-sm"
            ?disabled=${p.busy}
            @click=${p.onReject}
          >
            Reject
          </button>
        </div>
      </div>
      <div class="creation-bulk-grid">
        <div class="field">
          <label for="cb-mode-${proposal.id}">Mode</label>
          <select
            id="cb-mode-${proposal.id}"
            class="select"
            ?disabled=${waitingForParent}
            .value=${p.draft.mode}
            @change=${(e: Event) =>
              p.onDraftChange({
                mode: (e.target as HTMLSelectElement).value as BulkStockProposalMode,
              })}
          >
            <option value="add" ?selected=${p.draft.mode === 'add'}>Add (+)</option>
            <option value="set" ?selected=${p.draft.mode === 'set'}>Set Exact (=)</option>
          </select>
        </div>
        <div class="field">
          <label for="cb-qty-${proposal.id}">Quantity</label>
          <input
            id="cb-qty-${proposal.id}"
            class="input tabular"
            type="number"
            min="0"
            ?disabled=${waitingForParent}
            .value=${String(p.draft.quantity)}
            @input=${(e: Event) =>
              p.onDraftChange({
                quantity: Math.max(0, Number((e.target as HTMLInputElement).value) || 0),
              })}
          />
        </div>
        <div class="field">
          <label for="cb-loc-${proposal.id}">Storage Location</label>
          <select
            id="cb-loc-${proposal.id}"
            class="select"
            ?disabled=${waitingForParent}
            .value=${p.draft.locationId}
            @change=${(e: Event) =>
              p.onDraftChange({ locationId: (e.target as HTMLSelectElement).value })}
          >
            <option value="">— Unassigned —</option>
            ${p.locations.map(
              (l) =>
                html`<option value=${l.id} ?selected=${l.id === p.draft.locationId}>
                  ${l.name}
                </option>`,
            )}
          </select>
        </div>
      </div>
      ${
        proposal.notes.trim()
          ? html`<div style="margin-top:0.55rem;font-size:0.82rem;color:var(--sm-text-muted)">
              Notes: ${proposal.notes.trim()}
            </div>`
          : ''
      }
    </section>
  `;
}

type ConfirmRejectTarget =
  | { readonly kind: 'model'; readonly row: ModelCreationRow; readonly cascade: boolean }
  | { readonly kind: 'unit'; readonly row: UnitCreationRow }
  | { readonly kind: 'bulk'; readonly row: BulkCreationRow };

/** Pending New Model / New Unit / Bulk Stock proposals queue (`<sm-enrichment-creations>`). */
export class SmEnrichmentCreations extends LitElement {
  public static override styles = [baseControlStyles, creationsCss];

  public static override properties = {
    store: { attribute: false },
    visible: { type: Boolean },
    modelRows: { state: true },
    unitRows: { state: true },
    bulkRows: { state: true },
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
  private modelDrafts: Record<string, ModelCreationDraft> = {};
  private unitDrafts: Record<string, UnitCreationDraft> = {};
  private bulkDrafts: Record<string, BulkCreationDraft> = {};
  private confirmReject: ConfirmRejectTarget | null = null;
  private busy = false;

  private unsubStore: (() => void) | null = null;

  public override connectedCallback(): void {
    super.connectedCallback();
    this.unsubStore = this.store?.subscribe(() => this.requestUpdate()) ?? null;
    void this.reload();
  }

  public override disconnectedCallback(): void {
    this.unsubStore?.();
    this.unsubStore = null;
    super.disconnectedCallback();
  }

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  /** Reloads pending creation proposals from `/api/creation-proposals` and notifies parent of total count. */
  public async reload(): Promise<void> {
    try {
      const res = await this.store.client.listCreationProposals('pending');
      this.modelRows = res.modelProposals;
      this.unitRows = res.unitProposals;
      this.bulkRows = res.bulkProposals;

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
      const total = res.modelProposals.length + res.unitProposals.length + res.bulkProposals.length;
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
      const res = await this.store.client.approveModelCreationProposal(row.proposal.id, {
        name: d?.name.trim() || row.proposal.name,
        categoryId: d?.categoryId || row.proposal.categoryId,
        ...(d?.manufacturerId ? { manufacturerId: d.manufacturerId } : {}),
        trackingMode: d?.trackingMode ?? row.proposal.trackingMode,
        approveLinked,
      });
      await this.store.refreshAll();
      await this.reload();
      const extra =
        res.createdUnits.length > 0 || res.updatedBulkStock.length > 0
          ? ` (+ ${res.createdUnits.length} unit(s), ${res.updatedBulkStock.length} bulk pool(s))`
          : '';
      this.emitToast(`Created model "${res.model.name}"${extra}`, 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Approval failed', 'error');
    } finally {
      this.busy = false;
    }
  }

  private async retargetModel(row: ModelCreationRow, targetModelId: string): Promise<void> {
    this.busy = true;
    try {
      const res = await this.store.client.retargetModelCreationProposal(
        row.proposal.id,
        targetModelId,
      );
      await this.store.refreshAll();
      await this.reload();
      this.emitToast(
        `Linked to existing model (re-pointed ${res.retargetedUnits} unit & ${res.retargetedBulks} bulk proposals)`,
        'success',
      );
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Retarget failed', 'error');
    } finally {
      this.busy = false;
    }
  }

  private async executeReject(target: ConfirmRejectTarget): Promise<void> {
    this.busy = true;
    try {
      if (target.kind === 'model') {
        await this.store.client.rejectModelCreationProposal(target.row.proposal.id, target.cascade);
        this.emitToast(`Rejected model proposal "${target.row.proposal.name}"`, 'info');
      } else if (target.kind === 'unit') {
        await this.store.client.rejectUnitCreationProposal(target.row.proposal.id);
        this.emitToast('Rejected unit creation proposal', 'info');
      } else {
        await this.store.client.rejectBulkStockProposal(target.row.proposal.id);
        this.emitToast('Rejected bulk stock proposal', 'info');
      }
      await this.store.refreshAll();
      await this.reload();
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Reject failed', 'error');
    } finally {
      this.busy = false;
    }
  }

  private async approveUnit(row: UnitCreationRow): Promise<void> {
    const d = this.unitDrafts[row.proposal.id];
    this.busy = true;
    try {
      const res = await this.store.client.approveUnitCreationProposal(row.proposal.id, {
        quantity: d?.quantity ?? row.proposal.quantity,
        assetTag: d?.assetTag.trim() || null,
        homeLocationId: d?.homeLocationId || null,
      });
      await this.store.refreshAll();
      await this.reload();
      const tags = res.units.map((u) => u.assetTag).join(', ');
      this.emitToast(`Created ${res.units.length} unit(s): ${tags}`, 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Unit approval failed', 'error');
    } finally {
      this.busy = false;
    }
  }

  private async approveBulk(row: BulkCreationRow): Promise<void> {
    const d = this.bulkDrafts[row.proposal.id];
    this.busy = true;
    try {
      const res = await this.store.client.approveBulkStockProposal(row.proposal.id, {
        mode: d?.mode ?? row.proposal.mode,
        quantity: d?.quantity ?? row.proposal.quantity,
        locationId: d?.locationId || null,
      });
      await this.store.refreshAll();
      await this.reload();
      this.emitToast(`Updated bulk stock pool (qty ${res.bulkStock.quantity})`, 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Bulk approval failed', 'error');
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
    const total = this.modelRows.length + this.unitRows.length + this.bulkRows.length;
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

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Self-contained Creation Proposals section (`<sm-enrichment-creations>`) embedded inside
 * `<sm-enrichment-view>`, managing pending New Model, New Unit, and Bulk Stock proposals,
 * inline pre-approval overrides, duplicate retargeting, and approval/rejection.
 */

import type { BulkStockProposalMode, Location } from '@stagemanifest/core';
import type { AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement, type TemplateResult } from 'lit';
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

function renderBulkCreationCard(p: {
  readonly row: BulkCreationRow;
  readonly draft: BulkCreationDraft;
  readonly locations: readonly Location[];
  readonly busy: boolean;
  readonly onDraftChange: (patch: Partial<BulkCreationDraft>) => void;
  readonly onApprove: () => void;
  readonly onReject: () => void;
}): TemplateResult {
  const { proposal, model, linkedModelProposal } = p.row;
  const waitingForParent = !proposal.modelId && Boolean(linkedModelProposal);
  return html`
    <section class="card" data-testid="creation-bulk-card">
      <div
        style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.75rem;flex-wrap:wrap;margin-bottom:0.65rem"
      >
        <div>
          <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap">
            <span class="badge badge-ok">
              Bulk Stock
              (${p.draft.mode === 'add' ? `+${p.draft.quantity}` : `=${p.draft.quantity}`})
            </span>
            <strong>${model?.name ?? linkedModelProposal?.name ?? 'Unknown Model'}</strong>
            ${
              waitingForParent
                ? html`<span class="badge badge-warn">Waiting on New Model approval</span>`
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
        <div style="display:flex;gap:0.4rem">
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
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:0.6rem">
        <div class="field">
          <label for="cb-mode-${proposal.id}">Mode</label>
          <select
            id="cb-mode-${proposal.id}"
            class="select"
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
    </section>
  `;
}

/** Pending New Model / New Unit / Bulk Stock proposals queue (`<sm-enrichment-creations>`). */
export class SmEnrichmentCreations extends LitElement {
  public static override styles = [baseControlStyles];

  public static override properties = {
    store: { attribute: false },
    visible: { type: Boolean },
    modelRows: { state: true },
    unitRows: { state: true },
    bulkRows: { state: true },
    modelDrafts: { state: true },
    unitDrafts: { state: true },
    bulkDrafts: { state: true },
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
  private busy = false;

  public override connectedCallback(): void {
    super.connectedCallback();
    void this.reload();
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

  private async rejectModel(row: ModelCreationRow, cascadeReject: boolean): Promise<void> {
    this.busy = true;
    try {
      await this.store.client.rejectModelCreationProposal(row.proposal.id, cascadeReject);
      await this.store.refreshAll();
      await this.reload();
      this.emitToast(`Rejected model proposal "${row.proposal.name}"`, 'info');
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

  private async rejectUnit(row: UnitCreationRow): Promise<void> {
    this.busy = true;
    try {
      await this.store.client.rejectUnitCreationProposal(row.proposal.id);
      await this.store.refreshAll();
      await this.reload();
      this.emitToast('Rejected unit creation proposal', 'info');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Reject failed', 'error');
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

  private async rejectBulk(row: BulkCreationRow): Promise<void> {
    this.busy = true;
    try {
      await this.store.client.rejectBulkStockProposal(row.proposal.id);
      await this.store.refreshAll();
      await this.reload();
      this.emitToast('Rejected bulk stock proposal', 'info');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Reject failed', 'error');
    } finally {
      this.busy = false;
    }
  }

  protected override render() {
    if (!this.visible) return '';
    const total = this.modelRows.length + this.unitRows.length + this.bulkRows.length;
    if (total === 0) return '';
    const snap = this.store.getSnapshot();

    return html`
      <div style="display:flex;flex-direction:column;gap:0.85rem;margin-bottom:0.85rem">
        ${this.modelRows.map((row) =>
          renderModelCreationCard({
            row,
            draft: this.modelDrafts[row.proposal.id] ?? {
              name: row.proposal.name,
              categoryId: row.proposal.categoryId,
              manufacturerId: row.proposal.manufacturerId ?? '',
              trackingMode: row.proposal.trackingMode,
            },
            categories: snap.categories,
            manufacturers: snap.manufacturers,
            unitSystem: snap.unitSystem,
            currency: snap.instanceCurrency,
            busy: this.busy,
            onDraftChange: (patch) => {
              const cur = this.modelDrafts[row.proposal.id]!;
              this.modelDrafts = { ...this.modelDrafts, [row.proposal.id]: { ...cur, ...patch } };
            },
            onApprove: (linked) => void this.approveModel(row, linked),
            onRetarget: (targetId) => void this.retargetModel(row, targetId),
            onReject: (cascade) => void this.rejectModel(row, cascade),
          }),
        )}
        ${this.unitRows.map((row) =>
          renderUnitCreationCard({
            row,
            draft: this.unitDrafts[row.proposal.id] ?? {
              assetTag: row.proposal.assetTag ?? '',
              quantity: row.proposal.quantity,
              homeLocationId: row.proposal.homeLocationId ?? '',
            },
            locations: snap.locations,
            suppliers: snap.suppliers,
            currency: snap.instanceCurrency,
            busy: this.busy,
            onDraftChange: (patch) => {
              const cur = this.unitDrafts[row.proposal.id]!;
              this.unitDrafts = { ...this.unitDrafts, [row.proposal.id]: { ...cur, ...patch } };
            },
            onApprove: () => void this.approveUnit(row),
            onReject: () => void this.rejectUnit(row),
          }),
        )}
        ${this.bulkRows.map((row) =>
          renderBulkCreationCard({
            row,
            draft: this.bulkDrafts[row.proposal.id] ?? {
              mode: row.proposal.mode,
              quantity: row.proposal.quantity,
              locationId: row.proposal.locationId ?? '',
            },
            locations: snap.locations,
            busy: this.busy,
            onDraftChange: (patch) => {
              const cur = this.bulkDrafts[row.proposal.id]!;
              this.bulkDrafts = { ...this.bulkDrafts, [row.proposal.id]: { ...cur, ...patch } };
            },
            onApprove: () => void this.approveBulk(row),
            onReject: () => void this.rejectBulk(row),
          }),
        )}
      </div>
    `;
  }
}

if (!customElements.get('sm-enrichment-creations')) {
  customElements.define('sm-enrichment-creations', SmEnrichmentCreations);
}

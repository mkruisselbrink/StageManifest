// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Confirmation and override dialogs (`<sm-event-pack-modals>`) used by Event
 * Pack & Return: `409` incomplete/unreturned transition gates (with serialized
 * Missing + reusable bulk write-off checkboxes), `409` assignment override /
 * stray-scan prompts, and admin `Back to Planned` snapshot-discard confirmation.
 */

import type { EventStatus, IncompleteCheckoffItem } from '@stagemanifest/core';
import type { AppStateSnapshot, EventDetailResponse } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { css, html, LitElement } from 'lit';
import '@stagemanifest/ui/define/sm-confirm-dialog';
import '@stagemanifest/ui/define/sm-modal';

/** Pending `409` assignment guard override awaiting explicit operator confirmation. */
export interface PendingPackOverride {
  readonly code:
    'blocking_issue_override_required' | 'conflict_override_required' | 'unplanned_unit_scan';
  readonly message: string;
  readonly unitId: string;
  readonly assignmentId?: string;
  readonly eventItemId?: string;
  readonly overrideBlockingIssue?: boolean;
  readonly overrideConflict?: boolean;
  readonly allowAutoGrow?: boolean;
}

const modalsCss = css`
  .inc-list {
    margin: 0.6rem 0;
    padding-left: 1.2rem;
    font-size: 0.88rem;
  }
  .inc-list li {
    margin-bottom: 0.25rem;
  }
  .chk-row {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    margin-top: 0.65rem;
    font-size: 0.88rem;
  }
  .chk-help {
    display: block;
    font-size: 0.78rem;
    color: var(--sm-text-muted);
    margin-top: 0.15rem;
  }
`;

/** Pack & Return confirmation and override dialogs (`<sm-event-pack-modals>`). */
export class SmEventPackModals extends LitElement {
  public static override styles = [baseControlStyles, modalsCss];

  public static override properties = {
    state: { attribute: false },
    detail: { attribute: false },
    pendingTransition: { attribute: false },
    incompleteItems: { attribute: false },
    confirmReason: { type: String },
    pendingOverride: { attribute: false },
    confirmRevertPlanned: { type: Boolean },
    confirmCancelEvent: { type: Boolean },
    busy: { type: Boolean },
    markMissing: { state: true },
    deductBulk: { state: true },
  };

  public state!: AppStateSnapshot;
  public detail!: EventDetailResponse;
  public pendingTransition: EventStatus | null = null;
  public incompleteItems: readonly IncompleteCheckoffItem[] = [];
  public confirmReason = '';
  public pendingOverride: PendingPackOverride | null = null;
  public confirmRevertPlanned = false;
  public confirmCancelEvent = false;
  public busy = false;

  private markMissing = false;
  private deductBulk = false;

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('pendingTransition') && this.pendingTransition) {
      this.markMissing = false;
      this.deductBulk = false;
    }
  }

  private emit(name: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  private describeBulkProvenance(eventItemId: string): string {
    const it = this.detail.items.find((i) => i.id === eventItemId);
    if (!it) return '';
    const unitById = new Map(this.state.units.map((u) => [u.id, u]));
    const stockById = new Map(this.state.bulkStock.map((b) => [b.id, b]));
    const containerId =
      it.packContainerUnitId ??
      (it.sourceBulkStockId ? stockById.get(it.sourceBulkStockId)?.containerUnitId : null);
    if (containerId) {
      const c = unitById.get(containerId);
      return c ? ` (in ${c.assetTag} · ${c.name ?? 'Container'})` : ' (in container)';
    }
    return it.source === 'container_child' ? ' (in container)' : ' (loose)';
  }

  protected override render() {
    const s = this.state;
    const modelById = new Map(s.allModels.map((m) => [m.id, m]));
    const unitById = new Map(s.units.map((u) => [u.id, u]));
    const isAdmin = s.user?.role === 'admin' && !s.offlineMode;
    const isReturnGate = this.pendingTransition === 'returned';
    const hasUnreturnedUnits = this.incompleteItems.some((i) => i.kind === 'unit' && i.unitId);
    const hasUnreturnedBulk = this.incompleteItems.some((i) => i.kind === 'bulk');

    const overrideHeading =
      this.pendingOverride?.code === 'unplanned_unit_scan'
        ? 'Unplanned Gear — Add to Event?'
        : this.pendingOverride?.code === 'conflict_override_required'
          ? 'Scheduling Conflict — Override & Pack?'
          : 'Unit Has Blocking Issue / Needs Repair';
    const overrideAction =
      this.pendingOverride?.code === 'unplanned_unit_scan'
        ? 'Add to Event & Pack'
        : 'Override & Pack';

    return html`
      <sm-modal
        heading=${
          isReturnGate
            ? 'Unreturned Items — Confirm Return'
            : 'Incomplete Pack — Confirm Transition'
        }
        ?open=${this.pendingTransition !== null}
        @sm-close=${() => this.emit('sm-close-transition')}
      >
        <p style="margin:0 0 0.5rem;font-size:0.9rem">${this.confirmReason}</p>
        ${
          this.incompleteItems.length > 0
            ? html`
                <ul class="inc-list">
                  ${this.incompleteItems.map((inc) => {
                    const m = modelById.get(inc.modelId);
                    const u = inc.unitId ? unitById.get(inc.unitId) : null;
                    if (inc.kind === 'unit') {
                      if (u) {
                        const stateText = isReturnGate ? 'Not returned' : 'Not packed';
                        const nick = u.name ? ` · ${u.name}` : '';
                        return html`<li>
                          <strong>${u.assetTag}${nick}</strong> (${m?.name ?? ''}): ${stateText}
                        </li>`;
                      }
                      return html`<li>
                        <strong>${m?.name ?? inc.modelId}</strong>: ${inc.actualQuantity} of
                        ${inc.expectedQuantity} assigned
                      </li>`;
                    }
                    const prov = this.describeBulkProvenance(inc.eventItemId);
                    const label = isReturnGate ? 'returned' : 'packed';
                    return html`<li>
                      <strong>${m?.name ?? inc.modelId}${prov}</strong>:
                      ${inc.actualQuantity}/${inc.expectedQuantity} ${label}
                    </li>`;
                  })}
                </ul>
              `
            : ''
        }
        ${
          isReturnGate && hasUnreturnedUnits && isAdmin
            ? html`
                <label class="chk-row">
                  <input
                    type="checkbox"
                    style="margin-top:0.2rem"
                    .checked=${this.markMissing}
                    @change=${(e: Event) =>
                      (this.markMissing = (e.target as HTMLInputElement).checked)}
                  />
                  <span>
                    Mark unreturned serialized units as Missing
                    <span class="chk-help">
                      Sets each unreturned unit's status to Missing across inventory until
                      recovered.
                    </span>
                  </span>
                </label>
              `
            : ''
        }
        ${
          isReturnGate && hasUnreturnedBulk && isAdmin
            ? html`
                <label class="chk-row">
                  <input
                    type="checkbox"
                    style="margin-top:0.2rem"
                    .checked=${this.deductBulk}
                    @change=${(e: Event) =>
                      (this.deductBulk = (e.target as HTMLInputElement).checked)}
                  />
                  <span>
                    Deduct unreturned bulk items from stock (write off loss)
                    <span class="chk-help">
                      Permanently subtracts unreturned reusable bulk quantities from their warehouse
                      or container stock pools.
                    </span>
                  </span>
                </label>
              `
            : ''
        }
        ${
          isReturnGate && !isAdmin && (hasUnreturnedUnits || hasUnreturnedBulk)
            ? html`<p style="margin:0.65rem 0 0;font-size:0.82rem;color:var(--sm-text-muted)">
                Only admins can mark units Missing or write off bulk stock. Notify an admin if any
                unreturned items are permanently lost.
              </p>`
            : ''
        }
        <div slot="footer">
          <button
            type="button"
            class="btn"
            autofocus
            @click=${() => this.emit('sm-close-transition')}
          >
            Cancel
          </button>
          <button
            type="button"
            class="btn btn-danger"
            ?disabled=${this.busy}
            @click=${() =>
              this.emit('sm-confirm-transition', {
                targetStatus: this.pendingTransition,
                markUnreturnedMissing: this.markMissing,
                deductUnreturnedBulk: this.deductBulk,
              })}
          >
            ${
              this.busy
                ? 'Working…'
                : isReturnGate
                  ? 'Confirm & Close Event'
                  : 'Confirm & Mark Packed'
            }
          </button>
        </div>
      </sm-modal>

      <sm-modal
        heading=${overrideHeading}
        ?open=${this.pendingOverride !== null}
        @sm-close=${() => this.emit('sm-close-override')}
      >
        <p style="margin:0;font-size:0.9rem">${this.pendingOverride?.message ?? ''}</p>
        <div slot="footer">
          <button
            type="button"
            class="btn"
            autofocus
            @click=${() => this.emit('sm-close-override')}
          >
            Cancel
          </button>
          <button
            type="button"
            class="btn ${this.pendingOverride?.code === 'unplanned_unit_scan' ? 'btn-primary' : 'btn-danger'}"
            ?disabled=${this.busy}
            @click=${() => this.emit('sm-confirm-override', this.pendingOverride)}
          >
            ${overrideAction}
          </button>
        </div>
      </sm-modal>

      <sm-confirm-dialog
        heading="Revert Event to Planned?"
        message="Reverting to Planned discards the materialized pack snapshot, removes auto-expanded container children, and resets packed check-offs."
        confirm-label="Revert to Planned"
        danger
        ?open=${this.confirmRevertPlanned}
        @sm-cancel=${() => this.emit('sm-close-revert')}
        @sm-confirm=${() => this.emit('sm-confirm-revert')}
      ></sm-confirm-dialog>

      <sm-confirm-dialog
        heading="Cancel Event?"
        message="Cancelling locks this event's gear list, releases its scheduled gear holds, and moves the event to Cancelled. You can still edit post-show notes afterward."
        confirm-label="Cancel Event"
        danger
        ?open=${this.confirmCancelEvent}
        @sm-cancel=${() => this.emit('sm-close-cancel-event')}
        @sm-confirm=${() => this.emit('sm-confirm-cancel-event')}
      ></sm-confirm-dialog>
    `;
  }
}

if (!customElements.get('sm-event-pack-modals')) {
  customElements.define('sm-event-pack-modals', SmEventPackModals);
}

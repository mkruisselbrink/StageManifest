// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event Pack & Return tab (`<sm-event-pack-tab>`) providing lifecycle transition
 * actions, HID barcode check-offs, and per-unit packed/returned toggles.
 */

import {
  ALLOWED_EVENT_TRANSITIONS,
  canWritePackedCheckoffs,
  canWriteReturnCheckoffs,
  type EventStatus,
  type ParsedScannedCode,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore, EventDetailResponse } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';

const packCss = css`
  .item-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.6rem;
    padding: 0.5rem 0.7rem;
    border-bottom: 1px solid var(--sm-border);
  }
  .item-row:last-child {
    border-bottom: none;
  }
  @media print {
    .no-print {
      display: none !important;
    }
  }
`;

/** Pack & Return checklist tab for an active event (`<sm-event-pack-tab>`). */
export class SmEventPackTab extends LitElement {
  public static override styles = [baseControlStyles, packCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    detail: { attribute: false },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public detail!: EventDetailResponse;

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private emitRefresh(): void {
    this.dispatchEvent(new CustomEvent('sm-event-refresh', { bubbles: true, composed: true }));
  }

  private async handleTransition(targetStatus: EventStatus): Promise<void> {
    try {
      await this.store.client.transitionEvent(this.detail.event.id, {
        targetStatus,
        confirmIncomplete: true,
      });
      await this.store.refreshAll();
      this.emitRefresh();
      this.emitToast(`Event status updated to ${targetStatus}`, 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Transition failed', 'error');
    }
  }

  private async handleScan(e: CustomEvent<ParsedScannedCode>): Promise<void> {
    if (e.detail.kind !== 'asset_tag') return;
    const tag = e.detail.assetTag;
    const unit = this.state.units.find((u) => u.assetTag.toLowerCase() === tag.toLowerCase());
    if (!unit) {
      this.emitToast(`Unknown asset tag "${tag}"`, 'error');
      return;
    }
    const eventId = this.detail.event.id;
    const existing = this.detail.assignments.find((a) => a.unitId === unit.id);
    const status = this.detail.event.status;
    try {
      if (canWritePackedCheckoffs(status)) {
        if (existing) {
          await this.store.client.updateEventAssignment(eventId, existing.id, { packed: true });
        } else {
          await this.store.client.addEventAssignment(eventId, { unitId: unit.id, packed: true });
        }
        this.emitToast(`Packed ${unit.assetTag}`, 'success');
      } else if (canWriteReturnCheckoffs(status) && existing) {
        await this.store.client.updateEventAssignment(eventId, existing.id, { returned: true });
        this.emitToast(`Returned ${unit.assetTag}`, 'success');
      } else {
        this.emitToast(`Cannot check off in "${status}" status`, 'error');
        return;
      }
      this.emitRefresh();
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Scan check-off failed', 'error');
    }
  }

  protected override render() {
    const { event, assignments } = this.detail;
    const s = this.state;
    const modelById = new Map(s.models.map((m) => [m.id, m]));
    const unitById = new Map(s.units.map((u) => [u.id, u]));
    const nextTransitions = ALLOWED_EVENT_TRANSITIONS[event.status];

    return html`
      <div class="card">
        <div class="no-print" style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.85rem">
          ${
            !s.offlineMode
              ? nextTransitions.map(
                  (next) => html`
                    <button
                      type="button"
                      class="btn ${next === 'cancelled' ? 'btn-danger' : 'btn-primary'} btn-sm"
                      @click=${() => void this.handleTransition(next)}
                    >
                      → ${next}
                    </button>
                  `,
                )
              : ''
          }
        </div>

        ${
          !s.offlineMode &&
          (canWritePackedCheckoffs(event.status) || canWriteReturnCheckoffs(event.status))
            ? html`
                <div class="no-print" style="margin-bottom:0.85rem">
                  <sm-tag-scanner-input
                    placeholder="Scan barcode to check off packed/returned…"
                    @sm-scan=${this.handleScan}
                  ></sm-tag-scanner-input>
                </div>
              `
            : ''
        }

        <h2 style="margin:0 0 0.6rem;font-size:1.05rem">Assigned Units (${assignments.length})</h2>
        ${assignments.map((a) => {
          const u = unitById.get(a.unitId);
          const m = u ? modelById.get(u.modelId) : null;
          return html`
            <div class="item-row">
              <div>
                <strong class="mono">${u?.assetTag ?? a.unitId}</strong>
                <span>${m?.name ?? ''}</span>
                <span class="badge">${a.bindingMode}</span>
              </div>
              <div style="display:flex;gap:0.4rem">
                <button
                  type="button"
                  class="btn btn-sm ${a.packedAt ? 'btn-primary' : ''}"
                  ?disabled=${s.offlineMode || !canWritePackedCheckoffs(event.status)}
                  @click=${async () => {
                    await this.store.client.updateEventAssignment(event.id, a.id, {
                      packed: !a.packedAt,
                    });
                    this.emitRefresh();
                  }}
                >
                  ${a.packedAt ? '✓ Packed' : 'Pack'}
                </button>
                <button
                  type="button"
                  class="btn btn-sm ${a.returnedAt ? 'btn-primary' : ''}"
                  ?disabled=${s.offlineMode || !canWriteReturnCheckoffs(event.status)}
                  @click=${async () => {
                    await this.store.client.updateEventAssignment(event.id, a.id, {
                      returned: !a.returnedAt,
                    });
                    this.emitRefresh();
                  }}
                >
                  ${a.returnedAt ? '✓ Returned' : 'Return'}
                </button>
              </div>
            </div>
          `;
        })}
      </div>
    `;
  }
}

if (!customElements.get('sm-event-pack-tab')) {
  customElements.define('sm-event-pack-tab', SmEventPackTab);
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Serialized units checklist panel (`<sm-event-pack-units>`) inside Event Pack &
 * Return: renders unassigned serialized demand pickers (sorted cleanly with status
 * annotations), visually nests container children beneath their parent rack/case,
 * surfaces inline `Needs Repair` / `Missing` / `Blocking Issue` warnings, and
 * disables Return on unpacked units.
 */

import type { EventItem, EventUnitAssignment } from '@stagemanifest/core';
import type { AppStateSnapshot } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import { formatBindingMode, formatUnitStatus, unitStatusBadgeClass } from '../formatters.js';
import { navigateTo } from '../router.js';

const unitsPackCss = css`
  .item-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
    padding: 0.55rem 0.7rem;
    border-bottom: 1px solid var(--sm-border);
  }
  .item-row:last-child {
    border-bottom: none;
  }
  .item-row.nested {
    padding-left: 1.85rem;
    background: color-mix(in srgb, var(--sm-surface-raised) 50%, transparent);
  }
  .issue-note {
    font-size: 0.78rem;
    color: var(--sm-danger);
    margin-top: 0.15rem;
  }
  @media print {
    .no-print {
      display: none !important;
    }
  }
`;

/** Serialized units checklist with inline warnings and container nesting (`<sm-event-pack-units>`). */
export class SmEventPackUnits extends LitElement {
  public static override styles = [baseControlStyles, unitsPackCss];

  public static override properties = {
    state: { attribute: false },
    serializedItems: { attribute: false },
    assignments: { attribute: false },
    canPack: { type: Boolean },
    canReturn: { type: Boolean },
    isPackingPhase: { type: Boolean },
    isReturnPhase: { type: Boolean },
  };

  public state!: AppStateSnapshot;
  public serializedItems: readonly EventItem[] = [];
  public assignments: readonly EventUnitAssignment[] = [];
  public canPack = false;
  public canReturn = false;
  public isPackingPhase = false;
  public isReturnPhase = false;

  private emit(name: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  protected override render() {
    const s = this.state;
    const modelById = new Map(s.models.map((m) => [m.id, m]));
    const unitById = new Map(s.units.map((u) => [u.id, u]));
    const assignedUnitIds = new Set(this.assignments.map((a) => a.unitId));

    const openBlockingByUnit = new Map<string, string[]>();
    for (const iss of s.issues) {
      if (iss.status === 'open' && iss.severity === 'blocking') {
        const list = openBlockingByUnit.get(iss.unitId) ?? [];
        list.push(iss.title);
        openBlockingByUnit.set(iss.unitId, list);
      }
    }

    // Visually nest child units beneath their parent container when both are on this event
    const childrenByParent = new Map<string, EventUnitAssignment[]>();
    const topLevel: EventUnitAssignment[] = [];
    for (const a of this.assignments) {
      const u = unitById.get(a.unitId);
      const parentId = u?.parentUnitId ?? null;
      if (parentId && assignedUnitIds.has(parentId)) {
        const list = childrenByParent.get(parentId) ?? [];
        list.push(a);
        childrenByParent.set(parentId, list);
      } else {
        topLevel.push(a);
      }
    }
    const orderedRows: Array<{ assignment: EventUnitAssignment; nested: boolean }> = [];
    const visit = (a: EventUnitAssignment, nested: boolean) => {
      orderedRows.push({ assignment: a, nested });
      for (const child of childrenByParent.get(a.unitId) ?? []) {
        visit(child, true);
      }
    };
    for (const a of topLevel) visit(a, false);

    const unassignedTotal = this.serializedItems.reduce((sum, it) => {
      const assigned = this.assignments.filter((a) => a.eventItemId === it.id).length;
      return sum + Math.max(0, it.quantity - assigned);
    }, 0);
    const packedUnitsCount = this.assignments.filter((a) => a.packedAt !== null).length;
    const returnedUnitsCount = this.assignments.filter(
      (a) => a.packedAt !== null && a.returnedAt !== null,
    ).length;
    const totalNeededUnits = this.assignments.length + unassignedTotal;
    const unitsSummary = this.isReturnPhase
      ? `${returnedUnitsCount}/${packedUnitsCount} returned`
      : unassignedTotal > 0
        ? `${packedUnitsCount}/${totalNeededUnits} packed · ${unassignedTotal} unassigned`
        : `${packedUnitsCount}/${totalNeededUnits} packed`;

    return html`
      <h2 style="margin:0 0 0.6rem;font-size:1.05rem">Serialized Units (${unitsSummary})</h2>

      ${this.serializedItems.map((it) => {
        const m = modelById.get(it.modelId);
        const lineAssigned = this.assignments.filter((a) => a.eventItemId === it.id);
        const remainingNeed = Math.max(0, it.quantity - lineAssigned.length);
        if (remainingNeed === 0 || (!this.canPack && !this.isPackingPhase)) return '';
        const candidates = s.units
          .filter(
            (u) => u.modelId === it.modelId && u.status !== 'retired' && !assignedUnitIds.has(u.id),
          )
          .sort((a, b) => {
            const aBad = a.status !== 'available' || openBlockingByUnit.has(a.id) ? 1 : 0;
            const bBad = b.status !== 'available' || openBlockingByUnit.has(b.id) ? 1 : 0;
            return aBad - bBad || a.assetTag.localeCompare(b.assetTag);
          });
        return html`
          <div class="item-row" style="background:var(--sm-surface-raised)">
            <div>
              <strong>${m?.name ?? it.modelId}</strong>
              <span class="badge badge-warn">
                Needs ${remainingNeed} more unit${remainingNeed === 1 ? '' : 's'}
              </span>
            </div>
            ${
              !this.canPack
                ? html`<span style="font-size:0.82rem;color:var(--sm-text-muted)">
                    Unassigned (read-only offline)
                  </span>`
                : candidates.length > 0
                  ? html`
                      <select
                        class="select"
                        aria-label="Assign unit for ${m?.name ?? it.modelId}"
                        style="width:auto;min-width:210px"
                        @change=${(e: Event) => {
                          const sel = e.target as HTMLSelectElement;
                          const uid = sel.value;
                          if (!uid) return;
                          sel.value = '';
                          this.emit('sm-pack-assign', { unitId: uid, eventItemId: it.id });
                        }}
                      >
                        <option value="">+ Assign &amp; pack unit…</option>
                        ${candidates.map((u) => {
                          const tags: string[] = [];
                          if (u.status !== 'available') tags.push(formatUnitStatus(u.status));
                          if (openBlockingByUnit.has(u.id)) tags.push('Blocking Issue');
                          const suffix = tags.length > 0 ? ` [${tags.join(', ')}]` : '';
                          return html`<option value=${u.id}>
                            ${u.assetTag}${u.name ? ` — ${u.name}` : ''}${suffix}
                          </option>`;
                        })}
                      </select>
                    `
                  : html`<span style="font-size:0.82rem;color:var(--sm-text-muted)">
                      No unassigned units available
                    </span>`
            }
          </div>
        `;
      })}
      ${orderedRows.map(({ assignment: a, nested }) => {
        const u = unitById.get(a.unitId);
        const m = u ? modelById.get(u.modelId) : null;
        const blocking = u ? (openBlockingByUnit.get(u.id) ?? []) : [];
        const badStatus = u && u.status !== 'available';
        const unpackedInReturn = this.isReturnPhase && !a.packedAt;
        return html`
          <div class="item-row ${nested ? 'nested' : ''}">
            <div style="min-width:0;flex:1 1 240px">
              <div style="display:flex;align-items:center;gap:0.35rem;flex-wrap:wrap">
                ${nested ? html`<span style="color:var(--sm-text-muted)">↳</span>` : ''}
                <button
                  type="button"
                  class="link-btn mono"
                  @click=${() => navigateTo(`/u/${encodeURIComponent(u?.assetTag ?? a.unitId)}`)}
                >
                  ${u?.assetTag ?? a.unitId}
                </button>
                <span>${m?.name ?? ''}${u?.name ? ` · ${u.name}` : ''}</span>
                <span class="badge">${formatBindingMode(a.bindingMode)}</span>
                ${
                  badStatus
                    ? html`<span class="badge ${unitStatusBadgeClass(u.status)}"
                        >${formatUnitStatus(u.status)}</span
                      >`
                    : ''
                }
                ${
                  blocking.length > 0
                    ? html`<span class="badge badge-danger">Blocking Issue</span>`
                    : ''
                }
                ${unpackedInReturn ? html`<span class="badge">Not packed</span>` : ''}
              </div>
              ${
                blocking.length > 0
                  ? html`<div class="issue-note">Open issue: ${blocking.join('; ')}</div>`
                  : ''
              }
            </div>
            <div class="no-print" style="display:flex;gap:0.4rem;flex-shrink:0">
              <button
                type="button"
                class="btn btn-sm ${a.packedAt ? 'btn-primary' : ''}"
                ?disabled=${!this.canPack}
                @click=${() =>
                  this.emit('sm-pack-toggle', {
                    unitId: a.unitId,
                    assignmentId: a.id,
                    packed: !a.packedAt,
                  })}
              >
                ${a.packedAt ? '✓ Packed' : 'Pack'}
              </button>
              <button
                type="button"
                class="btn btn-sm ${a.returnedAt ? 'btn-primary' : ''}"
                ?disabled=${!this.canReturn || !a.packedAt}
                @click=${() =>
                  this.emit('sm-return-toggle', {
                    assignmentId: a.id,
                    returned: !a.returnedAt,
                  })}
              >
                ${a.returnedAt ? '✓ Returned' : 'Return'}
              </button>
            </div>
          </div>
        `;
      })}
      ${
        this.assignments.length === 0 && this.serializedItems.length === 0
          ? html`<p style="margin:0;color:var(--sm-text-muted);font-size:0.86rem">
              No serialized units on this event.
            </p>`
          : ''
      }
    `;
  }
}

if (!customElements.get('sm-event-pack-units')) {
  customElements.define('sm-event-pack-units', SmEventPackUnits);
}

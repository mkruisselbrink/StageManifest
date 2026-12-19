// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Serialized units checklist panel (`<sm-event-pack-units>`) inside Event Pack &
 * Return: renders unassigned serialized demand pickers (`<sm-unit-picker>`),
 * visually nests container children with explicit `Pack + Contents` / `Return + Contents`
 * batch shortcuts, green completed buttons, static Return-phase `Packed` pills,
 * `Unassign (✕)`, and a `Remaining only` filter toggle.
 */

import type { EventItem, EventUnitAssignment } from '@stagemanifest/core';
import type { AppStateSnapshot } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { emitSmEvent } from '../../../lib/events.js';
import {
  formatBindingMode,
  formatUnitStatus,
  unitStatusBadgeClass,
} from '../../../lib/format/status.js';
import { navigateTo } from '../../../routing/router.js';
import { eventPackUnitsStyles } from './sm-event-pack-units.css.js';
import '@stagemanifest/ui/define/sm-unit-picker';

/**
 * Serialized units checklist with batch container actions and Remaining filter (`<sm-event-pack-units>`).
 *
 * @fires sm-pack-assign
 * @fires sm-pack-toggle
 * @fires sm-return-toggle
 * @fires sm-pack-batch
 * @fires sm-return-batch
 * @fires sm-unassign
 * @fires sm-report-unit-issue
 */
export class SmEventPackUnits extends LitElement {
  public static override styles = [baseControlStyles, eventPackUnitsStyles];

  public static override properties = {
    state: { attribute: false },
    serializedItems: { attribute: false },
    assignments: { attribute: false },
    canPack: { type: Boolean },
    canReturn: { type: Boolean },
    isPackingPhase: { type: Boolean },
    isReturnPhase: { type: Boolean },
    remainingOnly: { type: Boolean },
    canReportIssue: { type: Boolean },
  };

  public state!: AppStateSnapshot;
  public serializedItems: readonly EventItem[] = [];
  public assignments: readonly EventUnitAssignment[] = [];
  public canPack = false;
  public canReturn = false;
  public isPackingPhase = false;
  public isReturnPhase = false;
  public remainingOnly = false;
  public canReportIssue = false;

  protected override render() {
    const s = this.state;
    const modelById = new Map(s.allModels.map((m) => [m.id, m]));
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

    const collectSubtree = (parentUnitId: string): EventUnitAssignment[] => {
      const result: EventUnitAssignment[] = [];
      for (const child of childrenByParent.get(parentUnitId) ?? []) {
        result.push(child, ...collectSubtree(child.unitId));
      }
      return result;
    };

    const orderedRows: Array<{ assignment: EventUnitAssignment; nested: boolean }> = [];
    const visit = (a: EventUnitAssignment, nested: boolean) => {
      orderedRows.push({ assignment: a, nested });
      for (const child of childrenByParent.get(a.unitId) ?? []) {
        visit(child, true);
      }
    };
    for (const a of topLevel) visit(a, false);

    const visibleRows = this.remainingOnly
      ? orderedRows.filter(({ assignment: a }) => {
          if (this.isReturnPhase) return a.packedAt !== null && a.returnedAt === null;
          return a.packedAt === null;
        })
      : orderedRows;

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
      <div class="section-head">
        <h2 class="sm-card-title">Serialized Units (${unitsSummary})</h2>
      </div>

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
          <div class="item-row unassigned-row">
            <div>
              <strong>${m?.name ?? it.modelId}</strong>
              <span class="badge badge-warn">
                Needs ${remainingNeed} more unit${remainingNeed === 1 ? '' : 's'}
              </span>
            </div>
            ${
              !this.canPack
                ? html`<span class="sm-muted-sm"> Unassigned (read-only offline) </span>`
                : candidates.length > 0
                  ? html`
                      <div class="unit-picker-wrap">
                        <sm-unit-picker
                          .units=${candidates}
                          .models=${s.allModels}
                          .value=${''}
                          placeholder="+ Assign & pack unit…"
                          empty-label="— Select unit —"
                          @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                            if (e.detail.value) {
                              emitSmEvent(this, 'sm-pack-assign', {
                                unitId: e.detail.value,
                                eventItemId: it.id,
                              });
                            }
                          }}
                        ></sm-unit-picker>
                      </div>
                    `
                  : html`<span class="sm-muted-sm"> No unassigned units available </span>`
            }
          </div>
        `;
      })}
      ${visibleRows.map(({ assignment: a, nested }) => {
        const u = unitById.get(a.unitId);
        const m = u ? modelById.get(u.modelId) : null;
        const blocking = u ? (openBlockingByUnit.get(u.id) ?? []) : [];
        const badStatus = u && u.status !== 'available';
        const unpackedInReturn = this.isReturnPhase && !a.packedAt;
        const descendants = collectSubtree(a.unitId);
        const remainingToPack = descendants.filter((d) => !d.packedAt);
        const remainingToReturn = descendants.filter((d) => d.packedAt !== null && !d.returnedAt);
        const showPackContents = this.canPack && remainingToPack.length > 0;
        const showReturnContents = this.canReturn && remainingToReturn.length > 0;

        return html`
          <div class="item-row ${nested ? 'nested' : ''}">
            <div class="unit-main">
              <div class="sm-row-sm sm-row-wrap">
                ${nested ? html`<span class="sm-muted">↳</span>` : ''}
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
            <div class="no-print row-actions">
              ${
                this.isReturnPhase
                  ? html`
                      ${a.packedAt ? html`<span class="badge badge-ok">Packed</span>` : ''}
                      ${
                        showReturnContents
                          ? html`<button
                              type="button"
                              class="btn btn-sm"
                              @click=${() =>
                                emitSmEvent(this, 'sm-return-batch', {
                                  containerUnitId: a.unitId,
                                  assignments: [
                                    ...(a.packedAt && !a.returnedAt ? [a] : []),
                                    ...remainingToReturn,
                                  ],
                                })}
                            >
                              Return + Contents
                            </button>`
                          : ''
                      }
                      ${
                        a.packedAt
                          ? html`<button
                              type="button"
                              class="btn btn-sm return-btn ${a.returnedAt ? 'btn-success' : ''}"
                              ?disabled=${!this.canReturn}
                              @click=${() =>
                                emitSmEvent(this, 'sm-return-toggle', {
                                  assignmentId: a.id,
                                  returned: !a.returnedAt,
                                })}
                            >
                              ${a.returnedAt ? '✓ Returned' : 'Return'}
                            </button>`
                          : ''
                      }
                    `
                  : html`
                      ${
                        showPackContents
                          ? html`<button
                              type="button"
                              class="btn btn-sm"
                              @click=${() =>
                                emitSmEvent(this, 'sm-pack-batch', {
                                  containerUnitId: a.unitId,
                                  assignments: [...(!a.packedAt ? [a] : []), ...remainingToPack],
                                })}
                            >
                              Pack + Contents
                            </button>`
                          : ''
                      }
                      <button
                        type="button"
                        class="btn btn-sm pack-btn ${a.packedAt ? 'btn-success' : ''}"
                        ?disabled=${!this.canPack}
                        @click=${() =>
                          emitSmEvent(this, 'sm-pack-toggle', {
                            unitId: a.unitId,
                            assignmentId: a.id,
                            packed: !a.packedAt,
                          })}
                      >
                        ${a.packedAt ? '✓ Packed' : 'Pack'}
                      </button>
                      ${
                        this.canPack &&
                        !a.packedAt &&
                        a.bindingMode !== 'pinned' &&
                        a.bindingMode !== 'container_child'
                          ? html`<button
                              type="button"
                              class="btn btn-sm"
                              aria-label="Unassign ${u?.assetTag ?? a.unitId}"
                              title="Unassign unit"
                              @click=${() => emitSmEvent(this, 'sm-unassign', { assignmentId: a.id })}
                            >
                              ✕
                            </button>`
                          : ''
                      }
                    `
              }
              ${
                this.canReportIssue && u
                  ? html`<button
                      type="button"
                      class="btn btn-sm"
                      title="Report damage or issue on ${u.assetTag}"
                      @click=${() =>
                        emitSmEvent(this, 'sm-report-unit-issue', {
                          unitId: u.id,
                          label: `${u.assetTag}${m ? ` · ${m.name}` : ''}`,
                        })}
                    >
                      Issue
                    </button>`
                  : ''
              }
            </div>
          </div>
        `;
      })}
      ${
        visibleRows.length === 0 && this.assignments.length > 0 && this.remainingOnly
          ? html`<p class="units-done-msg">All assigned units in this phase are checked off.</p>`
          : this.assignments.length === 0 && this.serializedItems.length === 0
            ? html`<p class="units-empty-msg">No serialized units on this event.</p>`
            : ''
      }
    `;
  }
}

if (!customElements.get('sm-event-pack-units')) {
  customElements.define('sm-event-pack-units', SmEventPackUnits);
}

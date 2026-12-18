// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit card renderers for pending Bulk Stock and Reusable Kit proposals
 * embedded inside `<sm-enrichment-creations>`.
 */

import type { BulkStockProposalMode, KitProposal, Location } from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import type { BulkCreationDraft, BulkCreationRow } from './sm-enrichment-creation-cards.js';

/** Resolved item inside a pending `KitProposal` or its target existing kit. */
export interface ResolvedKitProposalItem {
  readonly modelId: string;
  readonly modelName: string;
  readonly quantity: number;
  readonly pinnedUnitId: string | null;
  readonly pinnedUnitTag: string | null;
  readonly notes: string;
}

/** Enriched pending Kit proposal row returned by `GET /api/creation-proposals`. */
export interface KitCreationRow {
  readonly proposal: KitProposal;
  readonly existingKit: {
    readonly id: string;
    readonly name: string;
    readonly description: string;
  } | null;
  readonly existingItems: readonly ResolvedKitProposalItem[];
  readonly resolvedItems: readonly ResolvedKitProposalItem[];
}

/** Renders a pending Bulk Stock proposal review card. */
export function renderBulkCreationCard(p: {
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

/** Renders a pending New Kit or Update Kit proposal review card. */
export function renderKitProposalCard(p: {
  readonly row: KitCreationRow;
  readonly busy: boolean;
  readonly onApprove: () => void;
  readonly onReject: () => void;
}): TemplateResult {
  const { proposal, existingKit, existingItems, resolvedItems } = p.row;
  const isUpdate = Boolean(proposal.kitId);
  return html`
    <section class="card" data-testid="creation-kit-card">
      <div
        style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.75rem;flex-wrap:wrap;margin-bottom:0.65rem"
      >
        <div style="flex:1 1 300px;min-width:0">
          <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap">
            <span class="badge ${isUpdate ? 'badge-warn' : 'badge-ok'}">
              ${isUpdate ? 'Update Kit' : 'New Kit'}
            </span>
            <strong>${proposal.name}</strong>
            ${
              existingKit && existingKit.name !== proposal.name
                ? html`<span style="font-size:0.82rem;color:var(--sm-text-muted)">
                    (replaces "${existingKit.name}")
                  </span>`
                : ''
            }
          </div>
          ${
            proposal.description
              ? html`<div style="font-size:0.84rem;color:var(--sm-text-muted);margin-top:0.2rem">
                  ${proposal.description}
                </div>`
              : ''
          }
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
            ?disabled=${p.busy}
            @click=${p.onApprove}
          >
            ${isUpdate ? 'Approve Kit Update' : 'Approve New Kit'}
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
      <div style="display:flex;flex-direction:column;gap:0.35rem;font-size:0.85rem">
        ${resolvedItems.map(
          (item) => html`
            <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap">
              <span class="badge tabular">${item.quantity}×</span>
              <span>${item.modelName}</span>
              ${item.pinnedUnitTag ? html`<span class="badge mono">Pin: ${item.pinnedUnitTag}</span>` : ''}
              ${item.notes ? html`<span style="color:var(--sm-text-muted)">— ${item.notes}</span>` : ''}
            </div>
          `,
        )}
      </div>
      ${
        isUpdate && existingItems.length > 0
          ? html`<div
              style="margin-top:0.55rem;padding-top:0.5rem;border-top:1px solid var(--sm-border);font-size:0.8rem;color:var(--sm-text-muted)"
            >
              Current kit (${existingItems.length} item${existingItems.length === 1 ? '' : 's'}):
              ${existingItems
                .map(
                  (i) =>
                    `${i.quantity}× ${i.modelName}${i.pinnedUnitTag ? ` [${i.pinnedUnitTag}]` : ''}`,
                )
                .join(', ')}
            </div>`
          : ''
      }
    </section>
  `;
}

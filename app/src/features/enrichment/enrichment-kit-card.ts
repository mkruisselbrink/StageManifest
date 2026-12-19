// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit card renderers for pending Bulk Stock and Reusable Kit proposals
 * embedded inside `<sm-enrichment-creations>`.
 */

import type { BulkStockProposalMode, KitProposal, Location } from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import '@stagemanifest/ui/define/sm-location-picker';
import type { BulkCreationDraft, BulkCreationRow } from './enrichment-creation-cards.js';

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
      <div class="creation-card-head">
        <div class="creation-head-main">
          <div class="creation-title-row">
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
              ? html`<div class="creation-source-line">Source: ${proposal.sourceSummary}</div>`
              : ''
          }
        </div>
        <div class="creation-actions">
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
        <sm-location-picker
          label="Storage Location"
          allow-empty
          empty-label="— Unassigned —"
          placeholder="— Unassigned —"
          ?disabled=${waitingForParent}
          .locations=${p.locations}
          .value=${p.draft.locationId}
          @sm-change=${(e: CustomEvent<{ value: string | null }>) =>
            p.onDraftChange({ locationId: e.detail.value ?? '' })}
        ></sm-location-picker>
      </div>
      ${
        proposal.notes.trim()
          ? html`<div class="creation-bulk-notes">Notes: ${proposal.notes.trim()}</div>`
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
      <div class="creation-card-head">
        <div class="creation-head-main">
          <div class="creation-title-row">
            <span class="badge ${isUpdate ? 'badge-warn' : 'badge-ok'}">
              ${isUpdate ? 'Update Kit' : 'New Kit'}
            </span>
            <strong>${proposal.name}</strong>
            ${
              existingKit && existingKit.name !== proposal.name
                ? html`<span class="sm-muted-sm"> (replaces "${existingKit.name}") </span>`
                : ''
            }
          </div>
          ${
            proposal.description
              ? html`<div class="creation-desc-line">${proposal.description}</div>`
              : ''
          }
          ${
            proposal.sourceSummary
              ? html`<div class="creation-source-line">Source: ${proposal.sourceSummary}</div>`
              : ''
          }
        </div>
        <div class="creation-actions">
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
      <div class="creation-kit-items">
        ${resolvedItems.map(
          (item) => html`
            <div class="creation-title-row">
              <span class="badge tabular">${item.quantity}×</span>
              <span>${item.modelName}</span>
              ${item.pinnedUnitTag ? html`<span class="badge mono">Pin: ${item.pinnedUnitTag}</span>` : ''}
              ${item.notes ? html`<span class="sm-muted">— ${item.notes}</span>` : ''}
            </div>
          `,
        )}
      </div>
      ${
        isUpdate && existingItems.length > 0
          ? html`<div class="creation-kit-existing">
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

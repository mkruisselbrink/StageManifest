// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit card renderers for AI/MCP Creation Proposals (`New Model`, `New Unit`)
 * inside `<sm-enrichment-creations>`, with consistent right-aligned actions,
 * duplicate-model primary CTA promotion, and lightweight inline overrides.
 */

import {
  formatCents,
  formatWeight,
  type AssetUnit,
  type BulkStockProposal,
  type BulkStockProposalMode,
  type Category,
  type DuplicateModelMatch,
  type Location,
  type Manufacturer,
  type ModelCreationProposal,
  type StagedModelCreationAttachment,
  type StagedUnitCreationAttachment,
  type Supplier,
  type TrackingMode,
  type UnitCreationProposal,
} from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import { formatAttachmentKind, formatTrackingMode } from '../../lib/formatters.js';
import { formatByteSize } from './enrichment-formatters.js';
import {
  renderModelCreationDetails,
  renderUnitCreationDetails,
  type CreationFieldFormatContext,
} from './enrichment-creation-details.js';

/** Hydrated model creation proposal item from `GET /api/creation-proposals`. */
export interface ModelCreationRow {
  readonly proposal: ModelCreationProposal;
  readonly stagedAttachments: readonly StagedModelCreationAttachment[];
  readonly possibleExistingModels: readonly DuplicateModelMatch[];
  readonly linkedUnitCount: number;
  readonly linkedBulkCount: number;
}

/** Hydrated unit creation proposal item from `GET /api/creation-proposals`. */
export interface UnitCreationRow {
  readonly proposal: UnitCreationProposal;
  readonly model: {
    readonly id: string;
    readonly name: string;
    readonly categoryId: string;
  } | null;
  readonly linkedModelProposal: { readonly id: string; readonly name: string } | null;
  readonly stagedAttachments: readonly StagedUnitCreationAttachment[];
  readonly duplicateAssetTag: boolean;
  readonly duplicateSerial: boolean;
}

/** Hydrated bulk stock proposal item from `GET /api/creation-proposals`. */
export interface BulkCreationRow {
  readonly proposal: BulkStockProposal;
  readonly model: {
    readonly id: string;
    readonly name: string;
    readonly categoryId: string;
  } | null;
  readonly linkedModelProposal: { readonly id: string; readonly name: string } | null;
}

/** Editable inline pre-approval overrides for a New Model proposal. */
export interface ModelCreationDraft {
  readonly name: string;
  readonly categoryId: string;
  readonly manufacturerId: string;
  readonly trackingMode: TrackingMode;
}

/** Editable inline pre-approval overrides for a New Unit proposal. */
export interface UnitCreationDraft {
  readonly assetTag: string;
  readonly quantity: number;
  readonly homeLocationId: string;
}

/** Editable inline pre-approval overrides for a Bulk Stock proposal. */
export interface BulkCreationDraft {
  readonly mode: BulkStockProposalMode;
  readonly quantity: number;
  readonly locationId: string;
}

/** Renders a New Model creation proposal card with duplicate detection & inline overrides. */
export function renderModelCreationCard(p: {
  readonly row: ModelCreationRow;
  readonly draft: ModelCreationDraft;
  readonly linkedUnitQty: number;
  readonly categories: readonly Category[];
  readonly manufacturers: readonly Manufacturer[];
  readonly fieldCtx: CreationFieldFormatContext;
  readonly busy: boolean;
  readonly onDraftChange: (patch: Partial<ModelCreationDraft>) => void;
  readonly onApprove: (approveLinked: boolean) => void;
  readonly onRetarget: (targetModelId: string) => void;
  readonly onReject: (cascadeReject: boolean) => void;
}): TemplateResult {
  const { proposal, stagedAttachments, possibleExistingModels, linkedUnitCount, linkedBulkCount } =
    p.row;
  const linkedTotal = linkedUnitCount + linkedBulkCount;
  const hasDuplicates = possibleExistingModels.length > 0;
  const linkedSummary = [
    p.linkedUnitQty > 0 ? `${p.linkedUnitQty} unit${p.linkedUnitQty === 1 ? '' : 's'}` : '',
    linkedBulkCount > 0 ? `${linkedBulkCount} bulk` : '',
  ]
    .filter(Boolean)
    .join(', ');

  return html`
    <section class="card" data-testid="creation-model-card">
      <div
        style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.75rem;flex-wrap:wrap;margin-bottom:0.65rem"
      >
        <div style="flex:1 1 300px;min-width:0">
          <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap">
            <span class="badge badge-ok">New Model</span>
            <strong>${proposal.name}</strong>
            ${proposal.modelNumber ? html`<span class="badge mono">${proposal.modelNumber}</span>` : ''}
            ${
              linkedTotal > 0
                ? html`<span class="badge badge-warn">+${linkedSummary} linked</span>`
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
        <div style="display:flex;gap:0.4rem;flex-wrap:wrap;flex-shrink:0;margin-left:auto">
          ${
            linkedTotal > 0
              ? html`<button
                  type="button"
                  class="btn ${hasDuplicates ? '' : 'btn-primary'} btn-sm"
                  ?disabled=${p.busy}
                  @click=${() => p.onApprove(true)}
                >
                  Approve Model + ${linkedSummary}
                </button>`
              : ''
          }
          <button
            type="button"
            class="btn ${linkedTotal > 0 || hasDuplicates ? '' : 'btn-primary'} btn-sm"
            ?disabled=${p.busy}
            @click=${() => p.onApprove(false)}
          >
            Approve &amp; Create Model
          </button>
          <button
            type="button"
            class="btn btn-danger btn-sm"
            ?disabled=${p.busy}
            @click=${() => p.onReject(linkedTotal > 0)}
          >
            ${linkedTotal > 0 ? 'Reject All' : 'Reject'}
          </button>
        </div>
      </div>

      ${
        hasDuplicates
          ? html`
              <div
                style="padding:0.6rem 0.75rem;margin-bottom:0.75rem;border-radius:var(--sm-radius-sm);border:1px solid var(--sm-border);border-left:4px solid var(--sm-warning);background:var(--sm-surface-2, var(--sm-surface-raised))"
              >
                <div style="font-size:0.84rem;font-weight:600;margin-bottom:0.35rem">
                  Possible existing catalog match${possibleExistingModels.length === 1 ? '' : 'es'}
                </div>
                <div style="display:flex;flex-direction:column;gap:0.35rem">
                  ${possibleExistingModels.map(
                    (m, idx) => html`
                      <div
                        style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;font-size:0.84rem"
                      >
                        <span>
                          <strong>${m.name}</strong>
                          ${m.modelNumber ? html` <span class="mono">(${m.modelNumber})</span>` : ''}
                          <span style="color:var(--sm-text-muted)"> · ${m.reason}</span>
                        </span>
                        <button
                          type="button"
                          class="btn ${idx === 0 ? 'btn-primary' : ''} btn-sm"
                          ?disabled=${p.busy}
                          @click=${() => p.onRetarget(m.modelId)}
                        >
                          Use Existing
                          Model${linkedTotal > 0 ? ` (& Re-link ${linkedSummary})` : ''}
                        </button>
                      </div>
                    `,
                  )}
                </div>
              </div>
            `
          : ''
      }

      <div
        style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:0.6rem;margin-bottom:0.65rem"
      >
        <div class="field">
          <label for="cm-name-${proposal.id}">Model Name</label>
          <input
            id="cm-name-${proposal.id}"
            class="input"
            .value=${p.draft.name}
            @input=${(e: Event) => p.onDraftChange({ name: (e.target as HTMLInputElement).value })}
          />
        </div>
        <div class="field">
          <label for="cm-cat-${proposal.id}">Category</label>
          <select
            id="cm-cat-${proposal.id}"
            class="select"
            .value=${p.draft.categoryId}
            @change=${(e: Event) =>
              p.onDraftChange({ categoryId: (e.target as HTMLSelectElement).value })}
          >
            ${p.categories.map(
              (c) =>
                html`<option value=${c.id} ?selected=${c.id === p.draft.categoryId}>
                  ${c.name}
                </option>`,
            )}
          </select>
        </div>
        <div class="field">
          <label for="cm-mfr-${proposal.id}">Manufacturer</label>
          <select
            id="cm-mfr-${proposal.id}"
            class="select"
            .value=${p.draft.manufacturerId}
            @change=${(e: Event) =>
              p.onDraftChange({ manufacturerId: (e.target as HTMLSelectElement).value })}
          >
            <option value="">
              ${proposal.manufacturerName ? `Create "${proposal.manufacturerName}"` : '— None —'}
            </option>
            ${p.manufacturers.map(
              (m) =>
                html`<option value=${m.id} ?selected=${m.id === p.draft.manufacturerId}>
                  ${m.name}
                </option>`,
            )}
          </select>
        </div>
        <div class="field">
          <label for="cm-mode-${proposal.id}">Tracking Mode</label>
          <select
            id="cm-mode-${proposal.id}"
            class="select"
            .value=${p.draft.trackingMode}
            @change=${(e: Event) =>
              p.onDraftChange({
                trackingMode: (e.target as HTMLSelectElement).value as TrackingMode,
              })}
          >
            ${(['serialized', 'bulk', 'consumable'] as const).map(
              (tm) =>
                html`<option value=${tm} ?selected=${tm === p.draft.trackingMode}>
                  ${formatTrackingMode(tm)}
                </option>`,
            )}
          </select>
        </div>
      </div>

      <div
        style="display:flex;gap:0.45rem;flex-wrap:wrap;font-size:0.82rem;color:var(--sm-text-muted)"
      >
        ${
          proposal.defaultReplacementCostCents !== null
            ? html`<span class="badge tabular">
                Replacement:
                ${formatCents(proposal.defaultReplacementCostCents, p.fieldCtx.currency)}
              </span>`
            : ''
        }
        ${
          proposal.weightGrams !== null
            ? html`<span class="badge tabular">
                Weight: ${formatWeight(proposal.weightGrams, p.fieldCtx.unitSystem)}
              </span>`
            : ''
        }
        ${
          stagedAttachments.length > 0
            ? stagedAttachments.map(
                (att) => html`
                  <a
                    class="badge"
                    href="/api/model-creation-proposals/attachments/${encodeURIComponent(att.id)}/file"
                    target="_blank"
                    rel="noopener"
                  >
                    ${formatAttachmentKind(att.kind)}: ${att.filename}
                    (${formatByteSize(att.byteSize)})
                  </a>
                `,
              )
            : ''
        }
      </div>
      ${renderModelCreationDetails(proposal, p.fieldCtx)}
    </section>
  `;
}

/** Renders a New Unit creation proposal card with inline Asset Tag, Quantity & Location overrides. */
export function renderUnitCreationCard(p: {
  readonly row: UnitCreationRow;
  readonly draft: UnitCreationDraft;
  readonly locations: readonly Location[];
  readonly suppliers: readonly Supplier[];
  readonly unitsById: ReadonlyMap<string, AssetUnit>;
  readonly fieldCtx: CreationFieldFormatContext;
  readonly busy: boolean;
  readonly nested?: boolean;
  readonly onDraftChange: (patch: Partial<UnitCreationDraft>) => void;
  readonly onApprove: () => void;
  readonly onReject: () => void;
}): TemplateResult {
  const {
    proposal,
    model,
    linkedModelProposal,
    stagedAttachments,
    duplicateAssetTag,
    duplicateSerial,
  } = p.row;
  const waitingForParent = !proposal.modelId && Boolean(linkedModelProposal);
  const supplierLabel = proposal.supplierId
    ? (p.suppliers.find((s) => s.id === proposal.supplierId)?.name ?? proposal.supplierId)
    : proposal.supplierName
      ? `${proposal.supplierName} (new supplier)`
      : null;

  return html`
    <section class="card ${p.nested ? 'linked-child-card' : ''}" data-testid="creation-unit-card">
      <div
        style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.75rem;flex-wrap:wrap;margin-bottom:0.65rem"
      >
        <div style="flex:1 1 300px;min-width:0">
          <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap">
            <span class="badge badge-ok">
              New Unit${p.draft.quantity > 1 ? ` ×${p.draft.quantity}` : ''}
            </span>
            <strong>${model?.name ?? linkedModelProposal?.name ?? 'Unknown Model'}</strong>
            ${
              waitingForParent
                ? html`<span class="badge badge-warn">
                    Linked to New Model above (approve parent first to customize)
                  </span>`
                : ''
            }
            ${duplicateAssetTag ? html`<span class="badge badge-danger">Duplicate Asset Tag</span>` : ''}
            ${duplicateSerial ? html`<span class="badge badge-danger">Duplicate Serial</span>` : ''}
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
            title=${waitingForParent ? 'Approve or retarget the linked New Model first' : ''}
            @click=${p.onApprove}
          >
            Approve &amp; Create Unit${p.draft.quantity > 1 ? 's' : ''}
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

      <div class="creation-unit-grid">
        <div class="field">
          <label for="cu-tag-${proposal.id}">Asset Tag (blank = auto)</label>
          <input
            id="cu-tag-${proposal.id}"
            class="input mono"
            placeholder=${p.draft.quantity > 1 ? 'Auto-assigned (Qty > 1)' : 'Auto-allocate on approve'}
            ?disabled=${waitingForParent || p.draft.quantity > 1}
            .value=${p.draft.assetTag}
            @input=${(e: Event) => p.onDraftChange({ assetTag: (e.target as HTMLInputElement).value })}
          />
        </div>
        <div class="field">
          <label for="cu-qty-${proposal.id}">Quantity</label>
          <input
            id="cu-qty-${proposal.id}"
            class="input tabular"
            type="number"
            min="1"
            max="50"
            ?disabled=${waitingForParent || Boolean(proposal.serial || p.draft.assetTag.trim())}
            .value=${String(p.draft.quantity)}
            @input=${(e: Event) =>
              p.onDraftChange({
                quantity: Math.max(
                  1,
                  Math.min(50, Number((e.target as HTMLInputElement).value) || 1),
                ),
              })}
          />
        </div>
        <div class="field">
          <label for="cu-loc-${proposal.id}">Home Location</label>
          <select
            id="cu-loc-${proposal.id}"
            class="select"
            ?disabled=${waitingForParent}
            .value=${p.draft.homeLocationId}
            @change=${(e: Event) =>
              p.onDraftChange({ homeLocationId: (e.target as HTMLSelectElement).value })}
          >
            <option value="">— Unassigned —</option>
            ${p.locations.map(
              (l) =>
                html`<option value=${l.id} ?selected=${l.id === p.draft.homeLocationId}>
                  ${l.name}
                </option>`,
            )}
          </select>
        </div>
      </div>

      <div
        style="display:flex;gap:0.45rem;flex-wrap:wrap;font-size:0.82rem;color:var(--sm-text-muted)"
      >
        ${proposal.serial ? html`<span class="badge">Serial: <span class="mono">${proposal.serial}</span></span>` : ''}
        ${
          proposal.purchaseCostCents !== null
            ? html`<span class="badge tabular">
                Cost: ${formatCents(proposal.purchaseCostCents, p.fieldCtx.currency)}
              </span>`
            : ''
        }
        ${proposal.purchaseDate ? html`<span class="badge">Purchased: ${proposal.purchaseDate}</span>` : ''}
        ${supplierLabel ? html`<span class="badge">Supplier: ${supplierLabel}</span>` : ''}
        ${proposal.orderNumber ? html`<span class="badge">Order: <span class="mono">${proposal.orderNumber}</span></span>` : ''}
        ${
          stagedAttachments.length > 0
            ? stagedAttachments.map(
                (att) => html`
                  <a
                    class="badge"
                    href="/api/unit-creation-proposals/attachments/${encodeURIComponent(att.id)}/file"
                    target="_blank"
                    rel="noopener"
                  >
                    ${formatAttachmentKind(att.kind)}: ${att.filename}
                    (${formatByteSize(att.byteSize)})
                  </a>
                `,
              )
            : ''
        }
      </div>
      ${renderUnitCreationDetails(proposal, p.unitsById, p.fieldCtx)}
    </section>
  `;
}

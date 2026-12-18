// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Filter tabs, batch review action bar, and Unit Enrichment Proposal diff card
 * renderers for `<sm-enrichment-view>`.
 */

import {
  isRasterImageAttachmentKind,
  type StagedProposalAttachment,
  type StagedUnitProposalAttachment,
  type UnitEnrichmentDiffResult,
  type UnitEnrichmentProposal,
  type UnitSystem,
} from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import { formatAttachmentKind } from '../../lib/formatters.js';
import { navigateTo } from '../../routing/router.js';
import {
  formatByteSize,
  formatDiffValue,
  formatSourceHost,
  humanFieldPath,
} from './enrichment-formatters.js';

/** Hydrated unit proposal item returned by `GET /api/unit-enrichment-proposals`. */
export interface UnitProposalRowItem {
  readonly proposal: UnitEnrichmentProposal;
  readonly unitAssetTag: string | null;
  readonly unitName: string | null;
  readonly modelId: string | null;
  readonly modelName: string | null;
  readonly diff: UnitEnrichmentDiffResult | null;
  readonly stagedAttachments: readonly StagedUnitProposalAttachment[];
}

/** Renders the staged attachments table for a model enrichment proposal card. */
export function renderModelStagedAttachments(p: {
  readonly modelLabel: string;
  readonly attachments: readonly StagedProposalAttachment[];
  readonly selectedAtts: ReadonlySet<string>;
  readonly fileUrlOf: (id: string) => string;
  readonly onSetAll: (checked: boolean) => void;
  readonly onToggle: (id: string) => void;
}): TemplateResult | string {
  if (p.attachments.length === 0) return '';
  const allChecked = p.attachments.length > 0 && p.selectedAtts.size === p.attachments.length;
  return html`
    <div style="margin-top:0.85rem">
      <div
        style="font-size:0.82rem;font-weight:600;color:var(--sm-text-muted);margin-bottom:0.4rem"
      >
        Proposed Attachments (${p.attachments.length})
      </div>
      <div class="table-wrap" tabindex="0">
        <table>
          <thead>
            <tr>
              <th scope="col" style="width:42px">
                <input
                  type="checkbox"
                  aria-label="Select all attachments for ${p.modelLabel}"
                  .checked=${allChecked}
                  .indeterminate=${p.selectedAtts.size > 0 && !allChecked}
                  @change=${(e: Event) => p.onSetAll((e.target as HTMLInputElement).checked)}
                />
              </th>
              <th scope="col">File</th>
              <th scope="col">Type</th>
              <th scope="col">Size</th>
              <th scope="col">Preview</th>
            </tr>
          </thead>
          <tbody>
            ${p.attachments.map((att) => {
              const previewUrl = p.fileUrlOf(att.id);
              const host = formatSourceHost(att.sourceUrl);
              return html`
                <tr>
                  <td>
                    <input
                      type="checkbox"
                      aria-label="Approve attachment ${att.filename}"
                      .checked=${p.selectedAtts.has(att.id)}
                      @change=${() => p.onToggle(att.id)}
                    />
                  </td>
                  <td>
                    <div style="display:flex;align-items:center;gap:0.55rem">
                      ${
                        isRasterImageAttachmentKind(att.kind)
                          ? html`<img
                              src=${previewUrl}
                              alt=""
                              style="width:36px;height:36px;object-fit:cover;border-radius:6px;border:1px solid var(--sm-border);flex-shrink:0"
                            />`
                          : ''
                      }
                      <div style="min-width:0">
                        <strong>${att.filename}</strong>
                        ${
                          att.sourceUrl
                            ? html`<div style="font-size:0.76rem;color:var(--sm-text-muted)">
                                Source:
                                <a
                                  href=${att.sourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  style="color:var(--sm-accent);text-decoration:none"
                                >
                                  ${host ?? att.sourceUrl}
                                </a>
                              </div>`
                            : ''
                        }
                      </div>
                    </div>
                  </td>
                  <td><span class="badge">${formatAttachmentKind(att.kind)}</span></td>
                  <td class="tabular">${formatByteSize(att.byteSize)}</td>
                  <td>
                    <a
                      href=${previewUrl}
                      target="_blank"
                      rel="noopener"
                      class="btn btn-sm"
                      style="text-decoration:none"
                    >
                      Preview ↗
                    </a>
                  </td>
                </tr>
              `;
            })}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

/** Renders the All / Models / Units / New Creations tabs and multi-proposal batch review toolbar. */
export function renderEnrichmentFilterAndBatchBar(p: {
  readonly filterTab: 'all' | 'models' | 'units' | 'creations';
  readonly modelCount: number;
  readonly unitCount: number;
  readonly creationCount?: number;
  readonly visibleCount: number;
  readonly selectedBatchCount: number;
  readonly allVisibleSelected: boolean;
  readonly batchBusy: boolean;
  readonly onFilterChange: (tab: 'all' | 'models' | 'units' | 'creations') => void;
  readonly onToggleAllVisible: (checked: boolean) => void;
  readonly onBatchApprove: () => void;
  readonly onBatchReject: () => void;
  readonly onClearBatch: () => void;
}): TemplateResult {
  const creationCount = p.creationCount ?? 0;
  const totalCount = p.modelCount + p.unitCount + creationCount;
  return html`
    <div
      style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap;margin-bottom:0.85rem"
    >
      <div style="display:flex;gap:0.4rem;flex-wrap:wrap" role="tablist" aria-label="Proposal type">
        <button
          type="button"
          role="tab"
          aria-selected=${String(p.filterTab === 'all')}
          class="btn btn-sm ${p.filterTab === 'all' ? 'btn-primary' : ''}"
          @click=${() => p.onFilterChange('all')}
        >
          All (${totalCount})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected=${String(p.filterTab === 'models')}
          class="btn btn-sm ${p.filterTab === 'models' ? 'btn-primary' : ''}"
          @click=${() => p.onFilterChange('models')}
        >
          Models (${p.modelCount})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected=${String(p.filterTab === 'units')}
          class="btn btn-sm ${p.filterTab === 'units' ? 'btn-primary' : ''}"
          @click=${() => p.onFilterChange('units')}
        >
          Units (${p.unitCount})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected=${String(p.filterTab === 'creations')}
          class="btn btn-sm ${p.filterTab === 'creations' ? 'btn-primary' : ''}"
          @click=${() => p.onFilterChange('creations')}
        >
          New Creations (${creationCount})
        </button>
      </div>

      ${
        p.visibleCount > 0
          ? html`
              <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap">
                <label
                  style="display:inline-flex;align-items:center;gap:0.35rem;font-size:0.84rem;cursor:pointer"
                >
                  <input
                    type="checkbox"
                    .checked=${p.allVisibleSelected}
                    .indeterminate=${p.selectedBatchCount > 0 && !p.allVisibleSelected}
                    @change=${(e: Event) =>
                      p.onToggleAllVisible((e.target as HTMLInputElement).checked)}
                  />
                  Select all visible
                </label>
                ${
                  p.selectedBatchCount > 0
                    ? html`
                        <button
                          type="button"
                          class="btn btn-primary btn-sm"
                          ?disabled=${p.batchBusy}
                          @click=${p.onBatchApprove}
                        >
                          Approve ${p.selectedBatchCount}
                          Proposal${p.selectedBatchCount === 1 ? '' : 's'}
                        </button>
                        <button
                          type="button"
                          class="btn btn-danger btn-sm"
                          ?disabled=${p.batchBusy}
                          @click=${p.onBatchReject}
                        >
                          Reject ${p.selectedBatchCount}
                          Proposal${p.selectedBatchCount === 1 ? '' : 's'}
                        </button>
                        <button type="button" class="btn btn-sm" @click=${p.onClearBatch}>
                          Clear selection
                        </button>
                      `
                    : ''
                }
              </div>
            `
          : ''
      }
    </div>
  `;
}

/** Renders a single Unit-level AI Enrichment Proposal diff card. */
export function renderUnitProposalCard(p: {
  readonly item: UnitProposalRowItem;
  readonly batchChecked: boolean;
  readonly selectedFields: ReadonlySet<string>;
  readonly selectedAttachments: ReadonlySet<string>;
  readonly connectorLabels: ReadonlyMap<string, string>;
  readonly signalLabels: ReadonlyMap<string, string>;
  readonly supplierLabels: ReadonlyMap<string, string>;
  readonly unitLabels?: ReadonlyMap<string, string>;
  readonly unitSystem: UnitSystem;
  readonly currency: string;
  readonly onToggleBatch: (checked: boolean) => void;
  readonly onSetAllFields: (allFields: readonly string[], checked: boolean) => void;
  readonly onToggleField: (fieldPath: string) => void;
  readonly onToggleAttachment: (attId: string) => void;
  readonly onApprove: () => void;
  readonly onReject: () => void;
}): TemplateResult {
  const { item } = p;
  const changes = item.diff?.changes ?? [];
  const allFields = changes.map((c) => c.fieldPath);
  const allFieldsChecked = allFields.length > 0 && p.selectedFields.size === allFields.length;
  const staged = item.stagedAttachments;
  const isStale = item.diff?.isStale ?? false;
  const totalItems = changes.length + staged.length;
  const approvedCount = p.selectedFields.size + p.selectedAttachments.size;
  const allSelected = totalItems > 0 && approvedCount === totalItems;
  const tagLabel = item.unitAssetTag ?? item.proposal.unitId;

  return html`
    <section class="card">
      <div
        style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap"
      >
        <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap">
          <input
            type="checkbox"
            aria-label="Select unit proposal ${tagLabel}"
            .checked=${p.batchChecked}
            @change=${(e: Event) => p.onToggleBatch((e.target as HTMLInputElement).checked)}
          />
          <span class="badge badge-info">Unit</span>
          <button
            type="button"
            class="link-btn"
            @click=${() => navigateTo(`/u/${encodeURIComponent(tagLabel)}`)}
          >
            ${tagLabel}${item.unitName ? ` · ${item.unitName}` : ''}
          </button>
          ${
            item.modelName
              ? html`<span style="font-size:0.86rem;color:var(--sm-text-muted)">
                  ${item.modelName}
                </span>`
              : ''
          }
          ${isStale ? html`<span class="badge badge-warn">Stale (unit edited)</span>` : ''}
        </div>

        <div style="display:flex;gap:0.45rem;flex-wrap:wrap">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            ?disabled=${approvedCount === 0}
            @click=${p.onApprove}
          >
            ${allSelected ? 'Approve All' : `Approve Selected (${approvedCount} of ${totalItems})`}
          </button>
          <button type="button" class="btn btn-danger btn-sm" @click=${p.onReject}>Reject</button>
        </div>
      </div>

      <p style="font-size:0.85rem;color:var(--sm-text-muted);margin:0.4rem 0 0.6rem">
        ${item.proposal.sourceSummary ? `Source: ${item.proposal.sourceSummary}` : 'No source summary provided.'}
      </p>

      ${
        changes.length > 0
          ? html`
              <div class="table-wrap" tabindex="0">
                <table class="diff-table" style="table-layout:fixed">
                  <thead>
                    <tr>
                      <th scope="col" style="width:42px">
                        <input
                          type="checkbox"
                          aria-label="Select all fields for unit ${tagLabel}"
                          .checked=${allFieldsChecked}
                          .indeterminate=${p.selectedFields.size > 0 && !allFieldsChecked}
                          @change=${(e: Event) =>
                            p.onSetAllFields(allFields, (e.target as HTMLInputElement).checked)}
                        />
                      </th>
                      <th scope="col" style="width:28%">Unit Field</th>
                      <th scope="col" style="width:34%">Current</th>
                      <th scope="col" style="width:38%">Proposed</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${changes.map((ch) => {
                      const isChecked = p.selectedFields.has(ch.fieldPath);
                      const isOverwrite =
                        ch.currentValue !== null &&
                        ch.currentValue !== undefined &&
                        String(ch.currentValue).trim() !== '';
                      return html`
                        <tr style=${isChecked ? '' : 'opacity:0.55'}>
                          <td>
                            <input
                              type="checkbox"
                              aria-label="Approve ${humanFieldPath(ch.fieldPath)}"
                              .checked=${isChecked}
                              @change=${() => p.onToggleField(ch.fieldPath)}
                            />
                          </td>
                          <td>
                            <strong>${humanFieldPath(ch.fieldPath)}</strong>
                            ${
                              isOverwrite
                                ? html`<span
                                    class="badge badge-warn"
                                    style="margin-left:0.4rem;font-size:0.68rem"
                                    >Overwrite</span
                                  >`
                                : ''
                            }
                          </td>
                          <td style="color:var(--sm-text-muted)">
                            ${formatDiffValue(
                              ch.fieldPath,
                              ch.currentValue,
                              p.connectorLabels,
                              p.signalLabels,
                              p.unitSystem,
                              p.currency,
                              p.supplierLabels,
                              p.unitLabels,
                            )}
                          </td>
                          <td>
                            ${
                              isChecked
                                ? html`<strong>
                                    ${formatDiffValue(
                                      ch.fieldPath,
                                      ch.proposedValue,
                                      p.connectorLabels,
                                      p.signalLabels,
                                      p.unitSystem,
                                      p.currency,
                                      p.supplierLabels,
                                      p.unitLabels,
                                    )}
                                  </strong>`
                                : formatDiffValue(
                                    ch.fieldPath,
                                    ch.proposedValue,
                                    p.connectorLabels,
                                    p.signalLabels,
                                    p.unitSystem,
                                    p.currency,
                                    p.supplierLabels,
                                    p.unitLabels,
                                  )
                            }
                          </td>
                        </tr>
                      `;
                    })}
                  </tbody>
                </table>
              </div>
            `
          : ''
      }
      ${
        totalItems === 0
          ? html`<div style="font-size:0.84rem;color:var(--sm-text-muted)">
              No effective changes — this unit already matches the proposed values. You can reject
              this proposal.
            </div>`
          : ''
      }
      ${
        staged.length > 0
          ? html`
              <div style="display:flex;flex-direction:column;gap:0.4rem;margin-top:0.85rem">
                <div style="font-size:0.82rem;font-weight:600;color:var(--sm-text-muted)">
                  Proposed Unit Attachments (${staged.length})
                </div>
                ${staged.map((att) => {
                  const fileUrl = `/api/unit-enrichment-proposals/attachments/${encodeURIComponent(att.id)}/file`;
                  const isImg = att.mimeType.startsWith('image/');
                  return html`
                    <div
                      style="display:flex;align-items:center;gap:0.6rem;padding:0.45rem 0.6rem;border-radius:var(--sm-radius-sm);border:1px solid var(--sm-border);background:var(--sm-surface-2)"
                    >
                      <input
                        type="checkbox"
                        aria-label="Approve attachment ${att.filename}"
                        .checked=${p.selectedAttachments.has(att.id)}
                        @change=${() => p.onToggleAttachment(att.id)}
                      />
                      ${
                        isImg
                          ? html`<img
                              src=${fileUrl}
                              alt=${att.filename}
                              style="width:40px;height:40px;object-fit:cover;border-radius:4px;border:1px solid var(--sm-border)"
                            />`
                          : ''
                      }
                      <div style="flex:1;min-width:0">
                        <div style="font-size:0.86rem;font-weight:600">${att.filename}</div>
                        <div style="font-size:0.78rem;color:var(--sm-text-muted)">
                          ${formatAttachmentKind(att.kind)} ·
                          ${formatByteSize(att.byteSize)}${
                            att.sourceUrl ? ` · ${formatSourceHost(att.sourceUrl)}` : ''
                          }
                        </div>
                      </div>
                      <a
                        class="btn btn-sm"
                        href=${fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Preview
                      </a>
                    </div>
                  `;
                })}
              </div>
            `
          : ''
      }
    </section>
  `;
}

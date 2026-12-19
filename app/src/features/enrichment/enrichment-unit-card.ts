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
import { formatAttachmentKind } from '../../lib/format/status.js';
import { navigateTo } from '../../routing/router.js';
import {
  formatByteSize,
  formatDiffValue,
  formatSourceHost,
  humanFieldPath,
} from './enrichment-formatters.js';
import '@stagemanifest/ui/define/sm-tabs';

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
    <div class="enr-sub-block">
      <div class="enr-sub-heading">Proposed Attachments (${p.attachments.length})</div>
      <div class="table-wrap" tabindex="0">
        <table>
          <thead>
            <tr>
              <th scope="col" class="enr-check-col">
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
                    <div class="enr-att-cell">
                      ${
                        isRasterImageAttachmentKind(att.kind)
                          ? html`<img src=${previewUrl} alt="" class="enr-att-thumb-sm" />`
                          : ''
                      }
                      <div class="sm-min-w-0">
                        <strong>${att.filename}</strong>
                        ${
                          att.sourceUrl
                            ? html`<div class="sm-muted-xs">
                                Source:
                                <a
                                  href=${att.sourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  class="enr-source-link"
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
                      class="btn btn-sm enr-preview-btn"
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
    <div class="enr-filter-bar">
      <sm-tabs
        label="Proposal type"
        active-tab=${p.filterTab}
        .tabs=${[
          { id: 'all', label: `All (${totalCount})` },
          { id: 'models', label: `Models (${p.modelCount})` },
          { id: 'units', label: `Units (${p.unitCount})` },
          { id: 'creations', label: `New Creations (${creationCount})` },
        ]}
        @sm-tab-change=${(e: CustomEvent<{ tab: 'all' | 'models' | 'units' | 'creations' }>) =>
          p.onFilterChange(e.detail.tab)}
      ></sm-tabs>

      ${
        p.visibleCount > 0
          ? html`
              <div class="enr-row-wrap">
                <label class="sm-check-label">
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
      <div class="enr-card-head">
        <div class="enr-row-wrap">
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
          ${item.modelName ? html`<span class="sm-muted-sm"> ${item.modelName} </span>` : ''}
          ${isStale ? html`<span class="badge badge-warn">Stale (unit edited)</span>` : ''}
        </div>

        <div class="enr-row-actions">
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

      <p class="enr-source-line">
        ${item.proposal.sourceSummary ? `Source: ${item.proposal.sourceSummary}` : 'No source summary provided.'}
      </p>

      ${
        changes.length > 0
          ? html`
              <div class="table-wrap" tabindex="0">
                <table class="diff-table enr-unit-table">
                  <thead>
                    <tr>
                      <th scope="col" class="enr-check-col">
                        <input
                          type="checkbox"
                          aria-label="Select all fields for unit ${tagLabel}"
                          .checked=${allFieldsChecked}
                          .indeterminate=${p.selectedFields.size > 0 && !allFieldsChecked}
                          @change=${(e: Event) =>
                            p.onSetAllFields(allFields, (e.target as HTMLInputElement).checked)}
                        />
                      </th>
                      <th scope="col" class="enr-col-field">Unit Field</th>
                      <th scope="col" class="enr-col-current">Current</th>
                      <th scope="col" class="enr-col-proposed">Proposed</th>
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
                        <tr class=${isChecked ? '' : 'sm-dim'}>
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
                                ? html`<span class="badge badge-warn enr-overwrite-badge"
                                    >Overwrite</span
                                  >`
                                : ''
                            }
                          </td>
                          <td class="sm-muted">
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
          ? html`<div class="sm-muted-sm">
              No effective changes — this unit already matches the proposed values. You can reject
              this proposal.
            </div>`
          : ''
      }
      ${
        staged.length > 0
          ? html`
              <div class="enr-unit-att-list">
                <div class="enr-unit-att-heading">Proposed Unit Attachments (${staged.length})</div>
                ${staged.map((att) => {
                  const fileUrl = `/api/unit-enrichment-proposals/attachments/${encodeURIComponent(att.id)}/file`;
                  const isImg = att.mimeType.startsWith('image/');
                  return html`
                    <div class="enr-unit-att-row">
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
                              class="enr-unit-att-img"
                            />`
                          : ''
                      }
                      <div class="sm-flex-1 sm-min-w-0">
                        <div class="enr-unit-att-name">${att.filename}</div>
                        <div class="enr-unit-att-meta">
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

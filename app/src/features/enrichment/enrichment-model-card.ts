// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Model-level AI Enrichment Proposal diff card renderer for `<sm-enrichment-view>`. */

import type {
  AttachmentKind,
  EnrichmentDiffResult,
  EnrichmentProposal,
  StagedProposalAttachment,
  StagedProposalAttachmentKind,
  UnitSystem,
} from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import { formatAttachmentKind } from '../../lib/format/status.js';
import { navigateTo } from '../../routing/router.js';
import {
  formatByteSize,
  formatDiffValue,
  formatPortListLines,
  humanFieldPath,
} from './enrichment-formatters.js';
import { renderModelStagedAttachments } from './enrichment-unit-card.js';

/** Hydrated attachment reclassification row returned by `GET /api/enrichment/proposals`. */
export interface HydratedProposalReclassification {
  readonly attachmentId: string;
  readonly filename: string;
  readonly currentKind: AttachmentKind;
  readonly proposedKind: StagedProposalAttachmentKind;
  readonly mimeType: string;
  readonly byteSize: number;
}

/** Hydrated model proposal item returned by `GET /api/enrichment/proposals`. */
export interface ProposalRowItem {
  readonly proposal: EnrichmentProposal;
  readonly modelName: string | null;
  readonly diff: EnrichmentDiffResult | null;
  readonly stagedAttachments: readonly StagedProposalAttachment[];
  readonly reclassifications?: readonly HydratedProposalReclassification[];
}

function renderDiffCell(
  fieldPath: string,
  val: unknown,
  connectorLabels: ReadonlyMap<string, string>,
  signalLabels: ReadonlyMap<string, string>,
  unitSystem: UnitSystem,
  currency: string,
  emphasize: boolean,
  manufacturerLabels?: ReadonlyMap<string, string>,
  categoryLabels?: ReadonlyMap<string, string>,
) {
  if (emphasize && val === null) {
    return html`<span class="badge badge-danger sm-fw-600">Remove key</span>`;
  }
  if (fieldPath === 'manufacturerId' && typeof val === 'string') {
    const label = manufacturerLabels?.get(val) ?? val;
    return emphasize ? html`<strong>${label}</strong>` : label;
  }
  if (fieldPath === 'categoryId' && typeof val === 'string') {
    const label = categoryLabels?.get(val) ?? val;
    return emphasize ? html`<strong>${label}</strong>` : label;
  }
  if (fieldPath === 'ports') {
    const lines = formatPortListLines(val, connectorLabels, signalLabels);
    if (lines !== null) {
      if (lines.length === 0) return html`—`;
      return html`
        <ul class="enr-ports-list ${emphasize ? 'is-emphasized' : ''}">
          ${lines.map((line) => html`<li>${line}</li>`)}
        </ul>
      `;
    }
  }
  const text = formatDiffValue(fieldPath, val, connectorLabels, signalLabels, unitSystem, currency);
  return emphasize ? html`<strong>${text}</strong>` : text;
}

/** Renders a single Model-level AI Enrichment Proposal diff card. */
export function renderModelProposalCard(p: {
  readonly item: ProposalRowItem;
  readonly batchChecked: boolean;
  readonly selectedFields: ReadonlySet<string>;
  readonly selectedAttachments: ReadonlySet<string>;
  readonly selectedReclassifications: ReadonlySet<string>;
  readonly connectorLabels: ReadonlyMap<string, string>;
  readonly signalLabels: ReadonlyMap<string, string>;
  readonly manufacturerLabels?: ReadonlyMap<string, string>;
  readonly categoryLabels?: ReadonlyMap<string, string>;
  readonly unitSystem: UnitSystem;
  readonly currency: string;
  readonly fileUrlOf: (attId: string) => string;
  readonly onToggleBatch: (checked: boolean) => void;
  readonly onSetAllFields: (allFields: readonly string[], checked: boolean) => void;
  readonly onToggleField: (fieldPath: string) => void;
  readonly onSetAllAttachments: (allIds: readonly string[], checked: boolean) => void;
  readonly onToggleAttachment: (attId: string) => void;
  readonly onSetAllReclassifications: (allIds: readonly string[], checked: boolean) => void;
  readonly onToggleReclassification: (attId: string) => void;
  readonly onApprove: () => void;
  readonly onReject: () => void;
}): TemplateResult {
  const { item, selectedFields, selectedAttachments, selectedReclassifications } = p;
  const allFields = item.diff?.changes.map((c) => c.fieldPath) ?? [];
  const allAttIds = item.stagedAttachments.map((a) => a.id);
  const reclassifications = item.reclassifications ?? [];
  const allReclassIds = reclassifications.map((r) => r.attachmentId);
  const allFieldsChecked = allFields.length > 0 && selectedFields.size === allFields.length;
  const allReclassChecked =
    allReclassIds.length > 0 && selectedReclassifications.size === allReclassIds.length;
  const totalItems = allFields.length + allAttIds.length + allReclassIds.length;
  const selectedTotal =
    selectedFields.size + selectedAttachments.size + selectedReclassifications.size;
  const allSelected = totalItems > 0 && selectedTotal === totalItems;

  return html`
    <section class="card">
      <div class="enr-card-head">
        <div class="enr-row-wrap">
          <input
            type="checkbox"
            aria-label="Select model proposal ${item.modelName ?? item.proposal.modelId}"
            .checked=${p.batchChecked}
            @change=${(e: Event) => p.onToggleBatch((e.target as HTMLInputElement).checked)}
          />
          <span class="badge">Model</span>
          <button
            type="button"
            class="link-btn"
            @click=${() => navigateTo(`/models/${encodeURIComponent(item.proposal.modelId)}`)}
          >
            ${item.modelName ?? item.proposal.modelId}
          </button>
          ${
            item.diff?.isStale && allFields.length > 0
              ? html`<span class="badge badge-warning">Stale (edited since proposal)</span>`
              : ''
          }
        </div>
        <div class="enr-row-actions">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            ?disabled=${selectedTotal === 0}
            @click=${p.onApprove}
          >
            ${allSelected ? 'Approve All' : `Approve Selected (${selectedTotal} of ${totalItems})`}
          </button>
          <button type="button" class="btn btn-danger btn-sm" @click=${p.onReject}>Reject</button>
        </div>
      </div>
      <p class="enr-source-compact">
        ${item.proposal.sourceSummary || 'No source summary provided.'}
      </p>
      ${
        item.diff && item.diff.changes.length > 0
          ? html`
              <div class="table-wrap" tabindex="0">
                <table class="diff-table">
                  <thead>
                    <tr>
                      <th scope="col" class="enr-check-col">
                        <input
                          type="checkbox"
                          aria-label="Select all fields for ${item.modelName ?? item.proposal.modelId}"
                          .checked=${allFieldsChecked}
                          .indeterminate=${selectedFields.size > 0 && !allFieldsChecked}
                          @change=${(e: Event) =>
                            p.onSetAllFields(allFields, (e.target as HTMLInputElement).checked)}
                        />
                      </th>
                      <th scope="col">Field</th>
                      <th scope="col">Current</th>
                      <th scope="col">Proposed</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${item.diff.changes.map(
                      (c) => html`
                        <tr>
                          <td>
                            <input
                              type="checkbox"
                              aria-label="Approve ${humanFieldPath(c.fieldPath)}"
                              .checked=${selectedFields.has(c.fieldPath)}
                              @change=${() => p.onToggleField(c.fieldPath)}
                            />
                          </td>
                          <td>
                            <strong>${humanFieldPath(c.fieldPath)}</strong>
                            ${
                              c.fieldPath.startsWith('specs.custom.')
                                ? html`<div class="sm-muted-xs">Custom attribute</div>`
                                : ''
                            }
                          </td>
                          <td class=${c.proposedValue === null ? 'sm-line-through sm-muted' : ''}>
                            ${renderDiffCell(
                              c.fieldPath,
                              c.currentValue,
                              p.connectorLabels,
                              p.signalLabels,
                              p.unitSystem,
                              p.currency,
                              false,
                              p.manufacturerLabels,
                              p.categoryLabels,
                            )}
                          </td>
                          <td>
                            ${renderDiffCell(
                              c.fieldPath,
                              c.proposedValue,
                              p.connectorLabels,
                              p.signalLabels,
                              p.unitSystem,
                              p.currency,
                              true,
                              p.manufacturerLabels,
                              p.categoryLabels,
                            )}
                          </td>
                        </tr>
                      `,
                    )}
                  </tbody>
                </table>
              </div>
            `
          : ''
      }
      ${renderModelStagedAttachments({
        modelLabel: item.modelName ?? item.proposal.modelId,
        attachments: item.stagedAttachments,
        selectedAtts: selectedAttachments,
        fileUrlOf: p.fileUrlOf,
        onSetAll: (checked) => p.onSetAllAttachments(allAttIds, checked),
        onToggle: p.onToggleAttachment,
      })}
      ${
        reclassifications.length > 0
          ? html`
              <div class="enr-sub-block">
                <div class="enr-sub-heading">
                  Proposed Attachment Reclassifications (${reclassifications.length})
                </div>
                <div class="table-wrap" tabindex="0">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col" class="enr-check-col">
                          <input
                            type="checkbox"
                            aria-label="Select all attachment reclassifications for ${item.modelName ?? item.proposal.modelId}"
                            .checked=${allReclassChecked}
                            .indeterminate=${selectedReclassifications.size > 0 && !allReclassChecked}
                            @change=${(e: Event) =>
                              p.onSetAllReclassifications(
                                allReclassIds,
                                (e.target as HTMLInputElement).checked,
                              )}
                          />
                        </th>
                        <th scope="col">File</th>
                        <th scope="col">Current Type</th>
                        <th scope="col">Proposed Type</th>
                        <th scope="col">Size</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${reclassifications.map(
                        (r) => html`
                          <tr>
                            <td>
                              <input
                                type="checkbox"
                                aria-label="Reclassify ${r.filename}"
                                .checked=${selectedReclassifications.has(r.attachmentId)}
                                @change=${() => p.onToggleReclassification(r.attachmentId)}
                              />
                            </td>
                            <td>
                              <div class="enr-att-cell">
                                ${
                                  r.mimeType.startsWith('image/')
                                    ? html`<img
                                        src="/api/attachments/${encodeURIComponent(r.attachmentId)}/file"
                                        alt=""
                                        class="enr-att-thumb-md"
                                      />`
                                    : ''
                                }
                                <a
                                  href="/api/attachments/${encodeURIComponent(r.attachmentId)}/file"
                                  target="_blank"
                                  rel="noopener"
                                  class="enr-att-link"
                                >
                                  ${r.filename}
                                </a>
                              </div>
                            </td>
                            <td>
                              <span class="badge">${formatAttachmentKind(r.currentKind)}</span>
                            </td>
                            <td>
                              <span class="badge badge-info sm-fw-600">
                                ${formatAttachmentKind(r.proposedKind)}
                              </span>
                            </td>
                            <td class="tabular">${formatByteSize(r.byteSize)}</td>
                          </tr>
                        `,
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            `
          : ''
      }
    </section>
  `;
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Confirmation dialog renderers for `<sm-enrichment-view>`. */

import type { AppStateStore } from '@stagemanifest/state';
import { css, html, type TemplateResult } from 'lit';
import type { ProposalRowItem } from './sm-enrichment-model-card.js';
import type { UnitProposalRowItem } from './sm-enrichment-unit-card.js';

/** Responsive diff-table styles for `<sm-enrichment-view>`. */
export const enrichmentViewCss = css`
  @media (max-width: 640px) {
    .diff-table thead {
      display: none;
    }
    .diff-table tr {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      padding: 0.6rem;
      border-bottom: 1px solid var(--sm-border);
    }
    .diff-table td {
      border: none;
      padding: 0.1rem 0;
    }
  }
`;

/** Renders stale-overwrite, reject, and batch-reject confirmation dialogs. */
export function renderEnrichmentConfirmDialogs(p: {
  readonly confirmStaleApprove: { readonly item: ProposalRowItem } | null;
  readonly confirmRejectItem: ProposalRowItem | null;
  readonly confirmStaleUnitApprove: { readonly item: UnitProposalRowItem } | null;
  readonly confirmRejectUnit: UnitProposalRowItem | null;
  readonly confirmBatchReject: boolean;
  readonly selectedBatchCount: number;
  readonly onCancelStale: () => void;
  readonly onConfirmStale: () => void;
  readonly onCancelReject: () => void;
  readonly onConfirmReject: () => void;
  readonly onCancelStaleUnit: () => void;
  readonly onConfirmStaleUnit: () => void;
  readonly onCancelRejectUnit: () => void;
  readonly onConfirmRejectUnit: () => void;
  readonly onCancelBatchReject: () => void;
  readonly onConfirmBatchReject: () => void;
}): TemplateResult {
  return html`
    <sm-confirm-dialog
      heading="Overwrite Newer Manual Edits?"
      message=${
        p.confirmStaleApprove
          ? `"${p.confirmStaleApprove.item.modelName ?? p.confirmStaleApprove.item.proposal.modelId}" was edited after this AI proposal was generated. Force-apply the selected fields anyway?`
          : ''
      }
      confirm-label="Force Approve"
      danger
      ?open=${p.confirmStaleApprove !== null}
      @sm-cancel=${p.onCancelStale}
      @sm-confirm=${p.onConfirmStale}
    ></sm-confirm-dialog>
    <sm-confirm-dialog
      heading="Reject Enrichment Proposal?"
      message=${
        p.confirmRejectItem
          ? `Reject proposed updates for "${p.confirmRejectItem.modelName ?? p.confirmRejectItem.proposal.modelId}"?`
          : ''
      }
      confirm-label="Reject"
      danger
      ?open=${p.confirmRejectItem !== null}
      @sm-cancel=${p.onCancelReject}
      @sm-confirm=${p.onConfirmReject}
    ></sm-confirm-dialog>
    <sm-confirm-dialog
      heading="Overwrite Newer Manual Unit Edits?"
      message=${
        p.confirmStaleUnitApprove
          ? `Unit "${p.confirmStaleUnitApprove.item.unitAssetTag ?? p.confirmStaleUnitApprove.item.proposal.unitId}" was edited after this AI proposal was generated. Force-apply the selected overrides anyway?`
          : ''
      }
      confirm-label="Force Approve"
      danger
      ?open=${p.confirmStaleUnitApprove !== null}
      @sm-cancel=${p.onCancelStaleUnit}
      @sm-confirm=${p.onConfirmStaleUnit}
    ></sm-confirm-dialog>
    <sm-confirm-dialog
      heading="Reject Unit Enrichment Proposal?"
      message=${
        p.confirmRejectUnit
          ? `Reject proposed updates for unit "${p.confirmRejectUnit.unitAssetTag ?? p.confirmRejectUnit.proposal.unitId}"?`
          : ''
      }
      confirm-label="Reject"
      danger
      ?open=${p.confirmRejectUnit !== null}
      @sm-cancel=${p.onCancelRejectUnit}
      @sm-confirm=${p.onConfirmRejectUnit}
    ></sm-confirm-dialog>
    <sm-confirm-dialog
      heading="Reject Selected Proposals?"
      message=${`Reject ${p.selectedBatchCount} selected enrichment proposal${p.selectedBatchCount === 1 ? '' : 's'} and discard any staged attachments?`}
      confirm-label="Reject Selected"
      danger
      ?open=${p.confirmBatchReject}
      @sm-cancel=${p.onCancelBatchReject}
      @sm-confirm=${p.onConfirmBatchReject}
    ></sm-confirm-dialog>
  `;
}

/**
 * Chunks large batch-review selections into 100-item slices so approving or rejecting
 * 100+ selected enrichment proposals succeeds smoothly without hitting per-request limits.
 */
export async function executeChunkedBatchReview(
  store: AppStateStore,
  p: {
    readonly action: 'approve' | 'reject';
    readonly modelProposalIds: readonly string[];
    readonly unitProposalIds: readonly string[];
    readonly selectedFieldsById: Readonly<Record<string, Set<string>>>;
    readonly selectedAttachmentsById: Readonly<Record<string, Set<string>>>;
    readonly selectedReclassificationsById: Readonly<Record<string, Set<string>>>;
  },
): Promise<{
  readonly approvedCount: number;
  readonly rejectedCount: number;
  readonly skippedStaleIds: readonly string[];
}> {
  const toArr = (ids: readonly string[], m: Readonly<Record<string, Set<string>>>) =>
    Object.fromEntries(ids.filter((id) => m[id]).map((id) => [id, [...m[id]!]]));
  const CHUNK = 100;
  let approvedCount = 0;
  let rejectedCount = 0;
  const skippedStaleIds: string[] = [];
  const totalLen = Math.max(p.modelProposalIds.length, p.unitProposalIds.length);
  for (let i = 0; i < totalLen; i += CHUNK) {
    const mChunk = p.modelProposalIds.slice(i, i + CHUNK);
    const uChunk = p.unitProposalIds.slice(i, i + CHUNK);
    const ids = [...mChunk, ...uChunk];
    const res = await store.client.batchReviewEnrichmentProposals({
      action: p.action,
      modelProposalIds: mChunk,
      unitProposalIds: uChunk,
      ...(p.action === 'approve'
        ? {
            selectedFieldsByProposalId: toArr(ids, p.selectedFieldsById),
            selectedAttachmentIdsByProposalId: toArr(ids, p.selectedAttachmentsById),
            selectedReclassificationIdsByProposalId: toArr(ids, p.selectedReclassificationsById),
          }
        : {}),
    });
    approvedCount += res.approvedCount;
    rejectedCount += res.rejectedCount;
    skippedStaleIds.push(...res.skippedStaleIds);
  }
  return { approvedCount, rejectedCount, skippedStaleIds };
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Confirmation dialog renderers for `<sm-enrichment-view>`. */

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

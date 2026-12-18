// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Chunked batch-review API orchestration for `<sm-enrichment-view>`. */

import type { AppStateStore } from '@stagemanifest/state';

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
    const res = await store.client.enrichment.batchReviewEnrichmentProposals({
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

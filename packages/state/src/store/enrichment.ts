// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Store-scoped AI enrichment & creation proposal actions with slice invalidation. */

import type {
  ApproveBulkStockProposalInput,
  ApproveModelCreationInput,
  ApproveUnitCreationInput,
} from '../api-requests.js';
import type { StoreDomainContext } from './context.js';

/** Domain facade for model/unit enrichment and creation-proposal review workflows. */
export class StoreEnrichmentActions {
  private readonly ctx: StoreDomainContext;

  constructor(ctx: StoreDomainContext) {
    this.ctx = ctx;
  }

  public listEnrichmentProposals(status = 'pending') {
    return this.ctx.client.enrichment.listEnrichmentProposals(status);
  }

  public async approveEnrichmentProposal(
    id: string,
    approvedFields: readonly string[],
    forceStale = false,
    approvedAttachmentIds?: readonly string[],
    approvedReclassificationIds?: readonly string[],
  ) {
    const res = await this.ctx.client.enrichment.approveEnrichmentProposal(
      id,
      approvedFields,
      forceStale,
      approvedAttachmentIds,
      approvedReclassificationIds,
    );
    await this.ctx.refresh('models', 'units', 'enrichmentCount');
    return res;
  }

  public async rejectEnrichmentProposal(id: string): Promise<void> {
    await this.ctx.client.enrichment.rejectEnrichmentProposal(id);
    await this.ctx.refresh('models', 'units', 'enrichmentCount');
  }

  public listUnitEnrichmentProposals(status = 'pending') {
    return this.ctx.client.enrichment.listUnitEnrichmentProposals(status);
  }

  public async approveUnitEnrichmentProposal(
    id: string,
    approvedFields: readonly string[],
    forceStale = false,
    approvedAttachmentIds?: readonly string[],
  ) {
    const res = await this.ctx.client.enrichment.approveUnitEnrichmentProposal(
      id,
      approvedFields,
      forceStale,
      approvedAttachmentIds,
    );
    await this.ctx.refresh('models', 'units', 'enrichmentCount');
    return res;
  }

  public async rejectUnitEnrichmentProposal(id: string): Promise<void> {
    await this.ctx.client.enrichment.rejectUnitEnrichmentProposal(id);
    await this.ctx.refresh('models', 'units', 'enrichmentCount');
  }

  public async batchReviewEnrichmentProposals(body: {
    readonly action: 'approve' | 'reject';
    readonly modelProposalIds: readonly string[];
    readonly unitProposalIds: readonly string[];
    readonly selectedFieldsByProposalId?: Readonly<Record<string, readonly string[]>>;
    readonly selectedAttachmentIdsByProposalId?: Readonly<Record<string, readonly string[]>>;
    readonly selectedReclassificationIdsByProposalId?: Readonly<Record<string, readonly string[]>>;
  }) {
    const res = await this.ctx.client.enrichment.batchReviewEnrichmentProposals(body);
    await this.ctx.refresh('models', 'units', 'enrichmentCount');
    return res;
  }

  public listCreationProposals(status = 'pending') {
    return this.ctx.client.enrichment.listCreationProposals(status);
  }

  public async approveModelCreationProposal(id: string, body: ApproveModelCreationInput = {}) {
    const res = await this.ctx.client.enrichment.approveModelCreationProposal(id, body);
    await this.ctx.refresh('models', 'units', 'bulkStock', 'kits', 'enrichmentCount');
    return res;
  }

  public async retargetModelCreationProposal(id: string, targetModelId: string) {
    const res = await this.ctx.client.enrichment.retargetModelCreationProposal(id, targetModelId);
    await this.ctx.refresh('models', 'units', 'bulkStock', 'kits', 'enrichmentCount');
    return res;
  }

  public async rejectModelCreationProposal(id: string, cascadeReject = false): Promise<void> {
    await this.ctx.client.enrichment.rejectModelCreationProposal(id, cascadeReject);
    await this.ctx.refresh('models', 'units', 'bulkStock', 'kits', 'enrichmentCount');
  }

  public async approveUnitCreationProposal(id: string, body: ApproveUnitCreationInput = {}) {
    const res = await this.ctx.client.enrichment.approveUnitCreationProposal(id, body);
    await this.ctx.refresh('models', 'units', 'bulkStock', 'kits', 'enrichmentCount');
    return res;
  }

  public async rejectUnitCreationProposal(id: string): Promise<void> {
    await this.ctx.client.enrichment.rejectUnitCreationProposal(id);
    await this.ctx.refresh('models', 'units', 'bulkStock', 'kits', 'enrichmentCount');
  }

  public async approveBulkStockProposal(id: string, body: ApproveBulkStockProposalInput = {}) {
    const res = await this.ctx.client.enrichment.approveBulkStockProposal(id, body);
    await this.ctx.refresh('models', 'units', 'bulkStock', 'kits', 'enrichmentCount');
    return res;
  }

  public async rejectBulkStockProposal(id: string): Promise<void> {
    await this.ctx.client.enrichment.rejectBulkStockProposal(id);
    await this.ctx.refresh('models', 'units', 'bulkStock', 'kits', 'enrichmentCount');
  }

  public async approveKitProposal(id: string) {
    const res = await this.ctx.client.enrichment.approveKitProposal(id);
    await this.ctx.refresh('models', 'units', 'bulkStock', 'kits', 'enrichmentCount');
    return res;
  }

  public async rejectKitProposal(id: string) {
    const res = await this.ctx.client.enrichment.rejectKitProposal(id);
    await this.ctx.refresh('models', 'units', 'bulkStock', 'kits', 'enrichmentCount');
    return res;
  }
}

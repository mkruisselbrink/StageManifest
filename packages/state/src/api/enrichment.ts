// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** AI/MCP enrichment review and creation proposal REST endpoints. */

import type {
  AssetUnit,
  Attachment,
  AttachmentKind,
  BulkStock,
  BulkStockProposal,
  DuplicateModelMatch,
  EnrichmentDiffResult,
  EnrichmentProposal,
  ItemModel,
  Kit,
  KitItem,
  KitProposal,
  ModelCreationProposal,
  StagedModelCreationAttachment,
  StagedProposalAttachment,
  StagedProposalAttachmentKind,
  StagedUnitCreationAttachment,
  StagedUnitProposalAttachment,
  UnitCreationProposal,
  UnitEnrichmentDiffResult,
  UnitEnrichmentProposal,
} from '@stagemanifest/core';
import type {
  ApproveBulkStockProposalInput,
  ApproveModelCreationInput,
  ApproveUnitCreationInput,
} from '../api-requests.js';
import type { ApiTransport } from './transport.js';

/** Composed AI enrichment and creation-proposal API client. */
export class EnrichmentApi {
  private readonly transport: ApiTransport;

  constructor(transport: ApiTransport) {
    this.transport = transport;
  }

  public getPendingEnrichmentCount(): Promise<{
    readonly count: number;
    readonly modelCount: number;
    readonly unitCount: number;
    readonly creationModelCount: number;
    readonly creationUnitCount: number;
    readonly creationBulkCount: number;
  }> {
    return this.transport.request('GET', '/api/enrichment/pending-count');
  }

  public listEnrichmentProposals(status = 'pending'): Promise<{
    readonly proposals: readonly {
      readonly proposal: EnrichmentProposal;
      readonly modelName: string | null;
      readonly diff: EnrichmentDiffResult | null;
      readonly stagedAttachments: readonly StagedProposalAttachment[];
      readonly reclassifications?: readonly {
        readonly attachmentId: string;
        readonly filename: string;
        readonly currentKind: AttachmentKind;
        readonly proposedKind: StagedProposalAttachmentKind;
        readonly mimeType: string;
        readonly byteSize: number;
      }[];
    }[];
  }> {
    return this.transport.request(
      'GET',
      `/api/enrichment/proposals?status=${encodeURIComponent(status)}`,
    );
  }

  public approveEnrichmentProposal(
    id: string,
    approvedFields: readonly string[],
    forceStale = false,
    approvedAttachmentIds?: readonly string[],
    approvedReclassificationIds?: readonly string[],
  ): Promise<{ readonly model: ItemModel; readonly attachments: readonly Attachment[] }> {
    return this.transport.request(
      'POST',
      `/api/enrichment/proposals/${encodeURIComponent(id)}/approve`,
      {
        approvedFields,
        ...(approvedAttachmentIds !== undefined ? { approvedAttachmentIds } : {}),
        ...(approvedReclassificationIds !== undefined ? { approvedReclassificationIds } : {}),
        forceStale,
      },
    );
  }

  public rejectEnrichmentProposal(id: string): Promise<void> {
    return this.transport.request(
      'POST',
      `/api/enrichment/proposals/${encodeURIComponent(id)}/reject`,
    );
  }

  public listUnitEnrichmentProposals(status = 'pending'): Promise<{
    readonly proposals: readonly {
      readonly proposal: UnitEnrichmentProposal;
      readonly unitAssetTag: string | null;
      readonly unitName: string | null;
      readonly modelId: string | null;
      readonly modelName: string | null;
      readonly diff: UnitEnrichmentDiffResult | null;
      readonly stagedAttachments: readonly StagedUnitProposalAttachment[];
    }[];
  }> {
    return this.transport.request(
      'GET',
      `/api/unit-enrichment-proposals?status=${encodeURIComponent(status)}`,
    );
  }

  public approveUnitEnrichmentProposal(
    id: string,
    approvedFields: readonly string[],
    forceStale = false,
    approvedAttachmentIds?: readonly string[],
  ): Promise<{ readonly unit: AssetUnit; readonly attachments: readonly Attachment[] }> {
    return this.transport.request(
      'POST',
      `/api/unit-enrichment-proposals/${encodeURIComponent(id)}/approve`,
      {
        approvedFields,
        ...(approvedAttachmentIds !== undefined ? { approvedAttachmentIds } : {}),
        forceStale,
      },
    );
  }

  public rejectUnitEnrichmentProposal(id: string): Promise<void> {
    return this.transport.request(
      'POST',
      `/api/unit-enrichment-proposals/${encodeURIComponent(id)}/reject`,
    );
  }

  public batchReviewEnrichmentProposals(body: {
    readonly action: 'approve' | 'reject';
    readonly modelProposalIds: readonly string[];
    readonly unitProposalIds: readonly string[];
    readonly selectedFieldsByProposalId?: Readonly<Record<string, readonly string[]>>;
    readonly selectedAttachmentIdsByProposalId?: Readonly<Record<string, readonly string[]>>;
    readonly selectedReclassificationIdsByProposalId?: Readonly<Record<string, readonly string[]>>;
  }): Promise<{
    readonly approvedCount: number;
    readonly rejectedCount: number;
    readonly skippedStaleIds: readonly string[];
  }> {
    return this.transport.request('POST', '/api/enrichment-proposals/batch-review', body);
  }

  public listCreationProposals(status = 'pending'): Promise<{
    readonly modelProposals: readonly {
      readonly proposal: ModelCreationProposal;
      readonly stagedAttachments: readonly StagedModelCreationAttachment[];
      readonly possibleExistingModels: readonly DuplicateModelMatch[];
      readonly linkedUnitCount: number;
      readonly linkedBulkCount: number;
    }[];
    readonly unitProposals: readonly {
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
    }[];
    readonly bulkProposals: readonly {
      readonly proposal: BulkStockProposal;
      readonly model: {
        readonly id: string;
        readonly name: string;
        readonly categoryId: string;
      } | null;
      readonly linkedModelProposal: { readonly id: string; readonly name: string } | null;
    }[];
    readonly kitProposals: readonly {
      readonly proposal: KitProposal;
      readonly existingKit: {
        readonly id: string;
        readonly name: string;
        readonly description: string;
      } | null;
      readonly existingItems: readonly {
        readonly modelId: string;
        readonly modelName: string;
        readonly quantity: number;
        readonly pinnedUnitId: string | null;
        readonly pinnedUnitTag: string | null;
        readonly notes: string;
      }[];
      readonly resolvedItems: readonly {
        readonly modelId: string;
        readonly modelName: string;
        readonly quantity: number;
        readonly pinnedUnitId: string | null;
        readonly pinnedUnitTag: string | null;
        readonly notes: string;
      }[];
    }[];
  }> {
    return this.transport.request(
      'GET',
      `/api/creation-proposals?status=${encodeURIComponent(status)}`,
    );
  }

  public approveModelCreationProposal(
    id: string,
    body: ApproveModelCreationInput = {},
  ): Promise<{
    readonly model: ItemModel;
    readonly attachments: readonly Attachment[];
    readonly createdUnits: readonly AssetUnit[];
    readonly updatedBulkStock: readonly BulkStock[];
  }> {
    return this.transport.request(
      'POST',
      `/api/model-creation-proposals/${encodeURIComponent(id)}/approve`,
      body,
    );
  }

  public retargetModelCreationProposal(
    id: string,
    targetModelId: string,
  ): Promise<{
    readonly targetModelId: string;
    readonly retargetedUnits: number;
    readonly retargetedBulks: number;
  }> {
    return this.transport.request(
      'POST',
      `/api/model-creation-proposals/${encodeURIComponent(id)}/retarget`,
      { targetModelId },
    );
  }

  public rejectModelCreationProposal(id: string, cascadeReject = false): Promise<void> {
    return this.transport.request(
      'POST',
      `/api/model-creation-proposals/${encodeURIComponent(id)}/reject`,
      { cascadeReject },
    );
  }

  public approveUnitCreationProposal(
    id: string,
    body: ApproveUnitCreationInput = {},
  ): Promise<{
    readonly units: readonly AssetUnit[];
    readonly attachments: readonly Attachment[];
  }> {
    return this.transport.request(
      'POST',
      `/api/unit-creation-proposals/${encodeURIComponent(id)}/approve`,
      body,
    );
  }

  public rejectUnitCreationProposal(id: string): Promise<void> {
    return this.transport.request(
      'POST',
      `/api/unit-creation-proposals/${encodeURIComponent(id)}/reject`,
    );
  }

  public approveBulkStockProposal(
    id: string,
    body: ApproveBulkStockProposalInput = {},
  ): Promise<{ readonly bulkStock: BulkStock }> {
    return this.transport.request(
      'POST',
      `/api/bulk-stock-proposals/${encodeURIComponent(id)}/approve`,
      body,
    );
  }

  public rejectBulkStockProposal(id: string): Promise<void> {
    return this.transport.request(
      'POST',
      `/api/bulk-stock-proposals/${encodeURIComponent(id)}/reject`,
    );
  }

  public approveKitProposal(id: string): Promise<{
    readonly proposal: KitProposal;
    readonly kit: Kit;
    readonly items: readonly KitItem[];
  }> {
    return this.transport.request('POST', `/api/kit-proposals/${encodeURIComponent(id)}/approve`);
  }

  public rejectKitProposal(id: string): Promise<{ readonly proposal: KitProposal }> {
    return this.transport.request('POST', `/api/kit-proposals/${encodeURIComponent(id)}/reject`);
  }
}

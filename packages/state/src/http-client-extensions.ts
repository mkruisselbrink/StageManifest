// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Typed Stage Plot, AI Enrichment, Wireless RF, and Valuation HTTP client methods
 * inherited by `StageManifestClient`.
 */

import type {
  AssetUnit,
  Attachment,
  AttachmentKind,
  AutoTagFormat,
  BulkStock,
  BulkStockProposal,
  DuplicateModelMatch,
  EnrichmentDiffResult,
  EnrichmentProposal,
  InventoryValuationReport,
  ItemModel,
  Kit,
  KitItem,
  KitProposal,
  ModelCreationProposal,
  RfBandGroup,
  RfOverlapCluster,
  ShareLinkAccessLogRecord,
  ShareLinkRecord,
  ShareLinkScope,
  ShareLinkTargetKind,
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
  BulkEditModelsResult,
  BulkEditUnitsResult,
  EventStagePlotsResponse,
  ModelMergePreview,
  ModelMergeResult,
} from './api-types.js';
import { ApiTransportBase } from './http-client-base.js';

/** Extension base class providing Stage Plot, Enrichment, RF, and Valuation endpoints. */
export class ApiExtensionsBase extends ApiTransportBase {
  // Event Stage Plots
  public getEventStagePlots(eventId: string): Promise<EventStagePlotsResponse> {
    return this.request('GET', `/api/events/${encodeURIComponent(eventId)}/stage-plots`);
  }
  public saveEventStagePlot(
    eventId: string,
    actId: string,
    body: Record<string, unknown>,
  ): Promise<EventStagePlotsResponse> {
    return this.request(
      'PUT',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}/stage-plot`,
      body,
    );
  }
  public deleteEventStagePlot(eventId: string, actId: string): Promise<void> {
    return this.request(
      'DELETE',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}/stage-plot`,
    );
  }
  public importWssToStagePlot(
    eventId: string,
    actId: string,
    projectJson?: string,
  ): Promise<EventStagePlotsResponse & { readonly importedCount: number }> {
    return this.request(
      'POST',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}/stage-plot/import-wss`,
      projectJson ? { projectJson } : {},
    );
  }

  // Enrichment, RF, Valuation
  public getPendingEnrichmentCount(): Promise<{
    readonly count: number;
    readonly modelCount: number;
    readonly unitCount: number;
    readonly creationModelCount: number;
    readonly creationUnitCount: number;
    readonly creationBulkCount: number;
  }> {
    return this.request('GET', '/api/enrichment/pending-count');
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
    return this.request('GET', `/api/enrichment/proposals?status=${encodeURIComponent(status)}`);
  }
  public approveEnrichmentProposal(
    id: string,
    approvedFields: readonly string[],
    forceStale = false,
    approvedAttachmentIds?: readonly string[],
    approvedReclassificationIds?: readonly string[],
  ): Promise<{ readonly model: ItemModel; readonly attachments: readonly Attachment[] }> {
    return this.request('POST', `/api/enrichment/proposals/${encodeURIComponent(id)}/approve`, {
      approvedFields,
      ...(approvedAttachmentIds !== undefined ? { approvedAttachmentIds } : {}),
      ...(approvedReclassificationIds !== undefined ? { approvedReclassificationIds } : {}),
      forceStale,
    });
  }
  public rejectEnrichmentProposal(id: string): Promise<void> {
    return this.request('POST', `/api/enrichment/proposals/${encodeURIComponent(id)}/reject`);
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
    return this.request(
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
    return this.request(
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
    return this.request('POST', `/api/unit-enrichment-proposals/${encodeURIComponent(id)}/reject`);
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
    return this.request('POST', '/api/enrichment-proposals/batch-review', body);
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
    return this.request('GET', `/api/creation-proposals?status=${encodeURIComponent(status)}`);
  }
  public approveModelCreationProposal(
    id: string,
    body: Record<string, unknown> = {},
  ): Promise<{
    readonly model: ItemModel;
    readonly attachments: readonly Attachment[];
    readonly createdUnits: readonly AssetUnit[];
    readonly updatedBulkStock: readonly BulkStock[];
  }> {
    return this.request(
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
    return this.request(
      'POST',
      `/api/model-creation-proposals/${encodeURIComponent(id)}/retarget`,
      {
        targetModelId,
      },
    );
  }
  public rejectModelCreationProposal(id: string, cascadeReject = false): Promise<void> {
    return this.request('POST', `/api/model-creation-proposals/${encodeURIComponent(id)}/reject`, {
      cascadeReject,
    });
  }
  public approveUnitCreationProposal(
    id: string,
    body: Record<string, unknown> = {},
  ): Promise<{
    readonly units: readonly AssetUnit[];
    readonly attachments: readonly Attachment[];
  }> {
    return this.request(
      'POST',
      `/api/unit-creation-proposals/${encodeURIComponent(id)}/approve`,
      body,
    );
  }
  public rejectUnitCreationProposal(id: string): Promise<void> {
    return this.request('POST', `/api/unit-creation-proposals/${encodeURIComponent(id)}/reject`);
  }
  public approveBulkStockProposal(
    id: string,
    body: Record<string, unknown> = {},
  ): Promise<{ readonly bulkStock: BulkStock }> {
    return this.request(
      'POST',
      `/api/bulk-stock-proposals/${encodeURIComponent(id)}/approve`,
      body,
    );
  }
  public rejectBulkStockProposal(id: string): Promise<void> {
    return this.request('POST', `/api/bulk-stock-proposals/${encodeURIComponent(id)}/reject`);
  }
  public approveKitProposal(id: string): Promise<{
    readonly proposal: KitProposal;
    readonly kit: Kit;
    readonly items: readonly KitItem[];
  }> {
    return this.request('POST', `/api/kit-proposals/${encodeURIComponent(id)}/approve`);
  }
  public rejectKitProposal(id: string): Promise<{ readonly proposal: KitProposal }> {
    return this.request('POST', `/api/kit-proposals/${encodeURIComponent(id)}/reject`);
  }
  public getRfOverview(): Promise<{
    readonly groups: readonly RfBandGroup[];
    readonly overlaps?: readonly RfOverlapCluster[];
  }> {
    return this.request('GET', '/api/rf/overview');
  }
  public getValuation(eventId?: string): Promise<{
    readonly currency: string;
    readonly valuation: InventoryValuationReport;
    readonly eventValuation: {
      readonly totalPurchaseCostCents: number;
      readonly totalReplacementValueCents: number;
      readonly missingCostCount: number;
    } | null;
  }> {
    const q = eventId ? `?eventId=${encodeURIComponent(eventId)}` : '';
    return this.request('GET', `/api/valuation${q}`);
  }
  public updateSettings(input: {
    readonly companyName?: string | null;
    readonly autoTagFormat?: Partial<AutoTagFormat>;
  }): Promise<{ readonly companyName: string | null; readonly autoTagFormat: AutoTagFormat }> {
    return this.request('PATCH', '/api/settings', input);
  }

  // Transactional Model Merge & Targeted Bulk Edit
  public previewModelMerge(
    sourceModelId: string,
    targetModelId: string,
  ): Promise<{ readonly preview: ModelMergePreview }> {
    return this.request(
      'GET',
      `/api/models/${encodeURIComponent(sourceModelId)}/merge-preview?targetId=${encodeURIComponent(targetModelId)}`,
    );
  }
  public mergeModel(
    sourceModelId: string,
    body: { readonly targetModelId: string; readonly fillBlankSpecs?: boolean },
  ): Promise<ModelMergeResult> {
    return this.request('POST', `/api/models/${encodeURIComponent(sourceModelId)}/merge`, body);
  }
  public bulkEditUnits(body: {
    readonly unitIds: readonly string[];
    readonly status?: string;
    readonly specOverridesPatch?: Record<string, unknown>;
    readonly appendNote?: string;
  }): Promise<BulkEditUnitsResult> {
    return this.request('POST', '/api/units/bulk-edit', body);
  }
  public bulkEditModels(body: {
    readonly modelIds: readonly string[];
    readonly categoryId?: string;
    readonly manufacturerId?: string | null;
    readonly applyCategoryDefaultPorts?: boolean;
  }): Promise<BulkEditModelsResult> {
    return this.request('POST', '/api/models/bulk-edit', body);
  }

  // Shareable & Revocable Read-Only Links
  public listShareLinks(
    eventId?: string,
  ): Promise<{ readonly shareLinks: readonly ShareLinkRecord[] }> {
    const q = eventId ? `?eventId=${encodeURIComponent(eventId)}` : '';
    return this.request('GET', `/api/share-links${q}`);
  }
  public createShareLink(body: {
    readonly label: string;
    readonly targetKind: ShareLinkTargetKind;
    readonly eventId?: string | null;
    readonly actId?: string | null;
    readonly scope?: ShareLinkScope;
    readonly expiresAt?: string | null;
  }): Promise<{ readonly shareLink: ShareLinkRecord }> {
    return this.request('POST', '/api/share-links', body);
  }
  public updateShareLink(
    id: string,
    body: {
      readonly label?: string;
      readonly scope?: ShareLinkScope;
      readonly expiresAt?: string | null;
    },
  ): Promise<{ readonly shareLink: ShareLinkRecord }> {
    return this.request('PATCH', `/api/share-links/${encodeURIComponent(id)}`, body);
  }
  public revokeShareLink(id: string): Promise<{ readonly shareLink: ShareLinkRecord }> {
    return this.request('POST', `/api/share-links/${encodeURIComponent(id)}/revoke`);
  }
  public deleteShareLink(id: string): Promise<void> {
    return this.request('DELETE', `/api/share-links/${encodeURIComponent(id)}`);
  }
  public getShareLinkLogs(
    id: string,
  ): Promise<{ readonly logs: readonly ShareLinkAccessLogRecord[] }> {
    return this.request('GET', `/api/share-links/${encodeURIComponent(id)}/logs`);
  }
  public fetchPublicShare(token: string, section?: string): Promise<Record<string, unknown>> {
    const q = section ? `?section=${encodeURIComponent(section)}` : '';
    return this.request('GET', `/api/share/${encodeURIComponent(token)}${q}`);
  }
}

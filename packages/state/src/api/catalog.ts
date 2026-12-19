// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Catalog model, merge, bulk-edit, RF overview, and valuation REST endpoints. */

import type {
  InventoryValuationReport,
  ItemModel,
  RfBandGroup,
  RfOverlapCluster,
} from '@stagemanifest/core';
import type {
  BulkEditModelsResult,
  ModelDetailResponse,
  ModelMergePreview,
  ModelMergeResult,
} from '../api-types.js';
import type { CreateModelInput, UpdateModelInput } from '../api-requests.js';
import type { ApiTransport } from './transport.js';

/** Composed catalog, RF, and valuation API client. */
export class CatalogApi {
  private readonly transport: ApiTransport;

  constructor(transport: ApiTransport) {
    this.transport = transport;
  }

  public listModels(query = ''): Promise<{ readonly models: readonly ItemModel[] }> {
    return this.transport.request('GET', `/api/models${query ? `?${query}` : ''}`);
  }

  public getModel(id: string): Promise<ModelDetailResponse> {
    return this.transport.request('GET', `/api/models/${encodeURIComponent(id)}`);
  }

  public createModel(body: CreateModelInput): Promise<{ readonly model: ItemModel }> {
    return this.transport.request('POST', '/api/models', body);
  }

  public updateModel(id: string, body: UpdateModelInput): Promise<{ readonly model: ItemModel }> {
    return this.transport.request('PATCH', `/api/models/${encodeURIComponent(id)}`, body);
  }

  public deleteModel(id: string): Promise<unknown> {
    return this.transport.request('DELETE', `/api/models/${encodeURIComponent(id)}`);
  }

  public previewModelMerge(
    sourceModelId: string,
    targetModelId: string,
  ): Promise<{ readonly preview: ModelMergePreview }> {
    return this.transport.request(
      'GET',
      `/api/models/${encodeURIComponent(sourceModelId)}/merge-preview?targetId=${encodeURIComponent(targetModelId)}`,
    );
  }

  public mergeModel(
    sourceModelId: string,
    body: { readonly targetModelId: string; readonly fillBlankSpecs?: boolean },
  ): Promise<ModelMergeResult> {
    return this.transport.request(
      'POST',
      `/api/models/${encodeURIComponent(sourceModelId)}/merge`,
      body,
    );
  }

  public bulkEditModels(body: {
    readonly modelIds: readonly string[];
    readonly categoryId?: string;
    readonly manufacturerId?: string | null;
    readonly applyCategoryDefaultPorts?: boolean;
  }): Promise<BulkEditModelsResult> {
    return this.transport.request('POST', '/api/models/bulk-edit', body);
  }

  public getRfOverview(): Promise<{
    readonly groups: readonly RfBandGroup[];
    readonly overlaps?: readonly RfOverlapCluster[];
  }> {
    return this.transport.request('GET', '/api/rf/overview');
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
    return this.transport.request('GET', `/api/valuation${q}`);
  }
}

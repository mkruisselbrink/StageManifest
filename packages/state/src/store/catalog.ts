// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Store-scoped catalog model, merge, RF overview, and valuation actions. */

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
import type { StoreDomainContext } from './context.js';

/** Domain facade for catalog models, merges, RF analysis, and inventory valuation. */
export class StoreCatalogActions {
  private readonly ctx: StoreDomainContext;

  constructor(ctx: StoreDomainContext) {
    this.ctx = ctx;
  }

  public getModel(id: string): Promise<ModelDetailResponse> {
    return this.ctx.client.catalog.getModel(id);
  }

  public async createModel(body: CreateModelInput): Promise<{ readonly model: ItemModel }> {
    const res = await this.ctx.client.catalog.createModel(body);
    await this.ctx.refresh('models');
    return res;
  }

  public async updateModel(
    id: string,
    body: UpdateModelInput,
  ): Promise<{ readonly model: ItemModel }> {
    const res = await this.ctx.client.catalog.updateModel(id, body);
    await this.ctx.refresh('models');
    return res;
  }

  public async deleteModel(id: string): Promise<unknown> {
    const res = await this.ctx.client.catalog.deleteModel(id);
    await this.ctx.refresh('models', 'units', 'bulkStock', 'kits');
    return res;
  }

  public previewModelMerge(
    sourceModelId: string,
    targetModelId: string,
  ): Promise<{ readonly preview: ModelMergePreview }> {
    return this.ctx.client.catalog.previewModelMerge(sourceModelId, targetModelId);
  }

  public async mergeModel(
    sourceModelId: string,
    body: { readonly targetModelId: string; readonly fillBlankSpecs?: boolean },
  ): Promise<ModelMergeResult> {
    const res = await this.ctx.client.catalog.mergeModel(sourceModelId, body);
    await this.ctx.refresh('models', 'units', 'bulkStock', 'kits');
    return res;
  }

  public async bulkEditModels(body: {
    readonly modelIds: readonly string[];
    readonly categoryId?: string;
    readonly manufacturerId?: string | null;
    readonly applyCategoryDefaultPorts?: boolean;
  }): Promise<BulkEditModelsResult> {
    const res = await this.ctx.client.catalog.bulkEditModels(body);
    await this.ctx.refresh('models');
    return res;
  }

  public getRfOverview(): Promise<{
    readonly groups: readonly RfBandGroup[];
    readonly overlaps?: readonly RfOverlapCluster[];
  }> {
    return this.ctx.client.catalog.getRfOverview();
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
    return this.ctx.client.catalog.getValuation(eventId);
  }
}

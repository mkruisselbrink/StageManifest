// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Store-scoped units, bulk stock, kits, issues, activity, and attachment actions. */

import type {
  AcousticProfileSummary,
  ActivityLog,
  AssetUnit,
  Attachment,
  AttachmentKind,
  BulkStock,
  IssueSeverity,
  IssueStatus,
  Kit,
  KitItem,
  UnitIssue,
  UnitStatus,
} from '@stagemanifest/core';
import type { BulkEditUnitsResult, UnitDetailResponse } from '../api-types.js';
import type {
  CreateKitInput,
  CreateUnitInput,
  TransferBulkStockInput,
  UpdateKitInput,
  UpdateUnitInput,
  UpsertBulkStockInput,
} from '../api-requests.js';
import type { StoreDomainContext } from './context.js';

/** Domain facade for serialized assets, bulk stock, kits, issues, activity, and attachments. */
export class StoreUnitsActions {
  private readonly ctx: StoreDomainContext;

  constructor(ctx: StoreDomainContext) {
    this.ctx = ctx;
  }

  public getNextAssetTag(): Promise<{ readonly nextAssetTag: string }> {
    return this.ctx.client.units.getNextAssetTag();
  }

  public getUnit(idOrTag: string): Promise<UnitDetailResponse> {
    return this.ctx.client.units.getUnit(idOrTag);
  }

  public async createUnit(body: CreateUnitInput): Promise<{ readonly unit: AssetUnit }> {
    const res = await this.ctx.client.units.createUnit(body);
    await this.ctx.refresh('units');
    return res;
  }

  public async updateUnit(
    id: string,
    body: UpdateUnitInput,
    opts: { readonly refresh?: boolean } = {},
  ): Promise<{ readonly unit: AssetUnit }> {
    const res = await this.ctx.client.units.updateUnit(id, body);
    if (opts.refresh !== false) await this.ctx.refresh('units');
    return res;
  }

  public async batchMoveUnits(
    unitIds: ReadonlySet<string>,
    mode: 'location' | 'container',
    targetId: string,
  ): Promise<number> {
    let updated = 0;
    try {
      for (const id of unitIds) {
        if (mode === 'container' && id === targetId) continue;
        await this.ctx.client.units.updateUnit(
          id,
          mode === 'location'
            ? { parentUnitId: null, mountKind: null, homeLocationId: targetId }
            : { parentUnitId: targetId, mountKind: 'stored', homeLocationId: null },
        );
        updated += 1;
      }
      return updated;
    } finally {
      if (updated > 0) await this.ctx.refresh('units');
    }
  }

  public async batchUpdateUnitsStatus(
    unitIds: ReadonlySet<string>,
    status: UnitStatus,
  ): Promise<number> {
    let updated = 0;
    try {
      for (const id of unitIds) {
        await this.ctx.client.units.updateUnit(id, { status });
        updated += 1;
      }
      return updated;
    } finally {
      if (updated > 0) await this.ctx.refresh('units');
    }
  }

  public async deleteUnit(id: string): Promise<void> {
    await this.ctx.client.units.deleteUnit(id);
    await this.ctx.refresh('units', 'issues');
  }

  public async bulkEditUnits(body: {
    readonly unitIds: readonly string[];
    readonly status?: string;
    readonly specOverridesPatch?: Record<string, unknown>;
    readonly appendNote?: string;
  }): Promise<BulkEditUnitsResult> {
    const res = await this.ctx.client.units.bulkEditUnits(body);
    await this.ctx.refresh('units');
    return res;
  }

  public async upsertBulkStock(
    body: UpsertBulkStockInput,
  ): Promise<{ readonly bulkStock: BulkStock }> {
    const res = await this.ctx.client.units.upsertBulkStock(body);
    await this.ctx.refresh('units', 'bulkStock');
    return res;
  }

  public async deleteBulkStock(id: string): Promise<void> {
    await this.ctx.client.units.deleteBulkStock(id);
    await this.ctx.refresh('units', 'bulkStock');
  }

  public async transferBulkStock(body: TransferBulkStockInput): Promise<unknown> {
    const res = await this.ctx.client.units.transferBulkStock(body);
    await this.ctx.refresh('units', 'bulkStock');
    return res;
  }

  public async createKit(
    body: CreateKitInput,
  ): Promise<{ readonly kit: Kit; readonly items: readonly KitItem[] }> {
    const res = await this.ctx.client.units.createKit(body);
    await this.ctx.refresh('kits');
    return res;
  }

  public async updateKit(
    id: string,
    body: UpdateKitInput,
  ): Promise<{ readonly kit: Kit; readonly items: readonly KitItem[] }> {
    const res = await this.ctx.client.units.updateKit(id, body);
    await this.ctx.refresh('kits');
    return res;
  }

  public async deleteKit(id: string): Promise<void> {
    await this.ctx.client.units.deleteKit(id);
    await this.ctx.refresh('kits');
  }

  public listIssues(query = '') {
    return this.ctx.client.units.listIssues(query);
  }

  public async createIssue(body: {
    readonly unitId: string;
    readonly title: string;
    readonly description?: string;
    readonly severity?: IssueSeverity;
    readonly reportedEventId?: string | null;
    readonly markNeedsRepair?: boolean;
  }): Promise<{ readonly issue: UnitIssue }> {
    const res = await this.ctx.client.units.createIssue(body);
    await this.ctx.refresh('issues', 'units');
    return res;
  }

  public async updateIssue(
    id: string,
    body: {
      readonly status?: IssueStatus;
      readonly resolutionNotes?: string;
      readonly severity?: IssueSeverity;
      readonly markUnitAvailable?: boolean;
    },
  ): Promise<{ readonly issue: UnitIssue }> {
    const res = await this.ctx.client.units.updateIssue(id, body);
    await this.ctx.refresh('issues', 'units');
    return res;
  }

  public listActivity(query = ''): Promise<{ readonly activity: readonly ActivityLog[] }> {
    return this.ctx.client.units.listActivity(query);
  }

  public async uploadAttachment(
    entityType: 'model' | 'unit' | 'event',
    entityId: string,
    kind: AttachmentKind,
    filename: string,
    data: Uint8Array,
    contentType = 'application/octet-stream',
  ): Promise<{ readonly attachment: Attachment }> {
    const res = await this.ctx.client.units.uploadAttachment(
      entityType,
      entityId,
      kind,
      filename,
      data,
      contentType,
    );
    await this.ctx.refresh('models', 'units', 'bulkStock');
    return res;
  }

  public async updateAttachment(
    id: string,
    body: {
      readonly kind?: AttachmentKind;
      readonly acousticSummary?: AcousticProfileSummary;
    },
  ): Promise<{ readonly attachment: Attachment }> {
    const res = await this.ctx.client.units.updateAttachment(id, body);
    await this.ctx.refresh('models', 'units', 'bulkStock');
    return res;
  }

  public async reclassifyAttachment(
    id: string,
    kind: AttachmentKind,
  ): Promise<{ readonly attachment: Attachment }> {
    return this.updateAttachment(id, { kind });
  }

  public async deleteAttachment(id: string): Promise<void> {
    await this.ctx.client.units.deleteAttachment(id);
    await this.ctx.refresh('models', 'units', 'bulkStock');
  }
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Serialized units, bulk stock, kits, issues, activity, and attachment REST endpoints. */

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
import type { ApiTransport } from './transport.js';

/** Composed inventory units, bulk stock, kits, issues, and attachments API client. */
export class UnitsApi {
  private readonly transport: ApiTransport;

  constructor(transport: ApiTransport) {
    this.transport = transport;
  }

  public getNextAssetTag(): Promise<{ readonly nextAssetTag: string }> {
    return this.transport.request('GET', '/api/units/next-tag');
  }

  public listUnits(query = ''): Promise<{ readonly units: readonly AssetUnit[] }> {
    return this.transport.request('GET', `/api/units${query ? `?${query}` : ''}`);
  }

  public getUnit(idOrTag: string): Promise<UnitDetailResponse> {
    return this.transport.request('GET', `/api/units/${encodeURIComponent(idOrTag)}`);
  }

  public createUnit(body: CreateUnitInput): Promise<{ readonly unit: AssetUnit }> {
    return this.transport.request('POST', '/api/units', body);
  }

  public updateUnit(id: string, body: UpdateUnitInput): Promise<{ readonly unit: AssetUnit }> {
    return this.transport.request('PATCH', `/api/units/${encodeURIComponent(id)}`, body);
  }

  public deleteUnit(id: string): Promise<void> {
    return this.transport.request('DELETE', `/api/units/${encodeURIComponent(id)}`);
  }

  public bulkEditUnits(body: {
    readonly unitIds: readonly string[];
    readonly status?: string;
    readonly specOverridesPatch?: Record<string, unknown>;
    readonly appendNote?: string;
  }): Promise<BulkEditUnitsResult> {
    return this.transport.request('POST', '/api/units/bulk-edit', body);
  }

  public listBulkStock(modelId?: string): Promise<{ readonly bulkStock: readonly BulkStock[] }> {
    const q = modelId ? `?modelId=${encodeURIComponent(modelId)}` : '';
    return this.transport.request('GET', `/api/bulk-stock${q}`);
  }

  public upsertBulkStock(body: UpsertBulkStockInput): Promise<{ readonly bulkStock: BulkStock }> {
    return this.transport.request('PUT', '/api/bulk-stock', body);
  }

  public deleteBulkStock(id: string): Promise<void> {
    return this.transport.request('DELETE', `/api/bulk-stock/${encodeURIComponent(id)}`);
  }

  public transferBulkStock(body: TransferBulkStockInput): Promise<unknown> {
    return this.transport.request('POST', '/api/bulk-stock/transfer', body);
  }

  public listKits(): Promise<{
    readonly kits: readonly Kit[];
    readonly kitItems: readonly KitItem[];
  }> {
    return this.transport.request('GET', '/api/kits');
  }

  public createKit(
    body: CreateKitInput,
  ): Promise<{ readonly kit: Kit; readonly items: readonly KitItem[] }> {
    return this.transport.request('POST', '/api/kits', body);
  }

  public updateKit(
    id: string,
    body: UpdateKitInput,
  ): Promise<{ readonly kit: Kit; readonly items: readonly KitItem[] }> {
    return this.transport.request('PATCH', `/api/kits/${encodeURIComponent(id)}`, body);
  }

  public deleteKit(id: string): Promise<void> {
    return this.transport.request('DELETE', `/api/kits/${encodeURIComponent(id)}`);
  }

  public listIssues(query = ''): Promise<{
    readonly issues: readonly UnitIssue[];
    readonly affectedEventsByUnitId?: Readonly<
      Record<
        string,
        readonly {
          readonly id: string;
          readonly name: string;
          readonly startAt: string;
          readonly status: string;
        }[]
      >
    >;
  }> {
    return this.transport.request('GET', `/api/issues${query ? `?${query}` : ''}`);
  }

  public createIssue(body: {
    readonly unitId: string;
    readonly title: string;
    readonly description?: string;
    readonly severity?: IssueSeverity;
    readonly reportedEventId?: string | null;
    readonly markNeedsRepair?: boolean;
  }): Promise<{ readonly issue: UnitIssue }> {
    return this.transport.request('POST', '/api/issues', body);
  }

  public updateIssue(
    id: string,
    body: {
      readonly status?: IssueStatus;
      readonly resolutionNotes?: string;
      readonly severity?: IssueSeverity;
      readonly markUnitAvailable?: boolean;
    },
  ): Promise<{ readonly issue: UnitIssue }> {
    return this.transport.request('PATCH', `/api/issues/${encodeURIComponent(id)}`, body);
  }

  public listActivity(query = ''): Promise<{ readonly activity: readonly ActivityLog[] }> {
    return this.transport.request('GET', `/api/activity${query ? `?${query}` : ''}`);
  }

  public uploadAttachment(
    entityType: 'model' | 'unit' | 'event',
    entityId: string,
    kind: AttachmentKind,
    filename: string,
    data: Uint8Array,
    contentType = 'application/octet-stream',
  ): Promise<{ readonly attachment: Attachment }> {
    const plural = entityType === 'model' ? 'models' : entityType === 'unit' ? 'units' : 'events';
    const qs = new URLSearchParams({ kind, filename }).toString();
    return this.transport.request(
      'POST',
      `/api/${plural}/${encodeURIComponent(entityId)}/attachments?${qs}`,
      undefined,
      { data, contentType },
    );
  }

  public updateAttachment(
    id: string,
    body: {
      readonly kind?: AttachmentKind;
      readonly acousticSummary?: AcousticProfileSummary;
    },
  ): Promise<{ readonly attachment: Attachment }> {
    return this.transport.request('PATCH', `/api/attachments/${encodeURIComponent(id)}`, body);
  }

  public reclassifyAttachment(
    id: string,
    kind: AttachmentKind,
  ): Promise<{ readonly attachment: Attachment }> {
    return this.updateAttachment(id, { kind });
  }

  public deleteAttachment(id: string): Promise<void> {
    return this.transport.request('DELETE', `/api/attachments/${encodeURIComponent(id)}`);
  }
}

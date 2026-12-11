// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Typed, zero-dependency HTTP client for the StageManifest REST API.
 * Sends `credentials: 'include'` and `X-StageManifest-Request: 1` on mutating requests.
 */

import type {
  ActivityLog,
  ApiTokenSummary,
  AssetUnit,
  Attachment,
  AttachmentKind,
  BulkStock,
  Category,
  ContainerOverrideAction,
  EnrichmentDiffResult,
  EnrichmentProposal,
  EventConflict,
  EventContainerOverride,
  EventItem,
  EventItemSource,
  EventKind,
  EventReadinessReport,
  EventRequirementOverride,
  EventStatus,
  EventUnitAssignment,
  InventoryValuationReport,
  IssueSeverity,
  IssueStatus,
  ItemModel,
  Kit,
  KitItem,
  Location,
  Manufacturer,
  RfBandGroup,
  StageEvent,
  Supplier,
  TokenScope,
  UnitIssue,
  UserSummary,
  WssProjectExportResult,
} from '@stagemanifest/core';
import {
  ApiError,
  type AuthMeResponse,
  type ClientOptions,
  type EventDetailResponse,
  type ModelDetailResponse,
  type OfflineEventBundle,
  type UnitDetailResponse,
} from './api-types.js';
import { ApiTransportBase } from './http-client-base.js';

export {
  ApiError,
  type AuthMeResponse,
  type ClientOptions,
  type EventDetailResponse,
  type ModelDetailResponse,
  type OfflineEventBundle,
  type UnitDetailResponse,
};

/** Typed REST API client for StageManifest. */
export class StageManifestClient extends ApiTransportBase {
  // Auth & Tokens
  public getMe(): Promise<AuthMeResponse> {
    return this.request<AuthMeResponse>('GET', '/api/auth/me');
  }
  public login(email: string, password: string): Promise<{ readonly user: UserSummary }> {
    return this.request('POST', '/api/auth/login', { email, password });
  }
  public logout(): Promise<void> {
    return this.request('POST', '/api/auth/logout');
  }
  public changePassword(currentPassword: string, newPassword: string): Promise<void> {
    return this.request('POST', '/api/auth/password', { currentPassword, newPassword });
  }
  public listTokens(): Promise<{ readonly tokens: readonly ApiTokenSummary[] }> {
    return this.request('GET', '/api/tokens');
  }
  public createToken(input: {
    readonly name: string;
    readonly scopes: readonly TokenScope[];
    readonly expiresAt?: string | null;
  }): Promise<{ readonly id: string; readonly token: string; readonly tokenPrefix: string }> {
    return this.request('POST', '/api/tokens', input);
  }
  public revokeToken(id: string): Promise<void> {
    return this.request('DELETE', `/api/tokens/${encodeURIComponent(id)}`);
  }

  // Taxonomy
  public listCategories(): Promise<{ readonly categories: readonly Category[] }> {
    return this.request('GET', '/api/categories');
  }
  public createCategory(body: Record<string, unknown>): Promise<{ readonly category: Category }> {
    return this.request('POST', '/api/categories', body);
  }
  public updateCategory(
    id: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly category: Category }> {
    return this.request('PATCH', `/api/categories/${encodeURIComponent(id)}`, body);
  }
  public deleteCategory(id: string): Promise<void> {
    return this.request('DELETE', `/api/categories/${encodeURIComponent(id)}`);
  }
  public listManufacturers(): Promise<{ readonly manufacturers: readonly Manufacturer[] }> {
    return this.request('GET', '/api/manufacturers');
  }
  public createManufacturer(
    body: Record<string, unknown>,
  ): Promise<{ readonly manufacturer: Manufacturer }> {
    return this.request('POST', '/api/manufacturers', body);
  }
  public updateManufacturer(
    id: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly manufacturer: Manufacturer }> {
    return this.request('PATCH', `/api/manufacturers/${encodeURIComponent(id)}`, body);
  }
  public deleteManufacturer(id: string): Promise<void> {
    return this.request('DELETE', `/api/manufacturers/${encodeURIComponent(id)}`);
  }
  public listSuppliers(): Promise<{ readonly suppliers: readonly Supplier[] }> {
    return this.request('GET', '/api/suppliers');
  }
  public createSupplier(body: Record<string, unknown>): Promise<{ readonly supplier: Supplier }> {
    return this.request('POST', '/api/suppliers', body);
  }
  public updateSupplier(
    id: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly supplier: Supplier }> {
    return this.request('PATCH', `/api/suppliers/${encodeURIComponent(id)}`, body);
  }
  public deleteSupplier(id: string): Promise<void> {
    return this.request('DELETE', `/api/suppliers/${encodeURIComponent(id)}`);
  }
  public listLocations(): Promise<{ readonly locations: readonly Location[] }> {
    return this.request('GET', '/api/locations');
  }
  public createLocation(body: Record<string, unknown>): Promise<{ readonly location: Location }> {
    return this.request('POST', '/api/locations', body);
  }
  public updateLocation(
    id: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly location: Location }> {
    return this.request('PATCH', `/api/locations/${encodeURIComponent(id)}`, body);
  }
  public deleteLocation(id: string, mergeBulkIntoLocationId?: string): Promise<void> {
    const q = mergeBulkIntoLocationId
      ? `?mergeBulkIntoLocationId=${encodeURIComponent(mergeBulkIntoLocationId)}`
      : '';
    return this.request('DELETE', `/api/locations/${encodeURIComponent(id)}${q}`);
  }

  // Models & Units
  public listModels(query = ''): Promise<{ readonly models: readonly ItemModel[] }> {
    return this.request('GET', `/api/models${query ? `?${query}` : ''}`);
  }
  public getModel(id: string): Promise<ModelDetailResponse> {
    return this.request('GET', `/api/models/${encodeURIComponent(id)}`);
  }
  public createModel(body: Record<string, unknown>): Promise<{ readonly model: ItemModel }> {
    return this.request('POST', '/api/models', body);
  }
  public updateModel(
    id: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly model: ItemModel }> {
    return this.request('PATCH', `/api/models/${encodeURIComponent(id)}`, body);
  }
  public deleteModel(id: string): Promise<unknown> {
    return this.request('DELETE', `/api/models/${encodeURIComponent(id)}`);
  }

  public getNextAssetTag(): Promise<{ readonly nextAssetTag: string }> {
    return this.request('GET', '/api/units/next-tag');
  }
  public listUnits(query = ''): Promise<{ readonly units: readonly AssetUnit[] }> {
    return this.request('GET', `/api/units${query ? `?${query}` : ''}`);
  }
  public getUnit(idOrTag: string): Promise<UnitDetailResponse> {
    return this.request('GET', `/api/units/${encodeURIComponent(idOrTag)}`);
  }
  public createUnit(body: Record<string, unknown>): Promise<{ readonly unit: AssetUnit }> {
    return this.request('POST', '/api/units', body);
  }
  public updateUnit(
    id: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly unit: AssetUnit }> {
    return this.request('PATCH', `/api/units/${encodeURIComponent(id)}`, body);
  }
  public deleteUnit(id: string): Promise<void> {
    return this.request('DELETE', `/api/units/${encodeURIComponent(id)}`);
  }

  // Bulk Stock, Kits, Issues, Activity, Attachments
  public listBulkStock(modelId?: string): Promise<{ readonly bulkStock: readonly BulkStock[] }> {
    const q = modelId ? `?modelId=${encodeURIComponent(modelId)}` : '';
    return this.request('GET', `/api/bulk-stock${q}`);
  }
  public upsertBulkStock(
    body: Record<string, unknown>,
  ): Promise<{ readonly bulkStock: BulkStock }> {
    return this.request('PUT', '/api/bulk-stock', body);
  }
  public transferBulkStock(body: Record<string, unknown>): Promise<unknown> {
    return this.request('POST', '/api/bulk-stock/transfer', body);
  }
  public mergeBulkStock(
    sourceBulkStockId: string,
    targetBulkStockId: string,
  ): Promise<{ readonly bulkStock: BulkStock }> {
    return this.request('POST', '/api/bulk-stock/merge', {
      sourceBulkStockId,
      targetBulkStockId,
    });
  }
  public listKits(): Promise<{
    readonly kits: readonly Kit[];
    readonly kitItems: readonly KitItem[];
  }> {
    return this.request('GET', '/api/kits');
  }
  public createKit(
    body: Record<string, unknown>,
  ): Promise<{ readonly kit: Kit; readonly items: readonly KitItem[] }> {
    return this.request('POST', '/api/kits', body);
  }
  public updateKit(
    id: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly kit: Kit; readonly items: readonly KitItem[] }> {
    return this.request('PATCH', `/api/kits/${encodeURIComponent(id)}`, body);
  }
  public deleteKit(id: string): Promise<void> {
    return this.request('DELETE', `/api/kits/${encodeURIComponent(id)}`);
  }

  public listIssues(query = ''): Promise<{ readonly issues: readonly UnitIssue[] }> {
    return this.request('GET', `/api/issues${query ? `?${query}` : ''}`);
  }
  public createIssue(body: {
    readonly unitId: string;
    readonly title: string;
    readonly description?: string;
    readonly severity?: IssueSeverity;
    readonly reportedEventId?: string | null;
    readonly markNeedsRepair?: boolean;
  }): Promise<{ readonly issue: UnitIssue }> {
    return this.request('POST', '/api/issues', body);
  }
  public updateIssue(
    id: string,
    body: {
      readonly status?: IssueStatus;
      readonly resolutionNotes?: string;
      readonly severity?: IssueSeverity;
    },
  ): Promise<{ readonly issue: UnitIssue }> {
    return this.request('PATCH', `/api/issues/${encodeURIComponent(id)}`, body);
  }

  public listActivity(query = ''): Promise<{ readonly activity: readonly ActivityLog[] }> {
    return this.request('GET', `/api/activity${query ? `?${query}` : ''}`);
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
    return this.request(
      'POST',
      `/api/${plural}/${encodeURIComponent(entityId)}/attachments?${qs}`,
      undefined,
      { data, contentType },
    );
  }
  public deleteAttachment(id: string): Promise<void> {
    return this.request('DELETE', `/api/attachments/${encodeURIComponent(id)}`);
  }

  // Events, Readiness, Conflicts, WSS, Offline Bundle
  public listEvents(): Promise<{ readonly events: readonly StageEvent[] }> {
    return this.request('GET', '/api/events');
  }
  public getEvent(id: string): Promise<EventDetailResponse> {
    return this.request('GET', `/api/events/${encodeURIComponent(id)}`);
  }
  public createEvent(body: {
    readonly name: string;
    readonly eventKind?: EventKind;
    readonly venue?: string;
    readonly client?: string;
    readonly startAt: string;
    readonly endAt: string;
    readonly notes?: string;
    readonly crewNotes?: string;
  }): Promise<{ readonly event: StageEvent }> {
    return this.request('POST', '/api/events', body);
  }
  public updateEvent(
    id: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly event: StageEvent }> {
    return this.request('PATCH', `/api/events/${encodeURIComponent(id)}`, body);
  }
  public duplicateEvent(
    id: string,
    body: { readonly name?: string; readonly startAt?: string; readonly endAt?: string } = {},
  ): Promise<{ readonly event: StageEvent }> {
    return this.request('POST', `/api/events/${encodeURIComponent(id)}/duplicate`, body);
  }
  public transitionEvent(
    id: string,
    body: {
      readonly targetStatus: EventStatus;
      readonly confirmIncomplete?: boolean;
      readonly markUnreturnedMissing?: boolean;
    },
  ): Promise<{ readonly event: StageEvent }> {
    return this.request('POST', `/api/events/${encodeURIComponent(id)}/transition`, body);
  }
  public addEventItem(
    eventId: string,
    body: {
      readonly modelId: string;
      readonly quantity?: number;
      readonly source?: EventItemSource;
      readonly pinnedUnitId?: string | null;
      readonly notes?: string;
    },
  ): Promise<{ readonly item: EventItem }> {
    return this.request('POST', `/api/events/${encodeURIComponent(eventId)}/items`, body);
  }
  public updateEventItem(
    eventId: string,
    itemId: string,
    body: {
      readonly quantity?: number;
      readonly packedQuantity?: number;
      readonly returnedQuantity?: number;
      readonly sourceBulkStockId?: string | null;
      readonly notes?: string;
    },
  ): Promise<{ readonly item: EventItem }> {
    return this.request(
      'PATCH',
      `/api/events/${encodeURIComponent(eventId)}/items/${encodeURIComponent(itemId)}`,
      body,
    );
  }
  public deleteEventItem(eventId: string, itemId: string): Promise<void> {
    return this.request(
      'DELETE',
      `/api/events/${encodeURIComponent(eventId)}/items/${encodeURIComponent(itemId)}`,
    );
  }
  public applyKitToEvent(
    eventId: string,
    kitId: string,
  ): Promise<{ readonly appliedCount: number }> {
    return this.request('POST', `/api/events/${encodeURIComponent(eventId)}/apply-kit`, { kitId });
  }
  public addEventAssignment(
    eventId: string,
    body: {
      readonly unitId: string;
      readonly eventItemId?: string;
      readonly packed?: boolean;
      readonly overrideBlockingIssue?: boolean;
    },
  ): Promise<{ readonly assignment: EventUnitAssignment }> {
    return this.request('POST', `/api/events/${encodeURIComponent(eventId)}/assignments`, body);
  }
  public updateEventAssignment(
    eventId: string,
    assignmentId: string,
    body: {
      readonly packed?: boolean;
      readonly returned?: boolean;
      readonly overrideBlockingIssue?: boolean;
    },
  ): Promise<{ readonly assignment: EventUnitAssignment }> {
    return this.request(
      'PATCH',
      `/api/events/${encodeURIComponent(eventId)}/assignments/${encodeURIComponent(assignmentId)}`,
      body,
    );
  }
  public deleteEventAssignment(eventId: string, assignmentId: string): Promise<void> {
    return this.request(
      'DELETE',
      `/api/events/${encodeURIComponent(eventId)}/assignments/${encodeURIComponent(assignmentId)}`,
    );
  }
  public setContainerOverride(
    eventId: string,
    body: {
      readonly targetUnitId?: string | null;
      readonly targetBulkStockId?: string | null;
      readonly action: ContainerOverrideAction;
      readonly replacementUnitId?: string | null;
      readonly reason?: string;
    },
  ): Promise<{ readonly override: EventContainerOverride }> {
    return this.request(
      'PUT',
      `/api/events/${encodeURIComponent(eventId)}/container-overrides`,
      body,
    );
  }
  public deleteContainerOverride(eventId: string, overrideId: string): Promise<void> {
    return this.request(
      'DELETE',
      `/api/events/${encodeURIComponent(eventId)}/container-overrides/${encodeURIComponent(overrideId)}`,
    );
  }
  public getEventReadiness(eventId: string): Promise<{ readonly readiness: EventReadinessReport }> {
    return this.request('GET', `/api/events/${encodeURIComponent(eventId)}/readiness`);
  }
  public setWaiver(
    eventId: string,
    kind: string,
    waivedQuantity: number,
    reason = '',
  ): Promise<{ readonly waiver: EventRequirementOverride }> {
    return this.request(
      'PUT',
      `/api/events/${encodeURIComponent(eventId)}/waivers/${encodeURIComponent(kind)}`,
      { waivedQuantity, reason },
    );
  }
  public deleteWaiver(eventId: string, kind: string): Promise<void> {
    return this.request(
      'DELETE',
      `/api/events/${encodeURIComponent(eventId)}/waivers/${encodeURIComponent(kind)}`,
    );
  }
  public getEventConflicts(
    eventId: string,
  ): Promise<{ readonly conflicts: readonly EventConflict[] }> {
    return this.request('GET', `/api/events/${encodeURIComponent(eventId)}/conflicts`);
  }
  public importWssProject(
    eventId: string,
    projectJson: string,
    mapping?: Record<string, string>,
  ): Promise<{
    readonly projectName: string;
    readonly added: readonly unknown[];
    readonly unmapped: readonly unknown[];
  }> {
    return this.request('POST', `/api/events/${encodeURIComponent(eventId)}/wss-import`, {
      projectJson,
      mapping,
    });
  }
  public exportWssProject(
    eventId: string,
    includeMonitors = false,
  ): Promise<WssProjectExportResult> {
    return this.request(
      'GET',
      `/api/events/${encodeURIComponent(eventId)}/wss-export?includeMonitors=${includeMonitors}`,
    );
  }
  public getOfflineEventBundle(eventId: string): Promise<OfflineEventBundle> {
    return this.request('GET', `/api/offline/event-bundle/${encodeURIComponent(eventId)}`);
  }

  // Enrichment, RF, Valuation
  public listEnrichmentProposals(status = 'pending'): Promise<{
    readonly proposals: readonly {
      readonly proposal: EnrichmentProposal;
      readonly modelName: string | null;
      readonly diff: EnrichmentDiffResult | null;
    }[];
  }> {
    return this.request('GET', `/api/enrichment/proposals?status=${encodeURIComponent(status)}`);
  }
  public approveEnrichmentProposal(
    id: string,
    approvedFields: readonly string[],
    forceStale = false,
  ): Promise<{ readonly model: ItemModel }> {
    return this.request('POST', `/api/enrichment/proposals/${encodeURIComponent(id)}/approve`, {
      approvedFields,
      forceStale,
    });
  }
  public rejectEnrichmentProposal(id: string): Promise<void> {
    return this.request('POST', `/api/enrichment/proposals/${encodeURIComponent(id)}/reject`);
  }
  public getRfOverview(): Promise<{ readonly groups: readonly RfBandGroup[] }> {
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
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Store-scoped events, packing, assignments, overrides, waivers, WSS, and stage plot actions. */

import type {
  ContainerOverrideAction,
  EmbedAppKind,
  EmbedReadinessStatus,
  EmbeddedDocumentRecord,
  EmbeddedDocumentSummaryResponse,
  EventConflict,
  EventContainerOverride,
  EventEmbedContextResponse,
  EventItem,
  EventItemSource,
  EventKind,
  EventReadinessReport,
  EventRequirementOverride,
  EventStatus,
  EventUnitAssignment,
  StageEvent,
  UnitBindingMode,
  WssProjectExportResult,
} from '@stagemanifest/core';
import type {
  EventDetailResponse,
  EventReadinessPatchSummary,
  EventReadinessStagePlotSummary,
  EventStagePlotsResponse,
} from '../api-types.js';
import type {
  CreateEmbeddedDocumentInput,
  SaveEmbeddedDocumentInput,
  SaveStagePlotInput,
  UpdateEmbeddedSummaryInput,
  UpdateEventInput,
} from '../api-requests.js';
import type { StoreDomainContext } from './context.js';

/** Domain facade for event lifecycle, pack lists, assignments, waivers, WSS, and stage plots. */
export class StoreEventsActions {
  private readonly ctx: StoreDomainContext;

  constructor(ctx: StoreDomainContext) {
    this.ctx = ctx;
  }

  public getEvent(id: string): Promise<EventDetailResponse> {
    return this.ctx.client.events.getEvent(id);
  }

  public async createEvent(body: {
    readonly name: string;
    readonly eventKind?: EventKind;
    readonly venue?: string;
    readonly address?: string;
    readonly client?: string;
    readonly contactName?: string;
    readonly contactPhone?: string;
    readonly startAt: string;
    readonly endAt: string;
    readonly notes?: string;
    readonly crewNotes?: string;
  }): Promise<{ readonly event: StageEvent }> {
    const res = await this.ctx.client.events.createEvent(body);
    await this.ctx.refresh('events');
    return res;
  }

  public async updateEvent(
    id: string,
    body: UpdateEventInput,
  ): Promise<{ readonly event: StageEvent }> {
    const res = await this.ctx.client.events.updateEvent(id, body);
    await this.ctx.refresh('events');
    return res;
  }

  public async duplicateEvent(
    id: string,
    body: { readonly name?: string; readonly startAt?: string; readonly endAt?: string } = {},
  ): Promise<{ readonly event: StageEvent }> {
    const res = await this.ctx.client.events.duplicateEvent(id, body);
    await this.ctx.refresh('events');
    return res;
  }

  public async transitionEvent(
    id: string,
    body: {
      readonly targetStatus: EventStatus;
      readonly confirmIncomplete?: boolean;
      readonly markUnreturnedMissing?: boolean;
      readonly deductUnreturnedBulk?: boolean;
    },
  ): Promise<{ readonly event: StageEvent }> {
    const res = await this.ctx.client.events.transitionEvent(id, body);
    await this.ctx.refresh('events', 'units', 'bulkStock');
    return res;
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
    return this.ctx.client.events.addEventItem(eventId, body);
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
    return this.ctx.client.events.updateEventItem(eventId, itemId, body);
  }

  public deleteEventItem(eventId: string, itemId: string): Promise<void> {
    return this.ctx.client.events.deleteEventItem(eventId, itemId);
  }

  public applyKitToEvent(
    eventId: string,
    kitId: string,
  ): Promise<{ readonly appliedCount: number }> {
    return this.ctx.client.events.applyKitToEvent(eventId, kitId);
  }

  public addEventAssignment(
    eventId: string,
    body: {
      readonly unitId: string;
      readonly eventItemId?: string;
      readonly bindingMode?: UnitBindingMode;
      readonly packed?: boolean;
      readonly overrideBlockingIssue?: boolean;
      readonly overrideConflict?: boolean;
      readonly allowAutoGrow?: boolean;
    },
  ): Promise<{ readonly assignment: EventUnitAssignment }> {
    return this.ctx.client.events.addEventAssignment(eventId, body);
  }

  public updateEventAssignment(
    eventId: string,
    assignmentId: string,
    body: {
      readonly packed?: boolean;
      readonly returned?: boolean;
      readonly overrideBlockingIssue?: boolean;
      readonly overrideConflict?: boolean;
    },
  ): Promise<{ readonly assignment: EventUnitAssignment }> {
    return this.ctx.client.events.updateEventAssignment(eventId, assignmentId, body);
  }

  public deleteEventAssignment(eventId: string, assignmentId: string): Promise<void> {
    return this.ctx.client.events.deleteEventAssignment(eventId, assignmentId);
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
    return this.ctx.client.events.setContainerOverride(eventId, body);
  }

  public deleteContainerOverride(eventId: string, overrideId: string): Promise<void> {
    return this.ctx.client.events.deleteContainerOverride(eventId, overrideId);
  }

  public getEventReadiness(eventId: string): Promise<{
    readonly readiness: EventReadinessReport;
    readonly patchSummary?: EventReadinessPatchSummary | null;
    readonly stagePlotSummary?: EventReadinessStagePlotSummary | null;
  }> {
    return this.ctx.client.events.getEventReadiness(eventId);
  }

  public setWaiver(
    eventId: string,
    kind: string,
    waivedQuantity: number,
    reason = '',
  ): Promise<{ readonly waiver: EventRequirementOverride }> {
    return this.ctx.client.events.setWaiver(eventId, kind, waivedQuantity, reason);
  }

  public deleteWaiver(eventId: string, kind: string): Promise<void> {
    return this.ctx.client.events.deleteWaiver(eventId, kind);
  }

  public getEventConflicts(
    eventId: string,
  ): Promise<{ readonly conflicts: readonly EventConflict[] }> {
    return this.ctx.client.events.getEventConflicts(eventId);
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
    return this.ctx.client.events.importWssProject(eventId, projectJson, mapping);
  }

  public exportWssProject(
    eventId: string,
    includeMonitors = false,
  ): Promise<WssProjectExportResult> {
    return this.ctx.client.events.exportWssProject(eventId, includeMonitors);
  }

  public getEventStagePlots(eventId: string): Promise<EventStagePlotsResponse> {
    return this.ctx.client.events.getEventStagePlots(eventId);
  }

  public saveEventStagePlot(
    eventId: string,
    actId: string,
    body: SaveStagePlotInput,
  ): Promise<EventStagePlotsResponse> {
    return this.ctx.client.events.saveEventStagePlot(eventId, actId, body);
  }

  public importWssToStagePlot(
    eventId: string,
    actId: string,
    projectJson?: string,
  ): Promise<EventStagePlotsResponse & { readonly importedCount: number }> {
    return this.ctx.client.events.importWssToStagePlot(eventId, actId, projectJson);
  }

  public listEmbeddedDocuments(
    eventId: string,
    appKind?: EmbedAppKind,
  ): Promise<{ readonly documents: readonly EmbeddedDocumentSummaryResponse[] }> {
    return this.ctx.client.embeddedDocs.listEmbeddedDocuments(eventId, appKind);
  }

  public getEmbeddedDocument(
    eventId: string,
    docId: string,
  ): Promise<{ readonly document: EmbeddedDocumentRecord }> {
    return this.ctx.client.embeddedDocs.getEmbeddedDocument(eventId, docId);
  }

  public createEmbeddedDocument(
    eventId: string,
    body: CreateEmbeddedDocumentInput,
  ): Promise<{ readonly document: EmbeddedDocumentRecord }> {
    return this.ctx.client.embeddedDocs.createEmbeddedDocument(eventId, body);
  }

  public saveEmbeddedDocument(
    eventId: string,
    docId: string,
    body: SaveEmbeddedDocumentInput,
  ): Promise<{
    readonly document: EmbeddedDocumentRecord;
    readonly readiness: EmbedReadinessStatus;
  }> {
    return this.ctx.client.embeddedDocs.saveEmbeddedDocument(eventId, docId, body);
  }

  public updateEmbeddedDocumentSummary(
    eventId: string,
    docId: string,
    body: UpdateEmbeddedSummaryInput,
  ): Promise<{
    readonly document: EmbeddedDocumentSummaryResponse;
    readonly revision: number;
    readonly summarySha256: string;
    readonly readiness: EmbedReadinessStatus;
  }> {
    return this.ctx.client.embeddedDocs.updateEmbeddedDocumentSummary(eventId, docId, body);
  }

  public deleteEmbeddedDocument(eventId: string, docId: string): Promise<void> {
    return this.ctx.client.embeddedDocs.deleteEmbeddedDocument(eventId, docId);
  }

  public getEventEmbedContext(
    eventId: string,
    appKind?: EmbedAppKind,
  ): Promise<EventEmbedContextResponse> {
    return this.ctx.client.embeddedDocs.getEventEmbedContext(eventId, appKind);
  }
}

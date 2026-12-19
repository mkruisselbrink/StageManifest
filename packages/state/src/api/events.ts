// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Events, packing/assignments, readiness, waivers, stage plots, WSS, and offline bundle endpoints. */

import type {
  ContainerOverrideAction,
  EventConflict,
  EventContainerOverride,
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
  OfflineEventBundle,
} from '../api-types.js';
import type { SaveStagePlotInput, UpdateEventInput } from '../api-requests.js';
import type { ApiTransport } from './transport.js';

/** Composed events, packing, stage plot, and offline bundle API client. */
export class EventsApi {
  private readonly transport: ApiTransport;

  constructor(transport: ApiTransport) {
    this.transport = transport;
  }

  public listEvents(): Promise<{ readonly events: readonly StageEvent[] }> {
    return this.transport.request('GET', '/api/events');
  }

  public getEvent(id: string): Promise<EventDetailResponse> {
    return this.transport.request('GET', `/api/events/${encodeURIComponent(id)}`);
  }

  public createEvent(body: {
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
    return this.transport.request('POST', '/api/events', body);
  }

  public updateEvent(id: string, body: UpdateEventInput): Promise<{ readonly event: StageEvent }> {
    return this.transport.request('PATCH', `/api/events/${encodeURIComponent(id)}`, body);
  }

  public duplicateEvent(
    id: string,
    body: { readonly name?: string; readonly startAt?: string; readonly endAt?: string } = {},
  ): Promise<{ readonly event: StageEvent }> {
    return this.transport.request('POST', `/api/events/${encodeURIComponent(id)}/duplicate`, body);
  }

  public transitionEvent(
    id: string,
    body: {
      readonly targetStatus: EventStatus;
      readonly confirmIncomplete?: boolean;
      readonly markUnreturnedMissing?: boolean;
      readonly deductUnreturnedBulk?: boolean;
    },
  ): Promise<{ readonly event: StageEvent }> {
    return this.transport.request('POST', `/api/events/${encodeURIComponent(id)}/transition`, body);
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
    return this.transport.request('POST', `/api/events/${encodeURIComponent(eventId)}/items`, body);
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
    return this.transport.request(
      'PATCH',
      `/api/events/${encodeURIComponent(eventId)}/items/${encodeURIComponent(itemId)}`,
      body,
    );
  }

  public deleteEventItem(eventId: string, itemId: string): Promise<void> {
    return this.transport.request(
      'DELETE',
      `/api/events/${encodeURIComponent(eventId)}/items/${encodeURIComponent(itemId)}`,
    );
  }

  public applyKitToEvent(
    eventId: string,
    kitId: string,
  ): Promise<{ readonly appliedCount: number }> {
    return this.transport.request('POST', `/api/events/${encodeURIComponent(eventId)}/apply-kit`, {
      kitId,
    });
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
    return this.transport.request(
      'POST',
      `/api/events/${encodeURIComponent(eventId)}/assignments`,
      body,
    );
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
    return this.transport.request(
      'PATCH',
      `/api/events/${encodeURIComponent(eventId)}/assignments/${encodeURIComponent(assignmentId)}`,
      body,
    );
  }

  public deleteEventAssignment(eventId: string, assignmentId: string): Promise<void> {
    return this.transport.request(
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
    return this.transport.request(
      'PUT',
      `/api/events/${encodeURIComponent(eventId)}/container-overrides`,
      body,
    );
  }

  public deleteContainerOverride(eventId: string, overrideId: string): Promise<void> {
    return this.transport.request(
      'DELETE',
      `/api/events/${encodeURIComponent(eventId)}/container-overrides/${encodeURIComponent(overrideId)}`,
    );
  }

  public getEventReadiness(eventId: string): Promise<{
    readonly readiness: EventReadinessReport;
    readonly patchSummary?: EventReadinessPatchSummary | null;
    readonly stagePlotSummary?: EventReadinessStagePlotSummary | null;
  }> {
    return this.transport.request('GET', `/api/events/${encodeURIComponent(eventId)}/readiness`);
  }

  public setWaiver(
    eventId: string,
    kind: string,
    waivedQuantity: number,
    reason = '',
  ): Promise<{ readonly waiver: EventRequirementOverride }> {
    return this.transport.request(
      'PUT',
      `/api/events/${encodeURIComponent(eventId)}/waivers/${encodeURIComponent(kind)}`,
      { waivedQuantity, reason },
    );
  }

  public deleteWaiver(eventId: string, kind: string): Promise<void> {
    return this.transport.request(
      'DELETE',
      `/api/events/${encodeURIComponent(eventId)}/waivers/${encodeURIComponent(kind)}`,
    );
  }

  public getEventConflicts(
    eventId: string,
  ): Promise<{ readonly conflicts: readonly EventConflict[] }> {
    return this.transport.request('GET', `/api/events/${encodeURIComponent(eventId)}/conflicts`);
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
    return this.transport.request('POST', `/api/events/${encodeURIComponent(eventId)}/wss-import`, {
      projectJson,
      mapping,
    });
  }

  public exportWssProject(
    eventId: string,
    includeMonitors = false,
  ): Promise<WssProjectExportResult> {
    return this.transport.request(
      'GET',
      `/api/events/${encodeURIComponent(eventId)}/wss-export?includeMonitors=${includeMonitors}`,
    );
  }

  public getOfflineEventBundle(eventId: string): Promise<OfflineEventBundle> {
    return this.transport.request(
      'GET',
      `/api/offline/event-bundle/${encodeURIComponent(eventId)}`,
    );
  }

  public getEventStagePlots(eventId: string): Promise<EventStagePlotsResponse> {
    return this.transport.request('GET', `/api/events/${encodeURIComponent(eventId)}/stage-plots`);
  }

  public saveEventStagePlot(
    eventId: string,
    actId: string,
    body: SaveStagePlotInput,
  ): Promise<EventStagePlotsResponse> {
    return this.transport.request(
      'PUT',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}/stage-plot`,
      body,
    );
  }

  public deleteEventStagePlot(eventId: string, actId: string): Promise<void> {
    return this.transport.request(
      'DELETE',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}/stage-plot`,
    );
  }

  public importWssToStagePlot(
    eventId: string,
    actId: string,
    projectJson?: string,
  ): Promise<EventStagePlotsResponse & { readonly importedCount: number }> {
    return this.transport.request(
      'POST',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}/stage-plot/import-wss`,
      projectJson ? { projectJson } : {},
    );
  }
}

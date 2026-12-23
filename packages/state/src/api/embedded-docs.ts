// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Event-scoped embedded application documents (`stageplot`, `speakersim`) and embed-context API client. */

import type {
  EmbedAppKind,
  EmbedReadinessStatus,
  EmbeddedDocumentRecord,
  EmbeddedDocumentSummaryResponse,
  EventEmbedContextResponse,
} from '@stagemanifest/core';
import type {
  CreateEmbeddedDocumentInput,
  SaveEmbeddedDocumentInput,
  UpdateEmbeddedSummaryInput,
} from '../api-requests.js';
import type { ApiTransport } from './transport.js';

/** Composed API client for `/api/events/:id/documents*` and `/api/events/:id/embed-context`. */
export class EmbeddedDocsApi {
  private readonly transport: ApiTransport;

  constructor(transport: ApiTransport) {
    this.transport = transport;
  }

  public listEmbeddedDocuments(
    eventId: string,
    appKind?: EmbedAppKind,
  ): Promise<{ readonly documents: readonly EmbeddedDocumentSummaryResponse[] }> {
    const qs = appKind ? `?appKind=${encodeURIComponent(appKind)}` : '';
    return this.transport.request(
      'GET',
      `/api/events/${encodeURIComponent(eventId)}/documents${qs}`,
    );
  }

  public getEmbeddedDocument(
    eventId: string,
    docId: string,
  ): Promise<{ readonly document: EmbeddedDocumentRecord }> {
    return this.transport.request(
      'GET',
      `/api/events/${encodeURIComponent(eventId)}/documents/${encodeURIComponent(docId)}`,
    );
  }

  public createEmbeddedDocument(
    eventId: string,
    body: CreateEmbeddedDocumentInput,
  ): Promise<{ readonly document: EmbeddedDocumentRecord }> {
    return this.transport.request(
      'POST',
      `/api/events/${encodeURIComponent(eventId)}/documents`,
      body,
    );
  }

  public saveEmbeddedDocument(
    eventId: string,
    docId: string,
    body: SaveEmbeddedDocumentInput,
  ): Promise<{
    readonly document: EmbeddedDocumentRecord;
    readonly readiness: EmbedReadinessStatus;
  }> {
    return this.transport.request(
      'PUT',
      `/api/events/${encodeURIComponent(eventId)}/documents/${encodeURIComponent(docId)}`,
      body,
    );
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
    return this.transport.request(
      'PATCH',
      `/api/events/${encodeURIComponent(eventId)}/documents/${encodeURIComponent(docId)}/summary`,
      body,
    );
  }

  public deleteEmbeddedDocument(eventId: string, docId: string): Promise<void> {
    return this.transport.request(
      'DELETE',
      `/api/events/${encodeURIComponent(eventId)}/documents/${encodeURIComponent(docId)}`,
    );
  }

  public getEventEmbedContext(
    eventId: string,
    appKind?: EmbedAppKind,
  ): Promise<EventEmbedContextResponse> {
    const qs = appKind ? `?appKind=${encodeURIComponent(appKind)}` : '';
    return this.transport.request(
      'GET',
      `/api/events/${encodeURIComponent(eventId)}/embed-context${qs}`,
    );
  }
}

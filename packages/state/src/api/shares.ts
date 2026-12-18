// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shareable read-only link management and public `/api/share/:token` REST endpoints. */

import type {
  ShareLinkAccessLogRecord,
  ShareLinkRecord,
  ShareLinkScope,
  ShareLinkTargetKind,
} from '@stagemanifest/core';
import type { ApiTransport } from './transport.js';

/** Composed share-links and public share REST API client. */
export class SharesApi {
  private readonly transport: ApiTransport;

  constructor(transport: ApiTransport) {
    this.transport = transport;
  }

  public listShareLinks(
    eventId?: string,
  ): Promise<{ readonly shareLinks: readonly ShareLinkRecord[] }> {
    const q = eventId ? `?eventId=${encodeURIComponent(eventId)}` : '';
    return this.transport.request('GET', `/api/share-links${q}`);
  }

  public createShareLink(body: {
    readonly label: string;
    readonly targetKind: ShareLinkTargetKind;
    readonly eventId?: string | null;
    readonly actId?: string | null;
    readonly scope?: ShareLinkScope;
    readonly expiresAt?: string | null;
  }): Promise<{ readonly shareLink: ShareLinkRecord }> {
    return this.transport.request('POST', '/api/share-links', body);
  }

  public updateShareLink(
    id: string,
    body: {
      readonly label?: string;
      readonly scope?: ShareLinkScope;
      readonly expiresAt?: string | null;
    },
  ): Promise<{ readonly shareLink: ShareLinkRecord }> {
    return this.transport.request('PATCH', `/api/share-links/${encodeURIComponent(id)}`, body);
  }

  public revokeShareLink(id: string): Promise<{ readonly shareLink: ShareLinkRecord }> {
    return this.transport.request('POST', `/api/share-links/${encodeURIComponent(id)}/revoke`);
  }

  public deleteShareLink(id: string): Promise<void> {
    return this.transport.request('DELETE', `/api/share-links/${encodeURIComponent(id)}`);
  }

  public getShareLinkLogs(
    id: string,
  ): Promise<{ readonly logs: readonly ShareLinkAccessLogRecord[] }> {
    return this.transport.request('GET', `/api/share-links/${encodeURIComponent(id)}/logs`);
  }

  public fetchPublicShare(token: string, section?: string): Promise<Record<string, unknown>> {
    const q = section ? `?section=${encodeURIComponent(section)}` : '';
    return this.transport.request('GET', `/api/share/${encodeURIComponent(token)}${q}`);
  }
}

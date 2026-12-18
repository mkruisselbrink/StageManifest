// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Store-scoped share-link management actions. */

import type {
  ShareLinkAccessLogRecord,
  ShareLinkRecord,
  ShareLinkScope,
  ShareLinkTargetKind,
} from '@stagemanifest/core';
import type { StoreDomainContext } from './context.js';

/** Domain facade for admin share-link listing, creation, revocation, and audit logs. */
export class StoreSharesActions {
  private readonly ctx: StoreDomainContext;

  constructor(ctx: StoreDomainContext) {
    this.ctx = ctx;
  }

  public listShareLinks(
    eventId?: string,
  ): Promise<{ readonly shareLinks: readonly ShareLinkRecord[] }> {
    return this.ctx.client.shares.listShareLinks(eventId);
  }

  public createShareLink(body: {
    readonly label: string;
    readonly targetKind: ShareLinkTargetKind;
    readonly eventId?: string | null;
    readonly actId?: string | null;
    readonly scope?: ShareLinkScope;
    readonly expiresAt?: string | null;
  }): Promise<{ readonly shareLink: ShareLinkRecord }> {
    return this.ctx.client.shares.createShareLink(body);
  }

  public revokeShareLink(id: string): Promise<{ readonly shareLink: ShareLinkRecord }> {
    return this.ctx.client.shares.revokeShareLink(id);
  }

  public deleteShareLink(id: string): Promise<void> {
    return this.ctx.client.shares.deleteShareLink(id);
  }

  public getShareLinkLogs(
    id: string,
  ): Promise<{ readonly logs: readonly ShareLinkAccessLogRecord[] }> {
    return this.ctx.client.shares.getShareLinkLogs(id);
  }
}

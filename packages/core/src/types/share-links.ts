// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Domain types for Shareable & Revocable Read-Only Links (`share_links` and
 * `share_link_access_logs`).
 */

/** Target entity/view kind exposed by a shareable read-only link. */
export type ShareLinkTargetKind = 'filtered_catalog' | 'filtered_assets' | 'event_advancing';

/** Computed lifecycle status of a share link. */
export type ShareLinkStatus = 'active' | 'expired' | 'revoked';

/** Scope, filter, and redaction settings stored in `share_links.scope_json`. */
export interface ShareLinkScope {
  readonly detailLevel?: 'models' | 'units';
  readonly categoryId?: string | null;
  readonly manufacturerId?: string | null;
  readonly locationId?: string | null;
  readonly status?: string | null;
  readonly trackingMode?: string | null;
  readonly q?: string | null;
  readonly includeCosts?: boolean;
  readonly includeSerials?: boolean;
  readonly includeNotes?: boolean;
  readonly includeStagePlot?: boolean;
  readonly includeBackbonePlot?: boolean;
  readonly includePowerSchedule?: boolean;
  readonly includePatchList?: boolean;
  readonly includePackList?: boolean;
}

/** Shareable read-only link record returned to admins. */
export interface ShareLinkRecord {
  readonly id: string;
  readonly token: string;
  readonly label: string;
  readonly targetKind: ShareLinkTargetKind;
  readonly eventId: string | null;
  readonly actId: string | null;
  readonly scope: ShareLinkScope;
  readonly expiresAt: string | null;
  readonly revokedAt: string | null;
  readonly accessCount: number;
  readonly lastAccessedAt: string | null;
  readonly createdByUserId: string | null;
  readonly createdAt: string;
  readonly status: ShareLinkStatus;
}

/** Single access log row recorded when a share link is opened. */
export interface ShareLinkAccessLogRecord {
  readonly id: string;
  readonly shareLinkId: string;
  readonly accessedAt: string;
  readonly userAgent: string;
  readonly isBot: boolean;
  readonly section: string;
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * User roles, API token scopes, and authentication summary types.
 */

/** Application authorization role (`'crew'` is the fail-safe default). */
export type UserRole = 'admin' | 'crew';

/** Granular scopes assignable to Bearer API tokens (intersected with owning user's role). */
export type TokenScope =
  | 'catalog:read'
  | 'catalog:enrich'
  | 'catalog:write'
  | 'attachments:write'
  | 'events:read'
  | 'events:write'
  | 'admin';

/** Publicly safe user profile returned by `/api/auth/me`. */
export interface UserSummary {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly role: UserRole;
  readonly disabledAt: string | null;
  readonly createdAt: string;
}

/** Redacted API token metadata (never includes plaintext secret or hash). */
export interface ApiTokenSummary {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly tokenPrefix: string;
  readonly scopes: readonly TokenScope[];
  readonly lastUsedAt: string | null;
  readonly expiresAt: string | null;
  readonly revokedAt: string | null;
  readonly createdAt: string;
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Central Action × Role authorization matrix (`authorize(action, principal)`),
 * enforcing `token.scopes ∩ owner.role` (`N7`, `P3`), plus role-aware cost redaction.
 */

import type { TokenScope, UserRole } from '@stagemanifest/core';

/** Authenticated session user or Bearer API token principal. */
export interface AuthPrincipal {
  readonly userId: string;
  readonly email: string;
  readonly name: string;
  readonly role: UserRole;
  readonly authKind: 'session' | 'token';
  readonly tokenId: string | null;
  readonly scopes: readonly TokenScope[] | null;
}

/** Enumerated authorization actions enforced across every REST route. */
export type AuthAction =
  | 'catalog:read'
  | 'catalog:write'
  | 'catalog:enrich_propose'
  | 'catalog:enrich_review'
  | 'attachments:write_unit_photo'
  | 'attachments:write_any'
  | 'issues:write'
  | 'events:read'
  | 'events:plan_write'
  | 'events:pack_transition'
  | 'events:pack_checkoff'
  | 'events:close_clean'
  | 'events:close_with_missing'
  | 'valuation:read'
  | 'tokens:manage'
  | 'admin:manage';

interface ActionRule {
  readonly allowedRoles: readonly UserRole[];
  readonly requiredTokenScopes: readonly TokenScope[];
}

const PERMISSION_MATRIX: Readonly<Record<AuthAction, ActionRule>> = {
  'catalog:read': {
    allowedRoles: ['admin', 'crew'],
    requiredTokenScopes: ['catalog:read', 'catalog:write', 'catalog:enrich', 'admin'],
  },
  'catalog:write': {
    allowedRoles: ['admin'],
    requiredTokenScopes: ['catalog:write', 'admin'],
  },
  'catalog:enrich_propose': {
    allowedRoles: ['admin'],
    requiredTokenScopes: ['catalog:enrich', 'catalog:write', 'admin'],
  },
  'catalog:enrich_review': {
    allowedRoles: ['admin'],
    requiredTokenScopes: ['admin'],
  },
  'attachments:write_unit_photo': {
    allowedRoles: ['admin', 'crew'],
    requiredTokenScopes: ['attachments:write', 'catalog:write', 'admin'],
  },
  'attachments:write_any': {
    allowedRoles: ['admin'],
    requiredTokenScopes: ['attachments:write', 'catalog:write', 'admin'],
  },
  'issues:write': {
    allowedRoles: ['admin', 'crew'],
    requiredTokenScopes: ['catalog:write', 'events:write', 'admin'],
  },
  'events:read': {
    allowedRoles: ['admin', 'crew'],
    requiredTokenScopes: ['events:read', 'events:write', 'admin'],
  },
  'events:plan_write': {
    allowedRoles: ['admin'],
    requiredTokenScopes: ['events:write', 'admin'],
  },
  'events:pack_transition': {
    allowedRoles: ['admin', 'crew'],
    requiredTokenScopes: ['events:write', 'admin'],
  },
  'events:pack_checkoff': {
    allowedRoles: ['admin', 'crew'],
    requiredTokenScopes: ['events:write', 'admin'],
  },
  'events:close_clean': {
    allowedRoles: ['admin', 'crew'],
    requiredTokenScopes: ['events:write', 'admin'],
  },
  'events:close_with_missing': {
    allowedRoles: ['admin'],
    requiredTokenScopes: ['events:write', 'admin'],
  },
  'valuation:read': {
    allowedRoles: ['admin'],
    requiredTokenScopes: ['catalog:read', 'admin'],
  },
  'tokens:manage': {
    allowedRoles: ['admin'],
    requiredTokenScopes: ['admin'],
  },
  'admin:manage': {
    allowedRoles: ['admin'],
    requiredTokenScopes: ['admin'],
  },
};

/**
 * Evaluates whether `principal` is authorized for `action`.
 * For Bearer tokens, effective permissions are `token.scopes ∩ owner.role`.
 */
export function authorize(action: AuthAction, principal: AuthPrincipal): boolean {
  const rule = PERMISSION_MATRIX[action];
  if (!rule.allowedRoles.includes(principal.role)) {
    return false;
  }
  if (principal.authKind === 'token') {
    const scopes = principal.scopes ?? [];
    return rule.requiredTokenScopes.some((s) => scopes.includes(s));
  }
  return true;
}

/**
 * Returns `true` if `principal` is permitted to see financial cost fields,
 * order/purchase metadata, sensitive activity diffs, and receipt attachments.
 * Respects Bearer token scopes via `authorize('valuation:read', principal)`.
 */
export function canViewCosts(principal: AuthPrincipal): boolean {
  return authorize('valuation:read', principal);
}

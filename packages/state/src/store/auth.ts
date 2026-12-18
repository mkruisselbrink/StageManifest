// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Store-scoped auth, token, and password actions for UI views. */

import type { ApiTokenSummary, TokenScope } from '@stagemanifest/core';
import type { AuthMeResponse } from '../api-types.js';
import type { StoreDomainContext } from './context.js';

/** Domain facade for account, API token, and password operations on `AppStateStore`. */
export class StoreAuthActions {
  private readonly ctx: StoreDomainContext;

  constructor(ctx: StoreDomainContext) {
    this.ctx = ctx;
  }

  public getMe(): Promise<AuthMeResponse> {
    return this.ctx.client.auth.getMe();
  }

  public listTokens(): Promise<{ readonly tokens: readonly ApiTokenSummary[] }> {
    return this.ctx.client.auth.listTokens();
  }

  public createToken(input: {
    readonly name: string;
    readonly scopes: readonly TokenScope[];
    readonly expiresAt?: string | null;
  }): Promise<{ readonly id: string; readonly token: string; readonly tokenPrefix: string }> {
    return this.ctx.client.auth.createToken(input);
  }

  public revokeToken(id: string): Promise<void> {
    return this.ctx.client.auth.revokeToken(id);
  }

  public changePassword(currentPassword: string, newPassword: string): Promise<void> {
    return this.ctx.client.auth.changePassword(currentPassword, newPassword);
  }
}

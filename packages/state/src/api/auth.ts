// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Authentication, API token, and instance settings REST endpoints. */

import type { ApiTokenSummary, AutoTagFormat, TokenScope, UserSummary } from '@stagemanifest/core';
import type { AuthMeResponse } from '../api-types.js';
import type { ApiTransport } from './transport.js';

/** Composed auth, token, and settings API client. */
export class AuthApi {
  private readonly transport: ApiTransport;

  constructor(transport: ApiTransport) {
    this.transport = transport;
  }

  public getMe(): Promise<AuthMeResponse> {
    return this.transport.request<AuthMeResponse>('GET', '/api/auth/me');
  }

  public login(email: string, password: string): Promise<{ readonly user: UserSummary }> {
    return this.transport.request('POST', '/api/auth/login', { email, password });
  }

  public logout(): Promise<void> {
    return this.transport.request('POST', '/api/auth/logout');
  }

  public changePassword(currentPassword: string, newPassword: string): Promise<void> {
    return this.transport.request('POST', '/api/auth/password', { currentPassword, newPassword });
  }

  public listTokens(): Promise<{ readonly tokens: readonly ApiTokenSummary[] }> {
    return this.transport.request('GET', '/api/tokens');
  }

  public createToken(input: {
    readonly name: string;
    readonly scopes: readonly TokenScope[];
    readonly expiresAt?: string | null;
  }): Promise<{ readonly id: string; readonly token: string; readonly tokenPrefix: string }> {
    return this.transport.request('POST', '/api/tokens', input);
  }

  public revokeToken(id: string): Promise<void> {
    return this.transport.request('DELETE', `/api/tokens/${encodeURIComponent(id)}`);
  }

  public updateSettings(input: {
    readonly companyName?: string | null;
    readonly autoTagFormat?: Partial<AutoTagFormat>;
  }): Promise<{ readonly companyName: string | null; readonly autoTagFormat: AutoTagFormat }> {
    return this.transport.request('PATCH', '/api/settings', input);
  }
}

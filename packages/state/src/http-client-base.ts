// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Base HTTP transport handling credentials, CSRF headers, 401 callbacks, and error envelopes. */

import type { ConnectorTypeRecord, SignalTypeRecord } from '@stagemanifest/core';
import { ApiError, type ClientOptions } from './api-types.js';

/** Low-level fetch wrapper extended by `StageManifestClient`. */
export class ApiTransportBase {
  protected readonly baseUrl: string;
  protected readonly fetchImpl: typeof fetch;
  protected readonly onUnauthorized?: () => void;

  constructor(options: ClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? '').replace(/\/+$/, '');
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.onUnauthorized = options.onUnauthorized;
  }

  /** Builds a relative or absolute URL for an attachment file download. */
  public attachmentFileUrl(attachmentId: string): string {
    return `${this.baseUrl}/api/attachments/${encodeURIComponent(attachmentId)}/file`;
  }

  // Interconnect Signal & Connector Registries
  public listSignalTypes(): Promise<{ readonly signalTypes: readonly SignalTypeRecord[] }> {
    return this.request('GET', '/api/signal-types');
  }
  public createSignalType(
    body: Record<string, unknown>,
  ): Promise<{ readonly signalType: SignalTypeRecord }> {
    return this.request('POST', '/api/signal-types', body);
  }
  public updateSignalType(
    id: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly signalType: SignalTypeRecord }> {
    return this.request('PATCH', `/api/signal-types/${encodeURIComponent(id)}`, body);
  }
  public deleteSignalType(id: string): Promise<void> {
    return this.request('DELETE', `/api/signal-types/${encodeURIComponent(id)}`);
  }
  public listConnectorTypes(): Promise<{
    readonly connectorTypes: readonly ConnectorTypeRecord[];
  }> {
    return this.request('GET', '/api/connector-types');
  }
  public createConnectorType(
    body: Record<string, unknown>,
  ): Promise<{ readonly connectorType: ConnectorTypeRecord }> {
    return this.request('POST', '/api/connector-types', body);
  }
  public updateConnectorType(
    id: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly connectorType: ConnectorTypeRecord }> {
    return this.request('PATCH', `/api/connector-types/${encodeURIComponent(id)}`, body);
  }
  public deleteConnectorType(id: string): Promise<void> {
    return this.request('DELETE', `/api/connector-types/${encodeURIComponent(id)}`);
  }

  protected async request<T>(
    method: string,
    path: string,
    body?: unknown,
    rawBody?: { readonly data: Uint8Array; readonly contentType: string },
  ): Promise<T> {
    const upper = method.toUpperCase();
    const isMutating = upper !== 'GET' && upper !== 'HEAD';
    const headers: Record<string, string> = {};
    if (isMutating) {
      headers['X-StageManifest-Request'] = '1';
    }
    let fetchBody: BodyInit | undefined;
    if (rawBody) {
      headers['Content-Type'] = rawBody.contentType;
      fetchBody = rawBody.data as unknown as BodyInit;
    } else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      fetchBody = JSON.stringify(body);
    }

    const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method: upper,
      credentials: 'include',
      headers,
      body: fetchBody,
    });

    if (res.status === 401 && this.onUnauthorized) {
      this.onUnauthorized();
    }

    if (res.status === 204) {
      return undefined as T;
    }

    const text = await res.text();
    let parsed: unknown = {};
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { message: text };
      }
    }

    if (!res.ok) {
      const errObj = (parsed as { error?: { code?: string; message?: string; details?: unknown } })
        .error;
      throw new ApiError(
        res.status,
        errObj?.code ?? `http_${res.status}`,
        errObj?.message ?? res.statusText ?? 'Request failed',
        errObj?.details,
      );
    }

    return parsed as T;
  }
}

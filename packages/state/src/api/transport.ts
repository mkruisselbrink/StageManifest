// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure zero-dependency HTTP transport (`ApiTransport`) handling `baseUrl`,
 * `credentials: 'include'`, CSRF headers, 401 callbacks, and structured `ApiError` parsing.
 */

import { ApiError, type ClientOptions } from '../api-types.js';

/** Reusable HTTP transport for StageManifest REST API clients. */
export class ApiTransport {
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

  /** Builds a relative or absolute URL for an admin-only staged enrichment attachment preview. */
  public stagedAttachmentFileUrl(attachmentId: string): string {
    return `${this.baseUrl}/api/enrichment/attachments/${encodeURIComponent(attachmentId)}/file`;
  }

  /** Executes a JSON or raw-binary HTTP request against the StageManifest REST API. */
  public async request<T>(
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
      const errCode = errObj?.code ?? `http_${res.status}`;
      if (res.status === 401 && errCode !== 'invalid_credentials' && this.onUnauthorized) {
        this.onUnauthorized();
      }
      throw new ApiError(
        res.status,
        errCode,
        errObj?.message ?? res.statusText ?? 'Request failed',
        errObj?.details,
      );
    }

    return parsed as T;
  }
}

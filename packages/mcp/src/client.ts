// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Bearer-token HTTP client for `@stagemanifest/mcp` and `sm-cli`.
 */

import type {
  EnrichmentProposal,
  EventReadinessReport,
  ItemModel,
  RfBandGroup,
  StageEvent,
} from '@stagemanifest/core';

/** Configuration for connecting to a running StageManifest instance. */
export interface McpClientConfig {
  readonly baseUrl: string;
  readonly token: string;
  readonly fetchImpl?: typeof fetch;
}

/** Loads `STAGEMANIFEST_URL` and `STAGEMANIFEST_TOKEN` from `env`. */
export function loadMcpConfig(
  env: Readonly<Record<string, string | undefined>> = process.env,
): McpClientConfig {
  const baseUrl = (env.STAGEMANIFEST_URL ?? 'http://127.0.0.1:8080').replace(/\/+$/, '');
  const token = (env.STAGEMANIFEST_TOKEN ?? '').trim();
  return { baseUrl, token };
}

/** Lightweight REST client authenticating via `Authorization: Bearer <token>`. */
export class StageManifestBearerClient {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly fetchImpl: typeof fetch;

  constructor(config: McpClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.token = config.token;
    this.fetchImpl = config.fetchImpl ?? globalThis.fetch.bind(globalThis);
  }

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = {};
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    const parsed = text ? (JSON.parse(text) as unknown) : {};
    if (!res.ok) {
      const msg =
        (parsed as { error?: { message?: string } }).error?.message ??
        `HTTP ${res.status} ${res.statusText}`;
      throw new Error(msg);
    }
    return parsed as T;
  }

  public searchModels(
    params: {
      readonly q?: string;
      readonly categoryId?: string;
      readonly missingManual?: boolean;
      readonly missingSpeakerRole?: boolean;
    } = {},
  ): Promise<{ readonly models: readonly ItemModel[] }> {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.categoryId) qs.set('categoryId', params.categoryId);
    if (params.missingManual) qs.set('missingManual', 'true');
    if (params.missingSpeakerRole) qs.set('missingSpeakerRole', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return this.call('GET', `/api/models${suffix}`);
  }

  public getModel(id: string): Promise<{ readonly model: ItemModel }> {
    return this.call('GET', `/api/models/${encodeURIComponent(id)}`);
  }

  public proposeEnrichment(
    modelId: string,
    payload: {
      readonly proposedSpecs?: unknown;
      readonly proposedPorts?: unknown;
      readonly proposedRequirements?: unknown;
      readonly proposedProvides?: unknown;
      readonly proposedWeightGrams?: number | null;
      readonly proposedNotes?: string | null;
      readonly sourceSummary?: string;
    },
  ): Promise<{ readonly proposal: EnrichmentProposal }> {
    return this.call('POST', `/api/models/${encodeURIComponent(modelId)}/proposals`, payload);
  }

  public listEvents(): Promise<{ readonly events: readonly StageEvent[] }> {
    return this.call('GET', '/api/events');
  }

  public getEventReadiness(eventId: string): Promise<{ readonly readiness: EventReadinessReport }> {
    return this.call('GET', `/api/events/${encodeURIComponent(eventId)}/readiness`);
  }

  public getRfOverview(): Promise<{ readonly groups: readonly RfBandGroup[] }> {
    return this.call('GET', '/api/rf/overview');
  }
}

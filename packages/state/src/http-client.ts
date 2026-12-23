// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Composed, zero-dependency HTTP client (`StageManifestClient`) combining
 * `ApiTransport` with domain-scoped REST API modules under `packages/state/src/api/*`.
 */

import {
  ApiError,
  type AuthMeResponse,
  type ClientOptions,
  type EventDetailResponse,
  type EventReadinessPatchSummary,
  type EventReadinessStagePlotSummary,
  type EventStagePlotsResponse,
  type ModelDetailResponse,
  type OfflineEventBundle,
  type UnitDetailResponse,
} from './api-types.js';
import { AuthApi } from './api/auth.js';
import { CatalogApi } from './api/catalog.js';
import { EmbeddedDocsApi } from './api/embedded-docs.js';
import { EnrichmentApi } from './api/enrichment.js';
import { EventsApi } from './api/events.js';
import { PatchApi } from './api/patch.js';
import { SharesApi } from './api/shares.js';
import { TaxonomyApi } from './api/taxonomy.js';
import { ApiTransport } from './api/transport.js';
import { UnitsApi } from './api/units.js';

export {
  ApiError,
  type AuthMeResponse,
  type ClientOptions,
  type EventDetailResponse,
  type EventReadinessPatchSummary,
  type EventReadinessStagePlotSummary,
  type EventStagePlotsResponse,
  type ModelDetailResponse,
  type OfflineEventBundle,
  type UnitDetailResponse,
};

/** Typed, composed REST API client for StageManifest. */
export class StageManifestClient {
  public readonly transport: ApiTransport;
  public readonly auth: AuthApi;
  public readonly taxonomy: TaxonomyApi;
  public readonly catalog: CatalogApi;
  public readonly units: UnitsApi;
  public readonly events: EventsApi;
  public readonly embeddedDocs: EmbeddedDocsApi;
  public readonly patch: PatchApi;
  public readonly enrichment: EnrichmentApi;
  public readonly shares: SharesApi;

  constructor(options: ClientOptions = {}) {
    this.transport = new ApiTransport(options);
    this.auth = new AuthApi(this.transport);
    this.taxonomy = new TaxonomyApi(this.transport);
    this.catalog = new CatalogApi(this.transport);
    this.units = new UnitsApi(this.transport);
    this.events = new EventsApi(this.transport);
    this.embeddedDocs = new EmbeddedDocsApi(this.transport);
    this.patch = new PatchApi(this.transport);
    this.enrichment = new EnrichmentApi(this.transport);
    this.shares = new SharesApi(this.transport);
  }

  /** Builds a relative or absolute URL for an attachment file download. */
  public attachmentFileUrl(attachmentId: string): string {
    return this.transport.attachmentFileUrl(attachmentId);
  }

  /** Builds a relative or absolute URL for an admin-only staged enrichment attachment preview. */
  public stagedAttachmentFileUrl(attachmentId: string): string {
    return this.transport.stagedAttachmentFileUrl(attachmentId);
  }

  /** Executes a JSON or raw-binary HTTP request against the StageManifest REST API. */
  public request<T>(
    method: string,
    path: string,
    body?: unknown,
    rawBody?: { readonly data: Uint8Array; readonly contentType: string },
  ): Promise<T> {
    return this.transport.request<T>(method, path, body, rawBody);
  }
}

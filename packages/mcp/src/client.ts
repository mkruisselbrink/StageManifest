// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Bearer-token HTTP client for `@stagemanifest/mcp` and `sm-cli`.
 */

import {
  CATEGORY_SPEC_SCHEMAS,
  READINESS_LIST_SCHEMAS,
  REQUIREMENT_VOCABULARY,
  SUGGESTED_BATTERY_TYPES,
  UNIVERSAL_SPEC_FIELDS,
  type Attachment,
  type AttachmentReclassificationProposal,
  type Category,
  type CategorySpecSchema,
  type ConnectorTypeRecord,
  type EnrichmentProposal,
  type EventReadinessReport,
  type EventStagePlotApiResponse,
  type ItemModel,
  type Location,
  type Manufacturer,
  type ReadinessItemSchemaDoc,
  type RequirementKindDefinition,
  type RfBandGroup,
  type RfOverlapCluster,
  type SignalTypeRecord,
  type SpecFieldDefinition,
  type SpecHygieneWarning,
  type SpecSchemaKey,
  type StagedProposalAttachment,
  type StagedProposalAttachmentKind,
  type StagedUnitProposalAttachmentKind,
  type StageEvent,
  type StandTypeRecord,
  type Supplier,
  type WirelessFamilyRecord,
} from '@stagemanifest/core';

/** Configuration for connecting to a running StageManifest instance. */
export interface McpClientConfig {
  readonly baseUrl: string;
  readonly token: string;
  readonly fetchImpl?: typeof fetch;
}

/** Combined taxonomy registries and canonical AV spec schemas returned to MCP agents. */
export interface CatalogTaxonomyResponse {
  readonly categories: readonly Category[];
  readonly manufacturers: readonly Manufacturer[];
  readonly suppliers: readonly Supplier[];
  readonly locations: readonly Location[];
  readonly signalTypes: readonly SignalTypeRecord[];
  readonly connectorTypes: readonly ConnectorTypeRecord[];
  readonly standTypes: readonly StandTypeRecord[];
  readonly wirelessFamilies: readonly WirelessFamilyRecord[];
  readonly specSchemas: Readonly<Record<SpecSchemaKey, CategorySpecSchema>>;
  readonly universalSpecFields: readonly SpecFieldDefinition[];
  readonly suggestedBatteryTypes: readonly string[];
  readonly requirementVocabulary: readonly RequirementKindDefinition[];
  readonly requirementsSchema: ReadinessItemSchemaDoc;
  readonly providesSchema: ReadinessItemSchemaDoc;
  readonly providesInternallySchema: ReadinessItemSchemaDoc;
}

/** Loads `STAGEMANIFEST_URL` and `STAGEMANIFEST_TOKEN` from `env`. */
export function loadMcpConfig(
  env: Readonly<Record<string, string | undefined>> = process.env,
): McpClientConfig {
  const baseUrl = (env.STAGEMANIFEST_URL ?? 'http://127.0.0.1:3100').replace(/\/+$/, '');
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
      readonly missingDatasheet?: boolean;
      readonly missingPorts?: boolean;
      readonly missingWeight?: boolean;
      readonly hasNonSchemaSpecs?: boolean;
      readonly missingSpeakerRole?: boolean;
    } = {},
  ): Promise<{
    readonly models: readonly (ItemModel & { readonly attachmentKinds?: readonly string[] })[];
  }> {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.categoryId) qs.set('categoryId', params.categoryId);
    if (params.missingManual) qs.set('missingManual', 'true');
    if (params.missingDatasheet) qs.set('missingDatasheet', 'true');
    if (params.missingPorts) qs.set('missingPorts', 'true');
    if (params.missingWeight) qs.set('missingWeight', 'true');
    if (params.hasNonSchemaSpecs) qs.set('hasNonSchemaSpecs', 'true');
    if (params.missingSpeakerRole) qs.set('missingSpeakerRole', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return this.call('GET', `/api/models${suffix}`);
  }

  public getModel(id: string): Promise<{
    readonly model: ItemModel;
    readonly units?: readonly unknown[];
    readonly attachments?: readonly Attachment[];
    readonly hygieneWarnings?: readonly SpecHygieneWarning[];
  }> {
    return this.call('GET', `/api/models/${encodeURIComponent(id)}`);
  }

  public async getTaxonomy(): Promise<CatalogTaxonomyResponse> {
    const [cats, mfrs, sups, locs, sigs, conns, stands, wireless] = await Promise.all([
      this.call<{ readonly categories: readonly Category[] }>('GET', '/api/categories'),
      this.call<{ readonly manufacturers: readonly Manufacturer[] }>('GET', '/api/manufacturers'),
      this.call<{ readonly suppliers: readonly Supplier[] }>('GET', '/api/suppliers'),
      this.call<{ readonly locations: readonly Location[] }>('GET', '/api/locations'),
      this.call<{ readonly signalTypes: readonly SignalTypeRecord[] }>('GET', '/api/signal-types'),
      this.call<{ readonly connectorTypes: readonly ConnectorTypeRecord[] }>(
        'GET',
        '/api/connector-types',
      ),
      this.call<{ readonly standTypes: readonly StandTypeRecord[] }>('GET', '/api/stand-types'),
      this.call<{ readonly wirelessFamilies: readonly WirelessFamilyRecord[] }>(
        'GET',
        '/api/wireless-families',
      ),
    ]);
    return {
      categories: cats.categories,
      manufacturers: mfrs.manufacturers,
      suppliers: sups.suppliers,
      locations: locs.locations,
      signalTypes: sigs.signalTypes,
      connectorTypes: conns.connectorTypes,
      standTypes: stands.standTypes,
      wirelessFamilies: wireless.wirelessFamilies,
      specSchemas: CATEGORY_SPEC_SCHEMAS,
      universalSpecFields: UNIVERSAL_SPEC_FIELDS,
      suggestedBatteryTypes: SUGGESTED_BATTERY_TYPES,
      requirementVocabulary: REQUIREMENT_VOCABULARY,
      requirementsSchema: READINESS_LIST_SCHEMAS.requirements,
      providesSchema: READINESS_LIST_SCHEMAS.provides,
      providesInternallySchema: READINESS_LIST_SCHEMAS.providesInternally,
    };
  }

  public proposeEnrichment(
    modelId: string,
    payload: {
      readonly proposedName?: string | null;
      readonly proposedModelNumber?: string | null;
      readonly proposedManufacturerId?: string | null;
      readonly proposedCategoryId?: string | null;
      readonly proposedSpecs?: unknown;
      readonly proposedPorts?: unknown;
      readonly proposedRequirements?: unknown;
      readonly proposedProvides?: unknown;
      readonly proposedProvidesInternally?: unknown;
      readonly proposedWeightGrams?: number | null;
      readonly proposedNotes?: string | null;
      readonly proposedAttachmentReclassifications?:
        readonly AttachmentReclassificationProposal[] | null;
      readonly sourceSummary?: string;
    },
  ): Promise<{ readonly proposal: EnrichmentProposal }> {
    return this.call('POST', `/api/models/${encodeURIComponent(modelId)}/proposals`, payload);
  }

  public async proposeModelAttachment(
    modelId: string,
    payload: {
      readonly kind: StagedProposalAttachmentKind;
      readonly filename: string;
      readonly mimeType: string;
      readonly data: Uint8Array;
      readonly sourceUrl?: string;
      readonly proposalId?: string;
      readonly sourceSummary?: string;
    },
  ): Promise<{
    readonly proposalId: string;
    readonly stagedAttachment: StagedProposalAttachment;
  }> {
    const qs = new URLSearchParams({ kind: payload.kind, filename: payload.filename });
    if (payload.sourceUrl) qs.set('sourceUrl', payload.sourceUrl);
    if (payload.proposalId) qs.set('proposalId', payload.proposalId);
    if (payload.sourceSummary) qs.set('sourceSummary', payload.sourceSummary);
    const headers: Record<string, string> = { 'Content-Type': payload.mimeType };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    const res = await this.fetchImpl(
      `${this.baseUrl}/api/models/${encodeURIComponent(modelId)}/proposal-attachments?${qs.toString()}`,
      {
        method: 'POST',
        headers,
        body: Buffer.from(payload.data),
      },
    );
    const text = await res.text();
    const parsed = text ? (JSON.parse(text) as unknown) : {};
    if (!res.ok) {
      const msg =
        (parsed as { error?: { message?: string } }).error?.message ??
        `HTTP ${res.status} ${res.statusText}`;
      throw new Error(msg);
    }
    return parsed as {
      readonly proposalId: string;
      readonly stagedAttachment: StagedProposalAttachment;
    };
  }

  public async getAttachmentFile(attachmentId: string): Promise<{
    readonly attachmentId: string;
    readonly filename: string;
    readonly mimeType: string;
    readonly byteSize: number;
    readonly data: Uint8Array;
  }> {
    const headers: Record<string, string> = {};
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    const res = await this.fetchImpl(
      `${this.baseUrl}/api/attachments/${encodeURIComponent(attachmentId)}/file`,
      { method: 'GET', headers },
    );
    if (!res.ok) {
      const text = await res.text();
      let msg = `HTTP ${res.status} ${res.statusText}`;
      try {
        const parsed = text ? (JSON.parse(text) as { error?: { message?: string } }) : {};
        if (parsed.error?.message) msg = parsed.error.message;
      } catch {
        // non-JSON error body
      }
      throw new Error(msg);
    }
    const data = new Uint8Array(await res.arrayBuffer());
    const contentType =
      res.headers.get('content-type')?.split(';')[0]?.trim() || 'application/octet-stream';
    const disposition = res.headers.get('content-disposition') ?? '';
    const nameMatch = /filename="([^"]+)"/i.exec(disposition);
    const filename = nameMatch?.[1] ?? 'attachment.bin';
    return {
      attachmentId,
      filename,
      mimeType: contentType,
      byteSize: data.byteLength,
      data,
    };
  }

  public listEvents(): Promise<{ readonly events: readonly StageEvent[] }> {
    return this.call('GET', '/api/events');
  }

  public getEventReadiness(eventId: string): Promise<{
    readonly readiness: EventReadinessReport;
    readonly stagePlotSummary?: {
      readonly plotCount: number;
      readonly circuitCount: number;
      readonly runCount: number;
      readonly errorCount: number;
      readonly warningCount: number;
    } | null;
  }> {
    return this.call('GET', `/api/events/${encodeURIComponent(eventId)}/readiness`);
  }

  public getEventStagePlot(
    eventId: string,
    includeSvgs = false,
  ): Promise<EventStagePlotApiResponse> {
    const qs = includeSvgs ? '?includeSvgs=1' : '';
    return this.call('GET', `/api/events/${encodeURIComponent(eventId)}/stage-plot${qs}`);
  }

  public getRfOverview(): Promise<{
    readonly groups: readonly RfBandGroup[];
    readonly overlaps?: readonly RfOverlapCluster[];
  }> {
    return this.call('GET', '/api/rf/overview');
  }

  public listUnits(
    params: {
      readonly modelId?: string;
      readonly categoryId?: string;
      readonly locationId?: string;
      readonly status?: string;
      readonly q?: string;
    } = {},
  ): Promise<{ readonly units: readonly unknown[] }> {
    const qs = new URLSearchParams();
    if (params.modelId) qs.set('modelId', params.modelId);
    if (params.categoryId) qs.set('categoryId', params.categoryId);
    if (params.locationId) qs.set('locationId', params.locationId);
    if (params.status) qs.set('status', params.status);
    if (params.q) qs.set('q', params.q);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return this.call('GET', `/api/units${suffix}`);
  }

  public getUnit(idOrTag: string): Promise<Record<string, unknown>> {
    return this.call('GET', `/api/units/${encodeURIComponent(idOrTag)}`);
  }

  public proposeUnitEnrichment(payload: {
    readonly unitId: string;
    readonly proposedAssetTag?: string | null;
    readonly proposedSpecOverrides?: unknown;
    readonly proposedSerialNumber?: string | null;
    readonly proposedWeightGramsOverride?: number | null;
    readonly proposedNotes?: string | null;
    readonly proposedPurchaseDate?: string | null;
    readonly proposedPurchaseCostCents?: number | null;
    readonly proposedSupplierId?: string | null;
    readonly proposedSupplierName?: string | null;
    readonly proposedOrderNumber?: string | null;
    readonly proposedWarrantyMonths?: number | null;
    readonly proposedParentUnitId?: string | null;
    readonly proposedMountKind?: string | null;
    readonly sourceSummary?: string;
  }): Promise<{ readonly proposal: unknown }> {
    return this.call('POST', '/api/unit-enrichment-proposals', payload);
  }

  public async proposeUnitAttachment(
    target: string | { readonly proposalId?: string; readonly unitId?: string },
    payload: {
      readonly kind: StagedUnitProposalAttachmentKind;
      readonly filename: string;
      readonly mimeType: string;
      readonly data: Uint8Array;
      readonly sourceUrl?: string;
    },
  ): Promise<{ readonly stagedAttachment: unknown; readonly proposalId?: string }> {
    const qs = new URLSearchParams({ kind: payload.kind, filename: payload.filename });
    if (payload.sourceUrl) qs.set('sourceUrl', payload.sourceUrl);
    const headers: Record<string, string> = { 'Content-Type': payload.mimeType };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    const proposalId = typeof target === 'string' ? target : target.proposalId;
    const unitId = typeof target === 'string' ? undefined : target.unitId;
    const endpoint = proposalId
      ? `/api/unit-enrichment-proposals/${encodeURIComponent(proposalId)}/attachments`
      : unitId
        ? `/api/units/${encodeURIComponent(unitId)}/proposal-attachments`
        : null;
    if (!endpoint) throw new Error('proposeUnitAttachment requires either proposalId or unitId.');
    const res = await this.fetchImpl(`${this.baseUrl}${endpoint}?${qs.toString()}`, {
      method: 'POST',
      headers,
      body: Buffer.from(payload.data),
    });
    const text = await res.text();
    const parsed = text ? (JSON.parse(text) as unknown) : {};
    if (!res.ok) {
      const msg =
        (parsed as { error?: { message?: string } }).error?.message ??
        `HTTP ${res.status} ${res.statusText}`;
      throw new Error(msg);
    }
    return parsed as { readonly stagedAttachment: unknown; readonly proposalId?: string };
  }

  public proposeBatchEnrichment(payload: {
    readonly modelProposals?: readonly Record<string, unknown>[];
    readonly unitProposals?: readonly Record<string, unknown>[];
  }): Promise<{
    readonly modelResults: readonly unknown[];
    readonly unitResults: readonly unknown[];
  }> {
    return this.call('POST', '/api/enrichment-proposals/batch', payload);
  }

  public proposeNewModel(
    payload: Record<string, unknown>,
  ): Promise<{ readonly proposal: unknown }> {
    return this.call('POST', '/api/model-creation-proposals', payload);
  }

  public proposeNewUnit(payload: Record<string, unknown>): Promise<{ readonly proposal: unknown }> {
    return this.call('POST', '/api/unit-creation-proposals', payload);
  }

  public proposeBulkStock(
    payload: Record<string, unknown>,
  ): Promise<{ readonly proposal: unknown }> {
    return this.call('POST', '/api/bulk-stock-proposals', payload);
  }

  public listKits(): Promise<{
    readonly kits: readonly unknown[];
    readonly kitItems: readonly unknown[];
  }> {
    return this.call('GET', '/api/kits');
  }

  public getKit(
    kitId: string,
  ): Promise<{ readonly kit: unknown; readonly items: readonly unknown[] }> {
    return this.call('GET', `/api/kits/${encodeURIComponent(kitId)}`);
  }

  public proposeKit(payload: Record<string, unknown>): Promise<{ readonly proposal: unknown }> {
    return this.call('POST', '/api/kit-proposals', payload);
  }

  public proposeBatchCreations(payload: {
    readonly modelProposals?: readonly Record<string, unknown>[];
    readonly unitProposals?: readonly Record<string, unknown>[];
    readonly bulkProposals?: readonly Record<string, unknown>[];
  }): Promise<{
    readonly modelProposals: readonly unknown[];
    readonly unitProposals: readonly unknown[];
    readonly bulkProposals: readonly unknown[];
  }> {
    return this.call('POST', '/api/creation-proposals/batch', payload);
  }

  public async proposeCreationAttachment(
    target: {
      readonly modelCreationProposalId?: string;
      readonly unitCreationProposalId?: string;
    },
    payload: {
      readonly kind: StagedUnitProposalAttachmentKind;
      readonly filename: string;
      readonly mimeType: string;
      readonly data: Uint8Array;
      readonly sourceUrl?: string;
    },
  ): Promise<{ readonly stagedAttachment: unknown }> {
    const qs = new URLSearchParams({ kind: payload.kind, filename: payload.filename });
    if (payload.sourceUrl) qs.set('sourceUrl', payload.sourceUrl);
    const headers: Record<string, string> = { 'Content-Type': payload.mimeType };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    const endpoint = target.modelCreationProposalId
      ? `/api/model-creation-proposals/${encodeURIComponent(target.modelCreationProposalId)}/attachments`
      : target.unitCreationProposalId
        ? `/api/unit-creation-proposals/${encodeURIComponent(target.unitCreationProposalId)}/attachments`
        : null;
    if (!endpoint) {
      throw new Error(
        'proposeCreationAttachment requires modelCreationProposalId or unitCreationProposalId.',
      );
    }
    const res = await this.fetchImpl(`${this.baseUrl}${endpoint}?${qs.toString()}`, {
      method: 'POST',
      headers,
      body: Buffer.from(payload.data),
    });
    const text = await res.text();
    const parsed = text ? (JSON.parse(text) as unknown) : {};
    if (!res.ok) {
      const msg =
        (parsed as { error?: { message?: string } }).error?.message ??
        `HTTP ${res.status} ${res.statusText}`;
      throw new Error(msg);
    }
    return parsed as { readonly stagedAttachment: unknown };
  }
}

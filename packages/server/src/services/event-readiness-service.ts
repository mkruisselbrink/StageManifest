// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared server helpers for computing Event Readiness (combining legacy Patch/StagePlot
 * handoffs with embedded document summaries) and assembling `EventEmbedContextResponse`.
 */

import {
  createId,
  expandPlannedEventContainers,
  solveEventReadiness,
  type CompanionDocumentDescriptor,
  type EmbedAppKind,
  type EmbeddedSummaryInput,
  type EventEmbedContextResponse,
  type EventReadinessReport,
  type HostAssetDescriptor,
  type HostCatalogModel,
  type HostPackedCatalogItem,
  type StageEvent,
} from '@stagemanifest/core';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { ServerConfig } from '../config.js';
import type { DatabaseAdapter } from '../db/adapter.js';
import {
  attachments,
  connectorTypes,
  eventContainerOverrides,
  eventEmbeddedDocuments,
  eventItems,
  eventRequirementOverrides,
  eventUnitAssignments,
  signalTypes,
  wirelessFamilies,
} from '../db/schema.js';
import { loadCatalogGraph } from '../http/mappers.js';
import { computeEventPatchSheetFromData, loadEventPatchRows } from './event-patch-loader.js';
import { loadEventStagePlotsWithVerification } from './event-stage-plot-loader.js';

/** Summary of Patch List readiness handoff returned alongside `GET /api/events/:id/readiness`. */
export interface ServerPatchSummary {
  readonly actCount: number;
  readonly deviceCount: number;
  readonly totalCableRuns: number;
  readonly errorCount: number;
  readonly warningCount: number;
  readonly supersededCableKinds: readonly string[];
}

/** Summary of legacy Stage Plot verification returned alongside `GET /api/events/:id/readiness`. */
export interface ServerStagePlotSummary {
  readonly plotCount: number;
  readonly circuitCount: number;
  readonly runCount: number;
  readonly errorCount: number;
  readonly warningCount: number;
}

/** Full readiness payload computed by `computeEventReadinessForServer`. */
export interface ComputedEventReadinessResult {
  readonly readiness: EventReadinessReport;
  readonly patchSummary: ServerPatchSummary | null;
  readonly stagePlotSummary: ServerStagePlotSummary | null;
  readonly shortfallCount: number;
}

/** Computes total actionable shortfall count from an `EventReadinessReport`. */
export function countReadinessShortfalls(report: EventReadinessReport): number {
  const itemShortfalls = report.items.filter((i) => i.shortfall > 0).length;
  const modelShortfalls = report.embeddedModelDemands?.filter((m) => m.shortfall > 0).length ?? 0;
  const cableShortfalls =
    report.embeddedCableRuns?.filter((r) => r.status === 'missing' || r.status === 'too_short')
      .length ?? 0;
  const total = itemShortfalls + modelShortfalls + cableShortfalls;
  if (!report.isReady && total === 0) {
    return 1;
  }
  return total;
}

/** Computes `solveEventReadiness` with embedded document summaries plus legacy Patch/StagePlot handoffs. */
export function computeEventReadinessForServer(
  db: DatabaseAdapter,
  event: StageEvent,
): ComputedEventReadinessResult {
  const graph = loadCatalogGraph(db, false);
  const items = db.orm.select().from(eventItems).where(eq(eventItems.eventId, event.id)).all();
  const assignments = db.orm
    .select()
    .from(eventUnitAssignments)
    .where(eq(eventUnitAssignments.eventId, event.id))
    .all();
  const containerOverrides = db.orm
    .select()
    .from(eventContainerOverrides)
    .where(eq(eventContainerOverrides.eventId, event.id))
    .all();
  const waivers = db.orm
    .select()
    .from(eventRequirementOverrides)
    .where(eq(eventRequirementOverrides.eventId, event.id))
    .all();
  const allConnectorTypes = db.orm.select().from(connectorTypes).all();

  const patchRows = loadEventPatchRows(db, event.id);
  const hasPatchData =
    patchRows.acts.length > 0 ||
    patchRows.devices.length > 0 ||
    patchRows.inputPatches.length > 0 ||
    patchRows.outputPatches.length > 0;
  const patchSheet = hasPatchData
    ? computeEventPatchSheetFromData({
        event,
        acts: patchRows.acts,
        devices: patchRows.devices,
        inputPatches: patchRows.inputPatches,
        outputPatches: patchRows.outputPatches,
        eventItems: items,
        assignments,
        containerOverrides,
        categories: graph.categories,
        models: graph.models,
        units: graph.units,
        bulkStock: graph.bulkStock,
        connectorTypes: allConnectorTypes,
        signalTypes: db.orm.select().from(signalTypes).all(),
      })
    : null;

  const stagePlotData = loadEventStagePlotsWithVerification(db, event.id);
  const supersededKinds = new Set<string>([
    ...(patchSheet?.rollup.supersededCableRequirementKinds ?? []),
    ...stagePlotData.verification.supersededRequirementKinds,
  ]);
  const supersededShortfalls = new Set<string>([
    ...(patchSheet?.rollup.supersededCableShortfallKinds ?? []),
    ...stagePlotData.verification.supersededShortfalls,
  ]);

  const embeddedDocs = db.orm
    .select()
    .from(eventEmbeddedDocuments)
    .where(eq(eventEmbeddedDocuments.eventId, event.id))
    .orderBy(asc(eventEmbeddedDocuments.sortOrder), asc(eventEmbeddedDocuments.updatedAt))
    .all();

  const embeddedSummaries: EmbeddedSummaryInput[] = embeddedDocs.map((doc) => ({
    ...doc.summary,
    docId: doc.id,
    docLabel: doc.label,
  }));

  const allFamilies = db.orm.select().from(wirelessFamilies).all();
  const readiness = solveEventReadiness({
    event,
    eventItems: items,
    assignments,
    containerOverrides,
    waivers,
    models: graph.models,
    units: graph.units,
    bulkStock: graph.bulkStock,
    supersededRequirementKinds: supersededKinds.size > 0 ? supersededKinds : undefined,
    supersededShortfalls: supersededShortfalls.size > 0 ? supersededShortfalls : undefined,
    wirelessFamilies: allFamilies,
    embeddedSummaries: embeddedSummaries.length > 0 ? embeddedSummaries : undefined,
    connectorTypes: allConnectorTypes,
  });

  const patchSummary: ServerPatchSummary | null = patchSheet
    ? {
        actCount: patchSheet.acts.length,
        deviceCount: patchSheet.devices.length,
        totalCableRuns: patchSheet.rollup.cableRuns.length,
        errorCount: patchSheet.validation.filter((v) => v.severity === 'error').length,
        warningCount: patchSheet.validation.filter((v) => v.severity === 'warning').length,
        supersededCableKinds: patchSheet.rollup.supersededCableRequirementKinds,
      }
    : null;

  const stagePlotSummary: ServerStagePlotSummary | null =
    stagePlotData.plots.length > 0
      ? {
          plotCount: stagePlotData.plots.length,
          circuitCount: stagePlotData.verification.circuits.length,
          runCount: stagePlotData.verification.runs.length,
          errorCount: stagePlotData.verification.issues.filter((i) => i.severity === 'error')
            .length,
          warningCount: stagePlotData.verification.issues.filter((i) => i.severity === 'warning')
            .length,
        }
      : null;

  return {
    readiness,
    patchSummary,
    stagePlotSummary,
    shortfallCount: countReadinessShortfalls(readiness),
  };
}

/** Builds the authenticated host context payload for `GET /api/events/:id/embed-context`. */
export function buildEventEmbedContext(
  db: DatabaseAdapter,
  config: ServerConfig,
  event: StageEvent,
  filterAppKind?: EmbedAppKind,
): EventEmbedContextResponse {
  const graph = loadCatalogGraph(db, false);
  const categoryNameById = new Map(graph.categories.map((c) => [c.id, c.name]));

  const availableByModel = new Map<string, number>();
  for (const u of graph.units) {
    if (u.status === 'available') {
      availableByModel.set(u.modelId, (availableByModel.get(u.modelId) ?? 0) + 1);
    }
  }
  for (const b of graph.bulkStock) {
    availableByModel.set(b.modelId, (availableByModel.get(b.modelId) ?? 0) + b.quantity);
  }

  const items = db.orm.select().from(eventItems).where(eq(eventItems.eventId, event.id)).all();
  const packedByModel = new Map<string, number>();
  for (const item of items) {
    packedByModel.set(item.modelId, (packedByModel.get(item.modelId) ?? 0) + item.quantity);
  }
  if (event.status === 'planned') {
    const assignments = db.orm
      .select()
      .from(eventUnitAssignments)
      .where(eq(eventUnitAssignments.eventId, event.id))
      .all();
    const overrides = db.orm
      .select()
      .from(eventContainerOverrides)
      .where(eq(eventContainerOverrides.eventId, event.id))
      .all();
    const expanded = expandPlannedEventContainers({
      eventId: event.id,
      eventItems: items,
      assignments,
      overrides,
      units: graph.units,
      bulkStock: graph.bulkStock,
    });
    for (const cu of expanded.childUnits) {
      packedByModel.set(cu.unit.modelId, (packedByModel.get(cu.unit.modelId) ?? 0) + 1);
    }
    for (const cb of expanded.childBulk) {
      packedByModel.set(
        cb.bulkStock.modelId,
        (packedByModel.get(cb.bulkStock.modelId) ?? 0) + cb.bulkStock.quantity,
      );
    }
  }

  const modelAttachments = db.orm
    .select()
    .from(attachments)
    .where(
      and(
        eq(attachments.entityType, 'model'),
        inArray(attachments.kind, ['gll_data', 'wss_speaker', 'photo']),
      ),
    )
    .orderBy(asc(attachments.createdAt))
    .all();

  const attachmentsByModelId = new Map<string, HostAssetDescriptor[]>();
  for (const att of modelAttachments) {
    const list = attachmentsByModelId.get(att.entityId) ?? [];
    list.push({
      assetId: att.id,
      kind: att.kind,
      filename: att.filename,
      mimeType: att.mimeType,
      byteLength: att.byteSize,
    });
    attachmentsByModelId.set(att.entityId, list);
  }

  const toCatalogModel = (m: (typeof graph.models)[number]): HostCatalogModel => ({
    modelId: m.id,
    modelName: m.name,
    categoryName: categoryNameById.get(m.categoryId) ?? 'Uncategorized',
    availableQuantity: availableByModel.get(m.id) ?? 0,
    powerDrawWatts: m.specs.powerDrawWatts ?? null,
    acMaxAmps: m.specs.acMaxAmps ?? m.specs.acPowerAmps ?? null,
    wssBuiltinSpeakerId: m.wssBuiltinSpeakerId ?? null,
    ports: m.ports.items,
    attachments: attachmentsByModelId.get(m.id) ?? [],
  });

  const catalogModels: HostCatalogModel[] = graph.models
    .filter((m) => m.archivedAt === null)
    .map(toCatalogModel);

  const modelsById = new Map(graph.models.map((m) => [m.id, m]));
  const packedItems: HostPackedCatalogItem[] = [];
  for (const [modelId, packedQuantity] of packedByModel.entries()) {
    if (packedQuantity <= 0) continue;
    const model = modelsById.get(modelId);
    if (!model) continue;
    packedItems.push({
      ...toCatalogModel(model),
      packedQuantity,
    });
  }
  packedItems.sort((a, b) => a.modelName.localeCompare(b.modelName));

  const eventAssetRows = db.orm
    .select()
    .from(attachments)
    .where(
      and(
        eq(attachments.entityType, 'event'),
        eq(attachments.entityId, event.id),
        eq(attachments.kind, 'stage_underlay'),
      ),
    )
    .orderBy(asc(attachments.createdAt))
    .all();

  const eventAssets: HostAssetDescriptor[] = eventAssetRows.map((a) => ({
    assetId: a.id,
    kind: a.kind,
    filename: a.filename,
    mimeType: a.mimeType,
    byteLength: a.byteSize,
  }));

  const embeddedDocs = db.orm
    .select()
    .from(eventEmbeddedDocuments)
    .where(eq(eventEmbeddedDocuments.eventId, event.id))
    .orderBy(asc(eventEmbeddedDocuments.sortOrder), asc(eventEmbeddedDocuments.updatedAt))
    .all();

  const companionDocuments: CompanionDocumentDescriptor[] = embeddedDocs
    .filter((d) => !filterAppKind || d.appKind !== filterAppKind)
    .map((d) => ({
      appKind: d.appKind,
      documentId: d.id,
      label: d.label,
      documentJson: d.documentJson,
    }));

  return {
    stageplotAppUrl: config.stageplotAppUrl,
    eventContext: {
      id: event.id,
      name: event.name,
      ...(event.venue ? { venue: event.venue } : {}),
      startDate: event.startAt,
      endDate: event.endAt,
      ...(event.notes ? { notes: event.notes } : {}),
    },
    catalogContext: {
      packedItems,
      catalogModels,
    },
    eventAssets,
    companionDocuments,
  };
}

/** Clones all `event_embedded_documents` from `srcEventId` to `dstEventId` inside a transaction. */
export function cloneEventEmbeddedDocuments(
  tx: Pick<DatabaseAdapter['orm'], 'select' | 'insert'>,
  srcEventId: string,
  dstEventId: string,
  nowIso: string,
  userId: string | null,
): void {
  const srcDocs = tx
    .select()
    .from(eventEmbeddedDocuments)
    .where(eq(eventEmbeddedDocuments.eventId, srcEventId))
    .orderBy(asc(eventEmbeddedDocuments.sortOrder))
    .all();
  for (const doc of srcDocs) {
    tx.insert(eventEmbeddedDocuments)
      .values({
        id: createId(),
        eventId: dstEventId,
        appKind: doc.appKind,
        label: doc.label,
        sortOrder: doc.sortOrder,
        revision: 1,
        documentJson: doc.documentJson,
        documentSha256: doc.documentSha256,
        summary: doc.summary,
        summarySha256: doc.summarySha256,
        derivedExports: doc.derivedExports,
        updatedAt: nowIso,
        updatedByUserId: userId,
      })
      .run();
  }
}

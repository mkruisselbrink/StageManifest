// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * MCP tool definitions and handlers for proposing brand-new catalog models,
 * new serialized asset units, bulk/consumable stock additions, staged creation
 * attachments, and batch invoice intake (`catalog:enrich` + `attachments:write`).
 */

import type { StagedUnitProposalAttachmentKind } from '@stagemanifest/core';
import { loadAttachmentPayload } from './attachment-loader.js';
import type { StageManifestBearerClient } from './client.js';

/** MCP tool descriptors for non-destructive creation proposals. */
export const CREATION_MCP_TOOLS = [
  {
    name: 'propose_new_model',
    description:
      'Propose a brand-new catalog model for admin review in /enrichment (supports deferred manufacturerName creation on approval, specs, ports, and replacement cost).',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        modelNumber: { type: 'string' },
        categoryId: { type: 'string', description: 'Category ID from get_catalog_taxonomy' },
        manufacturerId: { type: 'string' },
        manufacturerName: {
          type: 'string',
          description: 'Existing or new manufacturer name (created only on admin approval)',
        },
        trackingMode: { type: 'string', enum: ['serialized', 'bulk', 'consumable'] },
        isContainer: { type: 'boolean' },
        weightGrams: { type: 'number' },
        defaultReplacementCostCents: { type: 'number', description: 'Integer cents (>= 0)' },
        specs: { type: 'object' },
        ports: { type: 'object' },
        requirements: { type: 'object' },
        provides: { type: 'object' },
        providesInternally: { type: 'object' },
        notes: { type: 'string' },
        sourceSummary: { type: 'string' },
      },
      required: ['name', 'categoryId'],
    },
  },
  {
    name: 'propose_new_unit',
    description:
      'Propose new serialized unit(s) targeting an existing modelId OR a pending modelCreationProposalId (assetTag optional; auto-allocated on approval).',
    inputSchema: {
      type: 'object',
      properties: {
        modelId: { type: 'string' },
        modelCreationProposalId: { type: 'string' },
        quantity: { type: 'number', description: '1..50 (must be 1 if serial or assetTag is set)' },
        assetTag: { type: 'string' },
        name: { type: 'string' },
        serial: { type: 'string' },
        status: { type: 'string', enum: ['available', 'needs_repair', 'missing', 'retired'] },
        homeLocationId: { type: 'string' },
        parentUnitId: { type: 'string' },
        mountKind: { type: 'string', enum: ['mounted', 'stored', 'attached'] },
        weightGramsOverride: { type: 'number' },
        specOverrides: { type: 'object' },
        purchaseDate: { type: 'string', description: 'ISO YYYY-MM-DD' },
        purchaseCostCents: {
          type: 'number',
          description: 'Integer cents (>= 0; 0 for free/bundled)',
        },
        supplierId: { type: 'string' },
        supplierName: { type: 'string', description: 'Existing or new supplier name' },
        orderNumber: { type: 'string' },
        warrantyMonths: { type: 'number' },
        notes: { type: 'string' },
        sourceSummary: { type: 'string' },
      },
    },
  },
  {
    name: 'propose_bulk_stock',
    description:
      'Propose a bulk/consumable stock addition (mode="add" default) or exact set targeting an existing modelId or pending modelCreationProposalId.',
    inputSchema: {
      type: 'object',
      properties: {
        modelId: { type: 'string' },
        modelCreationProposalId: { type: 'string' },
        mode: { type: 'string', enum: ['add', 'set'] },
        quantity: { type: 'number' },
        locationId: { type: 'string' },
        containerUnitId: { type: 'string' },
        notes: { type: 'string' },
        sourceSummary: { type: 'string' },
      },
      required: ['quantity'],
    },
  },
  {
    name: 'propose_creation_attachment',
    description:
      'Stage a photo, manual, datasheet, or receipt PDF on a pending modelCreationProposalId or unitCreationProposalId.',
    inputSchema: {
      type: 'object',
      properties: {
        modelCreationProposalId: { type: 'string' },
        unitCreationProposalId: { type: 'string' },
        kind: {
          type: 'string',
          enum: [
            'manual_pdf',
            'datasheet_pdf',
            'photo',
            'frequency_response_chart',
            'polar_pattern_chart',
            'gll_data',
            'wss_speaker',
            'receipt',
            'other',
          ],
        },
        filename: { type: 'string' },
        sourceUrl: { type: 'string' },
        filePath: { type: 'string' },
        contentBase64: { type: 'string' },
        mimeType: { type: 'string' },
      },
      required: ['kind'],
    },
  },
  {
    name: 'propose_batch_creations',
    description:
      'Submit up to 50 new models, linked new units, and bulk stock additions from a single invoice in one atomic batch (use clientRef on modelProposals and modelCreationRef on unitProposals/bulkProposals to link them).',
    inputSchema: {
      type: 'object',
      properties: {
        modelProposals: { type: 'array', items: { type: 'object' } },
        unitProposals: { type: 'array', items: { type: 'object' } },
        bulkProposals: { type: 'array', items: { type: 'object' } },
      },
    },
  },
] as const;

/** Handles MCP calls for creation proposal tools; returns `undefined` if `name` is not a creation tool. */
export async function handleCreationToolCall(
  name: string,
  args: Record<string, unknown>,
  client: StageManifestBearerClient,
  remoteFetchImpl?: typeof fetch,
): Promise<unknown | undefined> {
  switch (name) {
    case 'propose_new_model':
      return client.proposeNewModel(args);
    case 'propose_new_unit':
      return client.proposeNewUnit(args);
    case 'propose_bulk_stock':
      return client.proposeBulkStock(args);
    case 'propose_creation_attachment': {
      const kind = String(args.kind) as StagedUnitProposalAttachmentKind;
      const modelCreationProposalId =
        typeof args.modelCreationProposalId === 'string' ? args.modelCreationProposalId : undefined;
      const unitCreationProposalId =
        typeof args.unitCreationProposalId === 'string' ? args.unitCreationProposalId : undefined;
      if (!modelCreationProposalId && !unitCreationProposalId) {
        throw new Error(
          'propose_creation_attachment requires modelCreationProposalId or unitCreationProposalId.',
        );
      }
      const loaded = await loadAttachmentPayload({
        kind,
        filename: typeof args.filename === 'string' ? args.filename : undefined,
        sourceUrl: typeof args.sourceUrl === 'string' ? args.sourceUrl : undefined,
        filePath: typeof args.filePath === 'string' ? args.filePath : undefined,
        contentBase64: typeof args.contentBase64 === 'string' ? args.contentBase64 : undefined,
        mimeType: typeof args.mimeType === 'string' ? args.mimeType : undefined,
        fetchImpl: remoteFetchImpl,
      });
      return client.proposeCreationAttachment(
        { modelCreationProposalId, unitCreationProposalId },
        {
          kind,
          filename: loaded.filename,
          mimeType: loaded.mimeType,
          data: loaded.data,
          sourceUrl: loaded.sourceUrl,
        },
      );
    }
    case 'propose_batch_creations':
      return client.proposeBatchCreations({
        modelProposals: Array.isArray(args.modelProposals)
          ? (args.modelProposals as Record<string, unknown>[])
          : [],
        unitProposals: Array.isArray(args.unitProposals)
          ? (args.unitProposals as Record<string, unknown>[])
          : [],
        bulkProposals: Array.isArray(args.bulkProposals)
          ? (args.bulkProposals as Record<string, unknown>[])
          : [],
      });
    default:
      return undefined;
  }
}

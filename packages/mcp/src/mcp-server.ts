// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Model Context Protocol (MCP) stdio server exposing StageManifest catalog
 * search, taxonomy/schema lookup, AI enrichment proposal submission, manual &
 * datasheet attachment upload, event readiness, event patch sheet, and RF overview tools.
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import type {
  AttachmentReclassificationProposal,
  StagedProposalAttachmentKind,
  StagedUnitProposalAttachmentKind,
} from '@stagemanifest/core';
import { formatAttachmentToolResult, loadAttachmentPayload } from './attachment-loader.js';
import { loadMcpConfig, StageManifestBearerClient } from './client.js';
import { CREATION_MCP_TOOLS, handleCreationToolCall } from './creation-tools.js';

/** Tool definitions exposed by the StageManifest MCP server. */
export const STAGE_MANIFEST_MCP_TOOLS = [
  {
    name: 'search_models',
    description:
      'Search StageManifest equipment models by keyword, categoryId, missingManual, missingDatasheet, missingPorts, missingWeight, hasNonSchemaSpecs, or missingSpeakerRole. Each returned model includes attachmentKinds.',
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string' },
        categoryId: { type: 'string' },
        missingManual: { type: 'boolean' },
        missingDatasheet: { type: 'boolean' },
        missingPorts: { type: 'boolean' },
        missingWeight: { type: 'boolean' },
        hasNonSchemaSpecs: { type: 'boolean' },
        missingSpeakerRole: { type: 'boolean' },
      },
    },
  },
  {
    name: 'get_model',
    description:
      'Fetch a single equipment model with its existing specs, physical I/O ports, units, and attachments.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
    },
  },
  {
    name: 'get_catalog_taxonomy',
    description:
      'Fetch categories, manufacturers, signalTypes, connectorTypes, standTypes, all 13 canonical AV specSchemas, universalSpecFields (powerDrawWatts, rackUnits, etc.), suggestedBatteryTypes, requirementVocabulary, and requirements/provides/providesInternally item schemas before submitting enrichment proposals.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_attachment',
    description:
      'Fetch an existing attachment file by attachmentId (from get_model or get_unit). Returns native MCP image content for raster images (enabling visual inspection of photos vs. frequency response or polar pattern charts), UTF-8 text for JSON/text files, or base64 content for PDFs and GLL binaries (up to 8 MiB inline). Respects server RBAC (receipts and import dumps require elevated scopes).',
    inputSchema: {
      type: 'object',
      properties: {
        attachmentId: { type: 'string' },
        includeContent: { type: 'boolean' },
      },
      required: ['attachmentId'],
    },
  },
  {
    name: 'propose_model_enrichment',
    description:
      'Submit a staged enrichment or metadata-cleanup proposal for admin review in /enrichment. Call get_catalog_taxonomy first so proposedSpecs keys, allowedValues, and proposedPorts connector/signal IDs match the registry. Set a key to null inside proposedSpecs or proposedSpecs.custom to propose removing a stale spec key. Pass proposedAttachmentReclassifications to propose reclassifying existing model attachments (e.g., photo -> polar_pattern_chart or frequency_response_chart, or other -> gll_data).',
    inputSchema: {
      type: 'object',
      properties: {
        modelId: { type: 'string' },
        proposedName: { type: 'string' },
        proposedModelNumber: { type: 'string' },
        proposedManufacturerId: { type: 'string' },
        proposedCategoryId: { type: 'string' },
        proposedSpecs: { type: 'object' },
        proposedPorts: { type: 'object' },
        proposedRequirements: { type: 'object' },
        proposedProvides: { type: 'object' },
        proposedProvidesInternally: { type: 'object' },
        proposedWeightGrams: { type: 'number' },
        proposedNotes: { type: 'string' },
        proposedAttachmentReclassifications: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              attachmentId: { type: 'string' },
              proposedKind: {
                type: 'string',
                enum: [
                  'manual_pdf',
                  'datasheet_pdf',
                  'photo',
                  'frequency_response_chart',
                  'polar_pattern_chart',
                  'gll_data',
                  'wss_speaker',
                  'other',
                ],
              },
            },
            required: ['attachmentId', 'proposedKind'],
          },
        },
        sourceSummary: { type: 'string' },
      },
      required: ['modelId'],
    },
  },
  {
    name: 'propose_model_attachment',
    description:
      'Stage a manual PDF, datasheet PDF, photo, frequency response chart PNG/JPG, polar pattern chart PNG/JPG, GLL loudspeaker file (.gll), .wss-speaker.json, or other reference file on a model enrichment proposal for admin preview & approval in /enrichment (requires only catalog:enrich scope). Attaches to the model’s active pending proposal or creates one automatically. Supply an https:// sourceUrl, local filePath, or contentBase64.',
    inputSchema: {
      type: 'object',
      properties: {
        modelId: { type: 'string' },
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
            'other',
          ],
        },
        filename: { type: 'string' },
        sourceUrl: { type: 'string' },
        filePath: { type: 'string' },
        contentBase64: { type: 'string' },
        mimeType: { type: 'string' },
        proposalId: { type: 'string' },
        sourceSummary: { type: 'string' },
      },
      required: ['modelId', 'kind'],
    },
  },
  {
    name: 'list_events',
    description: 'List upcoming and historical StageManifest events (gigs, loans, repairs).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_event_readiness',
    description:
      'Run the exact max-flow cable, accessory, power, and wireless RF readiness solver for an event.',
    inputSchema: {
      type: 'object',
      properties: { eventId: { type: 'string' } },
      required: ['eventId'],
    },
  },
  {
    name: 'get_event_patch_sheet',
    description:
      'Fetch an event’s full Input/Output Patch List, multi-act / Festival Base layers, multi-hop patch devices, cross-act peak gear/stand/cable rollup, and live hardware validation diagnostics.',
    inputSchema: {
      type: 'object',
      properties: { eventId: { type: 'string' } },
      required: ['eventId'],
    },
  },
  {
    name: 'get_rf_overview',
    description:
      'Group wireless microphones, receivers, and IEMs by system family and RF band with numeric MHz bounds and pairwise frequency overlap clusters.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'list_units',
    description:
      'List serialized asset units filtered by modelId, categoryId, locationId, status, or search.',
    inputSchema: {
      type: 'object',
      properties: {
        modelId: { type: 'string' },
        categoryId: { type: 'string' },
        locationId: { type: 'string' },
        status: { type: 'string' },
        search: { type: 'string' },
      },
    },
  },
  {
    name: 'get_unit',
    description:
      'Fetch a serialized unit by ID or asset tag, including specOverrides and attachments.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
    },
  },
  {
    name: 'propose_unit_enrichment',
    description:
      'Submit a non-destructive unit-level enrichment proposal (assetTag, specOverrides, serial, weight, notes, purchaseDate, purchaseCostCents, supplierId/supplierName, orderNumber, warrantyMonths) for admin approval.',
    inputSchema: {
      type: 'object',
      properties: {
        unitId: { type: 'string' },
        proposedAssetTag: { type: 'string', description: 'New unique asset tag on approval' },
        proposedSpecOverrides: { type: 'object' },
        proposedSerialNumber: { type: 'string' },
        proposedWeightGramsOverride: { type: 'number' },
        proposedNotes: { type: 'string' },
        proposedPurchaseDate: { type: 'string', description: 'ISO date YYYY-MM-DD' },
        proposedPurchaseCostCents: { type: 'number', description: 'Integer cents (e.g. 84800)' },
        proposedSupplierId: { type: 'string', description: 'Existing supplier UUID' },
        proposedSupplierName: {
          type: 'string',
          description: 'Fallback supplier name (matched case-insensitively or created on approval)',
        },
        proposedOrderNumber: { type: 'string' },
        proposedWarrantyMonths: { type: 'number', description: 'Integer months (e.g. 12, 24, 36)' },
        sourceSummary: { type: 'string' },
      },
      required: ['unitId'],
    },
  },
  {
    name: 'propose_unit_attachment',
    description:
      'Stage a unit attachment (receipt PDF/image, label photo, calibration doc, datasheet, etc.) on a pending unit enrichment proposal. Pass either proposalId or unitId (auto-attaches to or creates the unit pending proposal).',
    inputSchema: {
      type: 'object',
      properties: {
        proposalId: { type: 'string' },
        unitId: { type: 'string' },
        kind: {
          type: 'string',
          enum: [
            'receipt',
            'photo',
            'manual_pdf',
            'datasheet_pdf',
            'frequency_response_chart',
            'polar_pattern_chart',
            'gll_data',
            'wss_speaker',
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
    name: 'propose_batch_unit_enrichment',
    description:
      'Submit up to 50 unit-level enrichment proposals (including proposedAssetTag, purchase metadata, serial, orderNumber, specOverrides) in a single batch for admin review.',
    inputSchema: {
      type: 'object',
      properties: {
        unitProposals: { type: 'array', items: { type: 'object' } },
      },
      required: ['unitProposals'],
    },
  },
  {
    name: 'propose_batch_enrichment',
    description:
      'Submit up to 50 model and/or unit enrichment proposals in a single batch for human review.',
    inputSchema: {
      type: 'object',
      properties: {
        modelProposals: { type: 'array', items: { type: 'object' } },
        unitProposals: { type: 'array', items: { type: 'object' } },
      },
    },
  },
  ...CREATION_MCP_TOOLS,
] as const;

/** Options for `createStageManifestMcpServer`. */
export interface CreateMcpServerOptions {
  /** Custom `fetch` implementation used when downloading remote `sourceUrl` attachments. */
  readonly remoteFetchImpl?: typeof fetch;
}

/** Creates a configured StageManifest MCP `Server` instance bound to `client`. */
export function createStageManifestMcpServer(
  client: StageManifestBearerClient,
  options: CreateMcpServerOptions = {},
): Server {
  const server = new Server(
    { name: 'stagemanifest-mcp', version: '0.1.0' },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [...STAGE_MANIFEST_MCP_TOOLS],
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const args = (request.params.arguments ?? {}) as Record<string, unknown>;
    let result: unknown;

    switch (request.params.name) {
      case 'search_models':
        result = await client.searchModels({
          q: typeof args.q === 'string' ? args.q : undefined,
          categoryId: typeof args.categoryId === 'string' ? args.categoryId : undefined,
          missingManual: args.missingManual === true,
          missingDatasheet: args.missingDatasheet === true,
          missingPorts: args.missingPorts === true,
          missingWeight: args.missingWeight === true,
          hasNonSchemaSpecs: args.hasNonSchemaSpecs === true,
          missingSpeakerRole: args.missingSpeakerRole === true,
        });
        break;
      case 'get_model':
        result = await client.getModel(String(args.id));
        break;
      case 'get_catalog_taxonomy':
        result = await client.getTaxonomy();
        break;
      case 'get_attachment': {
        const file = await client.getAttachmentFile(String(args.attachmentId));
        return formatAttachmentToolResult(file, args.includeContent !== false);
      }
      case 'propose_model_enrichment':
        result = await client.proposeEnrichment(String(args.modelId), {
          proposedName: typeof args.proposedName === 'string' ? args.proposedName : undefined,
          proposedModelNumber:
            typeof args.proposedModelNumber === 'string' ? args.proposedModelNumber : undefined,
          proposedManufacturerId:
            typeof args.proposedManufacturerId === 'string'
              ? args.proposedManufacturerId
              : undefined,
          proposedCategoryId:
            typeof args.proposedCategoryId === 'string' ? args.proposedCategoryId : undefined,
          proposedSpecs: args.proposedSpecs,
          proposedPorts: args.proposedPorts,
          proposedRequirements: args.proposedRequirements,
          proposedProvides: args.proposedProvides,
          proposedProvidesInternally: args.proposedProvidesInternally,
          proposedWeightGrams:
            typeof args.proposedWeightGrams === 'number' ? args.proposedWeightGrams : undefined,
          proposedNotes: typeof args.proposedNotes === 'string' ? args.proposedNotes : undefined,
          proposedAttachmentReclassifications: Array.isArray(
            args.proposedAttachmentReclassifications,
          )
            ? (args.proposedAttachmentReclassifications as AttachmentReclassificationProposal[])
            : undefined,
          sourceSummary: typeof args.sourceSummary === 'string' ? args.sourceSummary : undefined,
        });
        break;
      case 'propose_model_attachment': {
        const kind = String(args.kind) as StagedProposalAttachmentKind;
        const loaded = await loadAttachmentPayload({
          kind,
          filename: typeof args.filename === 'string' ? args.filename : undefined,
          sourceUrl: typeof args.sourceUrl === 'string' ? args.sourceUrl : undefined,
          filePath: typeof args.filePath === 'string' ? args.filePath : undefined,
          contentBase64: typeof args.contentBase64 === 'string' ? args.contentBase64 : undefined,
          mimeType: typeof args.mimeType === 'string' ? args.mimeType : undefined,
          fetchImpl: options.remoteFetchImpl,
        });
        result = await client.proposeModelAttachment(String(args.modelId), {
          kind,
          filename: loaded.filename,
          mimeType: loaded.mimeType,
          data: loaded.data,
          sourceUrl: loaded.sourceUrl,
          proposalId: typeof args.proposalId === 'string' ? args.proposalId : undefined,
          sourceSummary: typeof args.sourceSummary === 'string' ? args.sourceSummary : undefined,
        });
        break;
      }
      case 'list_events':
        result = await client.listEvents();
        break;
      case 'get_event_readiness':
        result = await client.getEventReadiness(String(args.eventId));
        break;
      case 'get_event_patch_sheet':
        result = await client.getEventPatchSheet(String(args.eventId));
        break;
      case 'get_rf_overview':
        result = await client.getRfOverview();
        break;
      case 'list_units':
        result = await client.listUnits({
          modelId: typeof args.modelId === 'string' ? args.modelId : undefined,
          categoryId: typeof args.categoryId === 'string' ? args.categoryId : undefined,
          locationId: typeof args.locationId === 'string' ? args.locationId : undefined,
          status: typeof args.status === 'string' ? args.status : undefined,
          q: typeof args.search === 'string' ? args.search : undefined,
        });
        break;
      case 'get_unit':
        result = await client.getUnit(String(args.id));
        break;
      case 'propose_unit_enrichment':
        result = await client.proposeUnitEnrichment({
          unitId: String(args.unitId),
          proposedAssetTag:
            typeof args.proposedAssetTag === 'string' ? args.proposedAssetTag : undefined,
          proposedSpecOverrides: args.proposedSpecOverrides,
          proposedSerialNumber:
            typeof args.proposedSerialNumber === 'string' ? args.proposedSerialNumber : undefined,
          proposedWeightGramsOverride:
            typeof args.proposedWeightGramsOverride === 'number'
              ? args.proposedWeightGramsOverride
              : undefined,
          proposedNotes: typeof args.proposedNotes === 'string' ? args.proposedNotes : undefined,
          proposedPurchaseDate:
            typeof args.proposedPurchaseDate === 'string' ? args.proposedPurchaseDate : undefined,
          proposedPurchaseCostCents:
            typeof args.proposedPurchaseCostCents === 'number'
              ? args.proposedPurchaseCostCents
              : undefined,
          proposedSupplierId:
            typeof args.proposedSupplierId === 'string' ? args.proposedSupplierId : undefined,
          proposedSupplierName:
            typeof args.proposedSupplierName === 'string' ? args.proposedSupplierName : undefined,
          proposedOrderNumber:
            typeof args.proposedOrderNumber === 'string' ? args.proposedOrderNumber : undefined,
          proposedWarrantyMonths:
            typeof args.proposedWarrantyMonths === 'number'
              ? args.proposedWarrantyMonths
              : undefined,
          sourceSummary: typeof args.sourceSummary === 'string' ? args.sourceSummary : undefined,
        });
        break;
      case 'propose_unit_attachment': {
        const kind = String(args.kind) as StagedUnitProposalAttachmentKind;
        const proposalId = typeof args.proposalId === 'string' ? args.proposalId : undefined;
        const unitId = typeof args.unitId === 'string' ? args.unitId : undefined;
        if (!proposalId && !unitId) {
          throw new Error('propose_unit_attachment requires either proposalId or unitId.');
        }
        const loaded = await loadAttachmentPayload({
          kind,
          filename: typeof args.filename === 'string' ? args.filename : undefined,
          sourceUrl: typeof args.sourceUrl === 'string' ? args.sourceUrl : undefined,
          filePath: typeof args.filePath === 'string' ? args.filePath : undefined,
          contentBase64: typeof args.contentBase64 === 'string' ? args.contentBase64 : undefined,
          mimeType: typeof args.mimeType === 'string' ? args.mimeType : undefined,
          fetchImpl: options.remoteFetchImpl,
        });
        result = await client.proposeUnitAttachment(
          { proposalId, unitId },
          {
            kind,
            filename: loaded.filename,
            mimeType: loaded.mimeType,
            data: loaded.data,
            sourceUrl: loaded.sourceUrl,
          },
        );
        break;
      }
      case 'propose_batch_unit_enrichment':
        result = await client.proposeBatchEnrichment({
          modelProposals: [],
          unitProposals: Array.isArray(args.unitProposals)
            ? (args.unitProposals as Record<string, unknown>[])
            : [],
        });
        break;
      case 'propose_batch_enrichment':
        result = await client.proposeBatchEnrichment({
          modelProposals: Array.isArray(args.modelProposals)
            ? (args.modelProposals as Record<string, unknown>[])
            : [],
          unitProposals: Array.isArray(args.unitProposals)
            ? (args.unitProposals as Record<string, unknown>[])
            : [],
        });
        break;
      default: {
        const creationResult = await handleCreationToolCall(
          request.params.name,
          args,
          client,
          options.remoteFetchImpl,
        );
        if (creationResult === undefined) {
          throw new Error(`Unknown tool: ${request.params.name}`);
        }
        result = creationResult;
        break;
      }
    }

    return {
      content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
    };
  });

  return server;
}

const isMain =
  typeof process.argv[1] === 'string' &&
  (process.argv[1].endsWith('/mcp-server.ts') || process.argv[1].endsWith('/mcp-server.js'));

if (isMain) {
  const client = new StageManifestBearerClient(loadMcpConfig());
  const server = createStageManifestMcpServer(client);
  const transport = new StdioServerTransport();
  void server.connect(transport);
}

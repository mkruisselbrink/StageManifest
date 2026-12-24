// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Model Context Protocol (MCP) stdio server exposing StageManifest catalog
 * search, taxonomy/schema lookup, AI enrichment proposal submission, manual &
 * datasheet attachment upload, event readiness, event stage plot & patch sheet, and RF overview tools.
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
import { handleKitToolCall, KIT_MCP_TOOLS } from './kit-tools.js';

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
    name: 'get_event_stage_plot',
    description:
      'Fetch an event’s embedded stage plot documents with full Input/Output Patch Lists (patchSheet), acts, power circuits, and demand/preflight summaries (omits raw SVG markup by default unless includeSvgs is true).',
    inputSchema: {
      type: 'object',
      properties: {
        eventId: { type: 'string' },
        includeSvgs: { type: 'boolean' },
      },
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
        proposedParentUnitId: { type: 'string', description: 'Parent unit UUID (or "" to detach)' },
        proposedMountKind: { type: 'string', enum: ['mounted', 'stored', 'attached'] },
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
      'Submit up to 50 unit-level enrichment proposals (including proposedAssetTag, proposedParentUnitId, proposedMountKind, purchase metadata, serial, orderNumber, specOverrides) in a single batch for admin review.',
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
  ...KIT_MCP_TOOLS,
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
    const s = (k: string): string | undefined =>
      typeof args[k] === 'string' ? (args[k] as string) : undefined;
    const n = (k: string): number | undefined =>
      typeof args[k] === 'number' ? (args[k] as number) : undefined;
    let result: unknown;

    switch (request.params.name) {
      case 'search_models':
        result = await client.searchModels({
          q: s('q'),
          categoryId: s('categoryId'),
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
          proposedName: s('proposedName'),
          proposedModelNumber: s('proposedModelNumber'),
          proposedManufacturerId: s('proposedManufacturerId'),
          proposedCategoryId: s('proposedCategoryId'),
          proposedSpecs: args.proposedSpecs,
          proposedPorts: args.proposedPorts,
          proposedRequirements: args.proposedRequirements,
          proposedProvides: args.proposedProvides,
          proposedProvidesInternally: args.proposedProvidesInternally,
          proposedWeightGrams: n('proposedWeightGrams'),
          proposedNotes: s('proposedNotes'),
          proposedAttachmentReclassifications: Array.isArray(
            args.proposedAttachmentReclassifications,
          )
            ? (args.proposedAttachmentReclassifications as AttachmentReclassificationProposal[])
            : undefined,
          sourceSummary: s('sourceSummary'),
        });
        break;
      case 'propose_model_attachment': {
        const kind = String(args.kind) as StagedProposalAttachmentKind;
        const loaded = await loadAttachmentPayload({
          kind,
          filename: s('filename'),
          sourceUrl: s('sourceUrl'),
          filePath: s('filePath'),
          contentBase64: s('contentBase64'),
          mimeType: s('mimeType'),
          fetchImpl: options.remoteFetchImpl,
        });
        result = await client.proposeModelAttachment(String(args.modelId), {
          kind,
          filename: loaded.filename,
          mimeType: loaded.mimeType,
          data: loaded.data,
          sourceUrl: loaded.sourceUrl,
          proposalId: s('proposalId'),
          sourceSummary: s('sourceSummary'),
        });
        break;
      }
      case 'list_events':
        result = await client.listEvents();
        break;
      case 'get_event_readiness':
        result = await client.getEventReadiness(String(args.eventId));
        break;
      case 'get_event_stage_plot':
        result = await client.getEventStagePlot(String(args.eventId), args.includeSvgs === true);
        break;
      case 'get_rf_overview':
        result = await client.getRfOverview();
        break;
      case 'list_units':
        result = await client.listUnits({
          modelId: s('modelId'),
          categoryId: s('categoryId'),
          locationId: s('locationId'),
          status: s('status'),
          q: s('search'),
        });
        break;
      case 'get_unit':
        result = await client.getUnit(String(args.id));
        break;
      case 'propose_unit_enrichment': {
        result = await client.proposeUnitEnrichment({
          unitId: String(args.unitId),
          proposedAssetTag: s('proposedAssetTag'),
          proposedSpecOverrides: args.proposedSpecOverrides,
          proposedSerialNumber: s('proposedSerialNumber'),
          proposedWeightGramsOverride: n('proposedWeightGramsOverride'),
          proposedNotes: s('proposedNotes'),
          proposedPurchaseDate: s('proposedPurchaseDate'),
          proposedPurchaseCostCents: n('proposedPurchaseCostCents'),
          proposedSupplierId: s('proposedSupplierId'),
          proposedSupplierName: s('proposedSupplierName'),
          proposedOrderNumber: s('proposedOrderNumber'),
          proposedWarrantyMonths: n('proposedWarrantyMonths'),
          proposedParentUnitId: s('proposedParentUnitId'),
          proposedMountKind: s('proposedMountKind'),
          sourceSummary: s('sourceSummary'),
        });
        break;
      }
      case 'propose_unit_attachment': {
        const kind = String(args.kind) as StagedUnitProposalAttachmentKind;
        const proposalId = s('proposalId');
        const unitId = s('unitId');
        if (!proposalId && !unitId) {
          throw new Error('propose_unit_attachment requires either proposalId or unitId.');
        }
        const loaded = await loadAttachmentPayload({
          kind,
          filename: s('filename'),
          sourceUrl: s('sourceUrl'),
          filePath: s('filePath'),
          contentBase64: s('contentBase64'),
          mimeType: s('mimeType'),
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
        const kitResult = await handleKitToolCall(request.params.name, args, client);
        if (kitResult !== undefined) {
          result = kitResult;
          break;
        }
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

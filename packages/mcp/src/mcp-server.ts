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
import type { StagedProposalAttachmentKind } from '@stagemanifest/core';
import { loadAttachmentPayload } from './attachment-loader.js';
import { loadMcpConfig, StageManifestBearerClient } from './client.js';

/** Tool definitions exposed by the StageManifest MCP server. */
export const STAGE_MANIFEST_MCP_TOOLS = [
  {
    name: 'search_models',
    description:
      'Search StageManifest equipment models by keyword, categoryId, missingManual, or missingSpeakerRole.',
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string' },
        categoryId: { type: 'string' },
        missingManual: { type: 'boolean' },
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
      'Fetch categories, manufacturers, valid signalTypes, valid connectorTypes, and canonical AV specSchemas (field keys and allowedValues) before submitting enrichment proposals.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'propose_model_enrichment',
    description:
      'Submit a staged enrichment proposal for admin review in /enrichment. Call get_catalog_taxonomy first so proposedSpecs keys and proposedPorts connector/signal IDs match the registry. proposedPorts items use { direction: "in"|"out"|"bidirectional", connector, signal, signals?, count, label?, startNumber? }.',
    inputSchema: {
      type: 'object',
      properties: {
        modelId: { type: 'string' },
        proposedSpecs: { type: 'object' },
        proposedPorts: { type: 'object' },
        proposedRequirements: { type: 'object' },
        proposedProvides: { type: 'object' },
        proposedWeightGrams: { type: 'number' },
        proposedNotes: { type: 'string' },
        sourceSummary: { type: 'string' },
      },
      required: ['modelId'],
    },
  },
  {
    name: 'propose_model_attachment',
    description:
      'Stage a manual PDF, datasheet PDF, photo, .wss-speaker.json, or other reference file on a model enrichment proposal for admin preview & approval in /enrichment (requires only catalog:enrich scope). Attaches to the model’s active pending proposal or creates one automatically. Supply an https:// sourceUrl, local filePath, or contentBase64.',
    inputSchema: {
      type: 'object',
      properties: {
        modelId: { type: 'string' },
        kind: {
          type: 'string',
          enum: ['manual_pdf', 'datasheet_pdf', 'wss_speaker', 'photo', 'other'],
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
    description: 'Group wireless microphones, receivers, and IEMs by system family and RF band.',
    inputSchema: { type: 'object', properties: {} },
  },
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
          missingSpeakerRole: args.missingSpeakerRole === true,
        });
        break;
      case 'get_model':
        result = await client.getModel(String(args.id));
        break;
      case 'get_catalog_taxonomy':
        result = await client.getTaxonomy();
        break;
      case 'propose_model_enrichment':
        result = await client.proposeEnrichment(String(args.modelId), {
          proposedSpecs: args.proposedSpecs,
          proposedPorts: args.proposedPorts,
          proposedRequirements: args.proposedRequirements,
          proposedProvides: args.proposedProvides,
          proposedWeightGrams:
            typeof args.proposedWeightGrams === 'number' ? args.proposedWeightGrams : undefined,
          proposedNotes: typeof args.proposedNotes === 'string' ? args.proposedNotes : undefined,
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
      default:
        throw new Error(`Unknown tool: ${request.params.name}`);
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

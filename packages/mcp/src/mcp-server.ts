// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Model Context Protocol (MCP) stdio server exposing StageManifest catalog
 * search, AI enrichment proposal submission, event readiness, and RF overview tools.
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { loadMcpConfig, StageManifestBearerClient } from './client.js';

/** Tool definitions exposed by the StageManifest MCP server. */
export const STAGE_MANIFEST_MCP_TOOLS = [
  {
    name: 'search_models',
    description:
      'Search StageManifest equipment models by keyword, category, missing manual, or missing speaker role.',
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
    description: 'Fetch a single equipment model with its units and attachments.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
    },
  },
  {
    name: 'propose_model_enrichment',
    description:
      'Submit a staged enrichment proposal (specs, ports, requirements, provides, weight, notes) for admin review.',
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
    name: 'get_rf_overview',
    description: 'Group wireless microphones, receivers, and IEMs by system family and RF band.',
    inputSchema: { type: 'object', properties: {} },
  },
] as const;

/** Creates a configured StageManifest MCP `Server` instance bound to `client`. */
export function createStageManifestMcpServer(client: StageManifestBearerClient): Server {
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
      case 'list_events':
        result = await client.listEvents();
        break;
      case 'get_event_readiness':
        result = await client.getEventReadiness(String(args.eventId));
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

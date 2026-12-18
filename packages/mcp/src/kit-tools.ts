// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * MCP tool definitions and handlers for reading reusable gear kits (`catalog:read`)
 * and proposing new kits or kit updates (`catalog:enrich`) for admin review in `/enrichment`.
 */

import type { StageManifestBearerClient } from './client.js';

const KIT_ITEM_SCHEMA = {
  type: 'object',
  properties: {
    modelId: { type: 'string', description: 'Catalog model ID' },
    quantity: {
      type: 'number',
      description: 'Positive integer quantity (forced to 1 when pinnedUnitId is set)',
    },
    pinnedUnitId: {
      type: 'string',
      description: 'Optional specific serialized unit ID to pin (must belong to modelId)',
    },
    notes: { type: 'string', description: 'Optional packing/role note for this kit item' },
  },
  required: ['modelId'],
} as const;

/** MCP tool descriptors for reusable gear kit inspection and non-destructive kit proposals. */
export const KIT_MCP_TOOLS = [
  {
    name: 'list_kits',
    description: 'List all reusable gear kits and their item definitions (`catalog:read`).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_kit',
    description: 'Fetch a single reusable gear kit and its items by kitId (`catalog:read`).',
    inputSchema: {
      type: 'object',
      properties: { kitId: { type: 'string', description: 'Kit ID from list_kits' } },
      required: ['kitId'],
    },
  },
  {
    name: 'propose_kit',
    description:
      'Propose a brand-new reusable gear kit for admin review in /enrichment (`catalog:enrich`).',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Display name of the new kit' },
        slug: { type: 'string', description: 'Optional custom URL slug' },
        description: { type: 'string', description: 'Optional description of the kit' },
        items: {
          type: 'array',
          minItems: 1,
          items: KIT_ITEM_SCHEMA,
          description: 'One or more catalog model items included in the kit',
        },
        sourceSummary: { type: 'string', description: 'Short rationale or provenance note' },
      },
      required: ['name', 'items'],
    },
  },
  {
    name: 'propose_kit_update',
    description:
      'Propose updating an existing reusable gear kit (name, description, and/or full item list) for admin review in /enrichment (`catalog:enrich`).',
    inputSchema: {
      type: 'object',
      properties: {
        kitId: { type: 'string', description: 'Existing kit ID from list_kits' },
        name: { type: 'string', description: 'Updated (or unchanged) kit display name' },
        description: { type: 'string', description: 'Optional updated kit description' },
        items: {
          type: 'array',
          minItems: 1,
          items: KIT_ITEM_SCHEMA,
          description: 'Proposed replacement item list for the kit',
        },
        sourceSummary: { type: 'string', description: 'Short rationale or provenance note' },
      },
      required: ['kitId', 'name', 'items'],
    },
  },
] as const;

/** Handles kit MCP tool calls; returns `undefined` if `name` is not a kit tool. */
export async function handleKitToolCall(
  name: string,
  args: Record<string, unknown>,
  client: StageManifestBearerClient,
): Promise<unknown> {
  switch (name) {
    case 'list_kits':
      return client.listKits();
    case 'get_kit':
      return client.getKit(String(args.kitId));
    case 'propose_kit':
      return client.proposeKit({
        kitId: null,
        name: args.name,
        slug: args.slug ?? null,
        description: args.description ?? null,
        items: Array.isArray(args.items) ? args.items : [],
        sourceSummary: typeof args.sourceSummary === 'string' ? args.sourceSummary : '',
      });
    case 'propose_kit_update':
      return client.proposeKit({
        kitId: String(args.kitId),
        name: args.name,
        description: args.description ?? null,
        items: Array.isArray(args.items) ? args.items : [],
        sourceSummary: typeof args.sourceSummary === 'string' ? args.sourceSummary : '',
      });
    default:
      return undefined;
  }
}

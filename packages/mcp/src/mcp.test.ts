// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Unit tests for `@stagemanifest/mcp` Bearer client, tool registry, and `sm-cli`. */

import { describe, expect, it } from 'vitest';
import { StageManifestBearerClient } from './client.js';
import { createStageManifestMcpServer, STAGE_MANIFEST_MCP_TOOLS } from './mcp-server.js';
import { runSmCli } from './sm-cli.js';

describe('@stagemanifest/mcp', () => {
  it('registers all 6 core StageManifest MCP tools', () => {
    const names = STAGE_MANIFEST_MCP_TOOLS.map((t) => t.name);
    expect(names).toEqual([
      'search_models',
      'get_model',
      'propose_model_enrichment',
      'list_events',
      'get_event_readiness',
      'get_rf_overview',
    ]);
    const client = new StageManifestBearerClient({
      baseUrl: 'http://127.0.0.1:8080',
      token: 'smt_test',
      fetchImpl: async () => new Response('{}', { status: 200 }),
    });
    expect(createStageManifestMcpServer(client)).toBeDefined();
  });

  it('sends Authorization Bearer token and supports sm-cli', async () => {
    let seenAuth = '';
    const client = new StageManifestBearerClient({
      baseUrl: 'http://127.0.0.1:8080',
      token: 'smt_abc123',
      fetchImpl: async (_url, init) => {
        seenAuth = (init?.headers as Record<string, string>)?.Authorization ?? '';
        return new Response(JSON.stringify({ groups: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      },
    });
    const code = await runSmCli(['rf'], client);
    expect(code).toBe(0);
    expect(seenAuth).toBe('Bearer smt_abc123');
  });
});

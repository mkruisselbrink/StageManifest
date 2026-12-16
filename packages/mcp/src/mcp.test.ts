// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Unit tests for `@stagemanifest/mcp` Bearer client, attachment loader, tool registry, and `sm-cli`. */

import { describe, expect, it } from 'vitest';
import { loadAttachmentPayload } from './attachment-loader.js';
import { StageManifestBearerClient } from './client.js';
import { createStageManifestMcpServer, STAGE_MANIFEST_MCP_TOOLS } from './mcp-server.js';
import { runSmCli } from './sm-cli.js';

describe('@stagemanifest/mcp', () => {
  it('registers all 14 core StageManifest MCP tools including patch sheets, taxonomy, unit & batch enrichment, and attachment upload', () => {
    const names = STAGE_MANIFEST_MCP_TOOLS.map((t) => t.name);
    expect(names).toEqual([
      'search_models',
      'get_model',
      'get_catalog_taxonomy',
      'propose_model_enrichment',
      'propose_model_attachment',
      'list_events',
      'get_event_readiness',
      'get_event_patch_sheet',
      'get_rf_overview',
      'list_units',
      'get_unit',
      'propose_unit_enrichment',
      'propose_unit_attachment',
      'propose_batch_enrichment',
    ]);
    const client = new StageManifestBearerClient({
      baseUrl: 'http://127.0.0.1:8080',
      token: 'smt_test',
      fetchImpl: async () => new Response('{}', { status: 200 }),
    });
    expect(createStageManifestMcpServer(client)).toBeDefined();
  });

  it('fetches combined taxonomy with canonical specSchemas and supports sm-cli commands', async () => {
    const calls: Array<{ url: string; auth: string }> = [];
    const client = new StageManifestBearerClient({
      baseUrl: 'http://127.0.0.1:8080',
      token: 'smt_abc123',
      fetchImpl: async (url, init) => {
        const urlStr = String(url);
        const auth = (init?.headers as Record<string, string>)?.Authorization ?? '';
        calls.push({ url: urlStr, auth });
        if (urlStr.endsWith('/api/categories')) {
          return new Response(JSON.stringify({ categories: [{ id: 'c1', name: 'Microphones' }] }), {
            status: 200,
          });
        }
        if (urlStr.endsWith('/api/manufacturers')) {
          return new Response(JSON.stringify({ manufacturers: [{ id: 'm1', name: 'Shure' }] }), {
            status: 200,
          });
        }
        if (urlStr.endsWith('/api/signal-types')) {
          return new Response(JSON.stringify({ signalTypes: [] }), { status: 200 });
        }
        if (urlStr.endsWith('/api/connector-types')) {
          return new Response(JSON.stringify({ connectorTypes: [] }), { status: 200 });
        }
        if (urlStr.endsWith('/api/stand-types')) {
          return new Response(JSON.stringify({ standTypes: [] }), { status: 200 });
        }
        if (urlStr.includes('/api/models?missingManual=true')) {
          return new Response(JSON.stringify({ models: [{ id: 'mod-1', name: 'SM58' }] }), {
            status: 200,
          });
        }
        if (urlStr.endsWith('/api/events/ev-1/patch-sheet')) {
          return new Response(
            JSON.stringify({
              acts: [{ id: 'act-1', name: 'Main Set' }],
              devices: [],
              inputPatches: [],
              outputPatches: [],
              rollup: { totalActiveInputsPeak: 0 },
              validation: [],
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ groups: [] }), { status: 200 });
      },
    });

    const taxonomy = await client.getTaxonomy();
    expect(taxonomy.categories).toHaveLength(1);
    expect(taxonomy.manufacturers).toHaveLength(1);
    expect(taxonomy.specSchemas.microphone.label).toBe('Microphone');
    expect(taxonomy.specSchemas.di_signal_processor.label).toBe('DI / Signal Processor');
    expect(taxonomy.specSchemas.headphone.label).toBe('Headphone');
    expect(taxonomy.specSchemas.case_rack.label).toBe('Case / Rack');
    expect(taxonomy.specSchemas.power_battery.label).toBe('Power / Battery');
    expect(taxonomy.universalSpecFields.some((f) => f.key === 'powerDrawWatts')).toBe(true);
    expect(taxonomy.universalSpecFields.some((f) => f.key === 'rackUnits')).toBe(true);
    expect(taxonomy.requirementsSchema.wrapper).toBe('{ schemaVersion: 1, items: [...] }');
    expect(taxonomy.providesSchema.wrapper).toBe('{ schemaVersion: 1, items: [...] }');
    expect(taxonomy.providesInternallySchema.wrapper).toBe('{ schemaVersion: 1, items: [...] }');
    expect(taxonomy.specSchemas.mixer_interface.fields.some((f) => f.key === 'preampCount')).toBe(
      true,
    );

    await client.searchModels({
      missingDatasheet: true,
      missingPorts: true,
      missingWeight: true,
      hasNonSchemaSpecs: true,
    });
    expect(
      calls.some((c) =>
        c.url.includes(
          '/api/models?missingDatasheet=true&missingPorts=true&missingWeight=true&hasNonSchemaSpecs=true',
        ),
      ),
    ).toBe(true);

    expect(await runSmCli(['rf'], client)).toBe(0);
    expect(await runSmCli(['models', 'list', '--missing-manual'], client)).toBe(0);
    expect(await runSmCli(['events', 'patch-sheet', 'ev-1'], client)).toBe(0);
    const sheet = await client.getEventPatchSheet('ev-1');
    expect(sheet.acts).toHaveLength(1);
    expect(calls.every((c) => c.auth === 'Bearer smt_abc123')).toBe(true);
    expect(calls.some((c) => c.url.endsWith('/api/models?missingManual=true'))).toBe(true);
    expect(calls.some((c) => c.url.endsWith('/api/events/ev-1/patch-sheet'))).toBe(true);
  });

  it('validates remote HTTPS PDF downloads, rejects HTML/HTTP spoofs, and uploads raw binary attachments', async () => {
    const pdfBytes = new TextEncoder().encode('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n');
    const htmlBytes = new TextEncoder().encode('<!doctype html><html><body>404</body></html>');

    // Valid remote HTTPS PDF download
    const loaded = await loadAttachmentPayload({
      kind: 'manual_pdf',
      sourceUrl: 'https://pubs.example.com/manuals/sm58-user-guide.pdf',
      fetchImpl: async () => new Response(pdfBytes, { status: 200 }),
    });
    expect(loaded.filename).toBe('sm58-user-guide.pdf');
    expect(loaded.mimeType).toBe('application/pdf');
    expect(loaded.sourceUrl).toBe('https://pubs.example.com/manuals/sm58-user-guide.pdf');
    expect(loaded.data.byteLength).toBe(pdfBytes.byteLength);

    // Rejects HTML landing page masquerading as manual_pdf
    await expect(
      loadAttachmentPayload({
        kind: 'manual_pdf',
        sourceUrl: 'https://pubs.example.com/manuals/missing.pdf',
        fetchImpl: async () => new Response(htmlBytes, { status: 200 }),
      }),
    ).rejects.toThrow(/%PDF-/);

    // Rejects insecure http:// URL
    await expect(
      loadAttachmentPayload({
        kind: 'manual_pdf',
        sourceUrl: 'http://insecure.example.com/manual.pdf',
      }),
    ).rejects.toThrow(/https:\/\//);

    // Uploads raw binary with sourceUrl provenance and Bearer token
    let uploadUrl = '';
    let uploadAuth = '';
    let uploadContentType = '';
    let uploadBytes = 0;
    const client = new StageManifestBearerClient({
      baseUrl: 'http://127.0.0.1:8080',
      token: 'smt_attach',
      fetchImpl: async (url, init) => {
        uploadUrl = String(url);
        const h = init?.headers as Record<string, string>;
        uploadAuth = h.Authorization ?? '';
        uploadContentType = h['Content-Type'] ?? '';
        uploadBytes = (init?.body as Uint8Array)?.byteLength ?? 0;
        return new Response(
          JSON.stringify({
            proposalId: 'prop-1',
            stagedAttachment: {
              id: 'staged-att-1',
              proposalId: 'prop-1',
              modelId: 'mod-1',
              kind: 'manual_pdf',
              filename: loaded.filename,
            },
          }),
          { status: 201 },
        );
      },
    });

    const res = await client.proposeModelAttachment('mod-1', {
      kind: 'manual_pdf',
      filename: loaded.filename,
      mimeType: loaded.mimeType,
      data: loaded.data,
      sourceUrl: loaded.sourceUrl,
      proposalId: 'prop-1',
    });
    expect(res.proposalId).toBe('prop-1');
    expect(res.stagedAttachment.id).toBe('staged-att-1');
    expect(uploadAuth).toBe('Bearer smt_attach');
    expect(uploadContentType).toBe('application/pdf');
    expect(uploadBytes).toBe(pdfBytes.byteLength);
    expect(uploadUrl).toContain('/api/models/mod-1/proposal-attachments?');
    expect(uploadUrl).toContain('kind=manual_pdf');
    expect(uploadUrl).toContain('filename=sm58-user-guide.pdf');
    expect(uploadUrl).toContain('proposalId=prop-1');
    expect(uploadUrl).toContain(
      `sourceUrl=${encodeURIComponent('https://pubs.example.com/manuals/sm58-user-guide.pdf')}`,
    );
  });
});

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Unit tests for `@stagemanifest/mcp` Bearer client, attachment loader, tool registry, and `sm-cli`. */

import { describe, expect, it } from 'vitest';
import { formatAttachmentToolResult, loadAttachmentPayload } from './attachment-loader.js';
import { StageManifestBearerClient } from './client.js';
import { createStageManifestMcpServer, STAGE_MANIFEST_MCP_TOOLS } from './mcp-server.js';
import { runSmCli } from './cli.js';

describe('@stagemanifest/mcp', () => {
  it('registers all 25 core StageManifest MCP tools including attachment retrieval, patch sheets, taxonomy, unit/batch enrichment, creation proposals, and kits', () => {
    const names = STAGE_MANIFEST_MCP_TOOLS.map((t) => t.name);
    expect(names).toEqual([
      'search_models',
      'get_model',
      'get_catalog_taxonomy',
      'get_attachment',
      'propose_model_enrichment',
      'propose_model_attachment',
      'list_events',
      'get_event_readiness',
      'get_event_stage_plot',
      'get_rf_overview',
      'list_units',
      'get_unit',
      'propose_unit_enrichment',
      'propose_unit_attachment',
      'propose_batch_unit_enrichment',
      'propose_batch_enrichment',
      'propose_new_model',
      'propose_new_unit',
      'propose_bulk_stock',
      'propose_creation_attachment',
      'propose_batch_creations',
      'list_kits',
      'get_kit',
      'propose_kit',
      'propose_kit_update',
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
        if (urlStr.endsWith('/api/suppliers')) {
          return new Response(JSON.stringify({ suppliers: [] }), { status: 200 });
        }
        if (urlStr.endsWith('/api/locations')) {
          return new Response(JSON.stringify({ locations: [] }), { status: 200 });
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
        if (urlStr.endsWith('/api/wireless-families')) {
          return new Response(JSON.stringify({ wirelessFamilies: [] }), { status: 200 });
        }
        if (urlStr.includes('/api/models?missingManual=true')) {
          return new Response(JSON.stringify({ models: [{ id: 'mod-1', name: 'SM58' }] }), {
            status: 200,
          });
        }
        if (urlStr.endsWith('/api/events/ev-1/stage-plot')) {
          return new Response(
            JSON.stringify({
              eventId: 'ev-1',
              documents: [
                {
                  id: 'doc-1',
                  label: 'Main Stage',
                  sortOrder: 0,
                  revision: 2,
                  updatedAt: '2026-08-01T00:00:00.000Z',
                  summary: {
                    schemaVersion: 1,
                    appKind: 'stageplot',
                    generatorVersion: 1,
                    title: 'Main Stage',
                    linkedModelDemands: [],
                    cableRunDemands: [],
                    capabilityDemands: [],
                    preflight: { errorCount: 0, warningCount: 0, highlights: [] },
                    unlinkedAdvisories: [],
                  },
                  patchSheet: {
                    acts: [
                      {
                        actId: 'act-1',
                        actName: 'Main Set',
                        actKind: 'act',
                        inputs: [],
                        outputs: [],
                        nodes: [],
                        powerCircuits: [],
                      },
                    ],
                  },
                },
              ],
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
    expect(await runSmCli(['events', 'stage-plot', 'ev-1'], client)).toBe(0);
    const stagePlot = await client.getEventStagePlot('ev-1');
    expect(stagePlot.documents).toHaveLength(1);
    expect(stagePlot.documents[0]?.patchSheet?.acts).toHaveLength(1);
    expect(calls.every((c) => c.auth === 'Bearer smt_abc123')).toBe(true);
    expect(calls.some((c) => c.url.endsWith('/api/models?missingManual=true'))).toBe(true);
    expect(calls.some((c) => c.url.endsWith('/api/events/ev-1/stage-plot'))).toBe(true);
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

  it('validates acoustic chart/GLL uploads and formats fetched attachments as native MCP image/text/base64 blocks', async () => {
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const gllBytes = new Uint8Array([0x45, 0x47, 0x4c, 0x4c, 0x01, 0x00, 0x00, 0x00]);

    const loadedChart = await loadAttachmentPayload({
      kind: 'polar_pattern_chart',
      contentBase64: Buffer.from(pngBytes).toString('base64'),
    });
    expect(loadedChart.filename).toBe('polar-pattern.png');
    expect(loadedChart.mimeType).toBe('image/png');

    const loadedGll = await loadAttachmentPayload({
      kind: 'gll_data',
      contentBase64: Buffer.from(gllBytes).toString('base64'),
    });
    expect(loadedGll.filename).toBe('speaker.gll');
    await expect(
      loadAttachmentPayload({
        kind: 'gll_data',
        contentBase64: Buffer.from('NOT_GLL').toString('base64'),
      }),
    ).rejects.toThrow(/EGLL/);

    const client = new StageManifestBearerClient({
      baseUrl: 'http://127.0.0.1:8080',
      token: 'smt_read',
      fetchImpl: async () =>
        new Response(pngBytes, {
          status: 200,
          headers: {
            'Content-Type': 'image/png',
            'Content-Disposition': 'inline; filename="sm58-polar.png"',
          },
        }),
    });
    const fetched = await client.getAttachmentFile('att-1');
    expect(fetched.filename).toBe('sm58-polar.png');
    expect(fetched.mimeType).toBe('image/png');
    expect(fetched.byteSize).toBe(pngBytes.byteLength);

    const imgResult = formatAttachmentToolResult(fetched, true);
    expect(imgResult.content).toHaveLength(2);
    expect(imgResult.content[1]).toEqual({
      type: 'image',
      data: Buffer.from(pngBytes).toString('base64'),
      mimeType: 'image/png',
    });

    const jsonResult = formatAttachmentToolResult(
      {
        attachmentId: 'att-2',
        filename: 'spk.wss-speaker.json',
        mimeType: 'application/json',
        byteSize: 10,
        data: new TextEncoder().encode('{"id":"1"}'),
      },
      true,
    );
    expect(jsonResult.content).toHaveLength(1);
    expect(jsonResult.content[0]?.type).toBe('text');
    expect((jsonResult.content[0] as { text: string }).text).toContain('textContent');

    const gllResult = formatAttachmentToolResult(
      {
        attachmentId: 'att-3',
        filename: 'spk.gll',
        mimeType: 'application/octet-stream',
        byteSize: gllBytes.byteLength,
        data: gllBytes,
      },
      true,
    );
    expect((gllResult.content[0] as { text: string }).text).toContain('contentBase64');
  });

  it('exposes suppliers in getTaxonomy and supports unitId receipt staging in proposeUnitAttachment', async () => {
    const calls: string[] = [];
    const client = new StageManifestBearerClient({
      baseUrl: 'http://127.0.0.1:8080',
      token: 'smt_enrich',
      fetchImpl: async (url, init) => {
        const u = String(url);
        calls.push(`${init?.method ?? 'GET'} ${u}`);
        const json = (b: unknown) =>
          new Response(JSON.stringify(b), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        if (u.endsWith('/api/categories')) return json({ categories: [] });
        if (u.endsWith('/api/manufacturers')) return json({ manufacturers: [] });
        if (u.endsWith('/api/suppliers')) {
          return json({ suppliers: [{ id: 'sup-1', name: 'Sweetwater' }] });
        }
        if (u.endsWith('/api/locations')) return json({ locations: [] });
        if (u.endsWith('/api/signal-types')) return json({ signalTypes: [] });
        if (u.endsWith('/api/connector-types')) return json({ connectorTypes: [] });
        if (u.endsWith('/api/stand-types')) return json({ standTypes: [] });
        if (u.endsWith('/api/wireless-families')) return json({ wirelessFamilies: [] });
        if (u.includes('/api/units/u-1/proposal-attachments')) {
          return json({ proposalId: 'p-1', stagedAttachment: { id: 'sa-1', kind: 'receipt' } });
        }
        return json({});
      },
    });

    const tax = await client.getTaxonomy();
    expect(tax.suppliers).toEqual([{ id: 'sup-1', name: 'Sweetwater' }]);

    const staged = await client.proposeUnitAttachment(
      { unitId: 'u-1' },
      {
        kind: 'receipt',
        filename: 'invoice.pdf',
        mimeType: 'application/pdf',
        data: new TextEncoder().encode('%PDF-1.7\n%%EOF\n'),
      },
    );
    expect(staged.proposalId).toBe('p-1');
    expect(
      calls.some((c) =>
        c.includes('POST http://127.0.0.1:8080/api/units/u-1/proposal-attachments?kind=receipt'),
      ),
    ).toBe(true);
  });

  it('exposes list_kits, get_kit, propose_kit, and propose_kit_update tools', async () => {
    const toolNames = STAGE_MANIFEST_MCP_TOOLS.map((t) => t.name);
    expect(toolNames).toContain('list_kits');
    expect(toolNames).toContain('get_kit');
    expect(toolNames).toContain('propose_kit');
    expect(toolNames).toContain('propose_kit_update');

    const calls: string[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      calls.push(`${init?.method ?? 'GET'} ${url}`);
      if (url.endsWith('/api/kits')) {
        return new Response(JSON.stringify({ kits: [], kitItems: [] }), { status: 200 });
      }
      if (url.endsWith('/api/kits/kit-1')) {
        return new Response(JSON.stringify({ kit: { id: 'kit-1', name: 'CAT Set' }, items: [] }), {
          status: 200,
        });
      }
      if (url.endsWith('/api/kit-proposals')) {
        return new Response(JSON.stringify({ proposal: { id: 'kp-1', status: 'pending' } }), {
          status: 201,
        });
      }
      return new Response('{}', { status: 404 });
    };

    const client = new StageManifestBearerClient({
      baseUrl: 'http://127.0.0.1:8080',
      token: 'tok-enrich',
      fetchImpl: mockFetch,
    });
    expect((await client.listKits()).kits).toEqual([]);
    expect((await client.getKit('kit-1')).kit).toMatchObject({ id: 'kit-1' });
    expect(
      (await client.proposeKit({ kitId: null, name: 'CAT Set', items: [{ modelId: 'm-1' }] }))
        .proposal,
    ).toMatchObject({ id: 'kp-1' });
    expect(calls).toEqual([
      'GET http://127.0.0.1:8080/api/kits',
      'GET http://127.0.0.1:8080/api/kits/kit-1',
      'POST http://127.0.0.1:8080/api/kit-proposals',
    ]);
  });
});

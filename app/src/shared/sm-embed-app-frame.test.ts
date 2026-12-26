// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Happy-DOM unit tests for `<sm-embed-app-frame>`:
 * - Sandbox attributes, unconfigured `STAGEPLOT_APP_URL`, and offline SVG/patch fallback
 * - `EmbedHost` `MessageChannel` handshake, protocol mismatch, `dirty-changed`, `fullscreen`
 * - `request-asset` context allowlisting, `upload-asset` kind restriction, `save`, `update-summary`, and `Cmd/Ctrl+S`
 */

import type {
  EmbeddedDocumentRecord,
  EventDemandSummary,
  EventEmbedContextResponse,
  HostDocumentDescriptor,
} from '@stagemanifest/core';
import type { AppStateStore } from '@stagemanifest/state';
import { afterEach, describe, expect, it, vi } from 'vitest';
import 'stagebus/define/sbus-modal';
import type { SbusModal } from 'stagebus/ui/modal';
import './sm-embed-app-frame.js';
import type { SmEmbedAppFrame } from './sm-embed-app-frame.js';

function makeSummary(title = 'Main Stage'): EventDemandSummary {
  return {
    schemaVersion: 1,
    appKind: 'stageplot',
    generatorVersion: 1,
    title,
    linkedModelDemands: [],
    cableRunDemands: [],
    capabilityDemands: [],
    preflight: { errorCount: 0, warningCount: 0, highlights: [] },
    unlinkedAdvisories: [],
  };
}

function makeDoc(partial: Partial<EmbeddedDocumentRecord> = {}): EmbeddedDocumentRecord {
  return {
    id: 'doc-1',
    eventId: 'ev-1',
    appKind: 'stageplot',
    label: 'Main Stage',
    sortOrder: 0,
    revision: 1,
    documentJson: '{"stage":{"widthFt":32}}',
    documentSha256: 'abc',
    summary: makeSummary(),
    summarySha256: 'def',
    derivedExports: {
      schemaVersion: 1,
      plotSvgs: [
        {
          actId: 'act-1',
          actName: 'Headliner',
          colorMode: 'print_bw',
          svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>',
        },
      ],
      patchSheet: {
        acts: [
          {
            actId: 'act-1',
            actName: 'Headliner',
            actKind: 'act',
            inputs: [
              {
                ch: 1,
                source: 'Lead Vox',
                micType: 'SM58',
                stand: 'Tall Boom',
                phantom48v: false,
                nodeHop: 'SB1-1',
                owner: 'ours',
              },
            ],
            outputs: [],
            nodes: [],
            powerCircuits: [],
          },
        ],
      },
    },
    updatedAt: '2026-08-01T00:00:00.000Z',
    updatedByUserId: 'u-1',
    ...partial,
  };
}

function makeContext(
  stageplotAppUrl = 'https://stageplot.example.com',
  speakersimAppUrl = 'https://speakersim.example.com',
): EventEmbedContextResponse {
  return {
    stageplotAppUrl,
    speakersimAppUrl,
    eventContext: {
      id: 'ev-1',
      name: 'Summer Fest',
      venue: 'Main Park',
    },
    catalogContext: {
      packedItems: [],
      catalogModels: [
        {
          modelId: 'm-top-1',
          modelName: 'StageTop 12',
          categoryName: 'PA Speakers',
          availableQuantity: 4,
          attachments: [
            {
              assetId: 'asset-gll-1',
              kind: 'gll_data',
              filename: 'stagetop.gll',
              mimeType: 'application/octet-stream',
              byteLength: 16,
              sha256: 'sha-gll-1',
            },
          ],
        },
      ],
    },
    eventAssets: [
      {
        assetId: 'asset-underlay-1',
        kind: 'stage_underlay',
        filename: 'floor.png',
        mimeType: 'image/png',
        byteLength: 4,
        sha256: 'sha-underlay-1',
      },
    ],
    companionDocuments: [],
  };
}

function suppressHappyDomIframeError(): void {
  const origDispatch = HTMLIFrameElement.prototype.dispatchEvent;
  vi.spyOn(HTMLIFrameElement.prototype, 'dispatchEvent').mockImplementation(function (
    this: HTMLIFrameElement,
    event: Event,
  ) {
    if (event.type === 'error' && !event.cancelable) {
      return true;
    }
    return origDispatch.call(this, event);
  });
}

describe('<sm-embed-app-frame>', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it('renders unconfigured STAGEPLOT_APP_URL notice and safe blob SVG fallback', async () => {
    const el = document.createElement('sm-embed-app-frame') as SmEmbedAppFrame;
    el.store = {
      attachmentFileUrl: (id: string) => `/api/attachments/${id}/file`,
    } as AppStateStore;
    el.eventId = 'ev-1';
    el.documentRecord = makeDoc();
    el.embedContext = makeContext('');
    document.body.append(el);
    await el.updateComplete;

    expect(el.renderRoot.querySelector('iframe')).toBeNull();
    const notice = el.renderRoot.querySelector('[data-testid="embed-unconfigured"]');
    expect(notice?.textContent).toContain('STAGEPLOT_APP_URL is not configured');
    const img = el.renderRoot.querySelector<HTMLImageElement>('img.embedded-svg-img');
    expect(img).toBeTruthy();
    expect(img?.src.startsWith('blob:')).toBe(true);
    expect(el.renderRoot.querySelector('svg')).toBeNull();
  });

  it('renders offline preview with derived SVG img and patch sheet without mounting iframe', async () => {
    const el = document.createElement('sm-embed-app-frame') as SmEmbedAppFrame;
    el.store = {
      attachmentFileUrl: (id: string) => `/api/attachments/${id}/file`,
    } as AppStateStore;
    el.eventId = 'ev-1';
    el.documentRecord = makeDoc();
    el.embedContext = makeContext('https://stageplot.example.com');
    el.offlineMode = true;
    document.body.append(el);
    await el.updateComplete;

    expect(el.renderRoot.querySelector('iframe')).toBeNull();
    const fb = el.renderRoot.querySelector('[data-testid="embed-offline-fallback"]');
    expect(fb?.textContent).toContain('Offline preview');
    expect(fb?.querySelector('img.embedded-svg-img')).toBeTruthy();

    const patchTab = el.renderRoot.querySelector<HTMLButtonElement>('#doc-1-offtab-patch');
    expect(patchTab).toBeTruthy();
    patchTab?.click();
    await el.updateComplete;
    expect(fb?.textContent).toContain('Lead Vox');
  });

  it('shows protocol mismatch UI when guest supportedProtocolVersions excludes v1', async () => {
    suppressHappyDomIframeError();
    const el = document.createElement('sm-embed-app-frame') as SmEmbedAppFrame;
    el.store = {
      attachmentFileUrl: (id: string) => `/api/attachments/${id}/file`,
    } as AppStateStore;
    el.eventId = 'ev-1';
    el.documentRecord = makeDoc();
    el.embedContext = makeContext('https://stageplot.example.com');
    document.body.append(el);
    await el.updateComplete;

    const iframe = el.renderRoot.querySelector('iframe')!;
    expect(iframe).toBeTruthy();
    expect(iframe.getAttribute('sandbox')).toContain('allow-scripts');
    expect(iframe.getAttribute('allow')).toContain('fullscreen');

    const fakeWin = { postMessage: vi.fn() };
    Object.defineProperty(iframe, 'contentWindow', { value: fakeWin, configurable: true });

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://stageplot.example.com',
        source: fakeWin as unknown as Window,
        data: {
          type: 'ready',
          protocolVersion: 99,
          supportedProtocolVersions: [99],
          appKind: 'stageplot',
        },
      }),
    );

    await vi.waitFor(() => {
      expect(el.renderRoot.querySelector('[data-testid="embed-protocol-mismatch"]')).toBeTruthy();
    });
  });

  it('completes MessageChannel handshake and handles RPCs, asset allowlist, dirty, fullscreen, and Cmd+S', async () => {
    const savedDoc = makeDoc({ revision: 2, documentJson: '{"stage":{"widthFt":44}}' });
    const saveEmbeddedDocument = vi.fn().mockResolvedValue({
      document: savedDoc,
      readiness: { isReady: true, shortfallCount: 0 },
    });
    const updateEmbeddedDocumentSummary = vi.fn().mockResolvedValue({
      document: savedDoc,
      revision: 2,
      summarySha256: 'new-sha',
      readiness: { isReady: true, shortfallCount: 0 },
    });
    const uploadAttachment = vi.fn().mockResolvedValue({
      attachment: {
        id: 'asset-uploaded-1',
        kind: 'stage_underlay',
        filename: 'plan.png',
        mimeType: 'image/png',
        byteSize: 3,
        sha256: 'sha-uploaded-1',
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer,
      }),
    );

    suppressHappyDomIframeError();
    const el = document.createElement('sm-embed-app-frame') as SmEmbedAppFrame;
    el.store = {
      attachmentFileUrl: (id: string) => `/api/attachments/${id}/file`,
      events: {
        saveEmbeddedDocument,
        updateEmbeddedDocumentSummary,
      },
      units: { uploadAttachment },
    } as unknown as AppStateStore;
    el.eventId = 'ev-1';
    el.documentRecord = makeDoc();
    el.embedContext = makeContext('https://stageplot.example.com');

    const savedEvents: unknown[] = [];
    const dirtyEvents: boolean[] = [];
    el.addEventListener('sm-embed-saved', (e) => savedEvents.push((e as CustomEvent).detail));
    el.addEventListener('sm-embed-dirty-changed', (e) =>
      dirtyEvents.push(Boolean((e as CustomEvent<{ dirty: boolean }>).detail.dirty)),
    );
    document.body.append(el);
    await el.updateComplete;
    expect(el.renderRoot.querySelector('.embed-toolbar')).toBeNull();

    const iframe = el.renderRoot.querySelector('iframe')!;
    const initMessages: Array<{ data: unknown; origin: string; ports: Transferable[] }> = [];
    const fakeWin = {
      postMessage: (data: unknown, origin: string, transfer: Transferable[] = []) => {
        initMessages.push({ data, origin, ports: transfer });
      },
    };
    Object.defineProperty(iframe, 'contentWindow', { value: fakeWin, configurable: true });

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://stageplot.example.com',
        source: fakeWin as unknown as Window,
        data: {
          type: 'ready',
          protocolVersion: 1,
          supportedProtocolVersions: [1],
          appKind: 'stageplot',
        },
      }),
    );

    await vi.waitFor(() => {
      expect(initMessages).toHaveLength(1);
    });
    const guestPort = initMessages[0]!.ports[0] as MessagePort;
    const guestIncoming: unknown[] = [];
    guestPort.onmessage = (ev) => guestIncoming.push(ev.data);
    guestPort.start?.();

    const callRpc = (requestId: string, method: string, payload: unknown) =>
      new Promise<{ ok: boolean; result?: unknown; error?: { code: string; message: string } }>(
        (resolve) => {
          const prev = guestPort.onmessage;
          guestPort.onmessage = (ev) => {
            guestIncoming.push(ev.data);
            const msg = ev.data as { type?: string; requestId?: string };
            if (msg.type === 'rpc-response' && msg.requestId === requestId) {
              guestPort.onmessage = prev;
              resolve(
                msg as { ok: boolean; result?: unknown; error?: { code: string; message: string } },
              );
            }
          };
          guestPort.postMessage({ type: 'rpc-request', requestId, method, payload });
        },
      );

    // 1. dirty-changed + toggle-fullscreen
    guestPort.postMessage({ type: 'dirty-changed', dirty: true });
    await vi.waitFor(() => {
      expect(el.hasUnsavedChanges()).toBe(true);
      expect(dirtyEvents).toContain(true);
    });

    guestPort.postMessage({ type: 'toggle-fullscreen' });
    await vi.waitFor(() => {
      expect(el.renderRoot.querySelector('.embed-shell.is-fullscreen')).toBeTruthy();
    });

    // 2. Cmd/Ctrl+S forwards request-save to guest
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 's', ctrlKey: true, cancelable: true }),
    );
    await vi.waitFor(() => {
      expect(guestIncoming).toContainEqual({ type: 'request-save' });
    });

    // 3. request-asset rejects unauthorized asset and fetches authorized asset
    const forbiddenAsset = await callRpc('req-1', 'request-asset', {
      assetId: 'other-event-asset',
    });
    expect(forbiddenAsset.ok).toBe(false);
    expect(forbiddenAsset.error?.code).toBe('ASSET_FORBIDDEN');

    const okAsset = await callRpc('req-2', 'request-asset', { assetId: 'asset-underlay-1' });
    expect(okAsset.ok).toBe(true);
    expect((okAsset.result as { filename: string; sha256?: string }).filename).toBe('floor.png');
    expect((okAsset.result as { filename: string; sha256?: string }).sha256).toBe('sha-underlay-1');

    // 4. upload-asset rejects disallowed kinds and forwards stage_underlay with sha256
    const badUpload = await callRpc('req-3', 'upload-asset', {
      kind: 'photo',
      filename: 'pic.png',
      mimeType: 'image/png',
      bytes: new Uint8Array([1, 2]).buffer,
    });
    expect(badUpload.ok).toBe(false);
    expect(badUpload.error?.code).toBe('FORBIDDEN_ASSET_KIND');

    const okUpload = await callRpc('req-4', 'upload-asset', {
      kind: 'stage_underlay',
      filename: 'plan.png',
      mimeType: 'image/png',
      bytes: new Uint8Array([1, 2, 3]).buffer,
    });
    expect(okUpload.ok).toBe(true);
    expect((okUpload.result as { asset: { sha256?: string } }).asset.sha256).toBe('sha-uploaded-1');
    expect(uploadAttachment).toHaveBeenCalledWith(
      'event',
      'ev-1',
      'stage_underlay',
      'plan.png',
      expect.any(Uint8Array),
      'image/png',
    );

    // 5. save persists document and clears dirty flag
    const saveRes = await callRpc('req-5', 'save', {
      baseRevision: 1,
      documentJson: '{"stage":{"widthFt":44}}',
      summary: makeSummary('Updated Stage'),
    });
    expect(saveRes.ok).toBe(true);
    expect(saveEmbeddedDocument).toHaveBeenCalledTimes(1);
    expect(savedEvents).toHaveLength(1);
    expect(el.hasUnsavedChanges()).toBe(false);

    // 6. update-summary calls PATCH summary endpoint
    const sumRes = await callRpc('req-6', 'update-summary', {
      baseRevision: 2,
      summary: makeSummary('Summary Refreshed'),
    });
    expect(sumRes.ok).toBe(true);
    expect(updateEmbeddedDocumentSummary).toHaveBeenCalledTimes(1);

    // 7. Updating embedContext pushes catalog-updated once without reloading iframe
    const updatedCtx = makeContext('https://stageplot.example.com');
    const nextCatalog = {
      packedItems: [
        {
          modelId: 'm-1',
          modelName: 'QSC K12.2',
          categoryName: 'PA Speakers',
          packedQuantity: 3,
          availableQuantity: 4,
        },
      ],
      catalogModels: [],
    };
    el.embedContext = { ...updatedCtx, catalogContext: nextCatalog };
    await el.updateComplete;
    await vi.waitFor(() => {
      expect(guestIncoming).toContainEqual({
        type: 'catalog-updated',
        catalogContext: nextCatalog,
      });
    });
    expect(initMessages).toHaveLength(1);
    expect(el.renderRoot.querySelector('iframe')).toBe(iframe);

    // 8. Switching to another document id remounts the iframe so the new guest performs init
    el.documentRecord = makeDoc({ id: 'doc-2', label: 'VIP Stage' });
    await el.updateComplete;
    const secondIframe = el.renderRoot.querySelector('iframe');
    expect(secondIframe).not.toBeNull();
    expect(secondIframe).not.toBe(iframe);
  });

  it('routes speakersim documents to speakersimAppUrl, enforces allowlist + sha256, and renders SPEAKERSIM_APP_URL fallback', async () => {
    suppressHappyDomIframeError();
    const simDoc = makeDoc({
      id: 'doc-sim-1',
      appKind: 'speakersim',
      label: 'PA Acoustic Sim',
      derivedExports: {
        schemaVersion: 1,
        plotSvgs: [
          {
            actId: 'sim-summary',
            actName: 'PA Acoustic Sim',
            colorMode: 'print_color',
            svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>',
          },
        ],
      },
    });

    const el = document.createElement('sm-embed-app-frame') as SmEmbedAppFrame;
    el.store = {
      attachmentFileUrl: (id: string) => `/api/attachments/${id}/file`,
    } as AppStateStore;
    el.eventId = 'ev-1';
    el.documentRecord = simDoc;
    el.embedContext = makeContext('https://stageplot.example.com', '');
    document.body.append(el);
    await el.updateComplete;

    expect(el.renderRoot.querySelector('iframe')).toBeNull();
    const unconfigured = el.renderRoot.querySelector('[data-testid="embed-unconfigured"]');
    expect(unconfigured?.textContent).toContain('SPEAKERSIM_APP_URL is not configured');
    const img = el.renderRoot.querySelector<HTMLImageElement>('img.embedded-svg-img');
    expect(img?.src.startsWith('blob:')).toBe(true);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        arrayBuffer: async () => new Uint8Array([9, 8, 7]).buffer,
      }),
    );

    el.embedContext = makeContext(
      'https://stageplot.example.com',
      'https://speakersim.example.com',
    );
    await el.updateComplete;

    const iframe = el.renderRoot.querySelector('iframe')!;
    expect(iframe).toBeTruthy();
    expect(iframe.src.startsWith('https://speakersim.example.com/')).toBe(true);

    const initMessages: Array<{ data: unknown; origin: string; ports: Transferable[] }> = [];
    const fakeWin = {
      postMessage: (data: unknown, origin: string, transfer: Transferable[] = []) => {
        initMessages.push({ data, origin, ports: transfer });
      },
    };
    Object.defineProperty(iframe, 'contentWindow', { value: fakeWin, configurable: true });

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://speakersim.example.com',
        source: fakeWin as unknown as Window,
        data: {
          type: 'ready',
          protocolVersion: 1,
          supportedProtocolVersions: [1],
          appKind: 'speakersim',
        },
      }),
    );

    await vi.waitFor(() => {
      expect(initMessages).toHaveLength(1);
    });
    const guestPort = initMessages[0]!.ports[0] as MessagePort;
    guestPort.start?.();

    const callRpc = (requestId: string, method: string, payload: unknown) =>
      new Promise<{ ok: boolean; result?: unknown; error?: { code: string; message: string } }>(
        (resolve) => {
          guestPort.onmessage = (ev) => {
            const msg = ev.data as { type?: string; requestId?: string };
            if (msg.type === 'rpc-response' && msg.requestId === requestId) {
              resolve(
                msg as { ok: boolean; result?: unknown; error?: { code: string; message: string } },
              );
            }
          };
          guestPort.postMessage({ type: 'rpc-request', requestId, method, payload });
        },
      );

    const forbidden = await callRpc('sim-1', 'request-asset', { assetId: 'outside-asset' });
    expect(forbidden.ok).toBe(false);
    expect(forbidden.error?.code).toBe('ASSET_FORBIDDEN');

    const gll = await callRpc('sim-2', 'request-asset', { assetId: 'asset-gll-1' });
    expect(gll.ok).toBe(true);
    expect((gll.result as { filename: string; sha256?: string }).filename).toBe('stagetop.gll');
    expect((gll.result as { filename: string; sha256?: string }).sha256).toBe('sha-gll-1');

    const uploadBlocked = await callRpc('sim-3', 'upload-asset', {
      kind: 'stage_underlay',
      filename: 'floor.png',
      mimeType: 'image/png',
      bytes: new Uint8Array([1]).buffer,
    });
    expect(uploadBlocked.ok).toBe(false);
    expect(uploadBlocked.error?.code).toBe('FORBIDDEN_ASSET_KIND');
  });

  it('forwards siblingDocuments in init, deduplicates documents-updated, emits capabilities/actions, and guards Escape when a modal is open', async () => {
    suppressHappyDomIframeError();
    const siblings: readonly HostDocumentDescriptor[] = [
      { id: 'doc-1', label: 'Main Stage', revision: 1 },
      { id: 'doc-2', label: 'B Stage', revision: 3 },
    ];

    const el = document.createElement('sm-embed-app-frame') as SmEmbedAppFrame;
    el.store = {
      attachmentFileUrl: (id: string) => `/api/attachments/${id}/file`,
    } as AppStateStore;
    el.eventId = 'ev-1';
    el.documentRecord = makeDoc({ id: 'doc-1', label: 'Main Stage', revision: 1 });
    el.embedContext = makeContext('https://stageplot.example.com');
    el.siblingDocuments = siblings;
    el.canManageDocuments = true;

    const capabilities: Array<{ connected: boolean; supportsDocumentSwitching: boolean }> = [];
    const fallbacks: boolean[] = [];
    const docActions: unknown[] = [];
    el.addEventListener('sm-embed-capabilities-changed', (e) =>
      capabilities.push(
        (e as CustomEvent<{ connected: boolean; supportsDocumentSwitching: boolean }>).detail,
      ),
    );
    el.addEventListener('sm-embed-fallback-changed', (e) =>
      fallbacks.push((e as CustomEvent<{ fallbackActive: boolean }>).detail.fallbackActive),
    );
    el.addEventListener('sm-embed-document-action', (e) =>
      docActions.push((e as CustomEvent).detail),
    );

    document.body.append(el);
    await el.updateComplete;

    const iframe = el.renderRoot.querySelector('iframe')!;
    const initMessages: Array<{ data: Record<string, unknown>; ports: Transferable[] }> = [];
    const fakeWin = {
      postMessage: (
        data: Record<string, unknown>,
        _origin: string,
        transfer: Transferable[] = [],
      ) => {
        initMessages.push({ data, ports: transfer });
      },
    };
    Object.defineProperty(iframe, 'contentWindow', { value: fakeWin, configurable: true });

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://stageplot.example.com',
        source: fakeWin as unknown as Window,
        data: {
          type: 'ready',
          protocolVersion: 1,
          supportedProtocolVersions: [1],
          appKind: 'stageplot',
          supportsDocumentSwitching: true,
        },
      }),
    );

    await vi.waitFor(() => {
      expect(initMessages).toHaveLength(1);
    });
    expect(initMessages[0]!.data.siblingDocuments).toEqual(siblings);
    expect(initMessages[0]!.data.canManageDocuments).toBe(true);
    expect(el.guestSupportsDocumentSwitching).toBe(true);
    expect(capabilities.at(-1)).toEqual({ connected: true, supportsDocumentSwitching: true });

    const guestPort = initMessages[0]!.ports[0] as MessagePort;
    const guestIncoming: unknown[] = [];
    guestPort.onmessage = (ev) => guestIncoming.push(ev.data);
    guestPort.start?.();

    // Re-rendering with unchanged docs does NOT emit redundant documents-updated right after init
    el.requestUpdate();
    await el.updateComplete;
    await new Promise((r) => setTimeout(r, 15));
    expect(
      guestIncoming.filter((m) => (m as { type?: string }).type === 'documents-updated'),
    ).toHaveLength(0);

    // Updating documentRecord revision/label sends exactly one merged documents-updated
    el.documentRecord = makeDoc({ id: 'doc-1', label: 'Main Stage Edited', revision: 2 });
    await el.updateComplete;
    // Duplicate update with identical values is deduplicated
    el.requestUpdate();
    await el.updateComplete;

    await vi.waitFor(() => {
      expect(
        guestIncoming.filter((m) => (m as { type?: string }).type === 'documents-updated'),
      ).toHaveLength(1);
    });
    expect(
      guestIncoming.find((m) => (m as { type?: string }).type === 'documents-updated'),
    ).toEqual({
      type: 'documents-updated',
      activeDocumentId: 'doc-1',
      canManageDocuments: true,
      documents: [
        { id: 'doc-1', label: 'Main Stage Edited', revision: 2 },
        { id: 'doc-2', label: 'B Stage', revision: 3 },
      ],
    });

    // Guest document-action messages emit sm-embed-document-action
    guestPort.postMessage({ type: 'document-action', action: 'select', documentId: 'doc-2' });
    guestPort.postMessage({ type: 'document-action', action: 'create' });
    await vi.waitFor(() => {
      expect(docActions).toEqual([{ action: 'select', documentId: 'doc-2' }, { action: 'create' }]);
    });

    // Fullscreen Escape guard when a <sbus-modal> is open
    guestPort.postMessage({ type: 'toggle-fullscreen' });
    await vi.waitFor(() => {
      expect(el.renderRoot.querySelector('.embed-shell.is-fullscreen')).toBeTruthy();
    });

    const modal = document.createElement('sbus-modal') as SbusModal;
    modal.modalTitle = 'Create Stage Plot';
    modal.open = true;
    document.body.append(modal);
    await modal.updateComplete;

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    await el.updateComplete;
    expect(el.renderRoot.querySelector('.embed-shell.is-fullscreen')).toBeTruthy();

    // Closing modal allows Escape to exit fullscreen
    modal.open = false;
    await modal.updateComplete;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    await el.updateComplete;
    expect(el.renderRoot.querySelector('.embed-shell.is-fullscreen')).toBeNull();

    // Iframe load error activates fallback
    iframe.dispatchEvent(new Event('error', { cancelable: true }));
    await el.updateComplete;
    expect(fallbacks.at(-1)).toBe(true);
    expect(el.renderRoot.querySelector('[data-testid="embed-offline-fallback"]')).toBeTruthy();
  });
});

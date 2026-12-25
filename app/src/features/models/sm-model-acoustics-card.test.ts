// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Happy-DOM unit tests for `<sm-model-acoustics-card>`:
 * - Mode 1: Live `WebSpeakerSim` `?embed=1&view=speaker-card` iframe + `EmbedHost` (`scope: 'model'`),
 *   `sendThemeChanged()`, deterministic re-keying, `disconnectedCallback()` disposal,
 *   model-scoped `onRequestAsset` allowlist (`ASSET_FORBIDDEN`), RBAC (`mode='view'` + `FORBIDDEN`),
 *   `onApplyModelSpecs` (full write, builtin-only, partial-write attachment cache warning),
 *   and fallback to Mode 2 on `onProtocolMismatch` or iframe `@error`
 * - Mode 2: Online fallback with `<sbus-speaker-acoustics-card>` + slotted `"Apply Specs to Model"`
 *   or unconfigured `SPEAKERSIM_APP_URL` notice when uncached
 * - Mode 3: Offline read-only `<sbus-speaker-acoustics-card>` (`offlineMode` or `!navigator.onLine`)
 *   omitting `"Apply Specs to Model"`
 */

import type { AcousticProfileSummary, Attachment, ItemModel } from '@stagemanifest/core';
import type { AppStateStore } from '@stagemanifest/state';
import { afterEach, describe, expect, it, vi } from 'vitest';
import './sm-model-acoustics-card.js';
import type { SmModelAcousticsCard } from './sm-model-acoustics-card.js';

const SAMPLE_SUMMARY: AcousticProfileSummary = {
  summaryVersion: 1,
  speakerId: 'st12',
  name: 'StageTop 12',
  manufacturer: 'StageCo',
  category: 'point-source',
  symmetry: 'quadrant',
  dimensionsMeters: { width: 0.36, height: 0.62, depth: 0.35 },
  nominalDispersionDeg: { horizontal: 90.4, vertical: 60.2 },
  passbandHz: { low3dB: 54.8, high3dB: 19000.3 },
  sensitivity1W1mDbSpl: 98,
  maxContinuousSpl1mDb: 131.6,
  onAxis: { frequenciesHz: [50, 100, 1000], magDb: [-4, 0, 0] },
  horizontalPolar: [{ frequencyHz: 1000, anglesDeg: [-90, 0, 90], attenuationDb: [-12, 0, -12] }],
  verticalPolar: [{ frequencyHz: 1000, anglesDeg: [-90, 0, 90], attenuationDb: [-12, 0, -12] }],
};

function makeModel(partial: Partial<ItemModel> = {}): ItemModel {
  return {
    id: 'm-1',
    slug: 'stage-top-12',
    name: 'StageTop 12',
    modelNumber: 'ST12',
    manufacturerId: 'mfr-1',
    categoryId: 'cat-1',
    trackingMode: 'serialized',
    isContainer: false,
    isPublic: false,
    defaultReplacementCostCents: null,
    weightGrams: null,
    imageAttachmentId: null,
    wssBuiltinSpeakerId: null,
    specs: { schemaVersion: 1, powerDrawWatts: 500, custom: {} },
    ports: { schemaVersion: 1, items: [] },
    requirements: { schemaVersion: 1, items: [] },
    provides: { schemaVersion: 1, items: [] },
    providesInternally: { schemaVersion: 1, items: [] },
    enrichmentStatus: 'verified',
    archivedAt: null,
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  };
}

function makeAttachment(partial: Partial<Attachment> = {}): Attachment {
  return {
    id: 'att-gll-1',
    entityType: 'model',
    entityId: 'm-1',
    kind: 'gll_data',
    filename: 'stagetop.gll',
    mimeType: 'application/octet-stream',
    byteSize: 2048,
    sha256: 'sha-gll-1',
    storagePath: 'blobs/aa/sha-gll-1',
    sourceUrl: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    metadata: {},
    ...partial,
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

async function performHandshake(
  iframe: HTMLIFrameElement,
  expectedOrigin: string,
): Promise<{
  initMsg: Record<string, unknown>;
  guestPort: MessagePort;
  guestIncoming: unknown[];
  callRpc: (
    requestId: string,
    method: string,
    payload: unknown,
  ) => Promise<{ ok: boolean; result?: unknown; error?: { code: string; message: string } }>;
}> {
  const initMessages: Array<{ data: unknown; origin: string; ports: Transferable[] }> = [];
  const fakeWin = {
    postMessage: (data: unknown, origin: string, transfer: Transferable[] = []) => {
      initMessages.push({ data, origin, ports: transfer });
    },
  };
  Object.defineProperty(iframe, 'contentWindow', { value: fakeWin, configurable: true });

  window.dispatchEvent(
    new MessageEvent('message', {
      origin: expectedOrigin,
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

  return {
    initMsg: initMessages[0]!.data as Record<string, unknown>,
    guestPort,
    guestIncoming,
    callRpc,
  };
}

describe('<sm-model-acoustics-card>', () => {
  const origOnLineDescriptor = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine');

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
    if (origOnLineDescriptor) {
      Object.defineProperty(Navigator.prototype, 'onLine', origOnLineDescriptor);
    }
  });

  it('Mode 1: mounts sandboxed speaker-card iframe, exchanges modelContext, handles asset allowlist, theme-changed, re-keying, and disposal', async () => {
    suppressHappyDomIframeError();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        arrayBuffer: async () => new Uint8Array([0x45, 0x47, 0x4c, 0x4c]).buffer,
      }),
    );

    const card = document.createElement('sm-model-acoustics-card') as SmModelAcousticsCard;
    card.store = {
      attachmentFileUrl: (id: string) => `/api/attachments/${id}/file`,
    } as unknown as AppStateStore;
    card.model = makeModel({ wssBuiltinSpeakerId: 'builtin-st12' });
    card.manufacturerName = 'StageCo';
    card.attachments = [
      makeAttachment(),
      makeAttachment({
        id: 'att-photo-1',
        kind: 'photo',
        filename: 'speaker.jpg',
        mimeType: 'image/jpeg',
        sha256: 'sha-photo',
      }),
    ];
    card.speakersimAppUrl = 'https://speakersim.example.com';
    card.isAdmin = true;
    card.offlineMode = false;
    card.theme = 'light';
    document.body.append(card);
    await card.updateComplete;

    const iframe = card.renderRoot.querySelector('iframe')!;
    expect(iframe).toBeTruthy();
    expect(iframe.getAttribute('sandbox')).toBe('allow-scripts allow-same-origin allow-downloads');
    const iframeUrl = new URL(iframe.src);
    expect(iframeUrl.searchParams.get('embed')).toBe('1');
    expect(iframeUrl.searchParams.get('view')).toBe('speaker-card');
    expect(iframeUrl.searchParams.get('mode')).toBe('edit');
    expect(iframeUrl.searchParams.get('theme')).toBe('light');

    const { initMsg, guestIncoming, callRpc } = await performHandshake(
      iframe,
      'https://speakersim.example.com',
    );
    expect(initMsg.scope).toBe('model');
    expect(initMsg.modelContext).toEqual({
      modelId: 'm-1',
      modelName: 'StageTop 12',
      manufacturer: 'StageCo',
      wssBuiltinSpeakerId: 'builtin-st12',
      canApplySpecs: true,
      attachments: [
        {
          assetId: 'att-gll-1',
          kind: 'gll_data',
          filename: 'stagetop.gll',
          mimeType: 'application/octet-stream',
          byteLength: 2048,
          sha256: 'sha-gll-1',
        },
      ],
    });

    // Live theme change sends theme-changed without remounting the iframe
    card.theme = 'dark';
    await card.updateComplete;
    await vi.waitFor(() => {
      expect(guestIncoming).toContainEqual({ type: 'theme-changed', theme: 'dark' });
    });
    expect(card.renderRoot.querySelector('iframe')).toBe(iframe);

    // request-asset rejects photo or foreign asset, allows model's gll_data with sha256
    const photoDenied = await callRpc('a-1', 'request-asset', { assetId: 'att-photo-1' });
    expect(photoDenied.ok).toBe(false);
    expect(photoDenied.error?.code).toBe('ASSET_FORBIDDEN');

    const foreignDenied = await callRpc('a-2', 'request-asset', { assetId: 'att-other-model' });
    expect(foreignDenied.ok).toBe(false);
    expect(foreignDenied.error?.code).toBe('ASSET_FORBIDDEN');

    const gllAllowed = await callRpc('a-3', 'request-asset', { assetId: 'att-gll-1' });
    expect(gllAllowed.ok).toBe(true);
    expect((gllAllowed.result as { filename: string; sha256?: string }).filename).toBe(
      'stagetop.gll',
    );
    expect((gllAllowed.result as { filename: string; sha256?: string }).sha256).toBe('sha-gll-1');

    // Re-keying on attachment add/reclassify remounts iframe cleanly
    card.attachments = [
      ...card.attachments,
      makeAttachment({
        id: 'att-wss-2',
        kind: 'wss_speaker',
        filename: 'stagetop.wss-speaker.json',
        mimeType: 'application/json',
        sha256: 'sha-wss-2',
      }),
    ];
    await card.updateComplete;
    const remountedIframe = card.renderRoot.querySelector('iframe')!;
    expect(remountedIframe).toBeTruthy();
    expect(remountedIframe).not.toBe(iframe);

    // disconnectedCallback disposes EmbedHost so ready messages are ignored
    const remountWin = { postMessage: vi.fn() };
    Object.defineProperty(remountedIframe, 'contentWindow', {
      value: remountWin,
      configurable: true,
    });
    card.remove();
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://speakersim.example.com',
        source: remountWin as unknown as Window,
        data: {
          type: 'ready',
          protocolVersion: 1,
          supportedProtocolVersions: [1],
          appKind: 'speakersim',
        },
      }),
    );
    await new Promise((r) => setTimeout(r, 10));
    expect(remountWin.postMessage).not.toHaveBeenCalled();
  });

  it('Mode 1: enforces non-admin mode=view + FORBIDDEN RPC guard and handles apply-model-specs (full write, builtin-only, partial-write warning)', async () => {
    suppressHappyDomIframeError();
    const updateModel = vi.fn().mockResolvedValue({ model: makeModel() });
    const updateAttachment = vi.fn().mockResolvedValue({ attachment: makeAttachment() });

    const card = document.createElement('sm-model-acoustics-card') as SmModelAcousticsCard;
    card.store = {
      attachmentFileUrl: (id: string) => `/api/attachments/${id}/file`,
      catalog: { updateModel },
      units: { updateAttachment },
    } as unknown as AppStateStore;
    card.model = makeModel();
    card.attachments = [makeAttachment()];
    card.speakersimAppUrl = 'https://speakersim.example.com';
    card.isAdmin = false;
    document.body.append(card);
    await card.updateComplete;

    // Non-admin mounts with mode=view & canApplySpecs: false, and forged apply-model-specs fails with FORBIDDEN
    const viewIframe = card.renderRoot.querySelector('iframe')!;
    expect(new URL(viewIframe.src).searchParams.get('mode')).toBe('view');
    const viewSession = await performHandshake(viewIframe, 'https://speakersim.example.com');
    expect((viewSession.initMsg.modelContext as { canApplySpecs: boolean }).canApplySpecs).toBe(
      false,
    );

    const forgedRes = await viewSession.callRpc('rbac-1', 'apply-model-specs', {
      modelId: 'm-1',
      attachmentId: 'att-gll-1',
      summary: SAMPLE_SUMMARY,
    });
    expect(forgedRes.ok).toBe(false);
    expect(forgedRes.error?.code).toBe('FORBIDDEN');
    expect(updateModel).not.toHaveBeenCalled();

    // Admin re-keys iframe to edit mode
    card.isAdmin = true;
    await card.updateComplete;
    const editIframe = card.renderRoot.querySelector('iframe')!;
    expect(editIframe).not.toBe(viewIframe);
    expect(new URL(editIframe.src).searchParams.get('mode')).toBe('edit');

    const toasts: Array<{ message: string; variant: string }> = [];
    let savedCount = 0;
    card.addEventListener('sm-toast', (e) => {
      toasts.push((e as CustomEvent<{ message: string; variant: string }>).detail);
    });
    card.addEventListener('sm-model-saved', () => {
      savedCount += 1;
    });

    const editSession = await performHandshake(editIframe, 'https://speakersim.example.com');

    // Mismatched modelId is rejected with FORBIDDEN
    const wrongModel = await editSession.callRpc('apply-bad-id', 'apply-model-specs', {
      modelId: 'm-other',
      summary: SAMPLE_SUMMARY,
    });
    expect(wrongModel.ok).toBe(false);
    expect(wrongModel.error?.code).toBe('FORBIDDEN');

    // Full write (model specs + attachment acousticSummary cache)
    const fullRes = await editSession.callRpc('apply-1', 'apply-model-specs', {
      modelId: 'm-1',
      attachmentId: 'att-gll-1',
      summary: SAMPLE_SUMMARY,
    });
    expect(fullRes.ok).toBe(true);
    expect(fullRes.result).toEqual({ applied: true, cachedOnAttachment: true });
    expect(updateModel).toHaveBeenCalledWith('m-1', {
      specs: {
        schemaVersion: 1,
        powerDrawWatts: 500,
        custom: {},
        maxSplDb: 132,
        coverageHorizontalDeg: 90,
        coverageVerticalDeg: 60,
        freqMinHz: 55,
        freqMaxHz: 19000,
      },
    });
    expect(updateAttachment).toHaveBeenCalledWith('att-gll-1', { acousticSummary: SAMPLE_SUMMARY });
    expect(savedCount).toBe(1);
    expect(toasts).toContainEqual({
      message: 'Applied acoustic specs to model',
      variant: 'success',
    });

    // Builtin-only (no attachmentId) returns cachedOnAttachment: false without updateAttachment
    updateModel.mockClear();
    updateAttachment.mockClear();
    const builtinRes = await editSession.callRpc('apply-2', 'apply-model-specs', {
      modelId: 'm-1',
      summary: SAMPLE_SUMMARY,
    });
    expect(builtinRes.ok).toBe(true);
    expect(builtinRes.result).toEqual({ applied: true, cachedOnAttachment: false });
    expect(updateModel).toHaveBeenCalledTimes(1);
    expect(updateAttachment).not.toHaveBeenCalled();
    expect(savedCount).toBe(2);

    // Partial-write warning when updateAttachment fails after updateModel succeeded
    updateAttachment.mockRejectedValueOnce(new Error('DB write timeout'));
    const partialRes = await editSession.callRpc('apply-3', 'apply-model-specs', {
      modelId: 'm-1',
      attachmentId: 'att-gll-1',
      summary: SAMPLE_SUMMARY,
    });
    expect(partialRes.ok).toBe(true);
    expect(partialRes.result).toEqual({ applied: true, cachedOnAttachment: false });
    expect(savedCount).toBe(3);
    expect(toasts).toContainEqual({
      message: 'Applied specs to model, but failed to cache summary on attachment',
      variant: 'info',
    });
  });

  it('Mode 1 -> Mode 2 fallback on onProtocolMismatch and iframe @error', async () => {
    suppressHappyDomIframeError();
    const card = document.createElement('sm-model-acoustics-card') as SmModelAcousticsCard;
    card.store = {} as AppStateStore;
    card.model = makeModel();
    card.attachments = [makeAttachment({ metadata: { acousticSummary: SAMPLE_SUMMARY } })];
    card.speakersimAppUrl = 'https://speakersim.example.com';
    card.isAdmin = true;
    document.body.append(card);
    await card.updateComplete;

    const iframe1 = card.renderRoot.querySelector('iframe')!;
    const fakeWin = { postMessage: vi.fn() };
    Object.defineProperty(iframe1, 'contentWindow', { value: fakeWin, configurable: true });

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://speakersim.example.com',
        source: fakeWin as unknown as Window,
        data: {
          type: 'ready',
          protocolVersion: 99,
          supportedProtocolVersions: [99],
          appKind: 'speakersim',
        },
      }),
    );

    await vi.waitFor(() => {
      expect(
        card.renderRoot.querySelector('[data-testid="acoustics-protocol-mismatch"]'),
      ).toBeTruthy();
      expect(card.renderRoot.querySelector('sbus-speaker-acoustics-card')).toBeTruthy();
    });

    // Reset via URL change and verify iframe @error also falls back to Mode 2
    card.speakersimAppUrl = 'https://speakersim-alt.example.com';
    await card.updateComplete;
    const iframe2 = card.renderRoot.querySelector('iframe')!;
    expect(iframe2).toBeTruthy();

    iframe2.dispatchEvent(new Event('error', { cancelable: true }));
    await vi.waitFor(() => {
      expect(
        card.renderRoot.querySelector('[data-testid="acoustics-iframe-unreachable"]'),
      ).toBeTruthy();
      expect(card.renderRoot.querySelector('sbus-speaker-acoustics-card')).toBeTruthy();
    });
  });

  it('Mode 2: renders <sbus-speaker-acoustics-card> with slotted admin Apply button or notice when uncached', async () => {
    const updateModel = vi.fn().mockResolvedValue({ model: makeModel() });
    const card = document.createElement('sm-model-acoustics-card') as SmModelAcousticsCard;
    card.store = { catalog: { updateModel } } as unknown as AppStateStore;
    card.model = makeModel({ wssBuiltinSpeakerId: 'builtin-st12' });
    card.attachments = [makeAttachment()]; // uncached initially
    card.speakersimAppUrl = '';
    card.isAdmin = true;
    document.body.append(card);
    await card.updateComplete;

    expect(card.renderRoot.querySelector('iframe')).toBeNull();
    const notice = card.renderRoot.querySelector('[data-testid="model-acoustics-notice"]');
    expect(notice?.textContent).toContain('SPEAKERSIM_APP_URL');

    // Now provide cached acousticSummary and verify slotted Apply Specs to Model
    card.attachments = [
      makeAttachment({ kind: 'wss_speaker', metadata: { acousticSummary: SAMPLE_SUMMARY } }),
    ];
    await card.updateComplete;

    const sbusCard = card.renderRoot.querySelector('sbus-speaker-acoustics-card') as HTMLElement & {
      summary: AcousticProfileSummary;
    };
    expect(sbusCard).toBeTruthy();
    expect(sbusCard.summary).toEqual(SAMPLE_SUMMARY);

    const applyBtn = card.renderRoot.querySelector<HTMLButtonElement>('button[slot="actions"]')!;
    expect(applyBtn.textContent?.trim()).toBe('Apply Specs to Model');

    let savedEvents = 0;
    const toasts: unknown[] = [];
    card.addEventListener('sm-model-saved', () => (savedEvents += 1));
    card.addEventListener('sm-toast', (e) => toasts.push((e as CustomEvent).detail));

    applyBtn.click();
    await vi.waitFor(() => {
      expect(updateModel).toHaveBeenCalledTimes(1);
      expect(savedEvents).toBe(1);
    });
    expect(toasts).toContainEqual({
      message: 'Applied acoustic specs to model',
      variant: 'success',
    });

    // Non-admin omits Apply button
    card.isAdmin = false;
    await card.updateComplete;
    expect(card.renderRoot.querySelector('button[slot="actions"]')).toBeNull();
  });

  it('Mode 3: renders read-only <sbus-speaker-acoustics-card> without Apply button when offlineMode or !navigator.onLine', async () => {
    const card = document.createElement('sm-model-acoustics-card') as SmModelAcousticsCard;
    card.store = {} as AppStateStore;
    card.model = makeModel();
    card.attachments = [
      makeAttachment({ kind: 'wss_speaker', metadata: { acousticSummary: SAMPLE_SUMMARY } }),
    ];
    card.speakersimAppUrl = 'https://speakersim.example.com';
    card.isAdmin = true;
    card.offlineMode = true;
    document.body.append(card);
    await card.updateComplete;

    expect(card.renderRoot.querySelector('iframe')).toBeNull();
    expect(card.renderRoot.querySelector('[data-testid="model-acoustics-offline"]')).toBeTruthy();
    expect(card.renderRoot.querySelector('sbus-speaker-acoustics-card')).toBeTruthy();
    expect(card.renderRoot.querySelector('button[slot="actions"]')).toBeNull();

    // Also test navigator.onLine === false while offlineMode === false
    card.offlineMode = false;
    Object.defineProperty(Navigator.prototype, 'onLine', {
      get: () => false,
      configurable: true,
    });
    card.requestUpdate();
    await card.updateComplete;

    expect(card.renderRoot.querySelector('iframe')).toBeNull();
    expect(card.renderRoot.querySelector('[data-testid="model-acoustics-offline"]')).toBeTruthy();
    expect(card.renderRoot.querySelector('button[slot="actions"]')).toBeNull();

    // Offline without cached summary renders concise offline notice
    card.attachments = [makeAttachment({ metadata: {} })];
    await card.updateComplete;
    expect(card.renderRoot.querySelector('sbus-speaker-acoustics-card')).toBeNull();
    expect(
      card.renderRoot.querySelector('[data-testid="model-acoustics-offline"]')?.textContent,
    ).toContain('Offline preview');
  });
});

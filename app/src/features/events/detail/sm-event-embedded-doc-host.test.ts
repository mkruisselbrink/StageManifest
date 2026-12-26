// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Happy-DOM unit tests for `<sm-event-embedded-doc-host>`, `shouldShowFallbackDocBar`,
 * and `renderEmbeddedDocBar` covering fallback doc-bar gating, `⋯` overflow menu,
 * `createDoc()` unsaved-changes `saveNow()` gate, `deleteDoc()` preserving `embedDirty`
 * on non-active docs, and `renameDoc` `initialRenameLabel` for active & non-active docs.
 */

import {
  DEFAULT_AUTO_TAG_FORMAT,
  type EmbeddedDocumentRecord,
  type EmbeddedDocumentSummaryResponse,
  type EventDemandSummary,
  type EventEmbedContextResponse,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { render } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderEmbeddedDocBar, shouldShowFallbackDocBar } from './embedded-doc-bar.js';
import type { SmEmbeddedDocModals } from './sm-embedded-doc-modals.js';
import './sm-event-embedded-doc-host.js';
import type { SmEventEmbeddedDocHost } from './sm-event-embedded-doc-host.js';
import type { SmEmbedAppFrame } from '../../../shared/sm-embed-app-frame.js';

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
  const label = partial.label ?? 'Main Stage';
  return {
    id: 'doc-1',
    eventId: 'ev-1',
    appKind: 'stageplot',
    label,
    sortOrder: 0,
    revision: 2,
    documentJson: '{}',
    documentSha256: 'sha-doc',
    summary: makeSummary(label),
    summarySha256: 'sha-sum',
    derivedExports: { schemaVersion: 1, plotSvgs: [] },
    updatedAt: '2026-08-01T00:00:00.000Z',
    updatedByUserId: 'u-1',
    ...partial,
  };
}

function makeDocSummary(
  partial: Partial<EmbeddedDocumentSummaryResponse> = {},
): EmbeddedDocumentSummaryResponse {
  const full = makeDoc(partial);
  return {
    id: full.id,
    eventId: full.eventId,
    appKind: full.appKind,
    label: full.label,
    sortOrder: full.sortOrder,
    revision: full.revision,
    documentSha256: full.documentSha256,
    summary: full.summary,
    summarySha256: full.summarySha256,
    derivedExports: full.derivedExports,
    updatedAt: full.updatedAt,
    updatedByUserId: full.updatedByUserId,
  };
}

function makeSnapshot(overrides: Partial<AppStateSnapshot> = {}): AppStateSnapshot {
  return {
    authLoading: false,
    authenticated: true,
    hasUsers: true,
    user: { id: 'u1', email: 'tech@example.com', name: 'Tech', role: 'admin' },
    instanceCurrency: 'USD',
    instanceTimezone: 'UTC',
    companyName: null,
    autoTagFormat: DEFAULT_AUTO_TAG_FORMAT,
    offlineMode: false,
    pinnedEventIds: [],
    categories: [],
    manufacturers: [],
    suppliers: [],
    locations: [],
    signalTypes: [],
    connectorTypes: [],
    standTypes: [],
    wirelessFamilies: [],
    models: [],
    allModels: [],
    units: [],
    bulkStock: [],
    kits: [],
    kitItems: [],
    issues: [],
    events: [],
    pendingEnrichmentCount: 0,
    unitSystem: 'imperial',
    theme: 'light',
    lastSyncedAt: null,
    ...overrides,
  };
}

function makeContext(stageplotAppUrl = 'https://stageplot.example.com'): EventEmbedContextResponse {
  return {
    stageplotAppUrl,
    speakersimAppUrl: 'https://speakersim.example.com',
    eventContext: { id: 'ev-1', name: 'Summer Fest' },
    catalogContext: { packedItems: [], catalogModels: [] },
    eventAssets: [],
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

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('shouldShowFallbackDocBar & renderEmbeddedDocBar', () => {
  it('shows outer doc bar only on empty state, offline, unconfigured URL, frame failure, or legacy guest', () => {
    // Mounting or connected with supportsDocumentSwitching: true -> hidden (zero layout jump)
    expect(
      shouldShowFallbackDocBar({
        docCount: 2,
        isOffline: false,
        urlConfigured: true,
        frameFallbackActive: false,
        frameConnected: false,
        guestSupportsDocumentSwitching: false,
      }),
    ).toBe(false);
    expect(
      shouldShowFallbackDocBar({
        docCount: 2,
        isOffline: false,
        urlConfigured: true,
        frameFallbackActive: false,
        frameConnected: true,
        guestSupportsDocumentSwitching: true,
      }),
    ).toBe(false);

    // Shown on all fallback conditions
    expect(
      shouldShowFallbackDocBar({
        docCount: 0,
        isOffline: false,
        urlConfigured: true,
        frameFallbackActive: false,
        frameConnected: false,
        guestSupportsDocumentSwitching: false,
      }),
    ).toBe(true);
    expect(
      shouldShowFallbackDocBar({
        docCount: 2,
        isOffline: true,
        urlConfigured: true,
        frameFallbackActive: false,
        frameConnected: false,
        guestSupportsDocumentSwitching: false,
      }),
    ).toBe(true);
    expect(
      shouldShowFallbackDocBar({
        docCount: 2,
        isOffline: false,
        urlConfigured: false,
        frameFallbackActive: false,
        frameConnected: false,
        guestSupportsDocumentSwitching: false,
      }),
    ).toBe(true);
    expect(
      shouldShowFallbackDocBar({
        docCount: 2,
        isOffline: false,
        urlConfigured: true,
        frameFallbackActive: true,
        frameConnected: false,
        guestSupportsDocumentSwitching: false,
      }),
    ).toBe(true);
    expect(
      shouldShowFallbackDocBar({
        docCount: 2,
        isOffline: false,
        urlConfigured: true,
        frameFallbackActive: false,
        frameConnected: true,
        guestSupportsDocumentSwitching: false,
      }),
    ).toBe(true);
  });

  it('tucks Rev N, Rename, and Delete inside ⋯ overflow popover in fallback doc bar', () => {
    const container = document.createElement('div');
    document.body.append(container);
    const onOpenRename = vi.fn();
    const onOpenDelete = vi.fn();

    render(
      renderEmbeddedDocBar({
        appKind: 'stageplot',
        docs: [makeDocSummary({ id: 'doc-1', label: 'Main Stage', revision: 4 })],
        activeDoc: makeDoc({ id: 'doc-1', label: 'Main Stage', revision: 4 }),
        canMutate: true,
        embedDirty: false,
        busy: false,
        onSelectDoc: () => {},
        onOpenCreate: () => {},
        onCreateInitial: () => {},
        onOpenRename,
        onOpenDelete,
      }),
      container,
    );

    const moreBtn = container.querySelector<HTMLButtonElement>('.ed-more-btn')!;
    const morePop = container.querySelector<HTMLElement>('#ed-doc-more-popover')!;
    expect(moreBtn).toBeTruthy();
    moreBtn.click();
    expect(morePop.hasAttribute('data-open')).toBe(true);
    expect(morePop.querySelector('.sbus-popover-title')?.textContent?.trim()).toBe(
      'Main Stage · Rev 4',
    );

    const buttons = Array.from(morePop.querySelectorAll<HTMLButtonElement>('.ed-more-list button'));
    expect(buttons.map((b) => b.textContent?.trim())).toEqual(['Rename Stage', 'Delete Stage']);
    buttons[0]!.click();
    expect(onOpenRename).toHaveBeenCalledWith('doc-1', 'Main Stage');
    moreBtn.click();
    buttons[1]!.click();
    expect(onOpenDelete).toHaveBeenCalledWith('doc-1');
  });
});

describe('<sm-event-embedded-doc-host>', () => {
  it('hides fallback doc bar for capable live guest and shows it for legacy guest or unconfigured URL', async () => {
    suppressHappyDomIframeError();
    const docs = [makeDocSummary({ id: 'doc-1', label: 'Main Stage', revision: 2 })];
    const fullDoc1 = makeDoc({ id: 'doc-1', label: 'Main Stage', revision: 2 });

    let ctx = makeContext('https://stageplot.example.com');
    const store = {
      attachmentFileUrl: (id: string) => `/api/attachments/${id}/file`,
      events: {
        listEmbeddedDocuments: vi.fn().mockResolvedValue({ documents: docs }),
        getEventEmbedContext: vi.fn().mockImplementation(async () => ctx),
        getEmbeddedDocument: vi.fn().mockResolvedValue({ document: fullDoc1 }),
      },
    } as unknown as AppStateStore;

    const host = document.createElement('sm-event-embedded-doc-host') as SmEventEmbeddedDocHost;
    host.store = store;
    host.state = makeSnapshot();
    host.eventId = 'ev-1';
    host.appKind = 'stageplot';
    host.canEdit = true;
    document.body.append(host);

    await vi.waitFor(() => {
      expect(host.renderRoot.querySelector('sm-embed-app-frame')).toBeTruthy();
    });
    // Live mounting -> no outer doc bar
    expect(host.renderRoot.querySelector('.ed-doc-bar')).toBeNull();

    const frame = host.renderRoot.querySelector<SmEmbedAppFrame>('sm-embed-app-frame')!;
    await frame.updateComplete;
    const iframe = frame.renderRoot.querySelector('iframe')!;
    const fakeWin = { postMessage: vi.fn() };
    Object.defineProperty(iframe, 'contentWindow', { value: fakeWin, configurable: true });

    // Connected guest with supportsDocumentSwitching: true -> bar stays hidden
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
      expect(frame.guestSupportsDocumentSwitching).toBe(true);
    });
    await host.updateComplete;
    expect(host.renderRoot.querySelector('.ed-doc-bar')).toBeNull();

    // Legacy guest without supportsDocumentSwitching -> outer doc bar appears
    frame.dispatchEvent(
      new CustomEvent('sm-embed-capabilities-changed', {
        detail: { connected: true, supportsDocumentSwitching: false },
        bubbles: true,
        composed: true,
      }),
    );
    await host.updateComplete;
    expect(host.renderRoot.querySelector('.ed-doc-bar')).toBeTruthy();

    // Unconfigured URL shows fallback doc bar too
    ctx = makeContext('');
    host.eventId = 'ev-2';
    await vi.waitFor(() => {
      expect(host.renderRoot.querySelector('.ed-doc-bar')).toBeTruthy();
    });
  });

  it('gates createDoc on saveNow(), preserves embedDirty on non-active delete, and renames non-active sibling with initialRenameLabel', async () => {
    suppressHappyDomIframeError();
    let docs = [
      makeDocSummary({ id: 'doc-1', label: 'Main Stage', revision: 2 }),
      makeDocSummary({ id: 'doc-2', label: 'Side Stage', revision: 5 }),
    ];
    const doc1 = makeDoc({ id: 'doc-1', label: 'Main Stage', revision: 2 });
    const doc2 = makeDoc({ id: 'doc-2', label: 'Side Stage', revision: 5 });

    const createEmbeddedDocument = vi
      .fn()
      .mockImplementation(async (_eid, body: { label: string }) => {
        const created = makeDoc({ id: 'doc-3', label: body.label, revision: 0 });
        docs = [...docs, makeDocSummary(created)];
        return { document: created };
      });
    const saveEmbeddedDocument = vi.fn().mockImplementation(async (_eid, docId, body) => {
      const updated = makeDoc({
        ...(docId === 'doc-2' ? doc2 : doc1),
        label: body.label,
        revision: (body.baseRevision ?? 0) + 1,
      });
      docs = docs.map((d) => (d.id === docId ? makeDocSummary(updated) : d));
      return { document: updated, readiness: { isReady: true, shortfallCount: 0 } };
    });
    const deleteEmbeddedDocument = vi.fn().mockImplementation(async (_eid, docId) => {
      docs = docs.filter((d) => d.id !== docId);
    });

    const store = {
      attachmentFileUrl: (id: string) => `/api/attachments/${id}/file`,
      events: {
        listEmbeddedDocuments: vi.fn().mockImplementation(async () => ({ documents: docs })),
        getEventEmbedContext: vi
          .fn()
          .mockResolvedValue(makeContext('https://stageplot.example.com')),
        getEmbeddedDocument: vi.fn().mockImplementation(async (_eid, docId: string) => ({
          document: docs.find((d) => d.id === docId) ?? doc1,
        })),
        createEmbeddedDocument,
        saveEmbeddedDocument,
        deleteEmbeddedDocument,
      },
    } as unknown as AppStateStore;

    const host = document.createElement('sm-event-embedded-doc-host') as SmEventEmbeddedDocHost;
    host.store = store;
    host.state = makeSnapshot();
    host.eventId = 'ev-1';
    host.appKind = 'stageplot';
    host.canEdit = true;
    document.body.append(host);

    await vi.waitFor(() => {
      expect(host.getActiveDocId()).toBe('doc-1');
    });

    const frame = host.renderRoot.querySelector<SmEmbedAppFrame>('sm-embed-app-frame')!;
    await frame.updateComplete;

    // 1. Rename non-active sibling (doc-2) via sm-embed-document-action -> initialRenameLabel is 'Side Stage'
    frame.dispatchEvent(
      new CustomEvent('sm-embed-document-action', {
        detail: { action: 'rename', documentId: 'doc-2' },
        bubbles: true,
        composed: true,
      }),
    );
    await host.updateComplete;

    const modals = host.renderRoot.querySelector<SmEmbeddedDocModals>('sm-embedded-doc-modals')!;
    expect(modals.renameOpen).toBe(true);
    expect(modals.initialRenameLabel).toBe('Side Stage');

    modals.dispatchEvent(
      new CustomEvent('sm-doc-rename-submit', {
        detail: { label: 'Side Stage Renamed' },
        bubbles: true,
        composed: true,
      }),
    );
    await vi.waitFor(() => {
      expect(saveEmbeddedDocument).toHaveBeenCalledWith(
        'ev-1',
        'doc-2',
        expect.objectContaining({ baseRevision: 5, label: 'Side Stage Renamed' }),
      );
    });
    expect(host.getActiveDocId()).toBe('doc-1');

    // 2. Delete non-active sibling (doc-2) while active doc-1 is dirty -> embedDirty is preserved!
    frame.dispatchEvent(
      new CustomEvent('sm-embed-dirty-changed', {
        detail: { dirty: true },
        bubbles: true,
        composed: true,
      }),
    );
    await host.updateComplete;
    expect(host.renderRoot.querySelector('sm-embed-app-frame')).toBe(frame);

    // Trigger delete of doc-2 and spy on saveNow returning false for create test
    vi.spyOn(frame, 'hasUnsavedChanges').mockReturnValue(true);
    const saveNowSpy = vi.spyOn(frame, 'saveNow').mockResolvedValue(false);

    frame.dispatchEvent(
      new CustomEvent('sm-embed-document-action', {
        detail: { action: 'delete', documentId: 'doc-2' },
        bubbles: true,
        composed: true,
      }),
    );
    await host.updateComplete;
    expect(modals.deleteOpen).toBe(true);
    expect(modals.deleteTargetLabel).toBe('Side Stage Renamed');

    modals.dispatchEvent(
      new CustomEvent('sm-doc-delete-confirm', { bubbles: true, composed: true }),
    );
    await vi.waitFor(() => {
      expect(deleteEmbeddedDocument).toHaveBeenCalledWith('ev-1', 'doc-2');
      expect(modals.deleteOpen).toBe(false);
      expect(modals.busy).toBe(false);
    });
    // Non-active delete did NOT clear embedDirty on doc-1
    expect((host as unknown as { embedDirty: boolean }).embedDirty).toBe(true);

    // 3. Create doc while dirty -> saveNow() runs, fails -> opens discard modal with Discard & Create
    frame.dispatchEvent(
      new CustomEvent('sm-embed-document-action', {
        detail: { action: 'create' },
        bubbles: true,
        composed: true,
      }),
    );
    await host.updateComplete;
    expect(modals.createOpen).toBe(true);

    modals.dispatchEvent(
      new CustomEvent('sm-doc-create-submit', {
        detail: { label: 'Encore Plot' },
        bubbles: true,
        composed: true,
      }),
    );
    await vi.waitFor(() => {
      expect(saveNowSpy).toHaveBeenCalledTimes(1);
      expect(modals.discardOpen).toBe(true);
    });
    expect(modals.discardConfirmLabel).toBe('Discard & Create');
    expect(createEmbeddedDocument).not.toHaveBeenCalled();

    // Confirming Discard & Create creates the new document and switches to it
    modals.dispatchEvent(
      new CustomEvent('sm-doc-discard-confirm', { bubbles: true, composed: true }),
    );
    await vi.waitFor(() => {
      expect(createEmbeddedDocument).toHaveBeenCalledWith('ev-1', {
        appKind: 'stageplot',
        label: 'Encore Plot',
      });
      expect(host.getActiveDocId()).toBe('doc-3');
    });
    expect((host as unknown as { embedDirty: boolean }).embedDirty).toBe(false);
  });

  it('deduplicates rapid double select actions (clean and dirty saveNow) and prevents out-of-order overwrite', async () => {
    suppressHappyDomIframeError();
    const docs = [
      makeDocSummary({ id: 'doc-1', label: 'Main Stage', revision: 1 }),
      makeDocSummary({ id: 'doc-2', label: 'Side Stage', revision: 1 }),
      makeDocSummary({ id: 'doc-3', label: 'Acoustic Stage', revision: 1 }),
    ];
    const doc1 = makeDoc({ id: 'doc-1', label: 'Main Stage', revision: 1 });
    const doc2 = makeDoc({ id: 'doc-2', label: 'Side Stage', revision: 1 });
    const doc3 = makeDoc({ id: 'doc-3', label: 'Acoustic Stage', revision: 1 });

    let doc2Gate = createDeferred<{ document: EmbeddedDocumentRecord }>();
    let doc3Gate = createDeferred<{ document: EmbeddedDocumentRecord }>();
    const getEmbeddedDocument = vi.fn().mockImplementation(async (_eid: string, docId: string) => {
      if (docId === 'doc-1') return { document: doc1 };
      if (docId === 'doc-2') return doc2Gate.promise;
      if (docId === 'doc-3') return doc3Gate.promise;
      return { document: doc1 };
    });

    const store = {
      attachmentFileUrl: (id: string) => `/api/attachments/${id}/file`,
      events: {
        listEmbeddedDocuments: vi.fn().mockResolvedValue({ documents: docs }),
        getEventEmbedContext: vi
          .fn()
          .mockResolvedValue(makeContext('https://stageplot.example.com')),
        getEmbeddedDocument,
      },
    } as unknown as AppStateStore;

    const host = document.createElement('sm-event-embedded-doc-host') as SmEventEmbeddedDocHost;
    host.store = store;
    host.state = makeSnapshot();
    host.eventId = 'ev-1';
    host.appKind = 'stageplot';
    host.canEdit = true;
    document.body.append(host);

    await vi.waitFor(() => {
      expect(host.getActiveDocId()).toBe('doc-1');
    });

    const frame = host.renderRoot.querySelector<SmEmbedAppFrame>('sm-embed-app-frame')!;
    await frame.updateComplete;

    // 1. Rapid double select on clean doc-2 invokes getEmbeddedDocument('ev-1', 'doc-2') once
    const emitSelect = (documentId: string) =>
      frame.dispatchEvent(
        new CustomEvent('sm-embed-document-action', {
          detail: { action: 'select', documentId },
          bubbles: true,
          composed: true,
        }),
      );

    emitSelect('doc-2');
    emitSelect('doc-2');
    await vi.waitFor(() => {
      expect(getEmbeddedDocument.mock.calls.filter((c) => c[1] === 'doc-2')).toHaveLength(1);
    });

    // 2. Out-of-order: slow select('doc-2') followed by fast select('doc-3') settles on doc-3
    emitSelect('doc-3');
    doc3Gate.resolve({ document: doc3 });
    await vi.waitFor(() => {
      expect(host.getActiveDocId()).toBe('doc-3');
    });

    doc2Gate.resolve({ document: doc2 });
    await new Promise((r) => setTimeout(r, 15));
    expect(host.getActiveDocId()).toBe('doc-3');

    // 3. Rapid double select on dirty doc-2 invokes saveNow() and getEmbeddedDocument('ev-1', 'doc-2') once
    const saveGate = createDeferred<boolean>();
    vi.spyOn(frame, 'hasUnsavedChanges').mockReturnValue(true);
    const saveNowSpy = vi.spyOn(frame, 'saveNow').mockReturnValue(saveGate.promise);
    doc2Gate = createDeferred<{ document: EmbeddedDocumentRecord }>();
    doc3Gate = createDeferred<{ document: EmbeddedDocumentRecord }>();

    emitSelect('doc-2');
    emitSelect('doc-2');
    await vi.waitFor(() => {
      expect(saveNowSpy).toHaveBeenCalledTimes(1);
    });
    saveGate.resolve(true);
    doc2Gate.resolve({ document: doc2 });
    await vi.waitFor(() => {
      expect(host.getActiveDocId()).toBe('doc-2');
    });
    expect(saveNowSpy).toHaveBeenCalledTimes(1);
    expect(getEmbeddedDocument.mock.calls.filter((c) => c[1] === 'doc-2')).toHaveLength(2);
  });

  it('prevents slow in-flight selectDoc from overwriting createDoc or deleteDoc results', async () => {
    suppressHappyDomIframeError();
    let docs = [
      makeDocSummary({ id: 'doc-1', label: 'Main Stage', revision: 1 }),
      makeDocSummary({ id: 'doc-2', label: 'Side Stage', revision: 1 }),
    ];
    const doc1 = makeDoc({ id: 'doc-1', label: 'Main Stage', revision: 1 });
    const doc2 = makeDoc({ id: 'doc-2', label: 'Side Stage', revision: 1 });

    let slowDoc2Gate = createDeferred<{ document: EmbeddedDocumentRecord }>();
    let interceptDoc2 = true;
    const getEmbeddedDocument = vi.fn().mockImplementation(async (_eid: string, docId: string) => {
      if (docId === 'doc-2' && interceptDoc2) return slowDoc2Gate.promise;
      return { document: docs.find((d) => d.id === docId) ?? doc1 };
    });

    const store = {
      attachmentFileUrl: (id: string) => `/api/attachments/${id}/file`,
      events: {
        listEmbeddedDocuments: vi.fn().mockImplementation(async () => ({ documents: docs })),
        getEventEmbedContext: vi
          .fn()
          .mockResolvedValue(makeContext('https://stageplot.example.com')),
        getEmbeddedDocument,
        createEmbeddedDocument: vi
          .fn()
          .mockImplementation(async (_eid, body: { label: string }) => {
            const created = makeDoc({ id: 'doc-3', label: body.label, revision: 0 });
            docs = [...docs, makeDocSummary(created)];
            return { document: created };
          }),
        deleteEmbeddedDocument: vi.fn().mockImplementation(async (_eid, docId: string) => {
          docs = docs.filter((d) => d.id !== docId);
        }),
      },
    } as unknown as AppStateStore;

    const host = document.createElement('sm-event-embedded-doc-host') as SmEventEmbeddedDocHost;
    host.store = store;
    host.state = makeSnapshot();
    host.eventId = 'ev-1';
    host.appKind = 'stageplot';
    host.canEdit = true;
    document.body.append(host);

    await vi.waitFor(() => {
      expect(host.getActiveDocId()).toBe('doc-1');
    });

    const frame = host.renderRoot.querySelector<SmEmbedAppFrame>('sm-embed-app-frame')!;
    await frame.updateComplete;
    const modals = host.renderRoot.querySelector<SmEmbeddedDocModals>('sm-embedded-doc-modals')!;

    // 1. Start slow select('doc-2'), then supersede with createDoc -> doc-3 stays active
    frame.dispatchEvent(
      new CustomEvent('sm-embed-document-action', {
        detail: { action: 'select', documentId: 'doc-2' },
        bubbles: true,
        composed: true,
      }),
    );
    modals.dispatchEvent(
      new CustomEvent('sm-doc-create-submit', {
        detail: { label: 'VIP Stage' },
        bubbles: true,
        composed: true,
      }),
    );
    await vi.waitFor(() => {
      expect(host.getActiveDocId()).toBe('doc-3');
    });

    slowDoc2Gate.resolve({ document: doc2 });
    await new Promise((r) => setTimeout(r, 15));
    expect(host.getActiveDocId()).toBe('doc-3');

    // 2. Start slow select('doc-2'), then supersede with deleteDoc('doc-2') -> doc-1/doc-3 stays active
    slowDoc2Gate = createDeferred<{ document: EmbeddedDocumentRecord }>();
    interceptDoc2 = true;
    frame.dispatchEvent(
      new CustomEvent('sm-embed-document-action', {
        detail: { action: 'select', documentId: 'doc-2' },
        bubbles: true,
        composed: true,
      }),
    );
    frame.dispatchEvent(
      new CustomEvent('sm-embed-document-action', {
        detail: { action: 'delete', documentId: 'doc-2' },
        bubbles: true,
        composed: true,
      }),
    );
    await host.updateComplete;
    modals.dispatchEvent(
      new CustomEvent('sm-doc-delete-confirm', { bubbles: true, composed: true }),
    );
    await vi.waitFor(() => {
      expect(docs.some((d) => d.id === 'doc-2')).toBe(false);
    });

    slowDoc2Gate.resolve({ document: doc2 });
    await new Promise((r) => setTimeout(r, 15));
    expect(host.getActiveDocId()).toBe('doc-3');
  });
});

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Lit `ReactiveController` managing the `stagebus/embed` `EmbedHost` lifecycle,
 * RPC dispatch (`request-asset`, `upload-asset`, `save`, `update-summary`),
 * asset allowlisting, `Cmd/Ctrl+S` shortcuts, and `beforeunload` dirty guard for
 * `<sm-embed-app-frame>`.
 */

import type {
  EmbedAppKind,
  EmbedDocumentActionMessage,
  EmbedDocumentsUpdatedMessage,
  EmbeddedDocumentRecord,
  EventEmbedContextResponse,
  HostAssetDescriptor,
  HostCatalogContext,
  HostDocumentDescriptor,
} from '@stagemanifest/core';
import { ApiError, type AppStateStore } from '@stagemanifest/state';
import type { ReactiveController, ReactiveControllerHost } from 'lit';
import {
  EmbedHost,
  EmbedRpcError,
  type EmbedMode,
  type EmbedReadyMessage,
  type EmbedSaveResult,
  type EmbedTheme,
  type EmbedUpdateSummaryResult,
} from 'stagebus/embed';
import { isOpenModalDialogTarget } from 'stagebus/ui/keyboard';
import { getTopOpenModal } from 'stagebus/ui/modal';

/** Normalizes a StageManifest theme preference (`'light' | 'dark' | 'system'`) to `EmbedTheme`. */
export function resolveEmbedTheme(rawTheme: string | undefined): EmbedTheme {
  if (rawTheme === 'dark') return 'dark';
  if (rawTheme === 'light') return 'light';
  if (
    rawTheme === 'system' &&
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark';
  }
  return 'light';
}

/** Resolves the configured guest app URL for `appKind` from an event embed context. */
export function resolveEmbedAppUrl(
  ctx: Pick<EventEmbedContextResponse, 'stageplotAppUrl' | 'speakersimAppUrl'>,
  appKind: EmbedAppKind,
): string {
  return appKind === 'speakersim' ? ctx.speakersimAppUrl : ctx.stageplotAppUrl;
}

/** Resolves the iframe target URL and strict origin from `STAGEPLOT_APP_URL` or `SPEAKERSIM_APP_URL`. */
export function resolveEmbedTarget(
  rawUrl: string,
  mode: EmbedMode,
  theme: EmbedTheme | 'system',
): { readonly src: string; readonly origin: string } | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    parsed.searchParams.set('embed', '1');
    parsed.searchParams.set('mode', mode);
    parsed.searchParams.set('theme', resolveEmbedTheme(theme));
    return { src: parsed.toString(), origin: parsed.origin };
  } catch {
    return null;
  }
}

/** Callbacks & state bindings supplied by `<sm-embed-app-frame>` to {@link EmbedHostController}. */
export interface EmbedHostControllerCallbacks {
  readonly getIframe: () => HTMLIFrameElement | null;
  readonly getInputs: () => {
    readonly store: AppStateStore;
    readonly eventId: string;
    readonly documentRecord: EmbeddedDocumentRecord | null;
    readonly embedContext: EventEmbedContextResponse | null;
    readonly mode: EmbedMode;
    readonly theme: EmbedTheme;
    readonly siblingDocuments?: readonly HostDocumentDescriptor[];
    readonly canManageDocuments?: boolean;
  };
  readonly onDocumentSaved: (
    doc: EmbeddedDocumentRecord,
    readiness: { readonly isReady: boolean; readonly shortfallCount: number },
  ) => void;
  readonly onSummaryUpdated: (
    doc: EmbeddedDocumentRecord,
    readiness: { readonly isReady: boolean; readonly shortfallCount: number },
  ) => void;
  readonly onAssetUploaded: (asset: HostAssetDescriptor) => void;
  readonly onDirtyChanged: (dirty: boolean) => void;
  readonly onDocumentAction?: (action: EmbedDocumentActionMessage) => void;
  readonly onConnected?: (ready: EmbedReadyMessage) => void;
  readonly onProtocolMismatch?: () => void;
  readonly onToggleFullscreen: () => void;
  readonly onEscapeFullscreen: () => void;
  readonly onError: (message: string) => void;
}

/** `ReactiveController` encapsulating `EmbedHost` connection, RPCs, and dirty/save coordination. */
export class EmbedHostController implements ReactiveController {
  public dirty = false;
  public connected = false;
  public protocolMismatch = false;
  public saving = false;
  public guestSupportsDocumentSwitching = false;

  private readonly host: ReactiveControllerHost;
  private readonly cb: EmbedHostControllerCallbacks;
  private embedHost: EmbedHost | null = null;
  private lastPushedCatalogContext: HostCatalogContext | null = null;
  private readonly uploadedAssets = new Map<string, HostAssetDescriptor>();
  private pendingSaveResolvers: Array<(ok: boolean) => void> = [];

  private readonly handleBeforeUnload = (e: BeforeUnloadEvent): void => {
    if (!this.dirty) return;
    e.preventDefault();
    e.returnValue = '';
  };

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (e.defaultPrevented || isOpenModalDialogTarget(e) || getTopOpenModal() !== null) {
      return;
    }
    const { mode } = this.cb.getInputs();
    if (e.key === 'Escape') {
      this.cb.onEscapeFullscreen();
      return;
    }
    if (mode !== 'edit' || !this.connected) return;
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      this.embedHost?.requestSave();
    }
  };

  constructor(host: ReactiveControllerHost, callbacks: EmbedHostControllerCallbacks) {
    this.host = host;
    this.cb = callbacks;
    host.addController(this);
  }

  public hostConnected(): void {
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', this.handleBeforeUnload);
      window.addEventListener('keydown', this.handleKeyDown);
    }
  }

  public hostDisconnected(): void {
    this.dispose();
    if (typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', this.handleBeforeUnload);
      window.removeEventListener('keydown', this.handleKeyDown);
    }
    this.resolvePendingSaves(false);
  }

  /** Clears session-uploaded asset descriptors when switching documents. */
  public clearUploadedAssets(): void {
    this.uploadedAssets.clear();
  }

  /** Tears down the active `EmbedHost` and resets connection state. */
  public dispose(): void {
    if (this.embedHost) {
      this.embedHost.dispose();
      this.embedHost = null;
    }
    this.connected = false;
    this.guestSupportsDocumentSwitching = false;
    this.lastPushedCatalogContext = null;
  }

  /** Resets session state and mounts a fresh `EmbedHost` for `expectedOrigin`. */
  public resetAndMount(expectedOrigin: string | null): void {
    this.dispose();
    this.dirty = false;
    this.connected = false;
    this.protocolMismatch = false;
    this.guestSupportsDocumentSwitching = false;
    if (!expectedOrigin) return;

    this.embedHost = new EmbedHost({
      expectedOrigin,
      iframe: () => this.cb.getIframe(),
      getInitPayload: () => this.buildInitPayload(),
      onConnected: (ready) => {
        this.connected = true;
        this.protocolMismatch = false;
        this.guestSupportsDocumentSwitching = Boolean(ready.supportsDocumentSwitching);
        this.cb.onConnected?.(ready);
        this.host.requestUpdate();
      },
      onProtocolMismatch: () => {
        this.protocolMismatch = true;
        this.connected = false;
        this.guestSupportsDocumentSwitching = false;
        this.cb.onProtocolMismatch?.();
        this.host.requestUpdate();
      },
      onDirtyChanged: (dirty) => {
        this.dirty = dirty;
        this.cb.onDirtyChanged(dirty);
        this.host.requestUpdate();
      },
      onToggleFullscreen: () => this.cb.onToggleFullscreen(),
      onDocumentAction: (msg) => this.cb.onDocumentAction?.(msg),
      onRequestAsset: ({ assetId }) => this.handleRequestAsset(assetId),
      onUploadAsset: (params) => this.handleUploadAsset(params),
      onSave: (params) => this.handleSave(params),
      onUpdateSummary: (params) => this.handleUpdateSummary(params),
      onError: (err) => {
        this.cb.onError(err instanceof Error ? err.message : 'Embedded editor error');
      },
    });
  }

  public sendThemeChanged(theme: EmbedTheme | 'system'): void {
    this.embedHost?.sendThemeChanged(resolveEmbedTheme(theme));
  }

  public sendCatalogUpdated(catalogContext: HostCatalogContext): boolean {
    if (!this.embedHost?.isConnected) return false;
    if (this.lastPushedCatalogContext === catalogContext) return true;
    this.lastPushedCatalogContext = catalogContext;
    return this.embedHost.sendCatalogUpdated(catalogContext);
  }

  public sendImportDocument(filename: string, text: string): boolean {
    return this.embedHost?.sendImportDocument(filename, text) ?? false;
  }

  /** Pushes updated sibling documents, active selection, and management permission to the live guest. */
  public sendDocumentsUpdated(payload: Omit<EmbedDocumentsUpdatedMessage, 'type'>): boolean {
    return this.embedHost?.sendDocumentsUpdated(payload) ?? false;
  }

  public requestSave(): void {
    this.embedHost?.requestSave();
  }

  /** Requests a save when dirty and resolves `true` if saved cleanly before `timeoutMs`. */
  public saveNow(timeoutMs = 5000): Promise<boolean> {
    if (!this.dirty) return Promise.resolve(true);
    if (!this.embedHost?.isConnected) return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => {
        this.pendingSaveResolvers = this.pendingSaveResolvers.filter((r) => r !== done);
        resolve(false);
      }, timeoutMs);
      const done = (ok: boolean) => {
        clearTimeout(timer);
        resolve(ok);
      };
      this.pendingSaveResolvers.push(done);
      this.embedHost!.requestSave();
    });
  }

  private resolvePendingSaves(ok: boolean): void {
    const resolvers = this.pendingSaveResolvers;
    this.pendingSaveResolvers = [];
    for (const r of resolvers) r(ok);
  }

  private buildInitPayload() {
    const {
      documentRecord: doc,
      embedContext: ctx,
      mode,
      theme,
      siblingDocuments,
      canManageDocuments,
    } = this.cb.getInputs();
    if (!doc || !ctx) {
      throw new EmbedRpcError('NOT_READY', 'Document or embed context unavailable.');
    }
    this.lastPushedCatalogContext = ctx.catalogContext;
    return {
      scope: 'event' as const,
      documentId: doc.id,
      revision: doc.revision,
      mode,
      theme: resolveEmbedTheme(theme),
      documentJson: doc.documentJson,
      storedSummaryMeta: {
        generatorVersion: doc.summary.generatorVersion,
        summarySha256: doc.summarySha256,
      },
      eventContext: { ...ctx.eventContext, documentLabel: doc.label },
      catalogContext: ctx.catalogContext,
      eventAssets: ctx.eventAssets,
      companionDocuments: ctx.companionDocuments,
      ...(siblingDocuments !== undefined ? { siblingDocuments } : {}),
      ...(canManageDocuments !== undefined ? { canManageDocuments } : {}),
    };
  }

  private findAuthorizedAsset(assetId: string): HostAssetDescriptor | null {
    const uploaded = this.uploadedAssets.get(assetId);
    if (uploaded) return uploaded;
    const { embedContext: ctx } = this.cb.getInputs();
    if (!ctx) return null;
    const eventHit = ctx.eventAssets.find((a) => a.assetId === assetId);
    if (eventHit) return eventHit;
    for (const item of ctx.catalogContext.packedItems) {
      const hit = item.attachments?.find((a) => a.assetId === assetId);
      if (hit) return hit;
    }
    for (const model of ctx.catalogContext.catalogModels) {
      const hit = model.attachments?.find((a) => a.assetId === assetId);
      if (hit) return hit;
    }
    return null;
  }

  private async handleRequestAsset(assetId: string) {
    const meta = this.findAuthorizedAsset(assetId);
    if (!meta) {
      throw new EmbedRpcError(
        'ASSET_FORBIDDEN',
        `Asset "${assetId}" is not authorized for this event context.`,
      );
    }
    const { store } = this.cb.getInputs();
    const res = await fetch(store.attachmentFileUrl(assetId), { credentials: 'include' });
    if (!res.ok) {
      throw new EmbedRpcError('ASSET_FETCH_FAILED', `Failed to load asset (${res.status}).`);
    }
    return {
      assetId: meta.assetId,
      filename: meta.filename,
      mimeType: meta.mimeType,
      bytes: await res.arrayBuffer(),
      ...(meta.sha256 ? { sha256: meta.sha256 } : {}),
    };
  }

  private async handleUploadAsset(params: {
    readonly kind: string;
    readonly filename: string;
    readonly mimeType: string;
    readonly bytes: ArrayBuffer;
  }) {
    const { store, eventId, documentRecord: doc } = this.cb.getInputs();
    if (!doc || doc.appKind !== 'stageplot' || params.kind !== 'stage_underlay') {
      throw new EmbedRpcError(
        'FORBIDDEN_ASSET_KIND',
        `Asset kind "${params.kind}" is not permitted for ${doc?.appKind ?? 'unknown'}.`,
      );
    }
    const res = await store.units.uploadAttachment(
      'event',
      eventId,
      'stage_underlay',
      params.filename,
      new Uint8Array(params.bytes),
      params.mimeType || 'application/octet-stream',
    );
    const descriptor: HostAssetDescriptor = {
      assetId: res.attachment.id,
      kind: res.attachment.kind,
      filename: res.attachment.filename,
      mimeType: res.attachment.mimeType,
      byteLength: res.attachment.byteSize,
      ...(res.attachment.sha256 ? { sha256: res.attachment.sha256 } : {}),
    };
    this.uploadedAssets.set(descriptor.assetId, descriptor);
    this.cb.onAssetUploaded(descriptor);
    return { asset: descriptor };
  }

  private async handleSave(params: {
    readonly baseRevision: number | null;
    readonly documentJson: string;
    readonly removedAssetIds?: readonly string[];
    readonly summary: EmbeddedDocumentRecord['summary'];
    readonly derivedExports?: EmbeddedDocumentRecord['derivedExports'] | undefined;
  }): Promise<EmbedSaveResult> {
    const { store, eventId, documentRecord: doc } = this.cb.getInputs();
    if (!doc) throw new EmbedRpcError('NOT_READY', 'No active document.');
    this.saving = true;
    this.host.requestUpdate();
    try {
      const res = await store.events.saveEmbeddedDocument(eventId, doc.id, {
        baseRevision: params.baseRevision,
        documentJson: params.documentJson,
        removedAssetIds: params.removedAssetIds,
        summary: params.summary,
        derivedExports: params.derivedExports,
      });
      this.dirty = false;
      this.cb.onDirtyChanged(false);
      this.cb.onDocumentSaved(res.document, res.readiness);
      this.resolvePendingSaves(true);
      return {
        revision: res.document.revision,
        updatedAt: res.document.updatedAt,
        summarySha256: res.document.summarySha256,
        readiness: res.readiness,
      };
    } catch (err) {
      this.resolvePendingSaves(false);
      if (err instanceof ApiError && err.status === 409) {
        throw new EmbedRpcError('REVISION_CONFLICT', err.message);
      }
      throw err;
    } finally {
      this.saving = false;
      this.host.requestUpdate();
    }
  }

  private async handleUpdateSummary(params: {
    readonly baseRevision: number;
    readonly summary: EmbeddedDocumentRecord['summary'];
    readonly derivedExports?: EmbeddedDocumentRecord['derivedExports'] | undefined;
  }): Promise<EmbedUpdateSummaryResult> {
    const { store, eventId, documentRecord: doc } = this.cb.getInputs();
    if (!doc) throw new EmbedRpcError('NOT_READY', 'No active document.');
    const res = await store.events.updateEmbeddedDocumentSummary(eventId, doc.id, {
      baseRevision: params.baseRevision,
      summary: params.summary,
      derivedExports: params.derivedExports,
    });
    const nextDoc: EmbeddedDocumentRecord = {
      ...doc,
      summary: res.document.summary,
      summarySha256: res.summarySha256,
      derivedExports: res.document.derivedExports,
      updatedAt: res.document.updatedAt,
    };
    this.cb.onSummaryUpdated(nextDoc, res.readiness);
    return {
      revision: res.revision,
      summarySha256: res.summarySha256,
      readiness: res.readiness,
    };
  }
}

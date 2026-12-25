// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Unified model acoustics card (`<sm-model-acoustics-card>`) supporting:
 * - Mode 1: Online live `WebSpeakerSim` `?embed=1&view=speaker-card` iframe via
 *   `EmbedHost` (`scope: 'model'`), model-scoped `request-asset`, and admin-gated
 *   `apply-model-specs` with atomic attachment summary caching.
 * - Mode 2: Online fallback via `<sbus-speaker-acoustics-card>` when
 *   `SPEAKERSIM_APP_URL` is unconfigured or unreachable, with slotted admin
 *   `"Apply Specs to Model"` button when cached `acousticSummary` exists.
 * - Mode 3: Read-only offline fallback via `<sbus-speaker-acoustics-card>` (or
 *   offline notice when uncached) with `"Apply Specs to Model"` omitted.
 */

import type {
  AcousticProfileSummary,
  Attachment,
  EmbedApplyModelSpecsParams,
  EmbedApplyModelSpecsResult,
  EmbedModelContext,
  HostAssetDescriptor,
  ItemModel,
} from '@stagemanifest/core';
import type { AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement, nothing } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import 'stagebus/define/sbus-speaker-acoustics-card';
import {
  EmbedHost,
  EmbedRpcError,
  type EmbedInitPayload,
  type EmbedRequestAssetResult,
  type EmbedTheme,
} from 'stagebus/embed';
import { emitSmEvent } from '../../lib/events.js';
import { emitToast } from '../../lib/toast.js';
import { resolveEmbedTarget, resolveEmbedTheme } from '../../shared/embed-host-controller.js';
import { modelAcousticsCardStyles } from './sm-model-acoustics-card.css.js';

function resolveSpeakerCardTarget(
  rawUrl: string,
  isAdmin: boolean,
  theme: EmbedTheme,
): { readonly src: string; readonly origin: string } | null {
  const base = resolveEmbedTarget(rawUrl, isAdmin ? 'edit' : 'view', theme);
  if (!base) return null;
  const parsed = new URL(base.src);
  parsed.searchParams.set('view', 'speaker-card');
  return { src: parsed.toString(), origin: base.origin };
}

function findCachedSummary(attachments: readonly Attachment[]): AcousticProfileSummary | null {
  const preferred = attachments.find(
    (a) => (a.kind === 'gll_data' || a.kind === 'wss_speaker') && a.metadata?.acousticSummary,
  );
  if (preferred?.metadata?.acousticSummary) {
    return preferred.metadata.acousticSummary as AcousticProfileSummary;
  }
  const anyCached = attachments.find((a) => Boolean(a.metadata?.acousticSummary));
  return (anyCached?.metadata?.acousticSummary as AcousticProfileSummary | undefined) ?? null;
}

/**
 * Model-scoped acoustic preview & spec-application card (`<sm-model-acoustics-card>`).
 *
 * @fires sm-model-saved
 */
export class SmModelAcousticsCard extends LitElement {
  public static override styles = [baseControlStyles, modelAcousticsCardStyles];

  public static override properties = {
    store: { attribute: false },
    model: { attribute: false },
    manufacturerName: { type: String },
    attachments: { attribute: false },
    speakersimAppUrl: { type: String },
    isAdmin: { type: Boolean },
    offlineMode: { type: Boolean },
    theme: { type: String },
    iframeFailed: { state: true },
    protocolMismatch: { state: true },
    applying: { state: true },
  };

  public store!: AppStateStore;
  public model!: ItemModel;
  public manufacturerName = '';
  public attachments: readonly Attachment[] = [];
  public speakersimAppUrl = '';
  public isAdmin = false;
  public offlineMode = false;
  public theme: EmbedTheme = 'light';

  private iframeFailed = false;
  private protocolMismatch = false;
  private applying = false;
  private embedHost: EmbedHost | null = null;
  private activeHostKey = '';
  private activeIframeSrc = '';
  private pendingMountOrigin = '';
  private lastModelId = '';

  public override connectedCallback(): void {
    super.connectedCallback();
    if (this.activeHostKey && !this.embedHost) {
      this.activeHostKey = '';
      this.requestUpdate();
    }
  }

  public override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.disposeEmbedHost();
  }

  private isEffectiveOffline(): boolean {
    return Boolean(this.offlineMode) || (typeof navigator !== 'undefined' && !navigator.onLine);
  }

  private getModelAcousticDescriptors(): readonly HostAssetDescriptor[] {
    return (this.attachments ?? [])
      .filter((a) => a.kind === 'gll_data' || a.kind === 'wss_speaker')
      .map((a) => ({
        assetId: a.id,
        kind: a.kind,
        filename: a.filename,
        mimeType: a.mimeType || 'application/octet-stream',
        byteLength: Math.max(0, a.byteSize),
        ...(a.sha256 ? { sha256: a.sha256 } : {}),
      }));
  }

  private hasAcoustics(): boolean {
    if (!this.model) return false;
    return Boolean(
      this.model.wssBuiltinSpeakerId?.trim() ||
      (this.attachments ?? []).some(
        (a) =>
          a.kind === 'gll_data' || a.kind === 'wss_speaker' || Boolean(a.metadata?.acousticSummary),
      ),
    );
  }

  private disposeEmbedHost(): void {
    if (this.embedHost) {
      this.embedHost.dispose();
      this.embedHost = null;
    }
  }

  protected override willUpdate(changed: Map<string, unknown>): void {
    const modelIdChanged = Boolean(this.model && this.model.id !== this.lastModelId);
    if (modelIdChanged) {
      this.lastModelId = this.model.id;
    }
    if (
      modelIdChanged ||
      changed.has('speakersimAppUrl') ||
      (changed.has('offlineMode') && !this.offlineMode)
    ) {
      this.iframeFailed = false;
      this.protocolMismatch = false;
    }

    const isOffline = this.isEffectiveOffline();
    const target =
      !isOffline && this.model
        ? resolveSpeakerCardTarget(this.speakersimAppUrl, this.isAdmin, this.theme)
        : null;
    const descriptors = this.getModelAcousticDescriptors();
    const acousticAttachmentSignature = descriptors
      .map((a) => `${a.assetId}:${a.kind}:${a.sha256 ?? ''}`)
      .join(',');
    const showMode1 = Boolean(
      !isOffline && target && !this.iframeFailed && !this.protocolMismatch && this.model,
    );
    const nextKey = showMode1
      ? [
          this.model.id,
          this.model.wssBuiltinSpeakerId ?? '',
          this.isAdmin ? '1' : '0',
          this.speakersimAppUrl.trim(),
          acousticAttachmentSignature,
        ].join('|')
      : '';

    if (nextKey !== this.activeHostKey) {
      this.disposeEmbedHost();
      this.activeHostKey = nextKey;
      this.activeIframeSrc = target?.src ?? '';
      this.pendingMountOrigin = showMode1 && target ? target.origin : '';
    }
  }

  protected override updated(changed: Map<string, unknown>): void {
    if (this.pendingMountOrigin) {
      const origin = this.pendingMountOrigin;
      this.pendingMountOrigin = '';
      this.mountEmbedHost(origin);
    } else if (changed.has('theme') && this.embedHost?.isConnected) {
      this.embedHost.sendThemeChanged(resolveEmbedTheme(this.theme));
    }
  }

  private mountEmbedHost(expectedOrigin: string): void {
    this.disposeEmbedHost();
    this.embedHost = new EmbedHost({
      expectedOrigin,
      iframe: () => this.renderRoot.querySelector('iframe'),
      getInitPayload: () => this.buildInitPayload(),
      onProtocolMismatch: () => {
        this.protocolMismatch = true;
        this.disposeEmbedHost();
      },
      onRequestAsset: ({ assetId }) => this.handleRequestAsset(assetId),
      onApplyModelSpecs: (params) => this.handleApplyModelSpecs(params),
      onError: (err) => {
        emitToast(
          this,
          err instanceof Error ? err.message : 'Embedded speaker preview error',
          'error',
        );
      },
    });
  }

  private buildInitPayload(): EmbedInitPayload {
    const m = this.model;
    if (!m) {
      throw new EmbedRpcError('NOT_READY', 'Model context unavailable.');
    }
    const manufacturer = this.manufacturerName.trim();
    const builtinId = m.wssBuiltinSpeakerId?.trim() || null;
    const modelContext: EmbedModelContext = {
      modelId: m.id,
      modelName: m.name,
      ...(manufacturer ? { manufacturer } : {}),
      wssBuiltinSpeakerId: builtinId,
      canApplySpecs: this.isAdmin,
      attachments: this.getModelAcousticDescriptors(),
    };
    return {
      scope: 'model',
      documentId: m.id,
      revision: 0,
      mode: this.isAdmin ? 'edit' : 'view',
      theme: resolveEmbedTheme(this.theme),
      documentJson: '{}',
      storedSummaryMeta: null,
      eventContext: {
        id: m.id,
        name: m.name,
      },
      catalogContext: {
        packedItems: [],
        catalogModels: [],
      },
      eventAssets: [],
      modelContext,
    };
  }

  private async handleRequestAsset(assetId: string): Promise<EmbedRequestAssetResult> {
    const meta = this.getModelAcousticDescriptors().find((a) => a.assetId === assetId);
    if (!meta) {
      throw new EmbedRpcError(
        'ASSET_FORBIDDEN',
        `Asset "${assetId}" is not authorized for model "${this.model?.id ?? ''}".`,
      );
    }
    const res = await fetch(this.store.attachmentFileUrl(assetId), { credentials: 'include' });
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

  private async persistModelAcousticSpecs(summary: AcousticProfileSummary): Promise<void> {
    await this.store.catalog.updateModel(this.model.id, {
      specs: {
        ...this.model.specs,
        maxSplDb: Math.round(summary.maxContinuousSpl1mDb),
        coverageHorizontalDeg: Math.round(summary.nominalDispersionDeg.horizontal),
        coverageVerticalDeg: Math.round(summary.nominalDispersionDeg.vertical),
        freqMinHz: Math.round(summary.passbandHz.low3dB),
        freqMaxHz: Math.round(summary.passbandHz.high3dB),
      },
    });
  }

  private async handleApplyModelSpecs(
    params: EmbedApplyModelSpecsParams,
  ): Promise<EmbedApplyModelSpecsResult> {
    if (!this.isAdmin || !this.model || params.modelId !== this.model.id) {
      throw new EmbedRpcError('FORBIDDEN', 'Admin access required to apply speaker specs.');
    }
    await this.persistModelAcousticSpecs(params.summary);

    let cachedOnAttachment = false;
    const isAllowedAttachment = Boolean(
      params.attachmentId &&
      this.getModelAcousticDescriptors().some((a) => a.assetId === params.attachmentId),
    );
    if (params.attachmentId && isAllowedAttachment) {
      try {
        await this.store.units.updateAttachment(params.attachmentId, {
          acousticSummary: params.summary,
        });
        cachedOnAttachment = true;
        emitToast(this, 'Applied acoustic specs to model', 'success');
      } catch {
        emitToast(
          this,
          'Applied specs to model, but failed to cache summary on attachment',
          'info',
        );
      }
    } else {
      emitToast(this, 'Applied acoustic specs to model', 'success');
    }

    emitSmEvent(this, 'sm-model-saved');
    return { applied: true, cachedOnAttachment };
  }

  private async handleApplyCachedSpecs(summary: AcousticProfileSummary): Promise<void> {
    if (!this.isAdmin || !this.model || this.applying) return;
    this.applying = true;
    try {
      await this.persistModelAcousticSpecs(summary);
      emitToast(this, 'Applied acoustic specs to model', 'success');
      emitSmEvent(this, 'sm-model-saved');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Apply failed', 'error');
    } finally {
      this.applying = false;
    }
  }

  private handleIframeError(): void {
    this.iframeFailed = true;
    this.disposeEmbedHost();
  }

  private handleRetryIframe(): void {
    this.iframeFailed = false;
    this.protocolMismatch = false;
    this.activeHostKey = '';
    this.requestUpdate();
  }

  private renderCachedCard(summary: AcousticProfileSummary, allowApply: boolean) {
    return html`
      <sbus-speaker-acoustics-card .summary=${summary}>
        ${
          allowApply && this.isAdmin
            ? html`
                <button
                  slot="actions"
                  type="button"
                  class="btn btn-primary btn-sm"
                  ?disabled=${this.applying}
                  @click=${() => void this.handleApplyCachedSpecs(summary)}
                >
                  ${this.applying ? 'Applying…' : 'Apply Specs to Model'}
                </button>
              `
            : nothing
        }
      </sbus-speaker-acoustics-card>
    `;
  }

  protected override render() {
    if (!this.model || !this.hasAcoustics()) return nothing;

    const cachedSummary = findCachedSummary(this.attachments ?? []);
    if (this.isEffectiveOffline()) {
      return cachedSummary
        ? html`
            <div class="acoustics-stack" data-testid="model-acoustics-offline">
              ${this.renderCachedCard(cachedSummary, false)}
            </div>
          `
        : html`
            <div class="card acoustics-notice" data-testid="model-acoustics-offline">
              <span>
                Offline preview — connect to load live acoustic data for this speaker model.
              </span>
            </div>
          `;
    }

    if (this.activeHostKey && this.activeIframeSrc) {
      return html`
        <div class="acoustics-embed-shell" data-testid="model-acoustics-live">
          ${keyed(
            this.activeHostKey,
            html`
              <iframe
                class="acoustics-iframe"
                title=${`${this.model.name} Acoustic Preview`}
                src=${this.activeIframeSrc}
                sandbox="allow-scripts allow-same-origin allow-downloads"
                @error=${() => this.handleIframeError()}
              ></iframe>
            `,
          )}
        </div>
      `;
    }

    return html`
      <div class="acoustics-stack" data-testid="model-acoustics-fallback">
        ${
          this.protocolMismatch
            ? html`
                <div
                  class="acoustics-notice acoustics-notice-danger"
                  data-testid="acoustics-protocol-mismatch"
                >
                  <span>Embedded speaker preview version mismatch — reload page to update.</span>
                  <button
                    type="button"
                    class="btn btn-sm btn-primary"
                    @click=${() => window.location.reload()}
                  >
                    Reload
                  </button>
                </div>
              `
            : this.iframeFailed
              ? html`
                  <div
                    class="acoustics-notice acoustics-notice-warn"
                    data-testid="acoustics-iframe-unreachable"
                  >
                    <span>
                      WebSpeakerSim preview is currently unreachable.
                      ${cachedSummary ? ' Showing cached acoustic summary.' : ''}
                    </span>
                    <button
                      type="button"
                      class="btn btn-sm"
                      @click=${() => this.handleRetryIframe()}
                    >
                      Retry Preview
                    </button>
                  </div>
                `
              : nothing
        }
        ${
          cachedSummary
            ? this.renderCachedCard(cachedSummary, true)
            : !this.protocolMismatch && !this.iframeFailed
              ? html`
                  <div class="card acoustics-notice" data-testid="model-acoustics-notice">
                    <span>
                      <code>SPEAKERSIM_APP_URL</code> is not configured on this server for live
                      <code>.gll</code> / built-in speaker preview.
                    </span>
                  </div>
                `
              : nothing
        }
      </div>
    `;
  }
}

if (!customElements.get('sm-model-acoustics-card')) {
  customElements.define('sm-model-acoustics-card', SmModelAcousticsCard);
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Inline Acoustic Reference Charts card renderer displaying model
 * `frequency_response_chart` and `polar_pattern_chart` attachments side-by-side.
 */

import {
  formatAttachmentKind,
  type Attachment,
  type AttachmentKind,
  type ItemModel,
} from '@stagemanifest/core';
import type { AppStateStore } from '@stagemanifest/state';
import { html, type TemplateResult } from 'lit';
import type { EmbedTheme } from 'stagebus/embed';
import '@stagemanifest/ui/define/sm-attachment-manager';

/** Dynamic loader wrapper for the `<sm-model-acoustics-card>` chunk. */
export const ACOUSTICS_CARD_LOADER = {
  load: (): Promise<unknown> => import('./sm-model-acoustics-card.js'),
};

/** Returns `true` when the model carries any speaker acoustics data (`.gll`, `.wss-speaker.json`, built-in ID, or cached summary). */
export function hasModelAcoustics(model: ItemModel, attachments: readonly Attachment[]): boolean {
  return Boolean(
    model.wssBuiltinSpeakerId?.trim() ||
    attachments.some(
      (a) =>
        a.kind === 'gll_data' || a.kind === 'wss_speaker' || Boolean(a.metadata?.acousticSummary),
    ),
  );
}

/** Renders the complete `Files & Acoustics` tab for `<sm-model-detail-view>`. */
export function renderModelFilesTab(p: {
  readonly store: AppStateStore;
  readonly model: ItemModel;
  readonly manufacturerName: string;
  readonly attachments: readonly Attachment[];
  readonly speakersimAppUrl: string;
  readonly isAdmin: boolean;
  readonly offlineMode: boolean;
  readonly theme: EmbedTheme;
  readonly uploading: boolean;
  readonly acousticsFallback?: TemplateResult | null;
  readonly onUpload: (
    e: CustomEvent<{
      kind: AttachmentKind;
      filename: string;
      contentType: string;
      data: Uint8Array;
    }>,
  ) => void;
  readonly onReclassify: (e: CustomEvent<{ attachmentId: string; kind: AttachmentKind }>) => void;
  readonly onDelete: (e: CustomEvent<{ attachmentId: string }>) => void;
  readonly onModelSaved: () => void;
}): TemplateResult {
  return html`
    <div class="sm-stack-lg">
      <div class="card">
        <sm-attachment-manager
          .attachments=${p.attachments}
          ?can-upload=${p.isAdmin}
          ?can-delete=${p.isAdmin}
          ?can-reclassify=${p.isAdmin}
          ?uploading=${p.uploading}
          @sm-upload=${p.onUpload}
          @sm-reclassify=${p.onReclassify}
          @sm-delete=${p.onDelete}
        ></sm-attachment-manager>
      </div>
      ${renderAcousticChartsCard(p.attachments)}
      ${
        hasModelAcoustics(p.model, p.attachments)
          ? p.acousticsFallback
            ? p.acousticsFallback
            : html`
                <sm-model-acoustics-card
                  .store=${p.store}
                  .model=${p.model}
                  .manufacturerName=${p.manufacturerName}
                  .attachments=${p.attachments}
                  .speakersimAppUrl=${p.speakersimAppUrl}
                  .isAdmin=${p.isAdmin}
                  .offlineMode=${p.offlineMode}
                  .theme=${p.theme}
                  @sm-model-saved=${p.onModelSaved}
                ></sm-model-acoustics-card>
              `
          : ''
      }
    </div>
  `;
}

/** Renders side-by-side frequency response and polar pattern chart previews when present. */
export function renderAcousticChartsCard(attachments: readonly Attachment[]): TemplateResult | '' {
  const charts = attachments
    .filter((a) => a.kind === 'frequency_response_chart' || a.kind === 'polar_pattern_chart')
    .sort((a, b) => {
      const rank = (k: AttachmentKind) => (k === 'frequency_response_chart' ? 0 : 1);
      return rank(a.kind) - rank(b.kind);
    });
  if (charts.length === 0) return '';

  return html`
    <section class="card" aria-label="Acoustic Reference Charts">
      <h3 class="sm-section-title">Acoustic Reference Charts</h3>
      <div class="charts-grid">
        ${charts.map(
          (chart) => html`
            <figure class="chart-figure">
              <div class="sm-row-between">
                <span class="badge">${formatAttachmentKind(chart.kind)}</span>
                <a
                  href="/api/attachments/${encodeURIComponent(chart.id)}/file"
                  target="_blank"
                  rel="noopener"
                  class="chart-link"
                >
                  Open full size ↗
                </a>
              </div>
              <a
                href="/api/attachments/${encodeURIComponent(chart.id)}/file"
                target="_blank"
                rel="noopener"
                class="chart-frame"
              >
                <img
                  src="/api/attachments/${encodeURIComponent(chart.id)}/file"
                  alt="${formatAttachmentKind(chart.kind)}: ${chart.filename}"
                  loading="lazy"
                  class="chart-img"
                />
              </a>
              <figcaption class="chart-caption">${chart.filename}</figcaption>
            </figure>
          `,
        )}
      </div>
    </section>
  `;
}

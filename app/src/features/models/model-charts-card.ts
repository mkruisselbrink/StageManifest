// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Inline Acoustic Reference Charts card renderer displaying model
 * `frequency_response_chart` and `polar_pattern_chart` attachments side-by-side.
 */

import {
  formatAttachmentKind,
  type AcousticProfileSummary,
  type Attachment,
  type AttachmentKind,
} from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import { loadOnce } from 'stagebus/ui/lazy-load';
import '@stagemanifest/ui/define/sm-attachment-manager';

/** Dynamic loader wrapper for the `@stagemanifest/ui/acoustics` card chunk. */
export const ACOUSTICS_CARD_LOADER = {
  load: (): Promise<unknown> => import('@stagemanifest/ui/acoustics'),
};

function ensureAcousticsCardLoaded(): void {
  void loadOnce('ui:acoustics', () => ACOUSTICS_CARD_LOADER.load()).catch(() => {
    // Fallback UI is surfaced when managed by LazyElementController.
  });
}

/** Renders the complete `Files & Acoustics` tab for `<sm-model-detail-view>`. */
export function renderModelFilesTab(p: {
  readonly attachments: readonly Attachment[];
  readonly acousticSummary: AcousticProfileSummary | null;
  readonly isAdmin: boolean;
  readonly uploading: boolean;
  readonly acousticsManaged?: boolean;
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
  readonly onApplyAcousticSpecs: (e: CustomEvent<AcousticProfileSummary>) => void;
}): TemplateResult {
  if (p.acousticSummary && !p.acousticsManaged) {
    ensureAcousticsCardLoaded();
  }
  return html`
    <div style="display:flex;flex-direction:column;gap:1rem">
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
        p.acousticSummary
          ? p.acousticsFallback
            ? p.acousticsFallback
            : html`
                <sm-speaker-acoustics-card
                  .summary=${p.acousticSummary}
                  ?can-apply=${p.isAdmin}
                  @sm-apply-specs=${p.onApplyAcousticSpecs}
                ></sm-speaker-acoustics-card>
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
      <h3 style="margin:0 0 0.75rem;font-size:1rem">Acoustic Reference Charts</h3>
      <div
        style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:0.85rem"
      >
        ${charts.map(
          (chart) => html`
            <figure
              style="margin:0;padding:0.65rem;border:1px solid var(--sm-border);border-radius:var(--sm-radius-sm);background:var(--sm-surface-raised);display:flex;flex-direction:column;gap:0.45rem"
            >
              <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem">
                <span class="badge">${formatAttachmentKind(chart.kind)}</span>
                <a
                  href="/api/attachments/${encodeURIComponent(chart.id)}/file"
                  target="_blank"
                  rel="noopener"
                  style="font-size:0.8rem;color:var(--sm-accent);text-decoration:none"
                >
                  Open full size ↗
                </a>
              </div>
              <a
                href="/api/attachments/${encodeURIComponent(chart.id)}/file"
                target="_blank"
                rel="noopener"
                style="display:block;border-radius:6px;overflow:hidden;background:#fff;border:1px solid var(--sm-border)"
              >
                <img
                  src="/api/attachments/${encodeURIComponent(chart.id)}/file"
                  alt="${formatAttachmentKind(chart.kind)}: ${chart.filename}"
                  loading="lazy"
                  style="display:block;width:100%;max-height:280px;object-fit:contain"
                />
              </a>
              <figcaption
                style="font-size:0.78rem;color:var(--sm-text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap"
              >
                ${chart.filename}
              </figcaption>
            </figure>
          `,
        )}
      </div>
    </section>
  `;
}

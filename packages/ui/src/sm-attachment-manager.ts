// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable attachment list & raw-binary upload widget (`<sm-attachment-manager>`)
 * supporting photos, PDF manuals/datasheets, `.wss-speaker.json`, and other files.
 */

import type { Attachment, AttachmentKind } from '@stagemanifest/core';
import { css, html, LitElement } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { baseControlStyles } from './base-styles.css.js';

const managerCss = css`
  .upload-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
    margin-bottom: 0.85rem;
  }
  .att-list {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .att-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.55rem 0.75rem;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
  }
  .att-meta {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    min-width: 0;
  }
  .att-name {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** Formats an `AttachmentKind` into a human-readable badge/select label. */
export function formatAttachmentKind(kind: AttachmentKind | string): string {
  switch (kind) {
    case 'photo':
      return 'Photo';
    case 'frequency_response_chart':
      return 'Frequency Response';
    case 'polar_pattern_chart':
      return 'Polar Pattern';
    case 'gll_data':
      return 'GLL Data (.gll)';
    case 'manual_pdf':
      return 'Manual (PDF)';
    case 'datasheet_pdf':
      return 'Datasheet (PDF)';
    case 'receipt':
      return 'Receipt';
    case 'wss_speaker':
      return 'WebSpeakerSim';
    case 'other':
      return 'Other';
    default:
      return kind.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

function fileFormatMonogram(att: Attachment): string {
  const lower = att.filename.toLowerCase();
  if (att.mimeType === 'application/pdf' || lower.endsWith('.pdf')) return 'PDF';
  if (lower.endsWith('.gll') || att.kind === 'gll_data') return 'GLL';
  if (att.mimeType === 'application/json' || lower.endsWith('.json')) return 'JSON';
  return 'FILE';
}

/** Returns format-compatible target kinds for reclassifying an existing attachment. */
function compatibleReclassifyKinds(
  att: Attachment,
  allowedKinds: readonly AttachmentKind[],
): AttachmentKind[] {
  const lower = att.filename.toLowerCase();
  const isImage = att.mimeType.startsWith('image/');
  const isPdf = att.mimeType === 'application/pdf' || lower.endsWith('.pdf');
  const isGll = lower.endsWith('.gll') || att.kind === 'gll_data';
  const isJson = att.mimeType === 'application/json' || lower.endsWith('.json');
  const candidates = allowedKinds.filter((k) => {
    if (k === att.kind) return true;
    if (k === 'other') return true;
    if (k === 'photo' || k === 'frequency_response_chart' || k === 'polar_pattern_chart') {
      return isImage;
    }
    if (k === 'manual_pdf' || k === 'datasheet_pdf' || k === 'receipt') {
      return isPdf;
    }
    if (k === 'gll_data') return isGll;
    if (k === 'wss_speaker') return isJson;
    return false;
  });
  return candidates.includes(att.kind) ? candidates : [att.kind, ...candidates];
}

/** Attachment uploader and viewer emitting `sm-upload` and `sm-delete`. */
export class SmAttachmentManager extends LitElement {
  public static override styles = [baseControlStyles, managerCss];

  public static override properties = {
    attachments: { attribute: false },
    canUpload: { type: Boolean, attribute: 'can-upload' },
    canDelete: { type: Boolean, attribute: 'can-delete' },
    canReclassify: { type: Boolean, attribute: 'can-reclassify' },
    allowedKinds: { attribute: false },
    selectedKind: { state: true },
    confirmDeleteAttachment: { state: true },
    uploading: { type: Boolean },
  };

  public attachments: readonly Attachment[] = [];
  public canUpload = false;
  public canDelete = false;
  public canReclassify = false;
  public allowedKinds: readonly AttachmentKind[] = [
    'photo',
    'frequency_response_chart',
    'polar_pattern_chart',
    'manual_pdf',
    'datasheet_pdf',
    'gll_data',
    'wss_speaker',
    'other',
  ];
  public uploading = false;
  private selectedKind: AttachmentKind = 'photo';
  private kindManuallyChosen = false;
  private confirmDeleteAttachment: Attachment | null = null;

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('allowedKinds') && this.allowedKinds.length > 0) {
      if (!this.allowedKinds.includes(this.selectedKind)) {
        this.selectedKind = this.allowedKinds[0]!;
        this.kindManuallyChosen = false;
      }
    }
  }

  private inferAttachmentKind(file: File): AttachmentKind {
    if (this.allowedKinds.length === 1) return this.allowedKinds[0]!;
    if (this.kindManuallyChosen) return this.selectedKind;
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.gll') && this.allowedKinds.includes('gll_data')) {
      return 'gll_data';
    }
    if (lower.endsWith('.wss-speaker.json') && this.allowedKinds.includes('wss_speaker')) {
      return 'wss_speaker';
    }
    if (
      (lower.endsWith('.pdf') || file.type === 'application/pdf') &&
      this.allowedKinds.includes('manual_pdf')
    ) {
      return 'manual_pdf';
    }
    if (file.type.startsWith('image/')) {
      if (
        /\b(polar|directivity|pickup[_\s-]*pattern|directional[_\s-]*pattern)\b/.test(lower) &&
        this.allowedKinds.includes('polar_pattern_chart')
      ) {
        return 'polar_pattern_chart';
      }
      if (
        /\b(freq(?:uency)?[_\s-]*resp(?:onse)?|fr[_\s-]*(?:chart|plot|curve|graph)|response[_\s-]*curve)\b/.test(
          lower,
        ) &&
        this.allowedKinds.includes('frequency_response_chart')
      ) {
        return 'frequency_response_chart';
      }
      if (this.allowedKinds.includes('photo')) return 'photo';
    }
    return this.selectedKind;
  }

  private async handleFileChange(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const detectedKind = this.inferAttachmentKind(file);
    const buf = new Uint8Array(await file.arrayBuffer());
    input.value = '';
    this.dispatchEvent(
      new CustomEvent('sm-upload', {
        detail: {
          kind: detectedKind,
          filename: file.name,
          contentType: file.type || 'application/octet-stream',
          data: buf,
        },
        bubbles: true,
        composed: true,
      }),
    );
  }

  protected override render() {
    return html`
      ${
        this.canUpload
          ? html`
              <div class="upload-bar">
                ${
                  this.allowedKinds.length > 1
                    ? html`<select
                        class="select"
                        style="width:auto"
                        aria-label="Attachment kind"
                        .value=${this.selectedKind}
                        @change=${(e: Event) => {
                          this.selectedKind = (e.target as HTMLSelectElement)
                            .value as AttachmentKind;
                          this.kindManuallyChosen = true;
                        }}
                      >
                        ${this.allowedKinds.map(
                          (k) => html`<option value=${k}>${formatAttachmentKind(k)}</option>`,
                        )}
                      </select>`
                    : ''
                }
                <label class="btn btn-primary file-trigger">
                  ${
                    this.uploading
                      ? 'Uploading…'
                      : this.allowedKinds.length === 1 && this.allowedKinds[0] === 'photo'
                        ? '+ Upload Photo'
                        : '+ Upload File'
                  }
                  <input
                    type="file"
                    class="sr-only"
                    ?disabled=${this.uploading}
                    @change=${(e: Event) => void this.handleFileChange(e)}
                  />
                </label>
              </div>
            `
          : ''
      }

      <div class="att-list">
        ${repeat(
          this.attachments,
          (a) => a.id,
          (a) => {
            const reclassifyOpts = this.canReclassify
              ? compatibleReclassifyKinds(a, this.allowedKinds)
              : [];
            const showReclassify = reclassifyOpts.length > 1;
            return html`
              <div class="att-row">
                <div class="att-meta">
                  ${
                    a.mimeType.startsWith('image/')
                      ? html`<sm-thumbnail
                          attachment-id=${a.id}
                          label=${a.filename}
                          size="sm"
                        ></sm-thumbnail>`
                      : html`<span class="badge mono">${fileFormatMonogram(a)}</span>`
                  }
                  <div style="min-width:0">
                    <div class="att-name">${a.filename}</div>
                    <div class="tabular" style="font-size:0.78rem;color:var(--sm-text-muted)">
                      ${showReclassify ? formatBytes(a.byteSize) : `${formatAttachmentKind(a.kind)} · ${formatBytes(a.byteSize)}`}
                    </div>
                  </div>
                </div>
                <div style="display:flex;gap:0.4rem;flex-shrink:0;align-items:center">
                  ${
                    showReclassify
                      ? html`<select
                          class="select select-sm"
                          style="width:auto"
                          aria-label="Reclassify ${a.filename}"
                          @change=${(e: Event) => {
                            const nextKind = (e.target as HTMLSelectElement)
                              .value as AttachmentKind;
                            if (nextKind === a.kind) return;
                            this.dispatchEvent(
                              new CustomEvent('sm-reclassify', {
                                detail: { attachmentId: a.id, kind: nextKind },
                                bubbles: true,
                                composed: true,
                              }),
                            );
                          }}
                        >
                          ${reclassifyOpts.map(
                            (k) =>
                              html`<option value=${k} ?selected=${k === a.kind}>
                                ${formatAttachmentKind(k)}
                              </option>`,
                          )}
                        </select>`
                      : ''
                  }
                  <a
                    class="btn btn-sm"
                    href="/api/attachments/${encodeURIComponent(a.id)}/file"
                    target="_blank"
                    rel="noopener"
                  >
                    Open
                  </a>
                  ${
                    this.canDelete
                      ? html`<button
                          type="button"
                          class="btn btn-danger btn-sm"
                          @click=${() => {
                            this.confirmDeleteAttachment = a;
                          }}
                        >
                          Delete
                        </button>`
                      : ''
                  }
                </div>
              </div>
            `;
          },
        )}
        ${
          this.attachments.length === 0
            ? html`<div style="color:var(--sm-text-muted);font-size:0.88rem">
                No attachments uploaded yet.
              </div>`
            : ''
        }
      </div>

      <sm-confirm-dialog
        heading="Delete Attachment?"
        message=${
          this.confirmDeleteAttachment
            ? `Permanently delete "${this.confirmDeleteAttachment.filename}"?`
            : ''
        }
        confirm-label="Delete"
        danger
        ?open=${this.confirmDeleteAttachment !== null}
        @sm-cancel=${() => (this.confirmDeleteAttachment = null)}
        @sm-confirm=${() => {
          const target = this.confirmDeleteAttachment;
          this.confirmDeleteAttachment = null;
          if (!target) return;
          this.dispatchEvent(
            new CustomEvent('sm-delete', {
              detail: { attachmentId: target.id },
              bubbles: true,
              composed: true,
            }),
          );
        }}
      ></sm-confirm-dialog>
    `;
  }
}

if (!customElements.get('sm-attachment-manager')) {
  customElements.define('sm-attachment-manager', SmAttachmentManager);
}

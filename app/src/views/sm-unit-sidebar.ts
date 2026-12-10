// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Sidebar panels for `<sm-unit-detail-view>`: contained children, issues, and photos. */

import type { AssetUnit, Attachment, AttachmentKind, UnitIssue } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import { navigateTo } from '../router.js';

const sideCss = css`
  .link-btn {
    background: none;
    border: none;
    padding: 0;
    color: var(--sm-accent);
    cursor: pointer;
    font-weight: 600;
  }
  .link-btn:hover {
    text-decoration: underline;
  }
`;

/** Unit detail sidebar displaying child units, open issues, and attachments. */
export class SmUnitSidebar extends LitElement {
  public static override styles = [baseControlStyles, sideCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    unitId: { type: String },
    childUnits: { attribute: false },
    issues: { attribute: false },
    attachments: { attribute: false },
    isAdmin: { type: Boolean },
    uploading: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public unitId = '';
  public childUnits: readonly AssetUnit[] = [];
  public issues: readonly UnitIssue[] = [];
  public attachments: readonly Attachment[] = [];
  public isAdmin = false;
  private uploading = false;

  private async handleUpload(
    e: CustomEvent<{
      kind: AttachmentKind;
      filename: string;
      contentType: string;
      data: Uint8Array;
    }>,
  ): Promise<void> {
    this.uploading = true;
    try {
      await this.store.client.uploadAttachment(
        'unit',
        this.unitId,
        e.detail.kind,
        e.detail.filename,
        e.detail.data,
        e.detail.contentType,
      );
      this.dispatchEvent(new CustomEvent('sm-unit-refresh', { bubbles: true, composed: true }));
    } finally {
      this.uploading = false;
    }
  }

  protected override render() {
    const modelNamesById = new Map(this.state.models.map((m) => [m.id, m.name]));
    return html`
      <div style="display:flex;flex-direction:column;gap:1rem">
        <section class="card">
          <h2 style="margin:0 0 0.6rem;font-size:1rem">
            Mounted / Attached Children (${this.childUnits.length})
          </h2>
          ${
            this.childUnits.length === 0
              ? html`<div style="color:var(--sm-text-muted);font-size:0.86rem">
                  No child units mounted or attached.
                </div>`
              : this.childUnits.map(
                  (c) => html`
                    <div
                      style="display:flex;justify-content:space-between;align-items:center;padding:0.4rem 0;border-bottom:1px solid var(--sm-border)"
                    >
                      <button
                        type="button"
                        class="link-btn"
                        @click=${() => navigateTo(`/u/${encodeURIComponent(c.assetTag)}`)}
                      >
                        <span class="mono">${c.assetTag}</span> ·
                        ${c.name ?? modelNamesById.get(c.modelId) ?? 'Unit'}
                      </button>
                      <span class="badge">${c.mountKind ?? 'in'}</span>
                    </div>
                  `,
                )
          }
        </section>

        <section class="card">
          <h2 style="margin:0 0 0.6rem;font-size:1rem">Unit Issues (${this.issues.length})</h2>
          ${
            this.issues.length === 0
              ? html`<div style="color:var(--sm-text-muted);font-size:0.86rem">No issues.</div>`
              : this.issues.map(
                  (i) => html`
                    <div
                      style="display:flex;justify-content:space-between;align-items:center;padding:0.35rem 0;border-bottom:1px solid var(--sm-border)"
                    >
                      <span>${i.title}</span>
                      <span
                        class="badge ${i.status === 'resolved' ? 'badge-success' : 'badge-warning'}"
                      >
                        ${i.status}
                      </span>
                    </div>
                  `,
                )
          }
        </section>

        <section class="card">
          <h2 style="margin:0 0 0.6rem;font-size:1rem">Unit Photos &amp; Files</h2>
          <sm-attachment-manager
            .attachments=${this.attachments}
            .allowedKinds=${this.isAdmin ? ['photo', 'receipt', 'other'] : ['photo']}
            ?can-upload=${!this.state.offlineMode}
            ?can-delete=${this.isAdmin}
            ?uploading=${this.uploading}
            @sm-upload=${(
              e: CustomEvent<{
                kind: AttachmentKind;
                filename: string;
                contentType: string;
                data: Uint8Array;
              }>,
            ) => void this.handleUpload(e)}
            @sm-delete=${async (e: CustomEvent<{ attachmentId: string }>) => {
              await this.store.client.deleteAttachment(e.detail.attachmentId);
              this.dispatchEvent(
                new CustomEvent('sm-unit-refresh', { bubbles: true, composed: true }),
              );
            }}
          ></sm-attachment-manager>
        </section>
      </div>
    `;
  }
}

if (!customElements.get('sm-unit-sidebar')) {
  customElements.define('sm-unit-sidebar', SmUnitSidebar);
}

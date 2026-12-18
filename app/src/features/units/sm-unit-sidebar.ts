// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Sidebar panels for `<sm-unit-detail-view>`: contained children, unit issues
 * with inline `+ Report Issue` modal (admin & crew), photos/files, and collapsible
 * per-unit Activity Timeline.
 */

import type {
  ActivityLog,
  AssetUnit,
  Attachment,
  AttachmentKind,
  IssueSeverity,
  UnitIssue,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { css, html, LitElement } from 'lit';
import { formatMountKind } from '../../lib/format/location.js';
import { formatDateTime } from '../../lib/format/datetime.js';
import { navigateTo } from '../../routing/router.js';
import '../../shared/sm-issue-resolve-modal.js';
import { emitToast } from '../../lib/toast.js';
import '@stagemanifest/ui/define/sm-attachment-manager';
import '@stagemanifest/ui/define/sm-modal';

const sideCss = css`
  .act-row {
    padding: 0.4rem 0;
    border-bottom: 1px solid var(--sm-border);
    font-size: 0.84rem;
  }
  .act-row:last-child {
    border-bottom: none;
  }
  details > summary {
    cursor: pointer;
    font-weight: 600;
    font-size: 1rem;
    user-select: none;
  }
`;

/** Unit detail sidebar displaying child units, issues + report modal, photos, and activity. */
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
    showReportIssue: { state: true },
    resolvingIssue: { state: true },
    issueTitle: { state: true },
    issueSeverity: { state: true },
    issueDescription: { state: true },
    submittingIssue: { state: true },
    activity: { state: true },
    activityLoaded: { state: true },
    activityLoading: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public unitId = '';
  public childUnits: readonly AssetUnit[] = [];
  public issues: readonly UnitIssue[] = [];
  public attachments: readonly Attachment[] = [];
  public isAdmin = false;

  private uploading = false;
  private showReportIssue = false;
  private resolvingIssue: UnitIssue | null = null;
  private issueTitle = '';
  private issueSeverity: IssueSeverity = 'warning';
  private issueDescription = '';
  private submittingIssue = false;
  private activity: readonly ActivityLog[] = [];
  private activityLoaded = false;
  private activityLoading = false;
  private activitySeq = 0;

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('unitId')) {
      this.activity = [];
      this.activityLoaded = false;
      this.showReportIssue = false;
      this.issueTitle = '';
      this.issueDescription = '';
      this.issueSeverity = 'warning';
      this.resolvingIssue = null;
      const det = this.renderRoot.querySelector<HTMLDetailsElement>('details.activity-details');
      if (det?.open && this.unitId && !this.state.offlineMode) {
        void this.loadActivity();
      }
    }
  }

  private async loadActivity(): Promise<void> {
    if (this.state.offlineMode || !this.unitId) return;
    const seq = ++this.activitySeq;
    const targetUnitId = this.unitId;
    this.activityLoading = true;
    try {
      const qs = new URLSearchParams({
        entityType: 'unit',
        entityId: targetUnitId,
        limit: '25',
      }).toString();
      const res = await this.store.units.listActivity(qs);
      if (seq !== this.activitySeq || targetUnitId !== this.unitId) return;
      this.activity = res.activity;
      this.activityLoaded = true;
    } catch {
      if (seq !== this.activitySeq) return;
      this.activity = [];
    } finally {
      if (seq === this.activitySeq) this.activityLoading = false;
    }
  }

  private async handleReportIssue(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.issueTitle.trim() || !this.unitId) return;
    this.submittingIssue = true;
    try {
      await this.store.units.createIssue({
        unitId: this.unitId,
        title: this.issueTitle.trim(),
        severity: this.issueSeverity,
        description: this.issueDescription.trim(),
        markNeedsRepair: this.issueSeverity === 'blocking',
      });
      this.showReportIssue = false;
      this.issueTitle = '';
      this.issueDescription = '';
      this.issueSeverity = 'warning';
      this.activityLoaded = false;
      await this.store.refresh('issues', 'units');
      this.dispatchEvent(new CustomEvent('sm-unit-refresh', { bubbles: true, composed: true }));
      const det = this.renderRoot.querySelector<HTMLDetailsElement>('details.activity-details');
      if (det?.open) void this.loadActivity();
      emitToast(this, 'Issue reported', 'success');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Failed to report issue', 'error');
    } finally {
      this.submittingIssue = false;
    }
  }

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
      await this.store.units.uploadAttachment(
        'unit',
        this.unitId,
        e.detail.kind,
        e.detail.filename,
        e.detail.data,
        e.detail.contentType,
      );
      this.dispatchEvent(new CustomEvent('sm-unit-refresh', { bubbles: true, composed: true }));
      emitToast(this, 'File uploaded', 'success');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      this.uploading = false;
    }
  }

  protected override render() {
    const modelNamesById = new Map(this.state.allModels.map((m) => [m.id, m.name]));
    const canReport = !this.state.offlineMode;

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
                      <span class="badge">
                        ${c.mountKind ? formatMountKind(c.mountKind) : 'In Container'}
                      </span>
                    </div>
                  `,
                )
          }
        </section>

        <section class="card">
          <div
            style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.6rem;flex-wrap:wrap"
          >
            <h2 style="margin:0;font-size:1rem">Unit Issues (${this.issues.length})</h2>
            <div style="display:flex;gap:0.4rem;align-items:center">
              <button
                type="button"
                class="link-btn"
                style="font-size:0.82rem"
                @click=${() => navigateTo('/issues')}
              >
                View all →
              </button>
              ${
                canReport
                  ? html`<button
                      type="button"
                      class="btn btn-sm"
                      @click=${() => (this.showReportIssue = true)}
                    >
                      + Report Issue
                    </button>`
                  : ''
              }
            </div>
          </div>
          ${
            this.issues.length === 0
              ? html`<div style="color:var(--sm-text-muted);font-size:0.86rem">No issues.</div>`
              : this.issues.map(
                  (i) => html`
                    <div
                      style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;padding:0.4rem 0;border-bottom:1px solid var(--sm-border);flex-wrap:wrap"
                    >
                      <div>
                        <div>${i.title}</div>
                        ${
                          i.description
                            ? html`<div style="font-size:0.78rem;color:var(--sm-text-muted)">
                                ${i.description}
                              </div>`
                            : ''
                        }
                        ${
                          i.resolutionNotes
                            ? html`<div style="font-size:0.76rem;color:var(--sm-success)">
                                Resolution: ${i.resolutionNotes}
                              </div>`
                            : ''
                        }
                      </div>
                      <div style="display:flex;gap:0.3rem;align-items:center;flex-wrap:wrap">
                        <span
                          class="badge ${
                            i.severity === 'blocking'
                              ? 'badge-danger'
                              : i.severity === 'warning'
                                ? 'badge-warn'
                                : ''
                          }"
                        >
                          ${i.severity === 'blocking' ? 'Blocking' : i.severity === 'warning' ? 'Warning' : 'Info'}
                        </span>
                        <span class="badge ${i.status === 'resolved' ? 'badge-ok' : 'badge-warn'}">
                          ${i.status === 'resolved' ? 'Resolved' : 'Open'}
                        </span>
                        ${
                          canReport && i.status === 'open'
                            ? html`<button
                                type="button"
                                class="btn btn-sm"
                                @click=${() => (this.resolvingIssue = i)}
                              >
                                Resolve
                              </button>`
                            : ''
                        }
                      </div>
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
              try {
                await this.store.units.deleteAttachment(e.detail.attachmentId);
                this.dispatchEvent(
                  new CustomEvent('sm-unit-refresh', { bubbles: true, composed: true }),
                );
                emitToast(this, 'Attachment removed', 'info');
              } catch (err) {
                emitToast(
                  this,
                  err instanceof Error ? err.message : 'Failed to delete attachment',
                  'error',
                );
              }
            }}
          ></sm-attachment-manager>
        </section>

        ${
          !this.state.offlineMode
            ? html`
                <section class="card">
                  <details
                    class="activity-details"
                    @toggle=${(e: Event) => {
                      const det = e.target as HTMLDetailsElement;
                      if (det.open && !this.activityLoaded && !this.activityLoading) {
                        void this.loadActivity();
                      }
                    }}
                  >
                    <summary>Activity Timeline</summary>
                    <div style="margin-top:0.6rem">
                      ${
                        this.activityLoading
                          ? html`<div style="font-size:0.84rem;color:var(--sm-text-muted)">
                              Loading activity…
                            </div>`
                          : this.activity.length === 0
                            ? html`<div style="font-size:0.84rem;color:var(--sm-text-muted)">
                                No recorded activity for this unit yet.
                              </div>`
                            : this.activity.map(
                                (a) => html`
                                  <div class="act-row">
                                    <div>${a.summary || a.action}</div>
                                    <div
                                      class="tabular"
                                      style="font-size:0.75rem;color:var(--sm-text-muted)"
                                    >
                                      ${formatDateTime(a.createdAt, this.state.instanceTimezone)}
                                    </div>
                                  </div>
                                `,
                              )
                      }
                    </div>
                  </details>
                </section>
              `
            : ''
        }
      </div>

      <sm-modal
        heading="Report Unit Issue"
        ?open=${this.showReportIssue}
        @sm-close=${() => (this.showReportIssue = false)}
      >
        <form
          id="unit-issue-form"
          style="display:flex;flex-direction:column;gap:0.75rem"
          @submit=${this.handleReportIssue}
        >
          <div class="field">
            <label for="u-iss-title">Issue Title</label>
            <input
              id="u-iss-title"
              class="input"
              required
              placeholder="e.g. Intermittent XLR jack or cracked grill"
              .value=${this.issueTitle}
              @input=${(e: Event) => (this.issueTitle = (e.target as HTMLInputElement).value)}
            />
          </div>
          <div class="field">
            <label for="u-iss-sev">Severity</label>
            <select
              id="u-iss-sev"
              class="select"
              .value=${this.issueSeverity}
              @change=${(e: Event) =>
                (this.issueSeverity = (e.target as HTMLSelectElement).value as IssueSeverity)}
            >
              <option value="info">Info (note only)</option>
              <option value="warning">Warning (usable with caution)</option>
              <option value="blocking">Blocking (marks unit Needs Repair)</option>
            </select>
          </div>
          <div class="field">
            <label for="u-iss-desc">Details</label>
            <textarea
              id="u-iss-desc"
              class="textarea"
              rows="3"
              .value=${this.issueDescription}
              @input=${(e: Event) =>
                (this.issueDescription = (e.target as HTMLTextAreaElement).value)}
            ></textarea>
          </div>
        </form>
        <div slot="footer">
          <button type="button" class="btn" @click=${() => (this.showReportIssue = false)}>
            Cancel
          </button>
          <button
            type="submit"
            form="unit-issue-form"
            class="btn btn-primary"
            ?disabled=${this.submittingIssue}
          >
            ${this.submittingIssue ? 'Submitting…' : 'Submit Issue'}
          </button>
        </div>
      </sm-modal>

      <sm-issue-resolve-modal
        .store=${this.store}
        .state=${this.state}
        .issue=${this.resolvingIssue}
        @sm-close=${() => (this.resolvingIssue = null)}
        @sm-issue-resolved=${() => {
          this.activityLoaded = false;
          this.dispatchEvent(new CustomEvent('sm-unit-refresh', { bubbles: true, composed: true }));
          const det = this.renderRoot.querySelector<HTMLDetailsElement>('details.activity-details');
          if (det?.open) void this.loadActivity();
        }}
      ></sm-issue-resolve-modal>
    `;
  }
}

if (!customElements.get('sm-unit-sidebar')) {
  customElements.define('sm-unit-sidebar', SmUnitSidebar);
}

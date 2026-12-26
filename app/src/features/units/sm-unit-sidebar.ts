// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Sidebar panels for `<sm-unit-detail-view>`: contained children, unit issues
 * with inline `+ Report Issue` modal (admin & crew), photos/files, and collapsible
 * per-unit Activity Timeline.
 */

import {
  formatWeight,
  getContainerNode,
  type ActivityLog,
  type AssetUnit,
  type Attachment,
  type AttachmentKind,
  type IssueSeverity,
  type UnitIssue,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { formatMountKind } from '../../lib/format/location.js';
import { formatDateTime } from '../../lib/format/datetime.js';
import { navigateTo } from '../../routing/router.js';
import '../../shared/sm-issue-resolve-modal.js';
import { emitToast } from '../../lib/toast.js';
import { unitSidebarStyles } from './sm-unit-sidebar.css.js';
import '@stagemanifest/ui/define/sm-attachment-manager';
import '@stagemanifest/ui/define/sm-modal';

/** Unit detail sidebar displaying child units, issues + report modal, photos, and activity. */
export class SmUnitSidebar extends LitElement {
  public static override styles = [baseControlStyles, unitSidebarStyles];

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
    const modelsById = new Map(this.state.allModels.map((m) => [m.id, m]));
    const containerNode = getContainerNode(
      this.unitId,
      this.state.units,
      this.state.bulkStock,
      modelsById,
    );
    const childUnits = containerNode
      ? containerNode.childUnits.map((n) => n.unit)
      : this.childUnits;
    const bulkPools = containerNode?.bulkPools ?? [];
    const totalEntries = childUnits.length + bulkPools.length;
    const canReport = !this.state.offlineMode;

    return html`
      <div class="side-stack">
        <section class="card">
          <div class="side-head">
            <h2 class="side-title-flush">Contents / Children (${totalEntries})</h2>
            ${
              bulkPools.length > 0
                ? html`<button
                    type="button"
                    class="link-btn sm-text-sm"
                    @click=${() =>
                      navigateTo(`/bulk?holder=${encodeURIComponent(`unit:${this.unitId}`)}`)}
                  >
                    Manage Bulk →
                  </button>`
                : ''
            }
          </div>
          ${
            totalEntries === 0
              ? html`<div class="sm-muted-sm">No child units or bulk stock in this container.</div>`
              : html`
                  ${childUnits.map(
                    (c) => html`
                      <div class="side-row">
                        <button
                          type="button"
                          class="link-btn"
                          @click=${() => navigateTo(`/u/${encodeURIComponent(c.assetTag)}`)}
                        >
                          <span class="mono">${c.assetTag}</span> ·
                          ${c.name ?? modelsById.get(c.modelId)?.name ?? 'Unit'}
                        </button>
                        <span class="badge">
                          ${c.mountKind ? formatMountKind(c.mountKind) : 'In Container'}
                        </span>
                      </div>
                    `,
                  )}
                  ${bulkPools.map((b) => {
                    const bm = modelsById.get(b.modelId);
                    return html`
                      <div class="side-row">
                        <button
                          type="button"
                          class="link-btn"
                          @click=${() => navigateTo(`/models/${encodeURIComponent(b.modelId)}`)}
                        >
                          ${bm?.name ?? b.modelId}
                        </button>
                        <span class="badge tabular">
                          ×${b.quantity}
                          ${bm?.trackingMode === 'consumable' ? 'Consumable' : 'Bulk'}
                        </span>
                      </div>
                    `;
                  })}
                  ${
                    containerNode && containerNode.rollups.totalWeightGrams > 0
                      ? html`<div class="sm-muted-sm sm-mt-xs tabular">
                          Loaded weight:
                          ${formatWeight(
                            containerNode.rollups.totalWeightGrams,
                            this.state.unitSystem,
                          )}${containerNode.rollups.missingWeightCount > 0 ? '+' : ''}
                        </div>`
                      : ''
                  }
                `
          }
        </section>

        <section class="card">
          <div class="side-head">
            <h2 class="side-title-flush">Unit Issues (${this.issues.length})</h2>
            <div class="sm-row-sm">
              <button
                type="button"
                class="link-btn sm-text-sm"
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
              ? html`<div class="sm-muted-sm">No issues.</div>`
              : this.issues.map(
                  (i) => html`
                    <div class="side-row">
                      <div>
                        <div>${i.title}</div>
                        ${
                          i.description ? html`<div class="sm-muted-xs">${i.description}</div>` : ''
                        }
                        ${
                          i.resolutionNotes
                            ? html`<div class="issue-res">Resolution: ${i.resolutionNotes}</div>`
                            : ''
                        }
                      </div>
                      <div class="sm-row-sm sm-row-wrap">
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
          <h2 class="side-title">Unit Photos &amp; Files</h2>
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
                    <div class="act-body">
                      ${
                        this.activityLoading
                          ? html`<div class="sm-muted-sm">Loading activity…</div>`
                          : this.activity.length === 0
                            ? html`<div class="sm-muted-sm">
                                No recorded activity for this unit yet.
                              </div>`
                            : this.activity.map(
                                (a) => html`
                                  <div class="act-row">
                                    <div>${a.summary || a.action}</div>
                                    <div class="tabular act-time">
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
        <form id="unit-issue-form" class="sm-stack" @submit=${this.handleReportIssue}>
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

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared Resolve Issue modal (`<sm-issue-resolve-modal>`) used by both `/issues`
 * and `/u/:tag` (Unit Detail sidebar). Captures optional resolution notes and
 * offers an opt-in "Also mark unit Available" checkbox pre-checked when
 * resolving the last open blocking issue on a `Needs Repair` unit.
 */

import type { UnitIssue } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { css, html, LitElement } from 'lit';
import '@stagemanifest/ui/define/sm-modal';

const resolveCss = css`
  .summary-box {
    padding: 0.6rem 0.75rem;
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
    border: 1px solid var(--sm-border);
    font-size: 0.86rem;
    margin-bottom: 0.75rem;
  }
  .chk-row {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    font-size: 0.88rem;
  }
  .chk-help {
    display: block;
    font-size: 0.78rem;
    color: var(--sm-text-muted);
    margin-top: 0.12rem;
  }
`;

/** Compact modal for resolving a `UnitIssue` with notes and optional unit recovery. */
export class SmIssueResolveModal extends LitElement {
  public static override styles = [baseControlStyles, resolveCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    issue: { attribute: false },
    resolutionNotes: { state: true },
    markUnitAvailable: { state: true },
    saving: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public issue: UnitIssue | null = null;

  private resolutionNotes = '';
  private markUnitAvailable = false;
  private saving = false;

  private get canOfferRestore(): boolean {
    if (!this.issue || !this.state || this.issue.severity !== 'blocking') return false;
    const u = this.state.units.find((x) => x.id === this.issue!.unitId);
    if (!u || u.status !== 'needs_repair') return false;
    const otherOpenBlocking = this.state.issues.some(
      (i) =>
        i.id !== this.issue!.id &&
        i.unitId === u.id &&
        i.status === 'open' &&
        i.severity === 'blocking',
    );
    return !otherOpenBlocking;
  }

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('issue') && this.issue) {
      this.resolutionNotes = this.issue.resolutionNotes || '';
      this.markUnitAvailable = this.canOfferRestore;
      this.saving = false;
    }
  }

  private close(): void {
    this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }));
  }

  private async handleSubmit(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.issue || this.saving) return;
    const unitId = this.issue.unitId;
    const requestedRestore = this.canOfferRestore && this.markUnitAvailable;
    this.saving = true;
    try {
      await this.store.client.units.updateIssue(this.issue.id, {
        status: 'resolved',
        resolutionNotes: this.resolutionNotes.trim(),
        markUnitAvailable: requestedRestore,
      });
      await this.store.refresh('issues', 'units');
      const restored =
        requestedRestore &&
        this.store.getSnapshot().units.find((u) => u.id === unitId)?.status === 'available';
      this.dispatchEvent(new CustomEvent('sm-issue-resolved', { bubbles: true, composed: true }));
      this.dispatchEvent(
        new CustomEvent('sm-toast', {
          detail: {
            message: restored ? 'Issue resolved and unit marked Available' : 'Issue resolved',
            variant: 'success',
          },
          bubbles: true,
          composed: true,
        }),
      );
      this.close();
    } catch (err) {
      this.dispatchEvent(
        new CustomEvent('sm-toast', {
          detail: {
            message: err instanceof Error ? err.message : 'Failed to resolve issue',
            variant: 'error',
          },
          bubbles: true,
          composed: true,
        }),
      );
    } finally {
      this.saving = false;
    }
  }

  protected override render() {
    const iss = this.issue;
    const unit = iss ? this.state?.units.find((u) => u.id === iss.unitId) : null;
    const model = unit ? this.state?.allModels.find((m) => m.id === unit.modelId) : null;
    const showRestore = this.canOfferRestore;

    return html`
      <sm-modal heading="Resolve Issue" ?open=${iss !== null} @sm-close=${this.close}>
        ${
          iss
            ? html`
                <div class="summary-box">
                  <strong class="mono">${unit?.assetTag ?? iss.unitId}</strong>
                  ${model ? ` · ${model.name}` : ''}
                  <div style="margin-top:0.2rem">${iss.title}</div>
                </div>
                <form
                  id="resolve-issue-form"
                  style="display:flex;flex-direction:column;gap:0.75rem"
                  @submit=${this.handleSubmit}
                >
                  <div class="field">
                    <label for="res-notes">Resolution Notes (optional)</label>
                    <textarea
                      id="res-notes"
                      class="textarea"
                      rows="3"
                      placeholder="e.g. Replaced XLR latch and tested clean"
                      .value=${this.resolutionNotes}
                      @input=${(e: Event) =>
                        (this.resolutionNotes = (e.target as HTMLTextAreaElement).value)}
                    ></textarea>
                  </div>
                  ${
                    showRestore
                      ? html`
                          <label class="chk-row">
                            <input
                              type="checkbox"
                              style="margin-top:0.2rem"
                              .checked=${this.markUnitAvailable}
                              @change=${(e: Event) =>
                                (this.markUnitAvailable = (e.target as HTMLInputElement).checked)}
                            />
                            <span>
                              Also mark unit Available
                              <span class="chk-help">
                                This is the last open blocking issue on
                                ${unit?.assetTag ?? 'this unit'} (currently Needs Repair).
                              </span>
                            </span>
                          </label>
                        `
                      : ''
                  }
                </form>
              `
            : ''
        }
        <div slot="footer">
          <button type="button" class="btn" @click=${this.close}>Cancel</button>
          <button
            type="submit"
            form="resolve-issue-form"
            class="btn btn-primary"
            ?disabled=${this.saving}
          >
            ${this.saving ? 'Resolving…' : 'Resolve Issue'}
          </button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-issue-resolve-modal')) {
  customElements.define('sm-issue-resolve-modal', SmIssueResolveModal);
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit render helper for `<sm-event-stage-plot-host>` multi-stage document
 * switching bar (desktop WAI-ARIA tablist + compact single-row mobile controls).
 */

import type { EmbeddedDocumentRecord, EmbeddedDocumentSummaryResponse } from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import { handleTabListKeydown } from '../../../shared/embedded-preview.js';

/** Renders the stage-document switcher bar or empty-state call-to-action. */
export function renderStagePlotDocBar(p: {
  readonly docs: readonly EmbeddedDocumentSummaryResponse[];
  readonly activeDoc: EmbeddedDocumentRecord | null;
  readonly canMutate: boolean;
  readonly embedDirty: boolean;
  readonly busy: boolean;
  readonly onSelectDoc: (docId: string) => void;
  readonly onOpenCreate: () => void;
  readonly onCreateMain: () => void;
  readonly onOpenRename: (docId: string, label: string) => void;
  readonly onOpenDelete: (docId: string) => void;
}): TemplateResult {
  if (p.docs.length === 0) {
    return html`
      <div class="card sp-empty-card">
        <div class="sm-muted-sm">
          ${
            p.canMutate
              ? 'No stage plots have been added to this event yet.'
              : 'No stage plots have been created for this event.'
          }
        </div>
        ${
          p.canMutate
            ? html`
                <button
                  type="button"
                  class="btn btn-primary btn-sm"
                  ?disabled=${p.busy}
                  @click=${p.onCreateMain}
                >
                  + Create Main Stage Plot
                </button>
              `
            : ''
        }
      </div>
    `;
  }

  const docIds = p.docs.map((d) => d.id);
  const activeDocId = p.activeDoc?.id ?? '';

  return html`
    <div class="card sp-doc-bar">
      <div class="sp-desktop-bar">
        <div class="sp-doc-tabs-row">
          <div
            class="sp-doc-tabs"
            role="tablist"
            aria-label="Stage Plot documents"
            @keydown=${(e: KeyboardEvent) =>
              handleTabListKeydown(e, docIds, activeDocId, p.onSelectDoc, 'sp-doc-tab-')}
          >
            ${p.docs.map((doc) => {
              const isSelected = activeDocId === doc.id;
              return html`
                <button
                  id="sp-doc-tab-${doc.id}"
                  type="button"
                  role="tab"
                  aria-selected=${isSelected}
                  aria-controls="sp-doc-tabpanel"
                  tabindex=${isSelected ? '0' : '-1'}
                  class="btn btn-sm sp-doc-tab ${isSelected ? 'active' : ''}"
                  @click=${() => p.onSelectDoc(doc.id)}
                >
                  ${doc.label}
                </button>
              `;
            })}
          </div>
          ${
            p.canMutate
              ? html`
                  <button type="button" class="btn btn-sm" @click=${p.onOpenCreate}>
                    + Add Stage Plot
                  </button>
                `
              : ''
          }
        </div>
        <div class="sp-doc-actions">
          ${p.activeDoc ? html`<span class="badge">Rev ${p.activeDoc.revision}</span>` : ''}
          ${
            p.embedDirty
              ? html`<span
                  class="badge badge-warn"
                  data-testid="embed-dirty-badge"
                  title="Unsaved stage plot edits will prompt before switching stages or leaving"
                >
                  Pending Save
                </span>`
              : ''
          }
          ${
            p.canMutate && p.activeDoc
              ? html`
                  <button
                    type="button"
                    class="btn btn-sm"
                    title="Rename stage plot document"
                    @click=${() => p.onOpenRename(p.activeDoc!.id, p.activeDoc!.label)}
                  >
                    Rename Stage
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm btn-danger"
                    title="Delete stage plot document"
                    @click=${() => p.onOpenDelete(p.activeDoc!.id)}
                  >
                    Delete Stage
                  </button>
                `
              : ''
          }
        </div>
      </div>

      <div class="sp-mobile-bar">
        <select
          class="select sp-mobile-select"
          aria-label="Stage Plot document"
          .value=${activeDocId}
          @change=${(e: Event) => p.onSelectDoc((e.target as HTMLSelectElement).value)}
        >
          ${p.docs.map(
            (doc) =>
              html`<option value=${doc.id} ?selected=${doc.id === activeDocId}>
                ${doc.label}
              </option>`,
          )}
        </select>
        ${p.activeDoc ? html`<span class="badge">Rev ${p.activeDoc.revision}</span>` : ''}
        ${p.embedDirty ? html`<span class="badge badge-warn">Unsaved</span>` : ''}
        ${
          p.canMutate
            ? html`
                <button
                  type="button"
                  class="btn btn-sm"
                  aria-label="Add stage plot"
                  title="Add Stage Plot"
                  @click=${p.onOpenCreate}
                >
                  +
                </button>
                ${
                  p.activeDoc
                    ? html`
                        <details class="sp-more">
                          <summary class="btn btn-sm" aria-label="Stage plot options">⋯</summary>
                          <div
                            class="sp-more-menu"
                            @click=${(e: Event) => {
                              const det = (e.currentTarget as HTMLElement).closest('details');
                              if (det) det.open = false;
                            }}
                          >
                            <button
                              type="button"
                              class="btn btn-sm"
                              @click=${() => p.onOpenRename(p.activeDoc!.id, p.activeDoc!.label)}
                            >
                              Rename Stage
                            </button>
                            <button
                              type="button"
                              class="btn btn-sm btn-danger"
                              @click=${() => p.onOpenDelete(p.activeDoc!.id)}
                            >
                              Delete Stage
                            </button>
                          </div>
                        </details>
                      `
                    : ''
                }
              `
            : ''
        }
      </div>
    </div>
  `;
}

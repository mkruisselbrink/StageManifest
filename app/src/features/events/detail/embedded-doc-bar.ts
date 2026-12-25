// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit render helper and label descriptors for `<sm-event-embedded-doc-host>`
 * multi-document switching bar (desktop WAI-ARIA tablist + compact single-row mobile controls).
 */

import type {
  EmbedAppKind,
  EmbeddedDocumentRecord,
  EmbeddedDocumentSummaryResponse,
} from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import { handleTabListKeydown } from '../../../shared/embedded-preview.js';

/** UI copy and defaults parameterized by `EmbedAppKind`. */
export interface EmbeddedDocCopy {
  readonly singularTitle: string;
  readonly pluralLower: string;
  readonly initialLabel: string;
  readonly emptyCta: string;
  readonly addLabel: string;
  readonly renameAction: string;
  readonly deleteAction: string;
  readonly docNounLower: string;
  readonly itemNounLower: string;
  readonly defaultNewPrefix: string;
  readonly inputLabel: string;
}

/** Returns UI copy & default document naming for `appKind` (`'stageplot'` vs `'speakersim'`). */
export function getEmbeddedDocCopy(appKind: EmbedAppKind): EmbeddedDocCopy {
  if (appKind === 'speakersim') {
    return {
      singularTitle: 'Acoustic Sim',
      pluralLower: 'acoustic simulations',
      initialLabel: 'PA Acoustic Sim',
      emptyCta: '+ Create Acoustic Sim',
      addLabel: '+ Add Acoustic Sim',
      renameAction: 'Rename Sim',
      deleteAction: 'Delete Sim',
      docNounLower: 'acoustic simulation',
      itemNounLower: 'simulations',
      defaultNewPrefix: 'Acoustic Sim',
      inputLabel: 'Simulation / Document Label',
    };
  }
  return {
    singularTitle: 'Stage Plot',
    pluralLower: 'stage plots',
    initialLabel: 'Main Stage',
    emptyCta: '+ Create Main Stage Plot',
    addLabel: '+ Add Stage Plot',
    renameAction: 'Rename Stage',
    deleteAction: 'Delete Stage',
    docNounLower: 'stage plot',
    itemNounLower: 'stages',
    defaultNewPrefix: 'Stage',
    inputLabel: 'Stage / Document Label',
  };
}

/** Renders the embedded-document switcher bar or empty-state call-to-action. */
export function renderEmbeddedDocBar(p: {
  readonly appKind: EmbedAppKind;
  readonly docs: readonly EmbeddedDocumentSummaryResponse[];
  readonly activeDoc: EmbeddedDocumentRecord | null;
  readonly canMutate: boolean;
  readonly embedDirty: boolean;
  readonly busy: boolean;
  readonly onSelectDoc: (docId: string) => void;
  readonly onOpenCreate: () => void;
  readonly onCreateInitial: () => void;
  readonly onOpenRename: (docId: string, label: string) => void;
  readonly onOpenDelete: (docId: string) => void;
}): TemplateResult {
  const copy = getEmbeddedDocCopy(p.appKind);

  if (p.docs.length === 0) {
    return html`
      <div class="card ed-empty-card">
        <div class="sm-muted-sm">
          ${
            p.canMutate
              ? `No ${copy.pluralLower} have been added to this event yet.`
              : `No ${copy.pluralLower} have been created for this event.`
          }
        </div>
        ${
          p.canMutate
            ? html`
                <button
                  type="button"
                  class="btn btn-primary btn-sm"
                  ?disabled=${p.busy}
                  @click=${p.onCreateInitial}
                >
                  ${copy.emptyCta}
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
    <div class="card ed-doc-bar">
      <div class="ed-desktop-bar">
        <div class="ed-doc-tabs-row">
          <div
            class="ed-doc-tabs"
            role="tablist"
            aria-label=${`${copy.singularTitle} documents`}
            @keydown=${(e: KeyboardEvent) =>
              handleTabListKeydown(e, docIds, activeDocId, p.onSelectDoc, 'ed-doc-tab-')}
          >
            ${p.docs.map((doc) => {
              const isSelected = activeDocId === doc.id;
              return html`
                <button
                  id="ed-doc-tab-${doc.id}"
                  type="button"
                  role="tab"
                  aria-selected=${isSelected}
                  aria-controls="ed-doc-tabpanel"
                  tabindex=${isSelected ? '0' : '-1'}
                  class="btn btn-sm ed-doc-tab ${isSelected ? 'active' : ''}"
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
                    ${copy.addLabel}
                  </button>
                `
              : ''
          }
        </div>
        <div class="ed-doc-actions">
          ${p.activeDoc ? html`<span class="badge">Rev ${p.activeDoc.revision}</span>` : ''}
          ${
            p.embedDirty
              ? html`<span
                  class="badge badge-warn"
                  data-testid="embed-dirty-badge"
                  title=${`Unsaved ${copy.docNounLower} edits will prompt before switching ${copy.itemNounLower} or leaving`}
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
                    title=${`Rename ${copy.docNounLower} document`}
                    @click=${() => p.onOpenRename(p.activeDoc!.id, p.activeDoc!.label)}
                  >
                    ${copy.renameAction}
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm btn-danger"
                    title=${`Delete ${copy.docNounLower} document`}
                    @click=${() => p.onOpenDelete(p.activeDoc!.id)}
                  >
                    ${copy.deleteAction}
                  </button>
                `
              : ''
          }
        </div>
      </div>

      <div class="ed-mobile-bar">
        <select
          class="select ed-mobile-select"
          aria-label=${`${copy.singularTitle} document`}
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
                  aria-label=${`Add ${copy.docNounLower}`}
                  title=${copy.addLabel.replace(/^\+\s*/, '')}
                  @click=${p.onOpenCreate}
                >
                  +
                </button>
                ${
                  p.activeDoc
                    ? html`
                        <details class="ed-more">
                          <summary class="btn btn-sm" aria-label=${`${copy.singularTitle} options`}>
                            ⋯
                          </summary>
                          <div
                            class="ed-more-menu"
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
                              ${copy.renameAction}
                            </button>
                            <button
                              type="button"
                              class="btn btn-sm btn-danger"
                              @click=${() => p.onOpenDelete(p.activeDoc!.id)}
                            >
                              ${copy.deleteAction}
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

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit render helper and label descriptors for `<sm-event-embedded-doc-host>`
 * multi-document switching bar (desktop WAI-ARIA tablist + compact single-row mobile controls).
 */

import type {
  EmbedAppKind,
  EmbedDocumentActionType,
  EmbeddedDocumentRecord,
  EmbeddedDocumentSummaryResponse,
  EventEmbedContextResponse,
  HostDocumentDescriptor,
} from '@stagemanifest/core';
import type { AppStateStore } from '@stagemanifest/state';
import { html, nothing, type TemplateResult } from 'lit';
import type { EmbedMode, EmbedTheme } from 'stagebus/embed';
import {
  closePopoverById,
  syncAnchoredPopoverToggle,
  toggleAnchoredPopover,
  type PopoverParentRootLike,
} from 'stagebus/ui/popover';
import { handleTabListKeydown } from '../../../shared/embedded-preview.js';

/** Replaces the matching summary entry after saving a full embedded document record. */
export function mergeSavedDocSummary(
  docs: readonly EmbeddedDocumentSummaryResponse[],
  savedDoc: EmbeddedDocumentRecord,
): readonly EmbeddedDocumentSummaryResponse[] {
  return docs.map((d) =>
    d.id === savedDoc.id
      ? {
          ...d,
          label: savedDoc.label,
          revision: savedDoc.revision,
          summary: savedDoc.summary,
          summarySha256: savedDoc.summarySha256,
          derivedExports: savedDoc.derivedExports,
          updatedAt: savedDoc.updatedAt,
        }
      : d,
  );
}

/** Projects embedded document summaries into lightweight `stagebus/embed` descriptors. */
export function toHostDocumentDescriptors(
  docs: readonly EmbeddedDocumentSummaryResponse[],
): readonly HostDocumentDescriptor[] {
  return docs.map((d) => ({ id: d.id, label: d.label, revision: d.revision }));
}

/** Merges an asynchronous summary refresh into the active document record and summary list. */
export function mergeSummaryUpdatedDoc(
  activeDoc: EmbeddedDocumentRecord | null,
  docs: readonly EmbeddedDocumentSummaryResponse[],
  updated: EmbeddedDocumentSummaryResponse,
): {
  readonly activeDoc: EmbeddedDocumentRecord | null;
  readonly docs: readonly EmbeddedDocumentSummaryResponse[];
} {
  const nextActive =
    activeDoc?.id === updated.id
      ? {
          ...activeDoc,
          summary: updated.summary,
          summarySha256: updated.summarySha256,
          derivedExports: updated.derivedExports,
          updatedAt: updated.updatedAt,
        }
      : activeDoc;
  return {
    activeDoc: nextActive,
    docs: docs.map((d) => (d.id === updated.id ? updated : d)),
  };
}

/** Returns `true` when the outer fallback doc bar or empty-state CTA must be displayed. */
export function shouldShowFallbackDocBar(p: {
  readonly docCount: number;
  readonly isOffline: boolean;
  readonly urlConfigured: boolean;
  readonly frameFallbackActive: boolean;
  readonly frameConnected: boolean;
  readonly guestSupportsDocumentSwitching: boolean;
}): boolean {
  return (
    p.docCount === 0 ||
    p.isOffline ||
    !p.urlConfigured ||
    p.frameFallbackActive ||
    (p.frameConnected && !p.guestSupportsDocumentSwitching)
  );
}

/** Dispatches a guest `document-action` event to the corresponding host callback. */
export function dispatchGuestDocumentAction(p: {
  readonly detail: { readonly action: EmbedDocumentActionType; readonly documentId?: string };
  readonly canMutate: boolean;
  readonly docs: readonly EmbeddedDocumentSummaryResponse[];
  readonly activeDoc: EmbeddedDocumentRecord | null;
  readonly onSelect: (docId: string) => void;
  readonly onCreate: () => void;
  readonly onRename: (docId: string, label: string) => void;
  readonly onDelete: (docId: string) => void;
}): void {
  const { action, documentId } = p.detail;
  if (action === 'select') {
    if (documentId) p.onSelect(documentId);
    return;
  }
  if (!p.canMutate) return;
  if (action === 'create') {
    p.onCreate();
    return;
  }
  const targetId = documentId ?? p.activeDoc?.id ?? null;
  if (!targetId) return;
  if (action === 'rename') {
    const target =
      p.docs.find((d) => d.id === targetId) ?? (p.activeDoc?.id === targetId ? p.activeDoc : null);
    if (target) p.onRename(target.id, target.label);
    return;
  }
  if (action === 'delete') p.onDelete(targetId);
}

function resolvePopoverRoot(el: Element | null): PopoverParentRootLike | null {
  const root = el?.getRootNode?.();
  if (root && 'querySelector' in root && typeof root.querySelector === 'function') {
    return root as unknown as PopoverParentRootLike;
  }
  return null;
}

function handleMoreTriggerClick(e: Event, popoverId: string): void {
  const trigger = e.currentTarget as HTMLElement;
  const root = resolvePopoverRoot(trigger);
  const popover = root?.querySelector(`#${popoverId}`) as HTMLElement | null;
  if (popover && 'showPopover' in popover && typeof popover.showPopover === 'function') {
    return;
  }
  toggleAnchoredPopover(trigger, popover);
}

/** Renders `#ed-doc-tabpanel` and `<sm-embed-app-frame>` wired to host callbacks. */
export function renderEmbeddedDocFramePanel(p: {
  readonly store: AppStateStore;
  readonly eventId: string;
  readonly activeDoc: EmbeddedDocumentRecord;
  readonly embedContext: EventEmbedContextResponse | null;
  readonly siblingDocuments: readonly HostDocumentDescriptor[];
  readonly canMutate: boolean;
  readonly mode: EmbedMode;
  readonly theme: EmbedTheme;
  readonly offlineMode: boolean;
  readonly showDocBar: boolean;
  readonly onDirtyChanged: (dirty: boolean) => void;
  readonly onCapabilitiesChanged: (cap: {
    readonly connected: boolean;
    readonly supportsDocumentSwitching: boolean;
  }) => void;
  readonly onFallbackChanged: (fallbackActive: boolean) => void;
  readonly onDocumentAction: (detail: {
    readonly action: EmbedDocumentActionType;
    readonly documentId?: string;
  }) => void;
  readonly onSaved: (doc: EmbeddedDocumentRecord) => void;
  readonly onSummaryUpdated: (doc: EmbeddedDocumentSummaryResponse) => void;
  readonly onAssetUploaded: () => void;
}): TemplateResult {
  return html`
    <div
      id="ed-doc-tabpanel"
      role="tabpanel"
      aria-labelledby=${p.showDocBar && p.activeDoc.id ? `ed-doc-tab-${p.activeDoc.id}` : nothing}
      aria-label=${!p.showDocBar ? p.activeDoc.label : nothing}
    >
      <sm-embed-app-frame
        .store=${p.store}
        .eventId=${p.eventId}
        .documentRecord=${p.activeDoc}
        .embedContext=${p.embedContext}
        .siblingDocuments=${p.siblingDocuments}
        ?canManageDocuments=${p.canMutate}
        .mode=${p.mode}
        .theme=${p.theme}
        ?offlineMode=${p.offlineMode}
        ?hide-toolbar=${true}
        @sm-embed-dirty-changed=${(e: CustomEvent<{ dirty: boolean }>) =>
          p.onDirtyChanged(Boolean(e.detail?.dirty))}
        @sm-embed-capabilities-changed=${(
          e: CustomEvent<{ connected: boolean; supportsDocumentSwitching: boolean }>,
        ) =>
          p.onCapabilitiesChanged({
            connected: Boolean(e.detail?.connected),
            supportsDocumentSwitching: Boolean(e.detail?.supportsDocumentSwitching),
          })}
        @sm-embed-fallback-changed=${(e: CustomEvent<{ fallbackActive: boolean }>) =>
          p.onFallbackChanged(Boolean(e.detail?.fallbackActive))}
        @sm-embed-document-action=${(
          e: CustomEvent<{ action: EmbedDocumentActionType; documentId?: string }>,
        ) => p.onDocumentAction(e.detail)}
        @sm-embed-saved=${(e: CustomEvent<{ document: EmbeddedDocumentRecord }>) =>
          p.onSaved(e.detail.document)}
        @sm-embed-summary-updated=${(
          e: CustomEvent<{ document: EmbeddedDocumentSummaryResponse }>,
        ) => p.onSummaryUpdated(e.detail.document)}
        @sm-embed-asset-uploaded=${() => p.onAssetUploaded()}
      ></sm-embed-app-frame>
    </div>
  `;
}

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
  const morePopoverId = 'ed-doc-more-popover';

  return html`
    <div class="card ed-doc-bar">
      <div class="ed-desktop-tabs">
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

      <div class="ed-mobile-select-row">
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
              `
            : ''
        }
      </div>

      <div class="ed-doc-actions">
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
          p.activeDoc
            ? html`
                <div class="ed-more-anchor">
                  <button
                    type="button"
                    class="btn btn-sm btn-quiet ed-more-btn"
                    data-popover-trigger=${morePopoverId}
                    popovertarget=${morePopoverId}
                    aria-expanded="false"
                    aria-label=${`${copy.singularTitle} options`}
                    title=${`${copy.singularTitle} options`}
                    @click=${(e: Event) => handleMoreTriggerClick(e, morePopoverId)}
                  >
                    ⋯
                  </button>
                  <div
                    id=${morePopoverId}
                    popover="auto"
                    class="sbus-popover ed-more-popover"
                    @toggle=${(e: Event) => {
                      const root = resolvePopoverRoot(e.currentTarget as HTMLElement);
                      if (root) syncAnchoredPopoverToggle(e, root);
                    }}
                  >
                    <div class="sbus-popover-title">
                      ${p.activeDoc.label} · Rev ${p.activeDoc.revision}
                    </div>
                    <div class="ed-more-list">
                      ${
                        p.canMutate
                          ? html`
                              <button
                                type="button"
                                class="btn btn-sm btn-quiet"
                                @click=${(e: Event) => {
                                  closePopoverById(
                                    resolvePopoverRoot(e.currentTarget as HTMLElement),
                                    morePopoverId,
                                  );
                                  p.onOpenRename(p.activeDoc!.id, p.activeDoc!.label);
                                }}
                              >
                                ${copy.renameAction}
                              </button>
                              <button
                                type="button"
                                class="btn btn-sm btn-danger"
                                @click=${(e: Event) => {
                                  closePopoverById(
                                    resolvePopoverRoot(e.currentTarget as HTMLElement),
                                    morePopoverId,
                                  );
                                  p.onOpenDelete(p.activeDoc!.id);
                                }}
                              >
                                ${copy.deleteAction}
                              </button>
                            `
                          : html`<div class="sm-muted-sm">
                              Read-only · Rev ${p.activeDoc.revision}
                            </div>`
                      }
                    </div>
                  </div>
                </div>
              `
            : ''
        }
      </div>
    </div>
  `;
}

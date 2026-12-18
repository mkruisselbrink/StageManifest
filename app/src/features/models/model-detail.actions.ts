// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Model Detail API actions (duplicate model) and confirmation dialogs. */

import type { ItemModel } from '@stagemanifest/core';
import type { AppStateStore } from '@stagemanifest/state';
import { html, type TemplateResult } from 'lit';
import '@stagemanifest/ui/define/sm-confirm-dialog';

/** Clones an `ItemModel` via REST API and refreshes store state. */
export async function duplicateCatalogModel(
  store: AppStateStore,
  m: ItemModel,
): Promise<{ readonly id: string; readonly name: string }> {
  const { model } = await store.client.catalog.createModel({
    name: `${m.name} (Copy)`,
    modelNumber: m.modelNumber,
    manufacturerId: m.manufacturerId,
    categoryId: m.categoryId,
    trackingMode: m.trackingMode,
    isContainer: m.isContainer,
    defaultReplacementCostCents: m.defaultReplacementCostCents,
    weightGrams: m.weightGrams,
    wssBuiltinSpeakerId: m.wssBuiltinSpeakerId,
    specs: m.specs,
    ports: m.ports,
    requirements: m.requirements,
    provides: m.provides,
    notes: m.notes,
  });
  await store.refresh('models');
  return model;
}

/** Renders the discard + archive/delete confirm dialogs for Model Detail. */
export function renderModelDetailDialogs(p: {
  readonly modelName: string;
  readonly isReferenced: boolean;
  readonly discardOpen: boolean;
  readonly deleteOpen: boolean;
  readonly onCancelDiscard: () => void;
  readonly onConfirmDiscard: () => void;
  readonly onCancelDelete: () => void;
  readonly onConfirmDelete: () => void;
}): TemplateResult {
  return html`
    <sm-confirm-dialog
      heading="Discard unsaved changes?"
      message="You have unsaved edits on this model. Leaving edit mode will discard them."
      confirm-label="Discard"
      danger
      ?open=${p.discardOpen}
      @sm-cancel=${p.onCancelDiscard}
      @sm-confirm=${p.onConfirmDiscard}
    ></sm-confirm-dialog>
    <sm-confirm-dialog
      heading=${p.isReferenced ? 'Archive Model?' : 'Permanently Delete Model?'}
      message=${
        p.isReferenced
          ? `"${p.modelName}" is referenced by existing units, bulk stock, or kits, so it will be archived (hidden from new picks while preserving history).`
          : `"${p.modelName}" has no units, bulk stock, or kit references and will be permanently deleted.`
      }
      confirm-label=${p.isReferenced ? 'Archive Model' : 'Delete Permanently'}
      danger
      ?open=${p.deleteOpen}
      @sm-cancel=${p.onCancelDelete}
      @sm-confirm=${p.onConfirmDelete}
    ></sm-confirm-dialog>
  `;
}

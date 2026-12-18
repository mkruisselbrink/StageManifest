// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Pure Lit render helper for the Containers "+ Add Gear" placement modal. */

import type { AssetUnit, ItemModel, MountKind } from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import '@stagemanifest/ui/define/sm-unit-picker';
import '@stagemanifest/ui/define/sm-modal';

/** Renders the Containers "+ Add Gear" placement modal. */
export function renderContainerAddGearModal(p: {
  readonly target: AssetUnit | null;
  readonly candidates: readonly AssetUnit[];
  readonly models: readonly ItemModel[];
  readonly unitId: string;
  readonly mountKind: MountKind;
  readonly saving: boolean;
  readonly onUnitChange: (id: string) => void;
  readonly onMountKindChange: (kind: MountKind) => void;
  readonly onClose: () => void;
  readonly onSubmit: (e: Event) => void;
}): TemplateResult {
  return html`
    <sm-modal
      heading=${p.target ? `Add Gear to ${p.target.assetTag}` : 'Add Gear'}
      ?open=${p.target !== null}
      @sm-close=${p.onClose}
    >
      <form
        id="container-add-gear-form"
        style="display:flex;flex-direction:column;gap:0.75rem"
        @submit=${p.onSubmit}
      >
        <sm-unit-picker
          label="Select Unit to Place Inside"
          .units=${p.candidates}
          .models=${p.models}
          .value=${p.unitId}
          placeholder="Search tag, name, or model…"
          @sm-change=${(e: CustomEvent<{ value: string | null }>) =>
            p.onUnitChange(e.detail.value ?? '')}
        ></sm-unit-picker>
        <div class="field">
          <label for="ag-kind">Attachment Kind</label>
          <select
            id="ag-kind"
            class="select"
            .value=${p.mountKind}
            @change=${(e: Event) =>
              p.onMountKindChange((e.target as HTMLSelectElement).value as MountKind)}
          >
            <option value="mounted">Mounted (racked / bolted)</option>
            <option value="stored">Stored (packed inside case)</option>
            <option value="attached">Attached (bag / accessory)</option>
          </select>
        </div>
      </form>
      <div slot="footer">
        <button type="button" class="btn" @click=${p.onClose}>Cancel</button>
        <button
          type="submit"
          form="container-add-gear-form"
          class="btn btn-primary"
          ?disabled=${p.saving || !p.unitId}
        >
          ${p.saving ? 'Saving…' : 'Add to Container'}
        </button>
      </div>
    </sm-modal>
  `;
}

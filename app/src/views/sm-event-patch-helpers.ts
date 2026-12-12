// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared client-side helpers for Event Patch List views: suggested model sorting,
 * optgroup select rendering, quick-import device discovery, and offline sheet synthesis.
 */

import {
  computeEventPatchRollup,
  validateEventPatches,
  type Category,
  type EventPatchDeviceRole,
  type EventPatchSheetPayload,
  type ItemModel,
  type SpecSchemaKey,
} from '@stagemanifest/core';
import type {
  AppStateSnapshot,
  EventDetailResponse,
  OfflineEventBundle,
} from '@stagemanifest/state';
import { html, type TemplateResult } from 'lit';

/** Partitions active catalog models into preferred/event-listed vs. other catalog models. */
export function sortModelsForPatch(
  models: readonly ItemModel[],
  categories: readonly Category[],
  eventModelIds: ReadonlySet<string>,
  preferredSchemas: ReadonlySet<SpecSchemaKey>,
): { readonly suggested: readonly ItemModel[]; readonly others: readonly ItemModel[] } {
  const catSchemaById = new Map(categories.map((c) => [c.id, c.specSchemaKey]));
  const suggested: ItemModel[] = [];
  const others: ItemModel[] = [];
  for (const m of models) {
    if (m.archivedAt !== null) continue;
    const schema = catSchemaById.get(m.categoryId);
    if ((schema && preferredSchemas.has(schema)) || eventModelIds.has(m.id)) {
      suggested.push(m);
    } else {
      others.push(m);
    }
  }
  suggested.sort((a, b) => a.name.localeCompare(b.name));
  others.sort((a, b) => a.name.localeCompare(b.name));
  return { suggested, others };
}

/** Renders grouped `<option>` elements for a model `<select>` control. */
export function renderModelOptions(
  suggested: readonly ItemModel[],
  others: readonly ItemModel[],
  selectedId: string | null,
  suggestedLabel: string,
  placeholder: string,
): TemplateResult {
  return html`
    <option value="">${placeholder}</option>
    ${
      suggested.length > 0
        ? html`<optgroup label=${suggestedLabel}>
            ${suggested.map(
              (m) =>
                html`<option value=${m.id} ?selected=${selectedId === m.id}>${m.name}</option>`,
            )}
          </optgroup>`
        : ''
    }
    ${
      others.length > 0
        ? html`<optgroup label="Other Catalog Models">
            ${others.map(
              (m) =>
                html`<option value=${m.id} ?selected=${selectedId === m.id}>${m.name}</option>`,
            )}
          </optgroup>`
        : ''
    }
  `;
}

/** Finds mixers, stageboxes, and multi-channel snakes/CAT-boxes on the Event Gear List not yet added as patch devices. */
export function getQuickImportDeviceCandidates(
  detail: EventDetailResponse,
  sheet: EventPatchSheetPayload,
  state: AppStateSnapshot,
): Array<{ readonly model: ItemModel; readonly suggestedRole: EventPatchDeviceRole }> {
  const placedIds = new Set(sheet.devices.map((d) => d.modelId));
  const catSchemaById = new Map(state.categories.map((c) => [c.id, c.specSchemaKey]));
  const modelsById = new Map(state.allModels.map((m) => [m.id, m]));
  const out: Array<{ model: ItemModel; suggestedRole: EventPatchDeviceRole }> = [];
  const seen = new Set<string>();
  for (const item of detail.items) {
    if (placedIds.has(item.modelId) || seen.has(item.modelId)) continue;
    const mod = modelsById.get(item.modelId);
    if (!mod) continue;
    const schema = catSchemaById.get(mod.categoryId);
    const inter = mod.specs.interconnect;
    const isSnake =
      Boolean(inter) &&
      ((inter?.endA.connectors.reduce((s, c) => s + c.count, 0) ?? 0) >= 2 ||
        (inter?.endB.connectors.reduce((s, c) => s + c.count, 0) ?? 0) >= 2 ||
        inter?.endA.form === 'chassis' ||
        inter?.endB.form === 'chassis');
    if (schema === 'mixer_interface') {
      const lower = mod.name.toLowerCase();
      const role: EventPatchDeviceRole =
        lower.includes('stagebox') || lower.includes('dx168') || lower.includes('dt168')
          ? 'stagebox'
          : 'mixer';
      out.push({ model: mod, suggestedRole: role });
      seen.add(mod.id);
    } else if (isSnake) {
      out.push({ model: mod, suggestedRole: 'subsnake' });
      seen.add(mod.id);
    }
  }
  return out;
}

/** Synthesizes a complete `EventPatchSheetPayload` locally from a pinned `OfflineEventBundle`. */
export function buildOfflinePatchSheet(
  detail: EventDetailResponse,
  state: AppStateSnapshot,
  bundle: OfflineEventBundle | null,
): EventPatchSheetPayload {
  const acts = bundle?.acts ?? [];
  const devices = bundle?.patchDevices ?? [];
  const inputPatches = bundle?.inputPatches ?? [];
  const outputPatches = bundle?.outputPatches ?? [];
  const rollup = computeEventPatchRollup({
    event: detail.event,
    acts,
    devices,
    inputPatches,
    outputPatches,
    eventItems: detail.items,
    assignments: detail.assignments,
    containerOverrides: detail.containerOverrides,
    categories: state.categories,
    models: state.allModels,
    units: state.units,
    bulkStock: state.bulkStock,
    connectorTypes: state.connectorTypes,
  });
  const validation = validateEventPatches({
    acts,
    devices,
    inputPatches,
    outputPatches,
    models: state.allModels,
    rollup,
    connectorTypes: state.connectorTypes,
  });
  return { acts, devices, inputPatches, outputPatches, rollup, validation };
}

/** Renders the zero-friction empty start panel for an event with no acts yet. */
export function renderPatchEmptyState(
  canEditPatch: boolean,
  handlers: {
    readonly onAddFirstChannel: () => void;
    readonly onAddStereoPair: () => void;
    readonly onEnableBase: () => void;
  },
): TemplateResult {
  return html`<section class="card" style="text-align:center;padding:1.75rem 1rem">
    <h2 style="margin:0 0 0.4rem">Start Your Event Patch List</h2>
    <p style="margin:0 0 1rem;color:var(--sm-text-muted);font-size:0.9rem">
      Map stage inputs, stereo pairs, shared stands, multi-hop subsnakes/stageboxes, and output
      mixes. Single-act gigs start right away, or enable a Festival House Base for multi-act bills.
    </p>
    ${
      canEditPatch
        ? html`<div style="display:flex;gap:0.5rem;justify-content:center;flex-wrap:wrap">
            <button
              type="button"
              class="btn btn-primary btn-sm"
              @click=${handlers.onAddFirstChannel}
            >
              + Add First Input Channel
            </button>
            <button type="button" class="btn btn-sm" @click=${handlers.onAddStereoPair}>
              + Add Stereo Pair
            </button>
            <button type="button" class="btn btn-sm" @click=${handlers.onEnableBase}>
              Enable Festival House Base
            </button>
          </div>`
        : ''
    }
  </section>`;
}

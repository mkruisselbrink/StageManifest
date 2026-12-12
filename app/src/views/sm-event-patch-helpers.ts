// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared client-side helpers for Event Patch List views: suggested model sorting,
 * optgroup select rendering, quick-import device discovery, and offline sheet synthesis.
 */

import {
  computeEventPatchRollup,
  formatStandTypeLabel,
  MIC_STAND_TYPES,
  validateEventPatches,
  type Category,
  type EffectiveInputPatch,
  type EventInputPatch,
  type EventPatchDevice,
  type EventPatchDeviceRole,
  type EventPatchSheetPayload,
  type ItemModel,
  type PatchStandType,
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
  const models = bundle?.models ?? state.allModels;
  const categories = bundle?.categories ?? state.categories;
  const units = bundle?.units ?? state.units;
  const bulkStock = bundle?.bulkStock ?? state.bulkStock;
  const rollup = computeEventPatchRollup({
    event: detail.event,
    acts,
    devices,
    inputPatches,
    outputPatches,
    eventItems: detail.items,
    assignments: detail.assignments,
    containerOverrides: detail.containerOverrides,
    categories,
    models,
    units,
    bulkStock,
    connectorTypes: state.connectorTypes,
  });
  const validation = validateEventPatches({
    acts,
    devices,
    inputPatches,
    outputPatches,
    models,
    rollup,
    connectorTypes: state.connectorTypes,
    signalTypes: state.signalTypes,
  });
  return { acts, devices, inputPatches, outputPatches, rollup, validation };
}

/** Renders canonical stand-type `<option>` elements (`none`, `MIC_STAND_TYPES`, `custom`). */
export function renderStandTypeOptions(selected: PatchStandType): TemplateResult {
  return html`
    <option value="none" ?selected=${selected === 'none'}>${formatStandTypeLabel('none')}</option>
    ${MIC_STAND_TYPES.map(
      (st) =>
        html`<option value=${st} ?selected=${selected === st}>${formatStandTypeLabel(st)}</option>`,
    )}
    <option value="custom" ?selected=${selected === 'custom'}>
      ${formatStandTypeLabel('custom')}
    </option>
  `;
}

/** Renders origin, ownership, changeover, and custom-hop status badges for an input patch row. */
export function renderInputPatchBadges(eff: EffectiveInputPatch): TemplateResult {
  const p = eff.patch;
  return html`
    ${eff.origin === 'inherited_base' ? html`<span class="badge">House Base</span>` : ''}
    ${eff.origin === 'overridden_base' ? html`<span class="badge badge-warn">Override</span>` : ''}
    ${eff.origin === 'unused_base' ? html`<span class="badge">Unused</span>` : ''}
    ${p.gearOwner !== 'ours' ? html`<span class="badge">${p.gearOwner === 'artist' ? 'Artist' : 'Venue'}</span>` : ''}
    ${p.changeoverMode === 'shared_house' ? html`<span class="badge badge-info">Shared House</span>` : ''}
    ${p.changeoverMode === 'dedicated_prewired' ? html`<span class="badge badge-accent">Dedicated</span>` : ''}
    ${p.routingHops.items.length > 0 ? html`<span class="badge badge-accent">Custom Hops</span>` : ''}
  `;
}

/** Computes the PATCH body for an inline stage/mixer device routing change on an input row. */
export function buildInputDeviceRouteBody(
  devices: readonly EventPatchDevice[],
  patch: EventInputPatch,
  deviceId: string,
  chVal: string,
): Record<string, unknown> {
  const dev = devices.find((d) => d.id === deviceId) ?? null;
  const chNum = chVal.trim() ? Math.max(1, Math.trunc(Number(chVal))) : null;
  if (!dev) {
    return { entryDeviceId: null, entryChannel: null, mixerDeviceId: null, mixerChannel: null };
  }
  if (dev.role === 'mixer') {
    return {
      entryDeviceId: null,
      entryChannel: null,
      mixerDeviceId: dev.id,
      mixerChannel: chNum ?? patch.channelNumber,
    };
  }
  return {
    entryDeviceId: dev.id,
    entryChannel: chNum ?? 1,
    mixerDeviceId: null,
    mixerChannel: null,
  };
}

/** Computes the PATCH body for an inline mic/DI model change with smart 48V auto-defaulting. */
export function buildInputModelUpdateBody(
  modelsById: ReadonlyMap<string, ItemModel>,
  modelId: string | null,
): Record<string, unknown> {
  const mod = modelId ? modelsById.get(modelId) : undefined;
  const body: Record<string, unknown> = { gearModelId: modelId };
  const needs48 =
    mod?.specs.phantomPowerRequired === true ||
    mod?.ports.items.some((pt) => pt.phantomPowerRequired === true);
  if (needs48 || mod?.specs.phantomPowerRequired === false) {
    body.phantom48v = needs48;
  }
  return body;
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
    <h2 style="margin:0 0 0.4rem">
      ${canEditPatch ? 'Start Your Event Patch List' : 'No Patch List Configured'}
    </h2>
    <p style="margin:0 0 1rem;color:var(--sm-text-muted);font-size:0.9rem">
      ${
        canEditPatch
          ? 'Map stage inputs, stereo pairs, shared stands, multi-hop subsnakes/stageboxes, and output mixes. Single-act gigs start right away, or enable a Festival House Base for multi-act bills.'
          : 'No patch list has been created for this event yet.'
      }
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

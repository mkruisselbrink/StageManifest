// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared client-side helpers for Event Patch List views: suggested model sorting,
 * quick-import device discovery, inline diagnostics, and offline sheet synthesis.
 */

import {
  computeEventPatchRollup,
  DEFAULT_STAND_TYPES,
  formatStandTypeLabel,
  validateEventPatches,
  type Category,
  type EffectiveInputPatch,
  type EventInputPatch,
  type EventPatchDevice,
  type EventPatchDeviceRole,
  type EventPatchSheetPayload,
  type ItemModel,
  type PatchStandType,
  type PatchValidationCode,
  type PatchValidationIssue,
  type SpecSchemaKey,
  type StandTypeRecord,
} from '@stagemanifest/core';
import type {
  AppStateSnapshot,
  EventDetailResponse,
  OfflineEventBundle,
  UpdateInputPatchInput,
} from '@stagemanifest/state';
import { html, type TemplateResult } from 'lit';
import '@stagemanifest/ui/define/sm-model-picker';

/** Prepared catalog list, preferred-group IDs, and category map for `<sm-model-picker>`. */
export interface PatchModelPickerData {
  readonly models: readonly ItemModel[];
  readonly preferredIds: ReadonlySet<string>;
  readonly categoryNamesById: ReadonlyMap<string, string>;
}

/** Partitions active catalog models into preferred/event-listed vs. other catalog models for `<sm-model-picker>`. */
export function sortModelsForPatch(
  models: readonly ItemModel[],
  categories: readonly Category[],
  eventModelIds: ReadonlySet<string>,
  preferredSchemas: ReadonlySet<SpecSchemaKey>,
  selectedModelIds?: ReadonlySet<string>,
): PatchModelPickerData {
  const catSchemaById = new Map(categories.map((c) => [c.id, c.specSchemaKey]));
  const categoryNamesById = new Map(categories.map((c) => [c.id, c.name]));
  const suggested: ItemModel[] = [];
  const others: ItemModel[] = [];
  for (const m of models) {
    if (m.archivedAt !== null && !selectedModelIds?.has(m.id)) continue;
    const schema = catSchemaById.get(m.categoryId);
    if ((schema && preferredSchemas.has(schema)) || eventModelIds.has(m.id)) {
      suggested.push(m);
    } else {
      others.push(m);
    }
  }
  suggested.sort((a, b) => a.name.localeCompare(b.name));
  others.sort((a, b) => a.name.localeCompare(b.name));
  return {
    models: [...suggested, ...others],
    preferredIds: new Set(suggested.map((m) => m.id)),
    categoryNamesById,
  };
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
    standTypes: state.standTypes,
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

/** Renders canonical stand-type `<option>` elements (`none`, dynamic `standTypes`, `custom`). */
export function renderStandTypeOptions(
  selected: PatchStandType,
  standTypes?: readonly StandTypeRecord[],
): TemplateResult {
  const list = (standTypes && standTypes.length > 0 ? standTypes : DEFAULT_STAND_TYPES).filter(
    (s) => s.showInMicPatch || s.id === selected,
  );
  return html`
    <option value="none" ?selected=${selected === 'none'}>${formatStandTypeLabel('none')}</option>
    ${list.map(
      (st) => html`<option value=${st.id} ?selected=${selected === st.id}>${st.label}</option>`,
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

const SHORT_ISSUE_LABELS: Readonly<Record<PatchValidationCode, string>> = {
  duplicate_mixer_channel: 'Ch collision',
  duplicate_channel_number: 'Duplicate slot',
  duplicate_hop_channel: 'Hop collision',
  device_upstream_cycle: 'Routing cycle',
  mixer_input_overflow: 'Mixer input full',
  mixer_output_overflow: 'Mixer output full',
  hop_channel_overflow: 'Device ch full',
  hop_direction_mismatch: 'Send-only',
  ribbon_phantom_48v: '48V on ribbon!',
  missing_phantom_48v: '48V off',
  unnecessary_phantom_48v: '48V unused',
  connector_mismatch: 'Connector mismatch',
  connector_warning: 'Check connector',
  invalid_shared_stand: 'Bad shared stand',
  cable_too_short: 'Cable too short',
  cable_missing: 'Cable not packed',
  cable_oversized: 'Oversized cable',
  pack_list_shortfall: 'Not on pack list',
};

/** Renders a concise, non-color-reliant inline diagnostic pill for a patch row's errors or warnings. */
export function renderRowIssuePill(
  rowIssues: readonly PatchValidationIssue[],
): TemplateResult | '' {
  const actionable = rowIssues.filter((i) => i.severity === 'error' || i.severity === 'warning');
  if (actionable.length === 0) return '';
  const primary = actionable.find((i) => i.severity === 'error') ?? actionable[0]!;
  const isError = primary.severity === 'error';
  const shortText = SHORT_ISSUE_LABELS[primary.code] ?? primary.code;
  const extra = actionable.length > 1 ? ` +${actionable.length - 1}` : '';
  const fullTitle = actionable.map((i) => i.message).join(' | ');
  return html`<span
    class="row-issue-pill ${isError ? 'error' : 'warning'}"
    title=${fullTitle}
    aria-label=${fullTitle}
    ><span aria-hidden="true">${isError ? '✕' : '⚠'}</span> ${shortText}${extra}</span
  >`;
}

/** Computes the PATCH body for an inline stage/mixer device routing change on an input row. */
export function buildInputDeviceRouteBody(
  devices: readonly EventPatchDevice[],
  patch: EventInputPatch,
  deviceId: string,
  chVal: string,
): UpdateInputPatchInput {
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
): UpdateInputPatchInput {
  const mod = modelId ? modelsById.get(modelId) : undefined;
  const needs48 =
    mod?.specs.phantomPowerRequired === true ||
    mod?.ports.items.some((pt) => pt.phantomPowerRequired === true);
  if (needs48 || mod?.specs.phantomPowerRequired === false) {
    return { gearModelId: modelId, phantom48v: needs48 };
  }
  return { gearModelId: modelId };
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
  return html`<section class="card patch-empty-card">
    <h2 class="patch-empty-title">
      ${canEditPatch ? 'Start Your Event Patch List' : 'No Patch List Configured'}
    </h2>
    <p class="patch-empty-sub">
      ${
        canEditPatch
          ? 'Map stage inputs, stereo pairs, shared stands, multi-hop subsnakes/stageboxes, and output mixes. Single-act gigs start right away, or enable a Festival House Base for multi-act bills.'
          : 'No patch list has been created for this event yet.'
      }
    </p>
    ${
      canEditPatch
        ? html`<div class="patch-empty-actions">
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

/** Groups patch validation issues by `patchId` for a specific act & kind (`input` or `output`). */
export function groupPatchIssuesById(
  issues: readonly PatchValidationIssue[],
  patchKind: 'input' | 'output',
  actId: string,
): Map<string, PatchValidationIssue[]> {
  const byId = new Map<string, PatchValidationIssue[]>();
  for (const iss of issues) {
    if (iss.patchKind !== patchKind || !iss.patchId) continue;
    if (iss.actId && iss.actId !== actId) continue;
    const list = byId.get(iss.patchId) ?? [];
    list.push(iss);
    byId.set(iss.patchId, list);
  }
  return byId;
}

/** Renders the Input Patch section header and add-channel action buttons. */
export function renderInputPatchHeader(p: {
  readonly activeCount: number;
  readonly canEdit: boolean;
  readonly onAddChannel: () => void;
  readonly onAddStereoPair: () => void;
  readonly onAddBlank: () => void;
}): TemplateResult {
  return html`
    <div class="section-head">
      <h2>Input Patch (${p.activeCount} active)</h2>
      ${
        p.canEdit
          ? html`<div class="act-actions">
              <button type="button" class="btn btn-primary btn-sm" @click=${p.onAddChannel}>
                + Add Channel
              </button>
              <button type="button" class="btn btn-sm" @click=${p.onAddStereoPair}>
                + Add Stereo Pair
              </button>
              <button type="button" class="btn btn-sm" @click=${p.onAddBlank}>+ 4 Blank</button>
            </div>`
          : ''
      }
    </div>
  `;
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Typed mutation helpers for `<sm-event-patch-tab>` keeping API choreography
 * separated from Lit template rendering.
 */

import {
  getDeviceChannelCapabilities,
  type Category,
  type EventInputPatch,
  type EventOutputPatch,
  type EventPatchDevice,
  type EventPatchDeviceRole,
  type ItemModel,
} from '@stagemanifest/core';
import type {
  AppStateStore,
  CloneEventActInput,
  CreateEventActInput,
  CreateInputPatchInput,
  CreateOutputPatchInput,
  CreatePatchDeviceInput,
  UpdateEventActInput,
  UpdateInputPatchInput,
  UpdateOutputPatchInput,
  UpdatePatchDeviceInput,
} from '@stagemanifest/state';

/** Filters active catalog models and sorts mixers, stageboxes, and multi-channel snakes/boxes first. */
export function sortPatchDeviceModels(
  models: readonly ItemModel[],
  categories: readonly Category[],
): ItemModel[] {
  const catSchemaById = new Map(categories.map((c) => [c.id, c.specSchemaKey]));
  const isPatchDev = (m: ItemModel): boolean => {
    if (catSchemaById.get(m.categoryId) === 'mixer_interface') return true;
    const inter = m.specs.interconnect;
    return Boolean(
      inter &&
      (inter.endA.form === 'chassis' ||
        inter.endB.form === 'chassis' ||
        inter.endA.connectors.reduce((s, c) => s + c.count, 0) >= 2 ||
        inter.endB.connectors.reduce((s, c) => s + c.count, 0) >= 2),
    );
  };
  return models
    .filter((m) => m.archivedAt === null)
    .sort(
      (a, b) => (isPatchDev(a) ? 0 : 1) - (isPatchDev(b) ? 0 : 1) || a.name.localeCompare(b.name),
    );
}

/** Builds an act-level `replace` or `unused` override DTO from a `festival_base` input row. */
export function buildInputBaseOverrideBody(
  base: EventInputPatch,
  action: 'replace' | 'unused',
): CreateInputPatchInput {
  return {
    channelNumber: base.channelNumber,
    sourceName: base.sourceName,
    gearModelId: base.gearModelId,
    gearOwner: base.gearOwner,
    phantom48v: base.phantom48v,
    standType: base.standType,
    standNote: base.standNote,
    sharedStandWithPatchId: base.sharedStandWithPatchId,
    standOwner: base.standOwner,
    entryDeviceId: base.entryDeviceId,
    entryChannel: base.entryChannel,
    routingHops: base.routingHops,
    mixerDeviceId: base.mixerDeviceId,
    mixerChannel: base.mixerChannel,
    signalType: base.signalType,
    cableModelId: base.cableModelId,
    cableLengthFt: base.cableLengthFt,
    changeoverMode: base.changeoverMode,
    notes: base.notes,
    sortOrder: base.sortOrder,
    basePatchId: base.id,
    overrideAction: action,
  };
}

/** Builds an act-level `replace` or `unused` override DTO from a `festival_base` output row. */
export function buildOutputBaseOverrideBody(
  base: EventOutputPatch,
  action: 'replace' | 'unused',
): CreateOutputPatchInput {
  return {
    outputNumber: base.outputNumber,
    busName: base.busName,
    mixerDeviceId: base.mixerDeviceId,
    mixerOutputLabel: base.mixerOutputLabel,
    routingHops: base.routingHops,
    returnDeviceId: base.returnDeviceId,
    returnChannel: base.returnChannel,
    destinationLabel: base.destinationLabel,
    destinationModelId: base.destinationModelId,
    destinationOwner: base.destinationOwner,
    signalType: base.signalType,
    cableModelId: base.cableModelId,
    cableLengthFt: base.cableLengthFt,
    changeoverMode: base.changeoverMode,
    notes: base.notes,
    sortOrder: base.sortOrder,
    basePatchId: base.id,
    overrideAction: action,
  };
}

/** Creates a quick-imported patch device from an Event Pack List model, wiring CAT boxes into free CAT tails or primary mixer. */
export async function quickImportPatchDevice(
  store: AppStateStore,
  eventId: string,
  devices: readonly EventPatchDevice[],
  pick: { readonly model: ItemModel; readonly role: EventPatchDeviceRole },
  models?: readonly ItemModel[],
): Promise<void> {
  const { model, role } = pick;
  const modelsById = models ? new Map(models.map((m) => [m.id, m])) : undefined;
  const caps = getDeviceChannelCapabilities({ role } as EventPatchDevice, model);
  if (
    role === 'subsnake' &&
    caps.isTrunkLinkDevice &&
    caps.upstreamTrunkSignal === 'audio-analog-cat'
  ) {
    const freeTails = devices.find((d) => {
      if (d.role !== 'subsnake') return false;
      if (devices.some((other) => other.upstreamDeviceId === d.id)) return false;
      const dCaps = getDeviceChannelCapabilities(d, modelsById?.get(d.modelId));
      return dCaps.hasFixedBuiltInTrunk && dCaps.upstreamTrunkSignal === 'audio-analog-cat';
    });
    if (freeTails) {
      await store.patch.createPatchDevice(eventId, {
        role,
        label: model.name,
        modelId: model.id,
        upstreamDeviceId: freeTails.id,
        upstreamStartChannel: caps.maxInputs ? 1 : null,
        upstreamReturnStartChannel: caps.maxOutputs ? 1 : null,
        trunkLengthFt: 50,
      });
      return;
    }
  }
  const mixer = devices.find((d) => d.role === 'mixer') ?? null;
  await store.patch.createPatchDevice(eventId, {
    role,
    label: model.name,
    modelId: model.id,
    upstreamDeviceId: role !== 'mixer' && mixer ? mixer.id : null,
    upstreamStartChannel: role !== 'mixer' && mixer ? 1 : null,
  });
}

/** Builds paired CAT Box + console-end CAT Tails creation DTOs for `savePatchDevice`. */
export function buildPairedCatDevicePayloads(p: {
  readonly boxModel: ItemModel;
  readonly boxLabel: string;
  readonly boxUnitId: string;
  readonly tailsModelId: string;
  readonly tailsLabel: string;
  readonly tailsUnitId: string;
  readonly upstreamDeviceId: string;
  readonly upstreamStartCh: string;
  readonly upstreamReturnCh: string;
  readonly trunkLengthFt: string;
  readonly notes: string;
}): {
  readonly body: CreatePatchDeviceInput;
  readonly companionTailsBody: CreatePatchDeviceInput;
} {
  const boxCaps = getDeviceChannelCapabilities(
    { role: 'subsnake' } as EventPatchDevice,
    p.boxModel,
  );
  const hasUp = Boolean(p.upstreamDeviceId);
  return {
    companionTailsBody: {
      role: 'subsnake',
      label: p.tailsLabel.trim() || `${p.boxLabel.trim()} Tails`,
      modelId: p.tailsModelId,
      assignedUnitId: p.tailsUnitId || null,
      upstreamDeviceId: hasUp ? p.upstreamDeviceId : null,
      upstreamStartChannel: hasUp && p.upstreamStartCh ? Number(p.upstreamStartCh) : null,
      upstreamReturnStartChannel: hasUp && p.upstreamReturnCh ? Number(p.upstreamReturnCh) : null,
      trunkLengthFt: null,
      notes: '',
    },
    body: {
      role: 'subsnake',
      label: p.boxLabel.trim(),
      modelId: p.boxModel.id,
      assignedUnitId: p.boxUnitId || null,
      upstreamDeviceId: null,
      upstreamStartChannel: boxCaps.maxInputs ? 1 : null,
      upstreamReturnStartChannel: boxCaps.maxOutputs ? 1 : null,
      trunkLengthFt: p.trunkLengthFt !== '' ? Number(p.trunkLengthFt) : 50,
      notes: p.notes,
    },
  };
}

/** Saves (creates or updates) a Named Patch Device (or paired CAT Box + Tails) and returns a toast message. */
export async function savePatchDevice(
  store: AppStateStore,
  eventId: string,
  deviceId: string | null,
  body: CreatePatchDeviceInput,
  companionTailsBody?: CreatePatchDeviceInput,
): Promise<string> {
  if (deviceId) {
    await store.patch.updatePatchDevice(eventId, deviceId, body as UpdatePatchDeviceInput);
    return 'Updated patch device';
  }
  if (companionTailsBody) {
    const createdTails = await store.patch.createPatchDevice(eventId, companionTailsBody);
    await store.patch.createPatchDevice(eventId, {
      ...body,
      upstreamDeviceId: createdTails.device.id,
    });
    return 'Added paired CAT Box & CAT Tails';
  }
  await store.patch.createPatchDevice(eventId, body);
  return 'Added patch device';
}

/** Creates, updates, or clones an Event Act and returns `{ actId?, toast }`. */
export async function saveEventAct(
  store: AppStateStore,
  eventId: string,
  editingActId: string | null,
  cloningActId: string | null,
  body: CreateEventActInput,
): Promise<{ readonly selectedActId?: string; readonly toast: string }> {
  if (editingActId) {
    await store.patch.updateEventAct(eventId, editingActId, body as UpdateEventActInput);
    return { toast: 'Updated act' };
  }
  if (cloningActId) {
    const res = await store.patch.cloneEventAct(eventId, cloningActId, body as CloneEventActInput);
    return { selectedActId: res.act.id, toast: `Cloned act "${res.act.name}"` };
  }
  const res = await store.patch.createEventAct(eventId, body);
  return { selectedActId: res.act.id, toast: `Added act "${res.act.name}"` };
}

/** Target payload for destructive patch delete confirmations. */
export interface PendingPatchDelete {
  readonly kind: 'act' | 'device' | 'input' | 'output';
  readonly id: string;
  readonly actId?: string;
  readonly label?: string;
}

/** Returns user-facing confirmation heading, message, and CTA for a pending patch deletion. */
export function getPatchDeleteDialogCopy(target: PendingPatchDelete | null): {
  readonly heading: string;
  readonly message: string;
  readonly confirmLabel: string;
} {
  if (target?.kind === 'act') {
    return {
      heading: 'Delete Act?',
      message: 'Delete this act and all of its input and output patch rows?',
      confirmLabel: 'Delete Act',
    };
  }
  if (target?.kind === 'device') {
    return {
      heading: 'Remove Patch Device?',
      message:
        'Remove this device from the event patch list? Channels routed to it will become unrouted.',
      confirmLabel: 'Remove Device',
    };
  }
  return {
    heading: target?.kind === 'output' ? 'Remove Output Bus?' : 'Remove Input Channel?',
    message: `Remove "${target?.label ?? 'this row'}" from this act's patch list?`,
    confirmLabel: 'Remove',
  };
}

/** Executes a confirmed patch act, device, input, or output deletion and returns toast text. */
export async function executePatchDelete(
  store: AppStateStore,
  eventId: string,
  target: PendingPatchDelete,
): Promise<{ readonly clearedAct: boolean; readonly toast: string }> {
  if (target.kind === 'act') {
    await store.patch.deleteEventAct(eventId, target.id);
    return { clearedAct: true, toast: 'Deleted act' };
  }
  if (target.kind === 'device') {
    await store.patch.deletePatchDevice(eventId, target.id);
    return { clearedAct: false, toast: 'Removed patch device' };
  }
  if (target.kind === 'input' && target.actId) {
    await store.patch.deleteInputPatch(eventId, target.actId, target.id);
    return { clearedAct: false, toast: 'Removed input channel' };
  }
  if (target.kind === 'output' && target.actId) {
    await store.patch.deleteOutputPatch(eventId, target.actId, target.id);
    return { clearedAct: false, toast: 'Removed output bus' };
  }
  return { clearedAct: false, toast: '' };
}

/** Persists secondary Row Details modal updates for either an input or output patch row. */
export async function savePatchRowDetails(
  store: AppStateStore,
  eventId: string,
  actId: string,
  kind: 'input' | 'output',
  patchId: string,
  body: UpdateInputPatchInput | UpdateOutputPatchInput,
): Promise<void> {
  if (kind === 'input') {
    await store.patch.updateInputPatch(eventId, actId, patchId, body as UpdateInputPatchInput);
  } else {
    await store.patch.updateOutputPatch(eventId, actId, patchId, body as UpdateOutputPatchInput);
  }
}

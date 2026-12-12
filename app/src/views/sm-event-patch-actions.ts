// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Typed mutation helpers for `<sm-event-patch-tab>` keeping API choreography
 * separated from Lit template rendering.
 */

import type {
  EventInputPatch,
  EventOutputPatch,
  EventPatchDevice,
  EventPatchDeviceRole,
  ItemModel,
} from '@stagemanifest/core';
import type { StageManifestClient } from '@stagemanifest/state';

/** Builds an act-level `replace` or `unused` override DTO from a `festival_base` row. */
export function buildBaseOverrideBody(
  base: EventInputPatch | EventOutputPatch,
  action: 'replace' | 'unused',
): Record<string, unknown> {
  return { ...base, basePatchId: base.id, overrideAction: action };
}

/** Creates a quick-imported patch device from an Event Pack List model, wiring upstream to primary mixer if present. */
export async function quickImportPatchDevice(
  client: StageManifestClient,
  eventId: string,
  devices: readonly EventPatchDevice[],
  model: ItemModel,
  role: EventPatchDeviceRole,
): Promise<void> {
  const mixer = devices.find((d) => d.role === 'mixer') ?? null;
  await client.createPatchDevice(eventId, {
    role,
    label: model.name,
    modelId: model.id,
    upstreamDeviceId: role !== 'mixer' && mixer ? mixer.id : null,
    upstreamStartChannel: role !== 'mixer' && mixer ? 1 : null,
  });
}

/** Saves (creates or updates) a Named Patch Device and returns a user-facing toast message. */
export async function savePatchDevice(
  client: StageManifestClient,
  eventId: string,
  deviceId: string | null,
  body: Record<string, unknown>,
): Promise<string> {
  if (deviceId) {
    await client.updatePatchDevice(eventId, deviceId, body);
    return 'Updated patch device';
  }
  await client.createPatchDevice(eventId, body);
  return 'Added patch device';
}

/** Creates, updates, or clones an Event Act and returns `{ actId?, toast }`. */
export async function saveEventAct(
  client: StageManifestClient,
  eventId: string,
  editingActId: string | null,
  cloningActId: string | null,
  body: Record<string, unknown>,
): Promise<{ readonly selectedActId?: string; readonly toast: string }> {
  if (editingActId) {
    await client.updateEventAct(eventId, editingActId, body);
    return { toast: 'Updated act' };
  }
  if (cloningActId) {
    const res = await client.cloneEventAct(eventId, cloningActId, body);
    return { selectedActId: res.act.id, toast: `Cloned act "${res.act.name}"` };
  }
  const res = await client.createEventAct(eventId, body);
  return { selectedActId: res.act.id, toast: `Added act "${res.act.name}"` };
}

/** Persists secondary Row Details modal updates for either an input or output patch row. */
export async function savePatchRowDetails(
  client: StageManifestClient,
  eventId: string,
  actId: string,
  kind: 'input' | 'output',
  patchId: string,
  body: Record<string, unknown>,
): Promise<void> {
  if (kind === 'input') {
    await client.updateInputPatch(eventId, actId, patchId, body);
  } else {
    await client.updateOutputPatch(eventId, actId, patchId, body);
  }
}

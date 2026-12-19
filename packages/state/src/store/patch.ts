// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Store-scoped event patch-list actions. */

import type {
  EventAct,
  EventInputPatch,
  EventItem,
  EventOutputPatch,
  EventPatchDevice,
  EventPatchSheetPayload,
} from '@stagemanifest/core';
import type {
  CloneEventActInput,
  CreateEventActInput,
  CreateInputPatchInput,
  CreateOutputPatchInput,
  CreatePatchDeviceInput,
  UpdateEventActInput,
  UpdateInputPatchInput,
  UpdateOutputPatchInput,
  UpdatePatchDeviceInput,
} from '../api-requests.js';
import type { StoreDomainContext } from './context.js';

/** Domain facade for event patch sheets, acts, multi-hop devices, and I/O rows. */
export class StorePatchActions {
  private readonly ctx: StoreDomainContext;

  constructor(ctx: StoreDomainContext) {
    this.ctx = ctx;
  }

  public getEventPatchSheet(eventId: string): Promise<EventPatchSheetPayload> {
    return this.ctx.client.patch.getEventPatchSheet(eventId);
  }

  public async syncEventPatchRollup(
    eventId: string,
    items: readonly {
      readonly modelId: string;
      readonly quantityToAdd: number;
      readonly notes?: string;
    }[],
  ): Promise<{
    readonly syncedCount: number;
    readonly synced: readonly { readonly modelId: string; readonly addedQty: number }[];
    readonly items: readonly EventItem[];
  }> {
    const res = await this.ctx.client.patch.syncEventPatchRollup(eventId, items);
    await this.ctx.refresh('events');
    return res;
  }

  public createEventAct(
    eventId: string,
    body: CreateEventActInput,
  ): Promise<{ readonly act: EventAct }> {
    return this.ctx.client.patch.createEventAct(eventId, body);
  }

  public updateEventAct(
    eventId: string,
    actId: string,
    body: UpdateEventActInput,
  ): Promise<{ readonly act: EventAct }> {
    return this.ctx.client.patch.updateEventAct(eventId, actId, body);
  }

  public deleteEventAct(eventId: string, actId: string): Promise<void> {
    return this.ctx.client.patch.deleteEventAct(eventId, actId);
  }

  public cloneEventAct(
    eventId: string,
    actId: string,
    body: CloneEventActInput = {},
  ): Promise<{ readonly act: EventAct }> {
    return this.ctx.client.patch.cloneEventAct(eventId, actId, body);
  }

  public createPatchDevice(
    eventId: string,
    body: CreatePatchDeviceInput,
  ): Promise<{ readonly device: EventPatchDevice }> {
    return this.ctx.client.patch.createPatchDevice(eventId, body);
  }

  public updatePatchDevice(
    eventId: string,
    deviceId: string,
    body: UpdatePatchDeviceInput,
  ): Promise<{ readonly device: EventPatchDevice }> {
    return this.ctx.client.patch.updatePatchDevice(eventId, deviceId, body);
  }

  public deletePatchDevice(eventId: string, deviceId: string): Promise<void> {
    return this.ctx.client.patch.deletePatchDevice(eventId, deviceId);
  }

  public createInputPatch(
    eventId: string,
    actId: string,
    body: CreateInputPatchInput,
  ): Promise<{ readonly patch: EventInputPatch; readonly patches: readonly EventInputPatch[] }> {
    return this.ctx.client.patch.createInputPatch(eventId, actId, body);
  }

  public updateInputPatch(
    eventId: string,
    actId: string,
    patchId: string,
    body: UpdateInputPatchInput,
  ): Promise<{ readonly patch: EventInputPatch }> {
    return this.ctx.client.patch.updateInputPatch(eventId, actId, patchId, body);
  }

  public deleteInputPatch(eventId: string, actId: string, patchId: string): Promise<void> {
    return this.ctx.client.patch.deleteInputPatch(eventId, actId, patchId);
  }

  public createOutputPatch(
    eventId: string,
    actId: string,
    body: CreateOutputPatchInput,
  ): Promise<{ readonly patch: EventOutputPatch; readonly patches: readonly EventOutputPatch[] }> {
    return this.ctx.client.patch.createOutputPatch(eventId, actId, body);
  }

  public updateOutputPatch(
    eventId: string,
    actId: string,
    patchId: string,
    body: UpdateOutputPatchInput,
  ): Promise<{ readonly patch: EventOutputPatch }> {
    return this.ctx.client.patch.updateOutputPatch(eventId, actId, patchId, body);
  }

  public deleteOutputPatch(eventId: string, actId: string, patchId: string): Promise<void> {
    return this.ctx.client.patch.deleteOutputPatch(eventId, actId, patchId);
  }
}

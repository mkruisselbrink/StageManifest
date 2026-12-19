// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Event patch-list acts, multi-hop devices, input/output patch rows, and rollup endpoints. */

import type {
  EventAct,
  EventInputPatch,
  EventItem,
  EventOutputPatch,
  EventPatchDevice,
  EventPatchRollup,
  EventPatchSheetPayload,
  PatchValidationIssue,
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
import type { ApiTransport } from './transport.js';

/** Composed event patch-list API client. */
export class PatchApi {
  private readonly transport: ApiTransport;

  constructor(transport: ApiTransport) {
    this.transport = transport;
  }

  public getEventPatchSheet(eventId: string): Promise<EventPatchSheetPayload> {
    return this.transport.request('GET', `/api/events/${encodeURIComponent(eventId)}/patch-sheet`);
  }

  public getEventPatchRollup(eventId: string): Promise<{
    readonly rollup: EventPatchRollup;
    readonly validation: readonly PatchValidationIssue[];
  }> {
    return this.transport.request('GET', `/api/events/${encodeURIComponent(eventId)}/patch-rollup`);
  }

  public syncEventPatchRollup(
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
    return this.transport.request(
      'POST',
      `/api/events/${encodeURIComponent(eventId)}/patch-rollup/sync`,
      { items },
    );
  }

  public createEventAct(
    eventId: string,
    body: CreateEventActInput,
  ): Promise<{ readonly act: EventAct }> {
    return this.transport.request('POST', `/api/events/${encodeURIComponent(eventId)}/acts`, body);
  }

  public updateEventAct(
    eventId: string,
    actId: string,
    body: UpdateEventActInput,
  ): Promise<{ readonly act: EventAct }> {
    return this.transport.request(
      'PATCH',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}`,
      body,
    );
  }

  public deleteEventAct(eventId: string, actId: string): Promise<void> {
    return this.transport.request(
      'DELETE',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}`,
    );
  }

  public cloneEventAct(
    eventId: string,
    actId: string,
    body: CloneEventActInput = {},
  ): Promise<{ readonly act: EventAct }> {
    return this.transport.request(
      'POST',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}/clone`,
      body,
    );
  }

  public createPatchDevice(
    eventId: string,
    body: CreatePatchDeviceInput,
  ): Promise<{ readonly device: EventPatchDevice }> {
    return this.transport.request(
      'POST',
      `/api/events/${encodeURIComponent(eventId)}/patch-devices`,
      body,
    );
  }

  public updatePatchDevice(
    eventId: string,
    deviceId: string,
    body: UpdatePatchDeviceInput,
  ): Promise<{ readonly device: EventPatchDevice }> {
    return this.transport.request(
      'PATCH',
      `/api/events/${encodeURIComponent(eventId)}/patch-devices/${encodeURIComponent(deviceId)}`,
      body,
    );
  }

  public deletePatchDevice(eventId: string, deviceId: string): Promise<void> {
    return this.transport.request(
      'DELETE',
      `/api/events/${encodeURIComponent(eventId)}/patch-devices/${encodeURIComponent(deviceId)}`,
    );
  }

  public createInputPatch(
    eventId: string,
    actId: string,
    body: CreateInputPatchInput,
  ): Promise<{ readonly patch: EventInputPatch; readonly patches: readonly EventInputPatch[] }> {
    return this.transport.request(
      'POST',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}/inputs`,
      body,
    );
  }

  public updateInputPatch(
    eventId: string,
    actId: string,
    patchId: string,
    body: UpdateInputPatchInput,
  ): Promise<{ readonly patch: EventInputPatch }> {
    return this.transport.request(
      'PATCH',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}/inputs/${encodeURIComponent(patchId)}`,
      body,
    );
  }

  public deleteInputPatch(eventId: string, actId: string, patchId: string): Promise<void> {
    return this.transport.request(
      'DELETE',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}/inputs/${encodeURIComponent(patchId)}`,
    );
  }

  public createOutputPatch(
    eventId: string,
    actId: string,
    body: CreateOutputPatchInput,
  ): Promise<{ readonly patch: EventOutputPatch; readonly patches: readonly EventOutputPatch[] }> {
    return this.transport.request(
      'POST',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}/outputs`,
      body,
    );
  }

  public updateOutputPatch(
    eventId: string,
    actId: string,
    patchId: string,
    body: UpdateOutputPatchInput,
  ): Promise<{ readonly patch: EventOutputPatch }> {
    return this.transport.request(
      'PATCH',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}/outputs/${encodeURIComponent(patchId)}`,
      body,
    );
  }

  public deleteOutputPatch(eventId: string, actId: string, patchId: string): Promise<void> {
    return this.transport.request(
      'DELETE',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}/outputs/${encodeURIComponent(patchId)}`,
    );
  }
}

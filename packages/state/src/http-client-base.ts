// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Base HTTP transport handling credentials, CSRF headers, 401 callbacks, and error envelopes. */

import type {
  ApiTokenSummary,
  ConnectorTypeRecord,
  EventAct,
  EventInputPatch,
  EventItem,
  EventOutputPatch,
  EventPatchDevice,
  EventPatchRollup,
  EventPatchSheetPayload,
  PatchValidationIssue,
  SignalTypeRecord,
  StandTypeRecord,
  TokenScope,
  UserSummary,
  WirelessFamilyRecord,
} from '@stagemanifest/core';
import type { AuthMeResponse } from './api-types.js';
import { ApiTransport } from './api/transport.js';

/** Low-level auth, taxonomy-registry, and event-patch methods extended by `StageManifestClient`. */
export class ApiTransportBase extends ApiTransport {
  // Auth & Tokens
  public getMe(): Promise<AuthMeResponse> {
    return this.request<AuthMeResponse>('GET', '/api/auth/me');
  }
  public login(email: string, password: string): Promise<{ readonly user: UserSummary }> {
    return this.request('POST', '/api/auth/login', { email, password });
  }
  public logout(): Promise<void> {
    return this.request('POST', '/api/auth/logout');
  }
  public changePassword(currentPassword: string, newPassword: string): Promise<void> {
    return this.request('POST', '/api/auth/password', { currentPassword, newPassword });
  }
  public listTokens(): Promise<{ readonly tokens: readonly ApiTokenSummary[] }> {
    return this.request('GET', '/api/tokens');
  }
  public createToken(input: {
    readonly name: string;
    readonly scopes: readonly TokenScope[];
    readonly expiresAt?: string | null;
  }): Promise<{ readonly id: string; readonly token: string; readonly tokenPrefix: string }> {
    return this.request('POST', '/api/tokens', input);
  }
  public revokeToken(id: string): Promise<void> {
    return this.request('DELETE', `/api/tokens/${encodeURIComponent(id)}`);
  }

  // Interconnect Signal & Connector Registries
  public listSignalTypes(): Promise<{ readonly signalTypes: readonly SignalTypeRecord[] }> {
    return this.request('GET', '/api/signal-types');
  }
  public createSignalType(
    body: Record<string, unknown>,
  ): Promise<{ readonly signalType: SignalTypeRecord }> {
    return this.request('POST', '/api/signal-types', body);
  }
  public updateSignalType(
    id: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly signalType: SignalTypeRecord }> {
    return this.request('PATCH', `/api/signal-types/${encodeURIComponent(id)}`, body);
  }
  public deleteSignalType(id: string): Promise<void> {
    return this.request('DELETE', `/api/signal-types/${encodeURIComponent(id)}`);
  }
  public listConnectorTypes(): Promise<{
    readonly connectorTypes: readonly ConnectorTypeRecord[];
  }> {
    return this.request('GET', '/api/connector-types');
  }
  public createConnectorType(
    body: Record<string, unknown>,
  ): Promise<{ readonly connectorType: ConnectorTypeRecord }> {
    return this.request('POST', '/api/connector-types', body);
  }
  public updateConnectorType(
    id: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly connectorType: ConnectorTypeRecord }> {
    return this.request('PATCH', `/api/connector-types/${encodeURIComponent(id)}`, body);
  }
  public deleteConnectorType(id: string): Promise<void> {
    return this.request('DELETE', `/api/connector-types/${encodeURIComponent(id)}`);
  }
  public listStandTypes(): Promise<{ readonly standTypes: readonly StandTypeRecord[] }> {
    return this.request('GET', '/api/stand-types');
  }
  public createStandType(
    body: Record<string, unknown>,
  ): Promise<{ readonly standType: StandTypeRecord }> {
    return this.request('POST', '/api/stand-types', body);
  }
  public updateStandType(
    id: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly standType: StandTypeRecord }> {
    return this.request('PATCH', `/api/stand-types/${encodeURIComponent(id)}`, body);
  }
  public deleteStandType(id: string): Promise<void> {
    return this.request('DELETE', `/api/stand-types/${encodeURIComponent(id)}`);
  }
  public listWirelessFamilies(): Promise<{
    readonly wirelessFamilies: readonly WirelessFamilyRecord[];
  }> {
    return this.request('GET', '/api/wireless-families');
  }
  public createWirelessFamily(
    body: Record<string, unknown>,
  ): Promise<{ readonly wirelessFamily: WirelessFamilyRecord }> {
    return this.request('POST', '/api/wireless-families', body);
  }
  public updateWirelessFamily(
    id: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly wirelessFamily: WirelessFamilyRecord }> {
    return this.request('PATCH', `/api/wireless-families/${encodeURIComponent(id)}`, body);
  }
  public deleteWirelessFamily(id: string): Promise<void> {
    return this.request('DELETE', `/api/wireless-families/${encodeURIComponent(id)}`);
  }

  // Event Patch Lists (Acts, Multi-Hop Devices, Inputs, Outputs, Rollup & Sync)
  public getEventPatchSheet(eventId: string): Promise<EventPatchSheetPayload> {
    return this.request('GET', `/api/events/${encodeURIComponent(eventId)}/patch-sheet`);
  }
  public getEventPatchRollup(eventId: string): Promise<{
    readonly rollup: EventPatchRollup;
    readonly validation: readonly PatchValidationIssue[];
  }> {
    return this.request('GET', `/api/events/${encodeURIComponent(eventId)}/patch-rollup`);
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
    return this.request('POST', `/api/events/${encodeURIComponent(eventId)}/patch-rollup/sync`, {
      items,
    });
  }
  public createEventAct(
    eventId: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly act: EventAct }> {
    return this.request('POST', `/api/events/${encodeURIComponent(eventId)}/acts`, body);
  }
  public updateEventAct(
    eventId: string,
    actId: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly act: EventAct }> {
    return this.request(
      'PATCH',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}`,
      body,
    );
  }
  public deleteEventAct(eventId: string, actId: string): Promise<void> {
    return this.request(
      'DELETE',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}`,
    );
  }
  public cloneEventAct(
    eventId: string,
    actId: string,
    body: Record<string, unknown> = {},
  ): Promise<{ readonly act: EventAct }> {
    return this.request(
      'POST',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}/clone`,
      body,
    );
  }
  public createPatchDevice(
    eventId: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly device: EventPatchDevice }> {
    return this.request('POST', `/api/events/${encodeURIComponent(eventId)}/patch-devices`, body);
  }
  public updatePatchDevice(
    eventId: string,
    deviceId: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly device: EventPatchDevice }> {
    return this.request(
      'PATCH',
      `/api/events/${encodeURIComponent(eventId)}/patch-devices/${encodeURIComponent(deviceId)}`,
      body,
    );
  }
  public deletePatchDevice(eventId: string, deviceId: string): Promise<void> {
    return this.request(
      'DELETE',
      `/api/events/${encodeURIComponent(eventId)}/patch-devices/${encodeURIComponent(deviceId)}`,
    );
  }
  public createInputPatch(
    eventId: string,
    actId: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly patch: EventInputPatch; readonly patches: readonly EventInputPatch[] }> {
    return this.request(
      'POST',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}/inputs`,
      body,
    );
  }
  public updateInputPatch(
    eventId: string,
    actId: string,
    patchId: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly patch: EventInputPatch }> {
    return this.request(
      'PATCH',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}/inputs/${encodeURIComponent(patchId)}`,
      body,
    );
  }
  public deleteInputPatch(eventId: string, actId: string, patchId: string): Promise<void> {
    return this.request(
      'DELETE',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}/inputs/${encodeURIComponent(patchId)}`,
    );
  }
  public createOutputPatch(
    eventId: string,
    actId: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly patch: EventOutputPatch; readonly patches: readonly EventOutputPatch[] }> {
    return this.request(
      'POST',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}/outputs`,
      body,
    );
  }
  public updateOutputPatch(
    eventId: string,
    actId: string,
    patchId: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly patch: EventOutputPatch }> {
    return this.request(
      'PATCH',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}/outputs/${encodeURIComponent(patchId)}`,
      body,
    );
  }
  public deleteOutputPatch(eventId: string, actId: string, patchId: string): Promise<void> {
    return this.request(
      'DELETE',
      `/api/events/${encodeURIComponent(eventId)}/acts/${encodeURIComponent(actId)}/outputs/${encodeURIComponent(patchId)}`,
    );
  }
}

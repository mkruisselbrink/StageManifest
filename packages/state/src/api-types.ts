// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared HTTP client error and response DTO types for `@stagemanifest/state`.
 */

import type {
  AssetUnit,
  Attachment,
  BulkStock,
  Category,
  DerivedUnitLocation,
  EffectiveStagePlot,
  EventAct,
  EventContainerOverride,
  EventInputPatch,
  EventItem,
  EventOutputPatch,
  EventPatchDevice,
  EventRequirementOverride,
  EventStagePlot,
  EventStagePlotVerification,
  EventUnitAssignment,
  ItemModel,
  Location,
  StageEvent,
  UnitIssue,
  UserSummary,
} from '@stagemanifest/core';

/** Typed HTTP error thrown when a StageManifest API call returns a non-2xx status. */
export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** Response from `GET /api/auth/me`. */
export interface AuthMeResponse {
  readonly authenticated: boolean;
  readonly hasUsers: boolean;
  readonly user?: UserSummary;
  readonly instanceCurrency: string;
  readonly instanceTimezone: string;
  readonly companyName?: string | null;
}

/** Cost-free read-only venue event bundle returned by `GET /api/offline/event-bundle/:eventId`. */
export interface OfflineEventBundle {
  readonly syncedAt: string;
  readonly instanceTimezone?: string;
  readonly event: StageEvent;
  readonly items: readonly EventItem[];
  readonly assignments: readonly EventUnitAssignment[];
  readonly containerOverrides: readonly EventContainerOverride[];
  readonly waivers: readonly EventRequirementOverride[];
  readonly models: readonly ItemModel[];
  readonly units: readonly AssetUnit[];
  readonly categories: readonly Category[];
  readonly locations?: readonly Location[];
  readonly bulkStock?: readonly BulkStock[];
  readonly issues?: readonly UnitIssue[];
  readonly attachments: readonly Attachment[];
  readonly acts?: readonly EventAct[];
  readonly patchDevices?: readonly EventPatchDevice[];
  readonly inputPatches?: readonly EventInputPatch[];
  readonly outputPatches?: readonly EventOutputPatch[];
  readonly stagePlots?: readonly EventStagePlot[];
}

/** Summary of Stage Plot verification returned alongside `GET /api/events/:id/readiness`. */
export interface EventReadinessStagePlotSummary {
  readonly plotCount: number;
  readonly circuitCount: number;
  readonly runCount: number;
  readonly errorCount: number;
  readonly warningCount: number;
}

/** Full Stage Plots response returned by `GET /api/events/:id/stage-plots`. */
export interface EventStagePlotsResponse {
  readonly acts: readonly EventAct[];
  readonly plots: readonly EventStagePlot[];
  readonly effectivePlots: readonly EffectiveStagePlot[];
  readonly verification: EventStagePlotVerification;
}

/** Summary of Patch List readiness handoff returned alongside `GET /api/events/:id/readiness`. */
export interface EventReadinessPatchSummary {
  readonly actCount: number;
  readonly deviceCount: number;
  readonly totalCableRuns: number;
  readonly errorCount: number;
  readonly warningCount: number;
  readonly supersededCableKinds: readonly string[];
}

/** Full event detail response from `GET /api/events/:id`. */
export interface EventDetailResponse {
  readonly event: StageEvent;
  readonly items: readonly EventItem[];
  readonly assignments: readonly EventUnitAssignment[];
  readonly containerOverrides: readonly EventContainerOverride[];
  readonly waivers: readonly EventRequirementOverride[];
}

/** Unit detail response from `GET /api/units/:id`. */
export interface UnitDetailResponse {
  readonly unit: AssetUnit;
  readonly locationState: DerivedUnitLocation;
  readonly children: readonly AssetUnit[];
  readonly issues: readonly UnitIssue[];
  readonly attachments: readonly Attachment[];
  readonly assignments: readonly EventUnitAssignment[];
}

/** Model detail response from `GET /api/models/:id`. */
export interface ModelDetailResponse {
  readonly model: ItemModel;
  readonly units: readonly AssetUnit[];
  readonly attachments: readonly Attachment[];
}

/** Options for constructing `StageManifestClient`. */
export interface ClientOptions {
  readonly baseUrl?: string;
  readonly fetchImpl?: typeof fetch;
  readonly onUnauthorized?: () => void;
}

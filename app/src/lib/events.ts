// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shared typed `sm-*` custom event map and dispatcher backed by `HTMLElementEventMap`. */

import type {
  AcousticProfileSummary,
  AssetUnit,
  AttachmentKind,
  Category,
  EmbedReadinessStatus,
  EmbeddedDocumentRecord,
  EmbeddedDocumentSummaryResponse,
  EventStatus,
  EventUnitAssignment,
  HostAssetDescriptor,
  InterconnectSpec,
  InternalProvision,
  ModelCapability,
  ModelPort,
  ModelRequirement,
  ParsedScannedCode,
  SpecCustomValue,
  UnitStatus,
} from '@stagemanifest/core';
import type { ThemeMode } from '@stagemanifest/state';
import type { SmToastDetail } from './toast.js';

/** Pending Pack & Return assignment override prompt payload. */
export interface SmPendingPackOverride {
  readonly code:
    'blocking_issue_override_required' | 'conflict_override_required' | 'unplanned_unit_scan';
  readonly message: string;
  readonly unitId: string;
  readonly assignmentId?: string;
  readonly eventItemId?: string;
  readonly overrideBlockingIssue?: boolean;
  readonly overrideConflict?: boolean;
  readonly allowAutoGrow?: boolean;
}

/** Full map of typed `sm-*` custom events dispatched across `@stagemanifest/ui` and `@stagemanifest/app`. */
export interface SmEventMap {
  'sm-toast': CustomEvent<SmToastDetail>;
  'sm-dismiss': CustomEvent<void>;
  'sm-modal-open': CustomEvent<void>;
  'sm-modals-close': CustomEvent<void>;
  'sm-close': CustomEvent<void>;
  'sm-close-modals': CustomEvent<void>;
  'sm-close-transition': CustomEvent<void>;
  'sm-close-override': CustomEvent<void>;
  'sm-close-revert': CustomEvent<void>;
  'sm-close-cancel-event': CustomEvent<void>;
  'sm-cancel': CustomEvent<void>;
  'sm-cancel-delete': CustomEvent<void>;
  'sm-cancel-edit': CustomEvent<void>;
  'sm-confirm': CustomEvent<void>;
  'sm-confirm-delete': CustomEvent<void>;
  'sm-confirm-retire': CustomEvent<void>;
  'sm-confirm-revert': CustomEvent<void>;
  'sm-confirm-cancel-event': CustomEvent<void>;
  'sm-confirm-transition': CustomEvent<{
    readonly targetStatus: EventStatus | null;
    readonly markUnreturnedMissing: boolean;
    readonly deductUnreturnedBulk: boolean;
  }>;
  'sm-confirm-override': CustomEvent<SmPendingPackOverride | null>;
  'sm-applied': CustomEvent<void>;
  'sm-clear-selection': CustomEvent<void>;
  'sm-dirty': CustomEvent<void>;
  'sm-start-edit': CustomEvent<void>;
  'sm-login': CustomEvent<{ readonly email: string; readonly password: string }>;
  'sm-logout': CustomEvent<void>;
  'sm-navigate': CustomEvent<{ readonly path: string }>;
  'sm-theme-toggle': CustomEvent<{ readonly theme: ThemeMode }>;
  'sm-theme-change': CustomEvent<{ readonly theme: ThemeMode }>;
  'sm-help-hover': CustomEvent<void>;
  'sm-help-open': CustomEvent<void>;
  'sm-mobile-close': CustomEvent<void>;
  'sm-scan': CustomEvent<ParsedScannedCode>;
  'sm-change': CustomEvent<{
    readonly value?: string | null;
    readonly values?: readonly string[];
    readonly cents?: number | null;
    readonly grams?: number | null;
    readonly interconnect?: InterconnectSpec;
  }>;
  'sm-create': CustomEvent<{ readonly name: string }>;
  'sm-batch-move': CustomEvent<{
    readonly mode: 'location' | 'container';
    readonly targetId: string;
  }>;
  'sm-open-event': CustomEvent<{ readonly eventId: string }>;
  'sm-event-created': CustomEvent<{ readonly eventId: string }>;
  'sm-event-updated': CustomEvent<void>;
  'sm-event-refresh': CustomEvent<{ readonly packOnly?: boolean } | undefined>;
  'sm-back': CustomEvent<void>;
  'sm-back-events': CustomEvent<void>;
  'sm-edit': CustomEvent<void>;
  'sm-print': CustomEvent<void>;
  'sm-print-advancing': CustomEvent<{
    readonly includePlot: boolean;
    readonly includePower: boolean;
    readonly includePatch: boolean;
    readonly actId?: string;
  }>;
  'sm-import-wss': CustomEvent<{ readonly event: Event } | undefined>;
  'sm-export-wss': CustomEvent<void>;
  'sm-toggle-pin': CustomEvent<void>;
  'sm-refresh-pin': CustomEvent<void>;
  'sm-open-advancing': CustomEvent<void>;
  'sm-open-share': CustomEvent<void>;
  'sm-open-tab': CustomEvent<{ readonly tab: 'overview' | 'units' | 'specs' | 'files' }>;
  'sm-tab-change': CustomEvent<{ readonly tab: string }>;
  'sm-open-stage-plot-tab': CustomEvent<void>;
  'sm-embed-saved': CustomEvent<{
    readonly document: EmbeddedDocumentRecord;
    readonly readiness: EmbedReadinessStatus;
  }>;
  'sm-embed-summary-updated': CustomEvent<{
    readonly document: EmbeddedDocumentSummaryResponse;
    readonly readiness: EmbedReadinessStatus;
  }>;
  'sm-embed-dirty-changed': CustomEvent<{ readonly dirty: boolean }>;
  'sm-embed-asset-uploaded': CustomEvent<{ readonly asset: HostAssetDescriptor }>;
  'sm-request-remove-item': CustomEvent<{ readonly itemId: string }>;
  'sm-pack-assign': CustomEvent<{ readonly unitId: string; readonly eventItemId: string }>;
  'sm-pack-batch': CustomEvent<{
    readonly containerUnitId: string;
    readonly assignments: readonly EventUnitAssignment[];
  }>;
  'sm-return-batch': CustomEvent<{
    readonly containerUnitId: string;
    readonly assignments: readonly EventUnitAssignment[];
  }>;
  'sm-pack-toggle': CustomEvent<{
    readonly unitId: string;
    readonly assignmentId: string;
    readonly packed: boolean;
  }>;
  'sm-return-toggle': CustomEvent<{
    readonly assignmentId: string;
    readonly returned: boolean;
  }>;
  'sm-unassign': CustomEvent<{ readonly assignmentId: string }>;
  'sm-report-unit-issue': CustomEvent<{ readonly unitId: string; readonly label: string }>;
  'sm-stage-plot-saved': CustomEvent<void>;
  'sm-unit-created': CustomEvent<void>;
  'sm-unit-saved': CustomEvent<{ readonly unit?: AssetUnit }>;
  'sm-unit-refresh': CustomEvent<void>;
  'sm-request-add-unit': CustomEvent<void>;
  'sm-model-saved': CustomEvent<void>;
  'sm-issue-resolved': CustomEvent<void>;
  'sm-ports-change': CustomEvent<{ readonly ports: readonly ModelPort[] }>;
  'sm-custom-change': CustomEvent<{ readonly custom: Readonly<Record<string, SpecCustomValue>> }>;
  'sm-reqs-change': CustomEvent<{ readonly requirements: readonly ModelRequirement[] }>;
  'sm-provides-change': CustomEvent<{
    readonly provides: readonly ModelCapability[];
    readonly providesInternally: readonly InternalProvision[];
  }>;
  'sm-apply-specs': CustomEvent<AcousticProfileSummary>;
  'sm-facets-change': CustomEvent<Record<string, unknown>>;
  'sm-reclassify': CustomEvent<{ readonly attachmentId: string; readonly kind: AttachmentKind }>;
  'sm-delete': CustomEvent<{ readonly attachmentId: string }>;
  'sm-upload': CustomEvent<{
    readonly kind: AttachmentKind;
    readonly filename: string;
    readonly data: Uint8Array;
    readonly contentType: string;
  }>;
  'sm-creations-loaded': CustomEvent<{ readonly count: number }>;
}

/** Any `sm-*` custom event name registered in {@link SmEventMap}. */
export type SmEventName = keyof SmEventMap;

/** Extracts the `detail` payload type for `K` from {@link SmEventMap}. */
export type SmEventDetail<K extends SmEventName> =
  SmEventMap[K] extends CustomEvent<infer D> ? D : never;

/** Typed bound emitter callback signature compatible with {@link emitSmEvent}. */
export type SmEmitFn = <K extends SmEventName>(
  name: K,
  ...args: void extends SmEventDetail<K>
    ? [detail?: SmEventDetail<K>]
    : undefined extends SmEventDetail<K>
      ? [detail?: SmEventDetail<K>]
      : [detail: SmEventDetail<K>]
) => void;

/** Dispatches a composed, bubbling, strongly typed `sm-*` custom event from `host`. */
export function emitSmEvent<K extends SmEventName>(
  host: EventTarget,
  name: K,
  ...args: void extends SmEventDetail<K>
    ? [detail?: SmEventDetail<K>]
    : undefined extends SmEventDetail<K>
      ? [detail?: SmEventDetail<K>]
      : [detail: SmEventDetail<K>]
): void {
  const detail = args[0];
  host.dispatchEvent(
    new CustomEvent(name, {
      ...(detail !== undefined ? { detail } : {}),
      bubbles: true,
      composed: true,
    }),
  );
}

export type { Category, UnitStatus };

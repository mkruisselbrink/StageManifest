// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Typed `HTMLElementEventMap` augmentations for composed `sm-*` custom events
 * dispatched across `@stagemanifest/ui` and `@stagemanifest/app`.
 */

import type {
  AssetUnit,
  AttachmentKind,
  BulkStock,
  EventPatchSheetPayload,
  EventStagePlot,
  InternalProvision,
  ItemModel,
  ModelCapability,
  ModelPort,
  ModelRequirement,
  ParsedScannedCode,
} from '@stagemanifest/core';
import type { EventStagePlotsResponse, ThemeMode } from '@stagemanifest/state';
import type { SmToastDetail } from './toast.js';

declare global {
  interface HTMLElementEventMap {
    'sm-toast': CustomEvent<SmToastDetail>;
    'sm-dismiss': CustomEvent<void>;
    'sm-modal-open': CustomEvent<void>;
    'sm-modals-close': CustomEvent<void>;
    'sm-close': CustomEvent<void>;
    'sm-cancel': CustomEvent<void>;
    'sm-confirm': CustomEvent<void>;
    'sm-applied': CustomEvent<void>;
    'sm-dirty': CustomEvent<{ readonly dirty: boolean }>;
    'sm-login': CustomEvent<{ readonly email: string; readonly password: string }>;
    'sm-logout': CustomEvent<void>;
    'sm-navigate': CustomEvent<{ readonly path: string }>;
    'sm-theme-toggle': CustomEvent<{ readonly theme: ThemeMode }>;
    'sm-theme-change': CustomEvent<{ readonly theme: ThemeMode }>;
    'sm-help-hover': CustomEvent<void>;
    'sm-help-open': CustomEvent<void>;
    'sm-mobile-close': CustomEvent<void>;
    'sm-scan': CustomEvent<ParsedScannedCode>;
    'sm-open-event': CustomEvent<{ readonly eventId: string }>;
    'sm-event-created': CustomEvent<{ readonly eventId: string }>;
    'sm-event-updated': CustomEvent<void>;
    'sm-event-refresh': CustomEvent<{ readonly packOnly?: boolean } | undefined>;
    'sm-back-events': CustomEvent<void>;
    'sm-open-patch-tab': CustomEvent<void>;
    'sm-patch-sheet-loaded': CustomEvent<{
      readonly sheet: EventPatchSheetPayload;
      readonly selectedActId: string;
    }>;
    'sm-stage-plot-saved': CustomEvent<EventStagePlotsResponse>;
    'sm-stage-plot-reload': CustomEvent<void>;
    'sm-update-draft': CustomEvent<{
      readonly mutator: (p: EventStagePlot) => EventStagePlot;
      readonly coalesceKey?: string;
    }>;
    'sm-unit-created': CustomEvent<{ readonly unit: AssetUnit; readonly keepOpen?: boolean }>;
    'sm-unit-saved': CustomEvent<{ readonly unit: AssetUnit }>;
    'sm-unit-refresh': CustomEvent<void>;
    'sm-model-saved': CustomEvent<{
      readonly model: ItemModel;
      readonly initialUnit?: AssetUnit;
      readonly initialBulk?: BulkStock;
    }>;
    'sm-issue-resolved': CustomEvent<void>;
    'sm-ports-change': CustomEvent<{ readonly ports: readonly ModelPort[] }>;
    'sm-reqs-change': CustomEvent<{ readonly requirements: readonly ModelRequirement[] }>;
    'sm-provides-change': CustomEvent<{
      readonly provides: readonly ModelCapability[];
      readonly providesInternally: readonly InternalProvision[];
    }>;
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
}

export {};

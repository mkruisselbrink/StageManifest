// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Structured port, requirement, capability, and internal container satisfaction types.
 */

import type { ModelPort } from 'stagebus/interconnect';

export type { ModelPort };

/** Cable, power, stand, battery, or mate requirement declared per unit of an `ItemModel`. */
export interface ModelRequirement {
  /** Logical requirement kind from the canonical vocabulary (e.g. `'xlr-cable'`, `'iec-c13-power'`). */
  readonly kind: string;
  /** Human-readable label shown in the Event Readiness panel. */
  readonly label?: string;
  /** Quantity required per 1 unit of this model (must be >= 1). */
  readonly quantity: number;
  /** If true, satisfied automatically when mounted inside a container providing `kind` internally. */
  readonly satisfiableInternally?: boolean;
}

/** Capability provided per 1 unit of an `ItemModel` to satisfy event requirements. */
export interface ModelCapability {
  /** Primary canonical requirement kind provided (e.g. `'xlr-cable'`, `'cat-box-send'`). */
  readonly kind: string;
  /** Optional additional requirement kinds this item can satisfy (allocated via exact max-flow). */
  readonly satisfiesKinds?: readonly string[];
  /** Capacity provided per 1 unit of this model (e.g. `1` for an XLR cable, `6` for a power strip). */
  readonly capacity: number;
}

/** Requirement satisfied internally for mounted children inside a container/rack. */
export interface InternalProvision {
  readonly kind: string;
  /** Optional outlet/channel cap (e.g. `8` for an 8-outlet rack power strip; omit for unlimited). */
  readonly capacity?: number;
}

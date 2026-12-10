// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event, pack-list line item, unit assignment, container override, and readiness waiver types.
 */

/** Category of date-ranged reservation. */
export type EventKind = 'gig' | 'loan' | 'repair';

/** Event lifecycle status (`planned -> packing <-> packed -> on_site -> returned` + `cancelled`). */
export type EventStatus = 'planned' | 'packing' | 'packed' | 'on_site' | 'returned' | 'cancelled';

/** Provenance of an `EventItem` line on an event. */
export type EventItemSource = 'manual' | 'requirement' | 'wss_import' | 'kit' | 'container_child';

/** How a serialized unit is bound to an event item. */
export type UnitBindingMode = 'pinned' | 'assigned' | 'container_child';

/** Action taken by an `EventContainerOverride` during planning/packing. */
export type ContainerOverrideAction = 'exclude' | 'swap';

/** Date-ranged production gig, equipment loan, or external repair send-out. */
export interface StageEvent {
  readonly id: string;
  readonly name: string;
  readonly eventKind: EventKind;
  readonly venue: string;
  readonly address: string;
  readonly client: string;
  readonly contactName: string;
  readonly contactPhone: string;
  readonly startAt: string;
  readonly endAt: string;
  readonly loadOutAt: string | null;
  readonly returnAt: string | null;
  readonly status: EventStatus;
  readonly packingSnapshotAt: string | null;
  readonly notes: string;
  readonly crewNotes: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Model-level demand line item (and bulk/consumable pack/return progress) on an event. */
export interface EventItem {
  readonly id: string;
  readonly eventId: string;
  readonly modelId: string;
  readonly quantity: number;
  readonly packedQuantity: number;
  readonly returnedQuantity: number;
  readonly packContainerUnitId: string | null;
  readonly source: EventItemSource;
  readonly parentEventItemId: string | null;
  readonly sourceBulkStockId: string | null;
  readonly notes: string;
  readonly createdAt: string;
}

/** Binding of a concrete serialized `AssetUnit` to an `EventItem`. */
export interface EventUnitAssignment {
  readonly id: string;
  readonly eventId: string;
  readonly eventItemId: string;
  readonly unitId: string;
  readonly bindingMode: UnitBindingMode;
  readonly packContainerUnitId: string | null;
  readonly overrideBlockingIssue: boolean;
  readonly packedAt: string | null;
  readonly returnedAt: string | null;
}

/** First-class planning/packing override excluding or swapping a child of a packed container. */
export interface EventContainerOverride {
  readonly id: string;
  readonly eventId: string;
  readonly targetUnitId: string | null;
  readonly targetBulkStockId: string | null;
  readonly action: ContainerOverrideAction;
  readonly replacementUnitId: string | null;
  readonly reason: string;
  readonly createdAt: string;
}

/** Per-event waiver reducing a readiness requirement (e.g. house-provided speaker stands). */
export interface EventRequirementOverride {
  readonly id: string;
  readonly eventId: string;
  readonly requirementKind: string;
  readonly waivedQuantity: number;
  readonly reason: string;
}

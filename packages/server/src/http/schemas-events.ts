// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Zod v4 request DTO schemas for stage events, pack-list items, unit assignments,
 * container overrides, requirement waivers, and WebSpeakerSim imports.
 */

import { z } from 'zod';
import {
  ContainerOverrideActionSchema,
  EventItemSourceSchema,
  EventKindSchema,
  EventStatusSchema,
  NonEmptyString,
  NonNegInt,
  NullableString,
  PosInt,
} from './validation.js';

export const CreateEventSchema = z.object({
  name: NonEmptyString,
  eventKind: EventKindSchema.default('gig'),
  venue: z.string().default(''),
  address: z.string().default(''),
  client: z.string().default(''),
  contactName: z.string().default(''),
  contactPhone: z.string().default(''),
  startAt: NonEmptyString,
  endAt: NonEmptyString,
  loadOutAt: NullableString,
  returnAt: NullableString,
  notes: z.string().default(''),
  crewNotes: z.string().default(''),
});

export const PatchEventSchema = z.object({
  name: z.string().trim().min(1).optional(),
  eventKind: EventKindSchema.optional(),
  venue: z.string().optional(),
  address: z.string().optional(),
  client: z.string().optional(),
  contactName: z.string().optional(),
  contactPhone: z.string().optional(),
  startAt: NonEmptyString.optional(),
  endAt: NonEmptyString.optional(),
  loadOutAt: NullableString,
  returnAt: NullableString,
  notes: z.string().optional(),
  crewNotes: z.string().optional(),
});

export const DuplicateEventSchema = z.object({
  name: z.string().trim().min(1).optional(),
  startAt: NonEmptyString.optional(),
  endAt: NonEmptyString.optional(),
});

export const TransitionEventSchema = z.object({
  targetStatus: EventStatusSchema,
  confirmIncomplete: z.boolean().optional(),
  markUnreturnedMissing: z.boolean().optional(),
  deductUnreturnedBulk: z.boolean().optional(),
});

export const CreateEventItemSchema = z.object({
  modelId: NonEmptyString,
  quantity: PosInt.default(1),
  source: EventItemSourceSchema.default('manual'),
  notes: z.string().default(''),
  pinnedUnitId: NullableString,
  overrideBlockingIssue: z.boolean().optional(),
  overrideConflict: z.boolean().optional(),
});

export const PatchEventItemSchema = z.object({
  quantity: PosInt.optional(),
  packedQuantity: NonNegInt.optional(),
  returnedQuantity: NonNegInt.optional(),
  sourceBulkStockId: NullableString,
  notes: z.string().optional(),
});

export const ApplyKitSchema = z.object({
  kitId: NonEmptyString,
});

export const CreateAssignmentSchema = z.object({
  unitId: NonEmptyString,
  eventItemId: NonEmptyString.optional(),
  bindingMode: z.enum(['assigned', 'pinned']).default('assigned'),
  overrideBlockingIssue: z.boolean().optional(),
  overrideConflict: z.boolean().optional(),
  allowAutoGrow: z.boolean().optional(),
  packed: z.boolean().optional(),
});

export const PatchAssignmentSchema = z.object({
  packed: z.boolean().optional(),
  returned: z.boolean().optional(),
  overrideBlockingIssue: z.boolean().optional(),
  overrideConflict: z.boolean().optional(),
});

export const UpsertContainerOverrideSchema = z
  .object({
    targetUnitId: NullableString,
    targetBulkStockId: NullableString,
    action: ContainerOverrideActionSchema,
    replacementUnitId: NullableString,
    reason: z.string().default(''),
  })
  .refine((v) => Boolean(v.targetUnitId || v.targetBulkStockId), {
    message: 'Either targetUnitId or targetBulkStockId is required.',
  });

export const UpsertWaiverSchema = z.object({
  waivedQuantity: NonNegInt.default(0),
  reason: z.string().optional(),
});

export const WssImportSchema = z.object({
  projectJson: NonEmptyString,
  mapping: z.record(z.string(), z.string()).optional(),
});

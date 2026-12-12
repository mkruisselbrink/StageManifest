// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Zod v4 request DTO schemas for Event Patch Lists: acts, multi-hop patch devices,
 * input & output patch channels (including stereo pairs & batch add), and rollup sync.
 */

import { STAND_TYPES } from '@stagemanifest/core';
import { z } from 'zod';
import { NonEmptyString, NonNegInt, NullableString, PosInt } from './validation.js';

const PatchActKindSchema = z.enum(['festival_base', 'act']);
const PatchDeviceRoleSchema = z.enum(['mixer', 'subsnake', 'stagebox']);
const PatchGearOwnerSchema = z.enum(['ours', 'artist', 'venue']);
const PatchChangeoverModeSchema = z.enum(['reusable', 'shared_house', 'dedicated_prewired']);
const PatchOverrideActionSchema = z.enum(['replace', 'unused']);
const PatchStandTypeSchema = z.enum(['none', ...STAND_TYPES, 'custom'] as [string, ...string[]]);

const NullablePosInt = PosInt.nullable().optional();
const NullableNonNegNum = z.number().finite().min(0).nullable().optional();

const PatchRoutingHopSchema = z.object({
  deviceId: NonEmptyString,
  channel: PosInt,
  portLabel: z.string().optional(),
});

/** Versioned `{ schemaVersion: 1, items: PatchRoutingHop[] }` payload schema. */
export const RoutingHopsListSchema = z.object({
  schemaVersion: z.literal(1),
  items: z.array(PatchRoutingHopSchema).max(16),
});

export const CreateActSchema = z.object({
  name: NonEmptyString,
  actKind: PatchActKindSchema.default('act'),
  sortOrder: NonNegInt.optional(),
  setStartAt: NullableString,
  setEndAt: NullableString,
  notes: z.string().default(''),
});

export const PatchActSchema = z.object({
  name: z.string().trim().min(1).optional(),
  sortOrder: NonNegInt.optional(),
  setStartAt: NullableString,
  setEndAt: NullableString,
  notes: z.string().optional(),
});

export const CloneActSchema = z.object({
  name: z.string().trim().min(1).optional(),
  setStartAt: NullableString,
  setEndAt: NullableString,
  notes: z.string().optional(),
});

export const CreatePatchDeviceSchema = z.object({
  role: PatchDeviceRoleSchema,
  label: NonEmptyString,
  modelId: NonEmptyString,
  assignedUnitId: NullableString,
  upstreamDeviceId: NullableString,
  upstreamStartChannel: NullablePosInt,
  upstreamReturnStartChannel: NullablePosInt,
  trunkLengthFt: NullableNonNegNum,
  sortOrder: NonNegInt.optional(),
  notes: z.string().default(''),
});

export const PatchPatchDeviceSchema = z.object({
  role: PatchDeviceRoleSchema.optional(),
  label: z.string().trim().min(1).optional(),
  modelId: NonEmptyString.optional(),
  assignedUnitId: NullableString,
  upstreamDeviceId: NullableString,
  upstreamStartChannel: NullablePosInt,
  upstreamReturnStartChannel: NullablePosInt,
  trunkLengthFt: NullableNonNegNum,
  sortOrder: NonNegInt.optional(),
  notes: z.string().optional(),
});

export const CreateInputPatchSchema = z.object({
  channelNumber: PosInt.optional(),
  sourceName: z.string().default(''),
  gearModelId: NullableString,
  gearOwner: PatchGearOwnerSchema.default('ours'),
  phantom48v: z.boolean().optional(),
  standType: PatchStandTypeSchema.default('tall_boom'),
  standNote: z.string().default(''),
  sharedStandWithPatchId: NullableString,
  standOwner: PatchGearOwnerSchema.default('ours'),
  entryDeviceId: NullableString,
  entryChannel: NullablePosInt,
  routingHops: RoutingHopsListSchema.optional(),
  mixerDeviceId: NullableString,
  mixerChannel: NullablePosInt,
  signalType: z.string().trim().min(1).default('audio-analog-mic-line'),
  cableModelId: NullableString,
  cableLengthFt: NullableNonNegNum,
  changeoverMode: PatchChangeoverModeSchema.default('reusable'),
  basePatchId: NullableString,
  overrideAction: PatchOverrideActionSchema.nullable().optional(),
  notes: z.string().default(''),
  sortOrder: NonNegInt.optional(),
  /** Create two adjacent L / R input rows in one request. */
  stereoPair: z.boolean().optional(),
  /** When `stereoPair: true`, link the R channel's `sharedStandWithPatchId` to the L channel. */
  shareStandForStereo: z.boolean().optional(),
  /** Batch-create N consecutive blank channels (1..32). */
  count: z.number().int().min(1).max(32).optional(),
});

export const PatchInputPatchSchema = z.object({
  channelNumber: PosInt.optional(),
  sourceName: z.string().optional(),
  gearModelId: NullableString,
  gearOwner: PatchGearOwnerSchema.optional(),
  phantom48v: z.boolean().optional(),
  standType: PatchStandTypeSchema.optional(),
  standNote: z.string().optional(),
  sharedStandWithPatchId: NullableString,
  standOwner: PatchGearOwnerSchema.optional(),
  entryDeviceId: NullableString,
  entryChannel: NullablePosInt,
  routingHops: RoutingHopsListSchema.optional(),
  mixerDeviceId: NullableString,
  mixerChannel: NullablePosInt,
  signalType: z.string().trim().min(1).optional(),
  cableModelId: NullableString,
  cableLengthFt: NullableNonNegNum,
  changeoverMode: PatchChangeoverModeSchema.optional(),
  basePatchId: NullableString,
  overrideAction: PatchOverrideActionSchema.nullable().optional(),
  notes: z.string().optional(),
  sortOrder: NonNegInt.optional(),
});

export const CreateOutputPatchSchema = z.object({
  outputNumber: PosInt.optional(),
  busName: z.string().default(''),
  mixerDeviceId: NullableString,
  mixerOutputLabel: z.string().default(''),
  routingHops: RoutingHopsListSchema.optional(),
  returnDeviceId: NullableString,
  returnChannel: NullablePosInt,
  destinationLabel: z.string().default(''),
  destinationModelId: NullableString,
  destinationOwner: PatchGearOwnerSchema.default('ours'),
  signalType: z.string().trim().min(1).default('audio-analog-mic-line'),
  cableModelId: NullableString,
  cableLengthFt: NullableNonNegNum,
  changeoverMode: PatchChangeoverModeSchema.default('reusable'),
  basePatchId: NullableString,
  overrideAction: PatchOverrideActionSchema.nullable().optional(),
  notes: z.string().default(''),
  sortOrder: NonNegInt.optional(),
  /** Create two adjacent L / R output buses in one request. */
  stereoPair: z.boolean().optional(),
});

export const PatchOutputPatchSchema = z.object({
  outputNumber: PosInt.optional(),
  busName: z.string().optional(),
  mixerDeviceId: NullableString,
  mixerOutputLabel: z.string().optional(),
  routingHops: RoutingHopsListSchema.optional(),
  returnDeviceId: NullableString,
  returnChannel: NullablePosInt,
  destinationLabel: z.string().optional(),
  destinationModelId: NullableString,
  destinationOwner: PatchGearOwnerSchema.optional(),
  signalType: z.string().trim().min(1).optional(),
  cableModelId: NullableString,
  cableLengthFt: NullableNonNegNum,
  changeoverMode: PatchChangeoverModeSchema.optional(),
  basePatchId: NullableString,
  overrideAction: PatchOverrideActionSchema.nullable().optional(),
  notes: z.string().optional(),
  sortOrder: NonNegInt.optional(),
});

export const SyncPatchRollupSchema = z.object({
  items: z
    .array(
      z.object({
        modelId: NonEmptyString,
        quantityToAdd: PosInt,
        notes: z.string().optional(),
      }),
    )
    .min(1)
    .max(200),
});

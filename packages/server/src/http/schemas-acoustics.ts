// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Zod v4 DTO schema for cached `AcousticProfileSummary` metadata (`summaryVersion: 1`)
 * persisted on model `gll_data` and `wss_speaker` attachments.
 */

import type { AcousticProfileSummary } from '@stagemanifest/core';
import { z } from 'zod';
import { NonEmptyString } from './validation.js';

const FiniteNumber = z.number().finite();
const PosFiniteNumber = z.number().finite().positive();
const NonNegFiniteNumber = z.number().finite().nonnegative();

const PolarSliceCurveSchema = z
  .object({
    frequencyHz: PosFiniteNumber,
    anglesDeg: z.array(FiniteNumber).min(1).max(721),
    attenuationDb: z.array(FiniteNumber).min(1).max(721),
  })
  .refine((v) => v.anglesDeg.length === v.attenuationDb.length, {
    message: 'Polar slice anglesDeg and attenuationDb must have matching lengths.',
  });

/** Strict validator for `AcousticProfileSummary` (`summaryVersion: 1`). */
export const AcousticProfileSummarySchema = z.object({
  summaryVersion: z.literal(1),
  speakerId: NonEmptyString,
  name: NonEmptyString,
  manufacturer: NonEmptyString,
  category: z.enum(['point-source', 'subwoofer']),
  symmetry: z.enum(['axial', 'quadrant', 'none']),
  dimensionsMeters: z.object({
    width: PosFiniteNumber,
    height: PosFiniteNumber,
    depth: PosFiniteNumber,
  }),
  nominalDispersionDeg: z.object({
    horizontal: NonNegFiniteNumber,
    vertical: NonNegFiniteNumber,
  }),
  passbandHz: z
    .object({
      low3dB: PosFiniteNumber,
      high3dB: PosFiniteNumber,
    })
    .refine((v) => v.low3dB <= v.high3dB, {
      message: 'passbandHz.low3dB must be <= passbandHz.high3dB.',
    }),
  sensitivity1W1mDbSpl: FiniteNumber,
  maxContinuousSpl1mDb: FiniteNumber,
  onAxis: z
    .object({
      frequenciesHz: z.array(PosFiniteNumber).min(1).max(4096),
      magDb: z.array(FiniteNumber).min(1).max(4096),
    })
    .refine((v) => v.frequenciesHz.length === v.magDb.length, {
      message: 'onAxis.frequenciesHz and onAxis.magDb must have matching lengths.',
    }),
  horizontalPolar: z.array(PolarSliceCurveSchema).max(64),
  verticalPolar: z.array(PolarSliceCurveSchema).max(64),
}) satisfies z.ZodType<AcousticProfileSummary>;

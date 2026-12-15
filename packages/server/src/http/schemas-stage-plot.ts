// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Zod validation schemas for Stage Plot CRUD and `.wss-project.json` speaker-position import. */

import { z } from 'zod';

const PointSchema = z.object({
  xFt: z.number().finite(),
  yFt: z.number().finite(),
});

const NormPointSchema = z.object({
  x: z.number().finite().min(0).max(1),
  y: z.number().finite().min(0).max(1),
});

const UnderlayConfigSchema = z
  .object({
    opacity: z.number().finite().min(0).max(1).default(0.5),
    locked: z.boolean().default(false),
    offsetXFt: z.number().finite().default(0),
    offsetYFt: z.number().finite().default(0),
    widthFt: z.number().finite().positive(),
    heightFt: z.number().finite().positive(),
    calibration: z
      .object({
        p1Norm: NormPointSchema,
        p2Norm: NormPointSchema,
        realDistanceFt: z.number().finite().positive(),
      })
      .nullable()
      .optional(),
  })
  .nullable()
  .optional();

const StagePlotNodeSchema = z.object({
  id: z.string().min(1).max(120),
  kind: z.enum(['station', 'input', 'speaker', 'device', 'power_distro', 'prop']),
  label: z.string().max(120),
  xFt: z.number().finite(),
  yFt: z.number().finite(),
  elevationFt: z.number().finite().min(0).max(200).default(0),
  rotationDeg: z.number().finite().min(-360).max(360).default(0),
  widthFt: z.number().finite().min(0.5).max(100).default(2.5),
  depthFt: z.number().finite().min(0.5).max(100).default(2),
  color: z.string().max(32).optional(),
  modelId: z.string().nullable().default(null),
  assignedUnitId: z.string().nullable().default(null),
  patchDeviceId: z.string().nullable().default(null),
  inputPatchIds: z.array(z.string()).default([]),
  outputPatchIds: z.array(z.string()).default([]),
  manualPowerWatts: z.number().finite().min(0).max(50000).nullable().default(null),
  owner: z.enum(['ours', 'artist', 'venue']).default('ours'),
  notes: z.string().max(1000).default(''),
});

const StagePowerDropSchema = z.object({
  id: z.string().min(1).max(120),
  label: z.string().min(1).max(120),
  xFt: z.number().finite(),
  yFt: z.number().finite(),
  voltage: z.number().finite().min(12).max(480).default(120),
  breakerAmps: z.number().finite().min(1).max(400).default(20),
  connectorType: z.string().min(1).max(80).default('nema-5-15-f'),
  outletCount: z.number().int().min(1).max(64).default(2),
  circuitLabel: z.string().max(120).default(''),
  notes: z.string().max(1000).default(''),
});

const StartEndpointSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('node'), id: z.string().min(1) }),
  z.object({ kind: z.literal('power_drop'), id: z.string().min(1) }),
  z.object({
    kind: z.literal('run_tap'),
    runId: z.string().min(1),
    tapIndex: z.number().int().min(0),
  }),
]);

const EndEndpointSchema = z.object({
  kind: z.literal('node'),
  id: z.string().min(1),
});

const StageCableRunSchema = z.object({
  id: z.string().min(1).max(120),
  kind: z.enum(['signal', 'power']),
  label: z.string().max(120).default(''),
  fromEndpoint: StartEndpointSchema,
  toEndpoint: EndEndpointSchema,
  waypoints: z.array(PointSchema).default([]),
  verticalExtraFt: z.number().finite().min(0).max(200).default(0),
  slackPercent: z.number().finite().min(0).max(100).default(10),
  slackFt: z.number().finite().min(0).max(100).default(2),
  signalType: z.string().max(80).default('audio-analog-mic-line'),
  cableModelId: z.string().nullable().default(null),
  linkedInputPatchId: z.string().nullable().default(null),
  linkedInputPatchIds: z.array(z.string().min(1)).max(64).optional(),
  quantity: z.number().int().min(1).max(64).optional(),
  linkedOutputPatchId: z.string().nullable().default(null),
  linkedDeviceId: z.string().nullable().default(null),
  cordOwner: z.enum(['ours', 'built_in', 'venue', 'artist']).default('ours'),
  notes: z.string().max(1000).default(''),
});

/** Request body schema for `PUT /api/events/:id/acts/:actId/stage-plot`. */
export const UpsertStagePlotSchema = z.object({
  widthFt: z.number().finite().min(4).max(500).default(32),
  depthFt: z.number().finite().min(4).max(500).default(20),
  fohDepthFt: z.number().finite().min(0).max(500).default(16),
  leftWingFt: z.number().finite().min(0).max(500).default(0),
  rightWingFt: z.number().finite().min(0).max(500).default(0),
  backstageDepthFt: z.number().finite().min(0).max(500).default(0),
  displayUnit: z.enum(['ft', 'm']).default('ft'),
  gridSizeFt: z.number().finite().min(0.5).max(50).default(2),
  underlayAttachmentId: z.string().nullable().optional(),
  underlayConfig: UnderlayConfigSchema,
  nodes: z.array(StagePlotNodeSchema).default([]),
  powerDrops: z.array(StagePowerDropSchema).default([]),
  cableRuns: z.array(StageCableRunSchema).default([]),
  suppressedBaseIds: z.array(z.string()).default([]),
  notes: z.string().max(4000).default(''),
});

/** Request body schema for `POST /api/events/:id/acts/:actId/stage-plot/import-wss`. */
export const ImportWssStagePlotSchema = z.object({
  /** Raw `.wss-project.json` text (if omitted, uses the latest `wss_project` attachment on the event). */
  projectJson: z.string().min(2).optional(),
});

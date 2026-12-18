// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Unit tests for bundled stereo/loom cable runs and parallel-run geometry de-overlapping. */

import { describe, expect, it } from 'vitest';
import type { EventAct } from '../patch/types.js';
import type { ItemModel } from '../types/catalog.js';
import {
  buildParallelRunKey,
  formatStageCableRunPillLabel,
  getRunCableCount,
  getRunLinkedInputIds,
  offsetParallelPolylineFt,
} from './geometry.js';
import { createEmptyStagePlot, resolveEffectiveStagePlot } from './inheritance.js';
import { renderStagePlotSvg } from './render/svg-export.js';
import type { EventStagePlot, StageCableRun, StagePlotNode } from './types.js';
import { verifyEventStagePlots } from './verifier.js';

const xlrCableModel: ItemModel = {
  id: 'm-xlr25',
  slug: 'xlr-25ft',
  categoryId: 'cat-cables',
  manufacturerId: null,
  name: 'XLR 25ft',
  modelNumber: 'XLR-25',
  trackingMode: 'bulk',
  defaultReplacementCostCents: 2500,
  weightGrams: 500,
  specs: {
    schemaVersion: 1,
    custom: {},
    interconnect: {
      signalTypes: ['audio-analog-mic-line'],
      lengthFt: 25,
      lengthM: 7.62,
      endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
      endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
    },
  },
  ports: { schemaVersion: 1, items: [] },
  requirements: { schemaVersion: 1, items: [] },
  provides: { schemaVersion: 1, items: [] },
  providesInternally: { schemaVersion: 1, items: [] },
  isContainer: false,
  isPublic: false,
  enrichmentStatus: 'verified',
  imageAttachmentId: null,
  wssBuiltinSpeakerId: null,
  archivedAt: null,
  notes: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('Stage Plot cable bundles & parallel runs', () => {
  it('computes cable counts, pill labels, and perpendicular parallel-run offsets', () => {
    const bundledRun: StageCableRun = {
      id: 'r-stereo',
      kind: 'signal',
      label: 'Mains L/R XLR',
      fromEndpoint: { kind: 'node', id: 'n-mic' },
      toEndpoint: { kind: 'node', id: 'n-snake' },
      waypoints: [],
      verticalExtraFt: 0,
      slackPercent: 10,
      slackFt: 2,
      signalType: 'audio-analog-mic-line',
      cableModelId: null,
      linkedInputPatchId: 'p1',
      linkedInputPatchIds: ['p1', 'p2'],
      quantity: 2,
      linkedOutputPatchId: null,
      linkedDeviceId: null,
      cordOwner: 'ours',
      notes: '',
    };

    expect(getRunLinkedInputIds(bundledRun)).toEqual(['p1', 'p2']);
    expect(getRunCableCount(bundledRun)).toBe(2);
    expect(formatStageCableRunPillLabel(bundledRun, 24)).toBe('2× Mains L/R XLR · 24ft');
    expect(formatStageCableRunPillLabel({ ...bundledRun, label: '2× Mains L/R XLR' }, 24)).toBe(
      '2× Mains L/R XLR · 24ft',
    );
    expect(buildParallelRunKey(bundledRun)).toBe('node:n-mic<->node:n-snake');

    const straight = [
      { xFt: 0, yFt: 0 },
      { xFt: 10, yFt: 0 },
    ];
    const bowed0 = offsetParallelPolylineFt(straight, 0, 2, 1);
    const bowed1 = offsetParallelPolylineFt(straight, 1, 2, 1);
    expect(bowed0).toHaveLength(3);
    expect(bowed1).toHaveLength(3);
    expect(bowed0[1]!.yFt).toBe(-0.5);
    expect(bowed1[1]!.yFt).toBe(0.5);

    // Opposite-direction parallel run (B -> A) still bows to the opposite side of A -> B
    const reversed = [
      { xFt: 10, yFt: 0 },
      { xFt: 0, yFt: 0 },
    ];
    const bowedRev1 = offsetParallelPolylineFt(reversed, 1, 2, 1);
    expect(bowedRev1[1]!.yFt).toBe(0.5);
  });

  it('consumes N physical cables from inventory for a bundled run and renders 2× in SVG', () => {
    const act: EventAct = {
      id: 'act-1',
      eventId: 'ev-1',
      name: 'Main Set',
      actKind: 'act',
      sortOrder: 0,
      setStartAt: null,
      setEndAt: null,
      notes: '',
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const micNode: StagePlotNode = {
      id: 'n-mic',
      kind: 'input',
      label: 'Mains L/R',
      xFt: 10,
      yFt: 6,
      elevationFt: 6,
      rotationDeg: 0,
      widthFt: 2,
      depthFt: 2,
      modelId: null,
      assignedUnitId: null,
      patchDeviceId: null,
      inputPatchIds: ['p1', 'p2'],
      outputPatchIds: [],
      manualPowerWatts: null,
      owner: 'ours',
      notes: '',
    };
    const snakeNode: StagePlotNode = {
      ...micNode,
      id: 'n-snake',
      kind: 'device',
      label: 'Subsnake A',
      xFt: 20,
      yFt: 6,
      elevationFt: 0,
      inputPatchIds: [],
    };
    const run: StageCableRun = {
      id: 'r-stereo',
      kind: 'signal',
      label: 'Mains L/R XLR',
      fromEndpoint: { kind: 'node', id: 'n-mic' },
      toEndpoint: { kind: 'node', id: 'n-snake' },
      waypoints: [],
      verticalExtraFt: 0,
      slackPercent: 10,
      slackFt: 2,
      signalType: 'audio-analog-mic-line',
      cableModelId: null,
      linkedInputPatchId: 'p1',
      linkedInputPatchIds: ['p1', 'p2'],
      quantity: 2,
      linkedOutputPatchId: null,
      linkedDeviceId: null,
      cordOwner: 'ours',
      notes: '',
    };
    const plot: EventStagePlot = {
      ...createEmptyStagePlot('ev-1', act.id),
      nodes: { schemaVersion: 1, items: [micNode, snakeNode] },
      cableRuns: { schemaVersion: 1, items: [run] },
    };

    // Only 1 XLR in supply -> 1 of 2 missing -> error!
    const shortVer = verifyEventStagePlots({
      eventId: 'ev-1',
      acts: [act],
      plots: [plot],
      models: [xlrCableModel],
      cableSupply: [
        {
          modelId: xlrCableModel.id,
          modelName: xlrCableModel.name,
          quantity: 1,
          interconnect: xlrCableModel.specs.interconnect!,
        },
      ],
    });
    expect(shortVer.runs[0]!.status).toBe('error');
    expect(shortVer.issues.some((i) => i.message.includes('1 of 2 cables missing'))).toBe(true);

    // 2 XLRs in supply -> passes!
    const okVer = verifyEventStagePlots({
      eventId: 'ev-1',
      acts: [act],
      plots: [plot],
      models: [xlrCableModel],
      cableSupply: [
        {
          modelId: xlrCableModel.id,
          modelName: xlrCableModel.name,
          quantity: 2,
          interconnect: xlrCableModel.specs.interconnect!,
        },
      ],
    });
    expect(okVer.runs[0]!.status).toBe('ok');

    const eff = resolveEffectiveStagePlot(act, plot, null);
    const svg = renderStagePlotSvg(eff, { runVerifications: okVer.runs });
    expect(svg).toContain('2× XLR · 20ft');
    const fullSvg = renderStagePlotSvg(eff, {
      runVerifications: okVer.runs,
      cableLabelMode: 'full',
    });
    expect(fullSvg).toContain('2× Mains L/R XLR');

    // Hiding a festival_base endpoint on an act automatically filters out dangling inherited runs
    const baseAct: EventAct = { ...act, id: 'act-base', actKind: 'festival_base' };
    const guestAct: EventAct = { ...act, id: 'act-guest', actKind: 'act' };
    const guestPlot: EventStagePlot = {
      ...createEmptyStagePlot('ev-1', guestAct.id, plot),
      suppressedBaseIds: ['n-snake'],
    };
    const effGuest = resolveEffectiveStagePlot(guestAct, guestPlot, plot);
    expect(effGuest.nodes).toHaveLength(1);
    expect(effGuest.cableRuns).toHaveLength(0);
    const guestVer = verifyEventStagePlots({
      eventId: 'ev-1',
      acts: [baseAct, guestAct],
      plots: [plot, guestPlot],
      models: [xlrCableModel],
      cableSupply: [],
    });
    expect(guestVer.runs.filter((r) => r.actId === guestAct.id)).toHaveLength(0);
  });
});

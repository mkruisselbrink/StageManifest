// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Unit tests for Stage Plot mode filtering, collision-free node label layout, and compact labels. */

import { describe, expect, it } from 'vitest';
import type { EventAct } from '../../patch/types.js';
import { createEmptyStagePlot, resolveEffectiveStagePlot } from '../inheritance.js';
import {
  computeStageNodeLabelLayouts,
  filterStagePlotForMode,
  formatStageCableLabel,
  getSignalRunVisualStyle,
} from './label-layout.js';
import type { EventStagePlot, StageCableRun, StagePlotNode, StagePowerDrop } from '../types.js';

const ACT: EventAct = {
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

function makeNode(
  id: string,
  kind: StagePlotNode['kind'],
  label: string,
  xFt: number,
  yFt: number,
  extra: Partial<StagePlotNode> = {},
): StagePlotNode {
  return {
    id,
    kind,
    label,
    xFt,
    yFt,
    elevationFt: 0,
    rotationDeg: 0,
    widthFt: 2,
    depthFt: 1.5,
    modelId: null,
    assignedUnitId: null,
    patchDeviceId: null,
    inputPatchIds: [],
    outputPatchIds: [],
    manualPowerWatts: null,
    owner: 'ours',
    notes: '',
    ...extra,
  };
}

describe('stage-plot label-layout & view modes', () => {
  it('separates Stage & Mics, Signal Backbone, and AC Power modes cleanly', () => {
    const mixer = makeNode('n-mix', 'device', 'MixPre-10 II', 2, 1.5, { patchDeviceId: 'd-mix' });
    const boxFx = makeNode('n-box', 'device', 'CAT Box FX', 14, 10, { patchDeviceId: 'd-box' });
    const winds = makeNode('n-winds', 'input', 'Winds L/R', 16, 10, {
      inputPatchIds: ['i1', 'i2'],
    });
    const strip = makeNode('n-strip', 'power_distro', 'SL Strip', 4, 16);
    const activeDrop: StagePowerDrop = {
      id: 'drop-1',
      label: 'SL 20A',
      xFt: 1,
      yFt: 16,
      voltage: 120,
      breakerAmps: 20,
      connectorType: 'nema-5-15-f',
      outletCount: 2,
      circuitLabel: 'SL',
      notes: '',
    };
    const unusedDrop: StagePowerDrop = { ...activeDrop, id: 'drop-2', label: 'SR 20A', xFt: 30 };

    const micRun: StageCableRun = {
      id: 'r-mic',
      kind: 'signal',
      label: 'Winds L/R XLR',
      fromEndpoint: { kind: 'node', id: 'n-winds' },
      toEndpoint: { kind: 'node', id: 'n-box' },
      waypoints: [],
      verticalExtraFt: 0,
      slackPercent: 10,
      slackFt: 2,
      signalType: 'audio-analog-mic-line',
      cableModelId: null,
      linkedInputPatchId: 'i1',
      linkedInputPatchIds: ['i1', 'i2'],
      quantity: 2,
      linkedOutputPatchId: null,
      linkedDeviceId: null,
      cordOwner: 'ours',
      notes: '',
    };
    const catRun: StageCableRun = {
      ...micRun,
      id: 'r-cat',
      label: 'CAT Box FX Trunk',
      fromEndpoint: { kind: 'node', id: 'n-box' },
      toEndpoint: { kind: 'node', id: 'n-mix' },
      signalType: 'audio-analog-cat',
      linkedInputPatchId: null,
      linkedInputPatchIds: undefined,
      quantity: 1,
      linkedDeviceId: 'd-box',
    };
    const pwrRun: StageCableRun = {
      ...catRun,
      id: 'r-pwr',
      kind: 'power',
      label: 'SL Power',
      fromEndpoint: { kind: 'power_drop', id: 'drop-1' },
      toEndpoint: { kind: 'node', id: 'n-strip' },
      signalType: 'power-ac',
      linkedDeviceId: null,
    };

    const plot: EventStagePlot = {
      ...createEmptyStagePlot('ev-1', ACT.id),
      fohDepthFt: 14,
      nodes: { schemaVersion: 1, items: [mixer, boxFx, winds, strip] },
      powerDrops: { schemaVersion: 1, items: [activeDrop, unusedDrop] },
      cableRuns: { schemaVersion: 1, items: [micRun, catRun, pwrRun] },
    };
    const eff = resolveEffectiveStagePlot(ACT, plot, null);

    // Stage & Mics: hides Cat6 trunk & AC run, hides unused wall drop, unlabels devices & active drop, crops unused FOH
    const stageMode = filterStagePlotForMode(eff, 'stage_setup');
    expect(stageMode.visibleRuns.map((r) => r.id)).toEqual(['r-mic']);
    expect(stageMode.visibleDrops.map((d) => d.id)).toEqual(['drop-1']);
    expect(stageMode.unlabeledNodeIds.has('n-mix')).toBe(true);
    expect(stageMode.unlabeledNodeIds.has('n-box')).toBe(true);
    expect(stageMode.unlabeledNodeIds.has('n-winds')).toBe(false);
    expect(stageMode.unlabeledDropIds.has('drop-1')).toBe(true);
    expect(stageMode.effectiveFohDepthFt).toBe(2);

    // Signal Backbone: only devices & Cat6 trunk, full labels
    const sigMode = filterStagePlotForMode(eff, 'signal_backbone');
    expect(sigMode.visibleRuns.map((r) => r.id)).toEqual(['r-cat']);
    expect(sigMode.visibleNodes.map((n) => n.id)).toEqual(['n-mix', 'n-box']);
    expect(sigMode.visibleDrops).toHaveLength(0);
    expect(sigMode.unlabeledNodeIds.size).toBe(0);

    // AC Power: only power drops, power strip, and power run
    const pwrMode = filterStagePlotForMode(eff, 'power_only');
    expect(pwrMode.visibleRuns.map((r) => r.id)).toEqual(['r-pwr']);
    expect(pwrMode.visibleDrops).toHaveLength(2);
    expect(pwrMode.visibleNodes.map((n) => n.id)).toEqual(['n-strip']);

    // Distinct styling & compact labels
    expect(getSignalRunVisualStyle(catRun).strokeLight).toBe('#7c3aed');
    expect(getSignalRunVisualStyle(micRun).strokeLight).toBe('#2563eb');
    expect(getSignalRunVisualStyle(pwrRun).dash).toBe('7 3');
    expect(formatStageCableLabel(micRun, 5, 'compact')).toBe('2× XLR · 5ft');
    expect(formatStageCableLabel(catRun, 25, 'compact')).toBe('Cat6 · 25ft');
    expect(formatStageCableLabel(catRun, 25, 'off')).toBe('');
  });

  it('places adjacent node labels with zero bounding-box overlap and respects explicit labelPosition', () => {
    const box = makeNode('n-box', 'device', 'CAT Box FX', 14, 10);
    const winds = makeNode('n-winds', 'input', 'Winds L/R', 15.5, 10);
    const mains = makeNode('n-mains', 'input', 'Mains L/R', 16, 20, {
      elevationFt: 10,
      labelPosition: 'right',
    });

    const scale = 24;
    const pad = 36;
    const sx = (xFt: number) => pad + (xFt + 2) * scale;
    const sy = (yFt: number) => pad + (yFt + 2) * scale;
    const layout = computeStageNodeLabelLayouts({
      visibleNodes: [box, winds, mains],
      visibleDrops: [],
      unlabeledNodeIds: new Set(),
      unlabeledDropIds: new Set(),
      scale,
      sx,
      sy,
      stageWidthFt: 32,
      stageDepthFt: 20,
      fohDepthFt: 2,
      backDepthFt: 2,
      canvasWidthPx: 936,
      canvasHeightPx: 648,
    });

    const boxLbl = layout.nodeLabels.get('n-box')!;
    const windsLbl = layout.nodeLabels.get('n-winds')!;
    const mainsLbl = layout.nodeLabels.get('n-mains')!;
    expect(boxLbl).toBeDefined();
    expect(windsLbl).toBeDefined();
    expect(mainsLbl.anchor).toBe('right');

    // Box and Winds labels must not overlap each other
    const overlaps =
      boxLbl.box.x < windsLbl.box.x + windsLbl.box.w &&
      boxLbl.box.x + boxLbl.box.w > windsLbl.box.x &&
      boxLbl.box.y < windsLbl.box.y + windsLbl.box.h &&
      boxLbl.box.y + boxLbl.box.h > windsLbl.box.y;
    expect(overlaps).toBe(false);
  });
});

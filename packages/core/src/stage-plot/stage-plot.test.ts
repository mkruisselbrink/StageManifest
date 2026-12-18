// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Unit tests for Stage Plot geometry, 3D verticality, Festival Base inheritance, AC power trees, multi-tap stringers, and SVG export. */

import { describe, expect, it } from 'vitest';
import { createGoldenWssProjectTemplate } from '../wss/golden-scene-template.js';
import type { EventAct } from '../patch/types.js';
import type { ItemModel } from '../types/catalog.js';
import { emptyModelSpecs, emptyVersionedList } from '../types/specs.js';
import {
  computeCableRunLengthBreakdown,
  computeTwoPointUnderlaySize,
  extractWssSpeakerPositions,
  findNearestSegmentIndex,
  interpolatePolylineAtDistance,
  suggestNodeElevationFt,
} from './geometry.js';
import { createEmptyStagePlot, resolveEffectiveStagePlot } from './inheritance.js';
import { extractModelPowerProfile } from './power-verifier.js';
import { renderStagePlotSvg } from './svg-export.js';
import type { EventStagePlot, StageCableRun, StagePlotNode, StagePowerDrop } from './types.js';
import { verifyEventStagePlots } from './verifier.js';

function makeModel(overrides: Partial<ItemModel> & { id: string; name: string }): ItemModel {
  return {
    id: overrides.id,
    slug: overrides.id,
    name: overrides.name,
    manufacturerId: null,
    categoryId: 'cat-1',
    modelNumber: '',
    trackingMode: 'serialized',
    defaultReplacementCostCents: 0,
    weightGrams: 0,
    specs: overrides.specs ?? emptyModelSpecs(),
    ports: overrides.ports ?? emptyVersionedList(),
    requirements: emptyVersionedList(),
    provides: emptyVersionedList(),
    providesInternally: emptyVersionedList(),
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
}

function makeAct(id: string, name: string, actKind: 'festival_base' | 'act' = 'act'): EventAct {
  return {
    id,
    eventId: 'ev-1',
    name,
    actKind,
    sortOrder: 0,
    setStartAt: null,
    setEndAt: null,
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('stage-plot geometry & 3D verticality', () => {
  it('computes floor-routed vertical rise/drop (zA + zB) plus verticalExtraFt and slack', () => {
    const res = computeCableRunLengthBreakdown({
      startPoint: { xFt: 0, yFt: 0 },
      endPoint: { xFt: 12, yFt: 0 },
      waypoints: [],
      startElevationFt: 10, // extra-tall orchestra mic stand
      endElevationFt: 3, // console table
      verticalExtraFt: 6, // doorway arch
      slackPercent: 10,
      slackFt: 2,
    });
    expect(res.horizontalFt).toBe(12);
    expect(res.verticalEndpointFt).toBe(13); // 10 + 3
    expect(res.verticalExtraFt).toBe(6);
    // raw = 12 + 13 + 6 = 31; slack = 3.1 + 2 = 5.1; total = 36.1 -> ceil = 37
    expect(res.slackFt).toBe(5.1);
    expect(res.totalFt).toBe(36.1);
    expect(res.roundedUpFt).toBe(37);
  });

  it('uses |zA - zB| for co-located/stacked nodes (e.g. sub to pole-mounted top)', () => {
    const res = computeCableRunLengthBreakdown({
      startPoint: { xFt: 4, yFt: 18 },
      endPoint: { xFt: 4.5, yFt: 18 },
      waypoints: [],
      startElevationFt: 0,
      endElevationFt: 7,
      verticalExtraFt: 0,
      slackPercent: 0,
      slackFt: 1,
    });
    expect(res.horizontalFt).toBe(0.5);
    expect(res.verticalEndpointFt).toBe(7);
    expect(res.roundedUpFt).toBe(9);
  });

  it('interpolates multi-tap stringer points along a polyline and calibrates 2-point underlays', () => {
    const pts = [
      { xFt: 0, yFt: 0 },
      { xFt: 20, yFt: 0 },
      { xFt: 20, yFt: 30 },
    ];
    expect(interpolatePolylineAtDistance(pts, 10)).toEqual({ xFt: 10, yFt: 0 });
    expect(interpolatePolylineAtDistance(pts, 35)).toEqual({ xFt: 20, yFt: 15 });

    const size = computeTwoPointUnderlaySize({
      imageWidthPx: 1000,
      imageHeightPx: 500,
      p1Norm: { x: 0.1, y: 0.5 },
      p2Norm: { x: 0.6, y: 0.5 }, // 500 px
      realDistanceFt: 25,
    });
    expect(size).toEqual({ widthFt: 50, heightFt: 25 });
    expect(suggestNodeElevationFt('extra_tall')).toBe(10);
  });

  it('extracts speaker positions from .wss-project.json bundles', () => {
    const base = createGoldenWssProjectTemplate(
      'scene-1',
      'Test Event',
      '2026-01-01T00:00:00.000Z',
    );
    const bundle = {
      ...base,
      scene: {
        ...base.scene,
        pointSources: [
          {
            id: 'ps-1',
            name: 'Main Top',
            speakerId: 'builtin-top-12-90x60',
            dspGroupId: 'dsp-1',
            position: { x: 4, y: 0.5, z: 2.2 },
            orientation: { azimuthDeg: -10, tiltDeg: 0, rollDeg: 0 },
            mirrorLeftRight: true,
            trimGainDb: 0,
            trimDelayMs: 0,
            invertPolarity: false,
            muted: false,
          },
        ],
      },
    };
    const speakers = extractWssSpeakerPositions(bundle, 40, 24);
    expect(speakers).toHaveLength(2);
    expect(speakers.every((s) => Number.isFinite(s.xFt) && Number.isFinite(s.yFt))).toBe(true);
  });
});

describe('stage-plot Festival Base inheritance & AC power verification', () => {
  it('merges festival_base drops/nodes, checks 80%/100% breaker loads, built-in strip cords, and multi-tap stringers', () => {
    const baseAct = makeAct('act-base', 'Festival Base', 'festival_base');
    const headliner = makeAct('act-1', 'Headliner', 'act');

    const speakerModel = makeModel({
      id: 'm-spk',
      name: 'Powered 12" Top',
      specs: { ...emptyModelSpecs(), powered: true, powerDrawWatts: 1000, acMaxAmps: 15 },
      ports: {
        schemaVersion: 1,
        items: [
          { direction: 'in', connector: 'nema-5-15-m', signal: 'power-ac', count: 1 },
          { direction: 'out', connector: 'nema-5-15-f', signal: 'power-ac', count: 1 },
        ],
      },
    });
    const stripModel = makeModel({
      id: 'm-strip',
      name: '15ft 6-Outlet Power Strip',
      specs: {
        ...emptyModelSpecs(),
        acMaxAmps: 15,
        interconnect: {
          signalTypes: ['power-ac'],
          lengthFt: 15,
          lengthM: null,
          endA: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-m', count: 1 }] },
          endB: { form: 'chassis', connectors: [{ connectorType: 'nema-5-15-f', count: 6 }] },
        },
      },
    });
    const stringerModel = makeModel({
      id: 'm-stringer',
      name: '50ft 5-Tap Stage Stringer',
      specs: {
        ...emptyModelSpecs(),
        acMaxAmps: 15,
        interconnect: {
          signalTypes: ['power-ac'],
          lengthFt: 50,
          lengthM: null,
          endA: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-m', count: 1 }] },
          endB: { form: 'chassis', connectors: [{ connectorType: 'nema-5-15-f', count: 1 }] },
          midTaps: [
            { offsetFt: 10, connectors: [{ connectorType: 'nema-5-15-f', count: 1 }] },
            { offsetFt: 20, connectors: [{ connectorType: 'nema-5-15-f', count: 1 }] },
            { offsetFt: 30, connectors: [{ connectorType: 'nema-5-15-f', count: 1 }] },
            { offsetFt: 40, connectors: [{ connectorType: 'nema-5-15-f', count: 1 }] },
          ],
        },
      },
    });
    const extCordModel = makeModel({
      id: 'm-ext25',
      name: '25ft AC Extension Cord',
      specs: {
        ...emptyModelSpecs(),
        acMaxAmps: 15,
        interconnect: {
          signalTypes: ['power-ac'],
          lengthFt: 25,
          lengthM: null,
          endA: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-m', count: 1 }] },
          endB: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-f', count: 1 }] },
        },
      },
    });

    expect(extractModelPowerProfile(stripModel).outletCount).toBe(6);
    expect(extractModelPowerProfile(stripModel).builtInCordLengthFt).toBe(15);

    const dropSl: StagePowerDrop = {
      id: 'drop-sl',
      label: 'SL 20A',
      xFt: 2,
      yFt: 10,
      voltage: 120,
      breakerAmps: 20,
      connectorType: 'nema-5-15-f',
      outletCount: 2,
      circuitLabel: 'Circuit A',
      notes: '',
    };
    const stripNode: StagePlotNode = {
      id: 'n-strip',
      kind: 'power_distro',
      label: 'SL Strip',
      xFt: 8,
      yFt: 10, // 6 ft from drop -> within 15 ft built-in cord
      elevationFt: 0,
      rotationDeg: 0,
      widthFt: 2,
      depthFt: 1,
      modelId: 'm-strip',
      assignedUnitId: null,
      patchDeviceId: null,
      inputPatchIds: [],
      outputPatchIds: [],
      manualPowerWatts: null,
      owner: 'ours',
      notes: '',
    };
    const spk1: StagePlotNode = {
      id: 'n-spk1',
      kind: 'speaker',
      label: 'Main L',
      xFt: 4,
      yFt: 18,
      elevationFt: 6,
      rotationDeg: 0,
      widthFt: 2,
      depthFt: 2,
      modelId: 'm-spk',
      assignedUnitId: null,
      patchDeviceId: null,
      inputPatchIds: [],
      outputPatchIds: [],
      manualPowerWatts: null,
      owner: 'ours',
      notes: '',
    };
    const spk2: StagePlotNode = {
      ...spk1,
      id: 'n-spk2',
      label: 'Main R',
      xFt: 28,
      yFt: 18,
    };
    const pedalboard: StagePlotNode = {
      id: 'n-pedals',
      kind: 'station',
      label: 'Guitar Rig',
      xFt: 12,
      yFt: 12,
      elevationFt: 0,
      rotationDeg: 0,
      widthFt: 3,
      depthFt: 2,
      modelId: null,
      assignedUnitId: null,
      patchDeviceId: null,
      inputPatchIds: [],
      outputPatchIds: [],
      manualPowerWatts: 1000, // 1000W + 1000W spk1 = 2000W / 120V = 16.67A (83% of 20A -> 80% amber warning!)
      owner: 'artist',
      notes: '',
    };

    const runToStrip: StageCableRun = {
      id: 'r-strip',
      kind: 'power',
      label: 'Strip Cord',
      fromEndpoint: { kind: 'power_drop', id: 'drop-sl' },
      toEndpoint: { kind: 'node', id: 'n-strip' },
      waypoints: [],
      verticalExtraFt: 0,
      slackPercent: 10,
      slackFt: 1,
      signalType: 'power-ac',
      cableModelId: null,
      linkedInputPatchId: null,
      linkedOutputPatchId: null,
      linkedDeviceId: null,
      cordOwner: 'ours',
      notes: '',
    };
    const runStringer: StageCableRun = {
      id: 'r-stringer',
      kind: 'power',
      label: 'Frontline Stringer',
      fromEndpoint: { kind: 'node', id: 'n-strip' },
      toEndpoint: { kind: 'node', id: 'n-spk2' },
      waypoints: [{ xFt: 16, yFt: 18 }],
      verticalExtraFt: 0,
      slackPercent: 0,
      slackFt: 0,
      signalType: 'power-ac',
      cableModelId: 'm-stringer',
      linkedInputPatchId: null,
      linkedOutputPatchId: null,
      linkedDeviceId: null,
      cordOwner: 'ours',
      notes: '',
    };
    const runSpk1: StageCableRun = {
      id: 'r-spk1',
      kind: 'power',
      label: 'Main L Power',
      fromEndpoint: { kind: 'node', id: 'n-strip' },
      toEndpoint: { kind: 'node', id: 'n-spk1' },
      waypoints: [],
      verticalExtraFt: 0,
      slackPercent: 0,
      slackFt: 2,
      signalType: 'power-ac',
      cableModelId: null,
      linkedInputPatchId: null,
      linkedOutputPatchId: null,
      linkedDeviceId: null,
      cordOwner: 'ours',
      notes: '',
    };
    const runPedalsFromTap: StageCableRun = {
      id: 'r-pedals',
      kind: 'power',
      label: 'Pedals Tap',
      fromEndpoint: { kind: 'run_tap', runId: 'r-stringer', tapIndex: 0 },
      toEndpoint: { kind: 'node', id: 'n-pedals' },
      waypoints: [],
      verticalExtraFt: 0,
      slackPercent: 0,
      slackFt: 0,
      signalType: 'power-ac',
      cableModelId: null,
      linkedInputPatchId: null,
      linkedOutputPatchId: null,
      linkedDeviceId: null,
      cordOwner: 'artist', // artist cord -> shouldn't trigger cable shortfall
      notes: '',
    };

    const basePlot: EventStagePlot = {
      ...createEmptyStagePlot('ev-1', baseAct.id),
      powerDrops: { schemaVersion: 1, items: [dropSl] },
      nodes: { schemaVersion: 1, items: [stripNode, spk1, spk2] },
      cableRuns: { schemaVersion: 1, items: [runToStrip, runStringer, runSpk1] },
    };
    const actPlot: EventStagePlot = {
      ...createEmptyStagePlot('ev-1', headliner.id, basePlot),
      nodes: { schemaVersion: 1, items: [pedalboard] },
      cableRuns: { schemaVersion: 1, items: [runPedalsFromTap] },
    };

    const effective = resolveEffectiveStagePlot(headliner, actPlot, basePlot);
    expect(effective.nodes).toHaveLength(4);
    expect(effective.powerDrops).toHaveLength(1);

    const verification = verifyEventStagePlots({
      eventId: 'ev-1',
      acts: [baseAct, headliner],
      plots: [basePlot, actPlot],
      models: [speakerModel, stripModel, stringerModel, extCordModel],
      cableSupply: [
        {
          modelId: 'm-ext25',
          modelName: extCordModel.name,
          quantity: 2,
          interconnect: extCordModel.specs.interconnect!,
        },
        {
          modelId: 'm-stringer',
          modelName: stringerModel.name,
          quantity: 1,
          interconnect: stringerModel.specs.interconnect!,
        },
      ],
    });

    // Total watts on drop-sl for Headliner: spk1 (1000W) + spk2 (1000W) + pedals via stringer tap (1000W) = 3000W = 25A on 20A breaker -> overload!
    const headlinerCircuits = verification.circuits.filter((c) => c.actId === headliner.id);
    expect(headlinerCircuits).toHaveLength(1);
    expect(headlinerCircuits[0]!.totalWatts).toBe(3000);
    expect(headlinerCircuits[0]!.status).toBe('overload_100pct');
    expect(verification.issues.some((i) => i.code === 'circuit_overload_100pct')).toBe(true);
    expect(verification.issues.some((i) => i.code === 'distro_overload')).toBe(true);
    expect(verification.supersededRequirementKinds).toContain('power-ac');

    // Stringer run computed 5 taps (4 midTaps + 1 endB tap) for Headliner
    const stringerRunVer = verification.runs.find(
      (r) => r.actId === headliner.id && r.runId === 'r-stringer',
    );
    expect(stringerRunVer?.taps).toHaveLength(5);
    expect(stringerRunVer?.taps[0]?.usedOutlets).toBe(1);

    // Strip built-in cord was recognized (not matched against extension cord supply)
    const stripRunVer = verification.runs.find((r) => r.runId === 'r-strip');
    expect(stripRunVer?.builtInCordLengthFt).toBe(15);
    expect(stripRunVer?.status).toBe('ok');

    // Deterministic SVG export renders cleanly
    const svg = renderStagePlotSvg(effective, { runVerifications: verification.runs });
    expect(svg).toContain('<svg ');
    expect(svg).toContain('SL 20A');
    expect(svg).toContain('Guitar Rig');
  });

  it('finds nearest polyline segment for bend insertion and renders off-stage margins in SVG', () => {
    const poly = [
      { xFt: 0, yFt: 0 },
      { xFt: 10, yFt: 0 },
      { xFt: 10, yFt: 10 },
    ];
    expect(findNearestSegmentIndex(poly, { xFt: 5, yFt: 1 })).toBe(0);
    expect(findNearestSegmentIndex(poly, { xFt: 9, yFt: 6 })).toBe(1);

    const act: EventAct = {
      id: 'act-wings',
      eventId: 'ev-1',
      name: 'Main Set',
      actKind: 'act',
      sortOrder: 0,
      setStartAt: null,
      setEndAt: null,
      notes: '',
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const plot: EventStagePlot = {
      ...createEmptyStagePlot('ev-1', act.id),
      leftWingFt: 8,
      rightWingFt: 6,
      backstageDepthFt: 10,
    };
    const eff = resolveEffectiveStagePlot(act, plot, null);
    const svg = renderStagePlotSvg(eff);
    expect(svg).toContain('BACKSTAGE (10 ft)');
    expect(svg).toContain('WING L');
    expect(svg).toContain('WING R');
  });

  it('sanitizes untrusted node.color values and escapes labels in renderStagePlotSvg', () => {
    const act: EventAct = {
      id: 'act-xss',
      eventId: 'ev-1',
      name: 'Main',
      actKind: 'act',
      sortOrder: 0,
      setStartAt: null,
      setEndAt: null,
      notes: '',
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const basePlot = createEmptyStagePlot('ev-1', 'act-xss');
    const plot = {
      ...basePlot,
      nodes: {
        schemaVersion: 1 as const,
        items: [
          {
            id: 'n-xss',
            kind: 'station' as const,
            label: '<script>alert(1)</script>',
            color: '"><script>alert(1)</script><rect fill="',
            xFt: 5,
            yFt: 5,
            elevationFt: 0,
            rotationDeg: 0,
            widthFt: 4,
            depthFt: 3,
            modelId: null,
            assignedUnitId: null,
            patchDeviceId: null,
            inputPatchIds: [],
            outputPatchIds: [],
            manualPowerWatts: null,
            owner: 'ours' as const,
            notes: '',
          },
        ],
      },
    };
    const eff = resolveEffectiveStagePlot(act, plot, null);
    const svg = renderStagePlotSvg(eff);
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(svg).toContain('fill="#eef2ff"');
  });

  it('infers EtherCON/CAT trunk connectors for CAT Box -> CAT Tails and skips built_in fanout demand', () => {
    const catBoxModel = makeModel({
      id: 'm-catbox',
      name: '4-ch XLR-F CAT Box',
      specs: {
        ...emptyModelSpecs(),
        interconnect: {
          signalTypes: ['audio-analog-cat'],
          endA: { form: 'chassis', connectors: [{ connectorType: 'ethercon-f', count: 1 }] },
          endB: { form: 'chassis', connectors: [{ connectorType: 'xlr-3f', count: 4 }] },
          lengthFt: null,
          lengthM: null,
        },
      },
    });
    const catTailsModel = makeModel({
      id: 'm-cattails',
      name: '4-ch XLR-M CAT Tails',
      specs: {
        ...emptyModelSpecs(),
        interconnect: {
          signalTypes: ['audio-analog-cat'],
          endA: { form: 'flying', connectors: [{ connectorType: 'ethercon-f', count: 1 }] },
          endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 4 }] },
          lengthFt: null,
          lengthM: null,
        },
      },
    });
    const etherconCable = makeModel({
      id: 'm-cat6-50',
      name: '50 ft Shielded EtherCON Cat6',
      specs: {
        ...emptyModelSpecs(),
        interconnect: {
          signalTypes: ['audio-analog-cat', 'audio-digital-dante', 'network-ethernet'],
          endA: { form: 'flying', connectors: [{ connectorType: 'ethercon-m', count: 1 }] },
          endB: { form: 'flying', connectors: [{ connectorType: 'ethercon-m', count: 1 }] },
          lengthFt: 50,
          lengthM: null,
        },
      },
    });

    const act: EventAct = {
      id: 'act-cat',
      eventId: 'ev-1',
      name: 'Main Set',
      actKind: 'act',
      sortOrder: 0,
      setStartAt: null,
      setEndAt: null,
      notes: '',
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const boxNode: StagePlotNode = {
      id: 'n-box',
      kind: 'device',
      label: 'CAT Box A',
      xFt: 6,
      yFt: 6,
      elevationFt: 0,
      rotationDeg: 0,
      widthFt: 2,
      depthFt: 1.5,
      modelId: 'm-catbox',
      assignedUnitId: null,
      patchDeviceId: 'dev-box',
      inputPatchIds: [],
      outputPatchIds: [],
      manualPowerWatts: null,
      owner: 'ours',
      notes: '',
    };
    const tailsNode: StagePlotNode = {
      ...boxNode,
      id: 'n-tails',
      label: 'CAT Tails A',
      xFt: 11,
      yFt: 30,
      modelId: 'm-cattails',
      patchDeviceId: 'dev-tails',
    };
    const mixerNode: StagePlotNode = {
      ...boxNode,
      id: 'n-mixer',
      label: 'FOH Mixer',
      xFt: 16,
      yFt: 30,
      modelId: null,
      patchDeviceId: 'dev-mixer',
    };
    const catTrunkRun: StageCableRun = {
      id: 'r-cat-trunk',
      kind: 'signal',
      label: 'CAT Box A Trunk',
      fromEndpoint: { kind: 'node', id: 'n-box' },
      toEndpoint: { kind: 'node', id: 'n-tails' },
      waypoints: [],
      verticalExtraFt: 0,
      slackPercent: 10,
      slackFt: 5,
      signalType: 'audio-analog-cat',
      cableModelId: null,
      linkedInputPatchId: null,
      linkedOutputPatchId: null,
      linkedDeviceId: 'dev-box',
      cordOwner: 'ours',
      notes: '',
    };
    const builtInFanoutRun: StageCableRun = {
      ...catTrunkRun,
      id: 'r-tails-fanout',
      label: 'CAT Tails A Fanout',
      fromEndpoint: { kind: 'node', id: 'n-tails' },
      toEndpoint: { kind: 'node', id: 'n-mixer' },
      slackPercent: 0,
      slackFt: 0,
      linkedDeviceId: 'dev-tails',
      cordOwner: 'built_in',
    };

    const plot: EventStagePlot = {
      ...createEmptyStagePlot('ev-1', act.id),
      nodes: { schemaVersion: 1, items: [boxNode, tailsNode, mixerNode] },
      cableRuns: { schemaVersion: 1, items: [catTrunkRun, builtInFanoutRun] },
    };

    const res = verifyEventStagePlots({
      eventId: 'ev-1',
      acts: [act],
      plots: [plot],
      models: [catBoxModel, catTailsModel, etherconCable],
      cableSupply: [
        {
          modelId: etherconCable.id,
          modelName: etherconCable.name,
          quantity: 1,
          interconnect: etherconCable.specs.interconnect!,
        },
      ],
    });

    const trunkVer = res.runs.find((r) => r.runId === 'r-cat-trunk');
    expect(trunkVer?.status).toBe('ok');
    expect(trunkVer?.matchResult?.matchedModelId).toBe('m-cat6-50');
    expect(trunkVer?.matchResult?.connectorWarning).toBe(false);

    const fanoutVer = res.runs.find((r) => r.runId === 'r-tails-fanout');
    expect(fanoutVer?.status).toBe('ok');
    expect(fanoutVer?.matchResult).toBeNull();
    expect(res.issues).toHaveLength(0);
  });
});

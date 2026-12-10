// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import type { ItemModel } from '../types/catalog.js';
import { emptyModelSpecs, emptyVersionedList } from '../types/specs.js';
import { buildWssProjectFromEvent } from './wss-project-export.js';
import { parseWssProjectSpeakers } from './wss-project-import.js';
import { buildAcousticProfileSummary, parseWssSpeakerJson } from './wss-speaker-parser.js';
import type { WssBalloonSymmetry, WssSpeakerJson } from './wss-types.js';

function makeTestSpeaker(id: string, symmetry: WssBalloonSymmetry): WssSpeakerJson {
  const frequenciesHz = [250, 1000, 4000];
  const polarAnglesDeg = [0, 30, 60, 90, 180];
  const meridianAnglesDeg =
    symmetry === 'axial' ? [0] : symmetry === 'quadrant' ? [0, 45, 90] : [0, 90, 180, 270];

  const F = frequenciesHz.length;
  const M = meridianAnglesDeg.length;
  const P = polarAnglesDeg.length;
  const attenuationDb: number[] = new Array(F * M * P).fill(0);

  for (let f = 0; f < F; f++) {
    for (let m = 0; m < M; m++) {
      for (let p = 0; p < P; p++) {
        // Encode distinct asymmetry per meridian for 'none' testing
        const merPenalty = meridianAnglesDeg[m] === 270 ? -4 : meridianAnglesDeg[m] === 90 ? -1 : 0;
        attenuationDb[(f * M + m) * P + p] = -(p * 3) + merPenalty;
      }
    }
  }

  return {
    format: 'wss-speaker-v1',
    id,
    name: `Test ${symmetry} Speaker`,
    manufacturer: 'EV',
    category: 'point-source',
    dimensionsMeters: { width: 0.36, height: 0.61, depth: 0.35 },
    acousticCenterOffset: { x: 0, y: 0, z: 0 },
    nominalDispersionDeg: { horizontal: 90, vertical: 60 },
    passbandHz: { low3dB: 55, high3dB: 20000 },
    sensitivity1W1mDbSpl: 98,
    maxContinuousSpl1mDb: 126,
    balloon: {
      frequenciesHz,
      symmetry,
      polarAnglesDeg,
      meridianAnglesDeg,
      onAxisMagDb: [-1, 0, -0.5],
      onAxisPhaseRad: [0, 0, 0],
      attenuationDb,
    },
  };
}

function makeModel(id: string, name: string, partial: Partial<ItemModel> = {}): ItemModel {
  return {
    id,
    slug: id,
    name,
    modelNumber: null,
    manufacturerId: null,
    categoryId: 'cat-speakers',
    trackingMode: 'serialized',
    isContainer: false,
    isPublic: false,
    defaultReplacementCostCents: null,
    weightGrams: null,
    imageAttachmentId: null,
    wssBuiltinSpeakerId: null,
    specs: emptyModelSpecs(),
    ports: emptyVersionedList(),
    requirements: emptyVersionedList(),
    provides: emptyVersionedList(),
    providesInternally: emptyVersionedList(),
    enrichmentStatus: 'unreviewed',
    archivedAt: null,
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  };
}

describe('WebSpeakerSim pure-JSON codecs (D1, F2, N8, N9)', () => {
  it('parses .wss-speaker.json across all 3 BalloonSymmetry modes and preserves asymmetric vertical lobes', () => {
    for (const sym of ['axial', 'quadrant', 'none'] as const) {
      const spk = makeTestSpeaker(`spk-${sym}`, sym);
      const parsed = parseWssSpeakerJson(JSON.stringify(spk));
      const summary = buildAcousticProfileSummary(parsed);
      expect(summary.summaryVersion).toBe(1);
      expect(summary.symmetry).toBe(sym);
      expect(summary.horizontalPolar.length).toBeGreaterThan(0);
      expect(summary.verticalPolar.length).toBeGreaterThan(0);

      if (sym === 'none') {
        const vSlice = summary.verticalPolar[0];
        // Negative side (-180..-30) uses meridian 270 (-4 dB extra), positive (+30..+180) uses meridian 90 (-1 dB)
        const neg30 = vSlice.attenuationDb[vSlice.anglesDeg.indexOf(-30)];
        const pos30 = vSlice.attenuationDb[vSlice.anglesDeg.indexOf(30)];
        expect(neg30).toBe(-7);
        expect(pos30).toBe(-4);
      }
    }

    // Rejects mismatched F*M*P attenuationDb length
    const bad = makeTestSpeaker('bad', 'axial');
    const broken = { ...bad, balloon: { ...bad.balloon, attenuationDb: [0, 0] } };
    expect(() => parseWssSpeakerJson(JSON.stringify(broken))).toThrow(/F\*M\*P/);
  });

  it('exports complete golden ProjectScene & round-trips pointSources, subArrays, centerline mirror & muted', () => {
    const customMain = makeTestSpeaker('ev-zlx-12bt-custom', 'quadrant');
    const mainModel = makeModel('m-main', 'EV ZLX-12BT', {
      specs: { ...emptyModelSpecs(), role: 'main' },
    });
    const subModel = makeModel('m-sub', 'EV EKX-18SP', {
      wssBuiltinSpeakerId: 'builtin-sub-18-reflex',
      specs: { ...emptyModelSpecs(), role: 'sub' },
    });
    const wedgeModel = makeModel('m-wedge', 'Floor Wedge', {
      wssBuiltinSpeakerId: 'builtin-top-12-90x60',
      specs: { ...emptyModelSpecs(), role: 'monitor' },
    });
    const unmappedModel = makeModel('m-unmapped', 'Mystery Box');

    const exported = buildWssProjectFromEvent(
      { id: 'ev-42', name: 'Spring Concert' },
      [
        { model: mainModel, quantity: 3, attachedSpeaker: customMain }, // 1 L/R pair + 1 center
        { model: subModel, quantity: 4, attachedSpeaker: null }, // 4-box sub array
        { model: wedgeModel, quantity: 2, attachedSpeaker: null }, // excluded monitor
        { model: unmappedModel, quantity: 1, attachedSpeaker: null }, // no acoustic data
      ],
      { exportedAtIso: '2026-06-01T12:00:00.000Z' },
    );

    expect(exported.bundle.format).toBe('wss-project-v1');
    expect(exported.bundle.scene.surfaces.length).toBeGreaterThanOrEqual(2);
    expect(exported.bundle.scene.dspGroups.length).toBeGreaterThanOrEqual(3);
    expect(exported.bundle.scene.pointSources).toHaveLength(2); // 1 mirrored L/R + 1 center
    expect(exported.bundle.scene.subArrays).toHaveLength(1);
    expect(exported.bundle.scene.subArrays[0].boxCount).toBe(4);
    expect(exported.skippedSpeakers).toHaveLength(2);

    // Round-trip import verifies 3 mains + 4 subs + exact attachment & builtin matching
    const imported = parseWssProjectSpeakers(
      exported.json,
      [mainModel, subModel, wedgeModel, unmappedModel],
      new Map([['m-main', 'ev-zlx-12bt-custom']]),
    );
    const mainTally = imported.speakers.find((s) => s.speakerId === 'ev-zlx-12bt-custom');
    const subTally = imported.speakers.find((s) => s.speakerId === 'builtin-sub-18-reflex');
    expect(mainTally?.activeCount).toBe(3);
    expect(mainTally?.suggestedModelId).toBe('m-main');
    expect(mainTally?.matchConfidence).toBe('exact_attachment');
    expect(subTally?.activeCount).toBe(4);
    expect(subTally?.suggestedModelId).toBe('m-sub');
    expect(subTally?.matchConfidence).toBe('exact_builtin');
  });

  it('suppresses mirrorLeftRight doubling when |position.y| <= 1e-3 and separates muted cabinets', () => {
    const bundle = buildWssProjectFromEvent({ id: 'ev-1', name: 'Centerline Test' }, [], {
      exportedAtIso: '2026-06-01T00:00:00.000Z',
    }).bundle;
    const withCenter = {
      ...bundle,
      scene: {
        ...bundle.scene,
        pointSources: [
          {
            id: 'ps-center',
            name: 'Center',
            speakerId: 'builtin-top-12-90x60',
            dspGroupId: 'grp-mains',
            position: { x: 0, y: 0, z: 3 },
            orientation: { azimuthDeg: 0, tiltDeg: -10, rollDeg: 0 },
            mirrorLeftRight: true, // |y| = 0 -> MUST count as 1, not 2!
            trimGainDb: 0,
            trimDelayMs: 0,
            invertPolarity: false,
            muted: false,
          },
          {
            id: 'ps-muted',
            name: 'Muted Pair',
            speakerId: 'builtin-top-12-90x60',
            dspGroupId: 'grp-mains',
            position: { x: 0, y: 4, z: 3 },
            orientation: { azimuthDeg: 0, tiltDeg: -10, rollDeg: 0 },
            mirrorLeftRight: true,
            trimGainDb: 0,
            trimDelayMs: 0,
            invertPolarity: false,
            muted: true,
          },
        ],
      },
    };

    const parsed = parseWssProjectSpeakers(JSON.stringify(withCenter), []);
    expect(parsed.speakers[0].activeCount).toBe(1);
    expect(parsed.speakers[0].mutedCount).toBe(2);
  });
});

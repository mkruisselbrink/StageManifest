// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Unit tests for Event Patch List multi-hop routing, Festival Base inheritance, stand display, and Changeover Matrix. */

import { describe, expect, it } from 'vitest';
import {
  buildFestivalChangeoverMatrix,
  formatPatchStandDisplay,
  formatStandTypeLabel,
  resolveEffectiveActPatches,
  resolveInputSignalChain,
  resolveOutputSignalChain,
} from '../index.js';
import {
  ALL_MODELS,
  CATBOX_SEND_ONLY,
  CONDENSER_MODEL,
  makeAct,
  makeDevice,
  makeInput,
  makeOutput,
  MIXER_MODEL,
  SM58_MODEL,
  STAGEBOX_MODEL,
  SUBSNAKE_6X2,
} from './patch-test-fixtures.js';

describe('Event Patch List routing & multi-hop resolution', () => {
  it('resolves multi-hop Subsnake -> Stagebox -> Mixer chains and explicit routingHops overrides', () => {
    const mixer = makeDevice('dev-mix', 'mixer', 'FOH SQ-5', MIXER_MODEL.id);
    const stagebox = makeDevice('dev-dx', 'stagebox', 'DX168', STAGEBOX_MODEL.id, {
      upstreamDeviceId: mixer.id,
      upstreamStartChannel: 1,
      trunkLengthFt: 100,
    });
    const snake = makeDevice('dev-snk', 'subsnake', 'SL Drum Snake', SUBSNAKE_6X2.id, {
      upstreamDeviceId: stagebox.id,
      upstreamStartChannel: 5,
      upstreamReturnStartChannel: 3,
    });
    const devicesById = new Map([mixer, stagebox, snake].map((d) => [d.id, d]));

    const autoInput = makeInput('in-1', 'act-1', 1, 'Kick', {
      entryDeviceId: snake.id,
      entryChannel: 2,
    });
    const autoChain = resolveInputSignalChain(autoInput, devicesById);
    expect(autoChain.hasCycle).toBe(false);
    expect(autoChain.mixerDeviceId).toBe(mixer.id);
    expect(autoChain.mixerChannel).toBe(6);
    expect(autoChain.hops.map((h) => `${h.deviceLabel}:${h.channel}`)).toEqual([
      'SL Drum Snake:2',
      'DX168:6',
      'FOH SQ-5:6',
    ]);
    expect(autoChain.summary).toBe(
      'SL Drum Snake Ch\u00A02 → DX168 Ch\u00A06 → FOH SQ-5 Ch\u00A06',
    );

    const overrideInput = makeInput('in-2', 'act-1', 2, 'Snare', {
      entryDeviceId: snake.id,
      entryChannel: 4,
      routingHops: {
        schemaVersion: 1,
        items: [
          { deviceId: snake.id, channel: 4 },
          { deviceId: stagebox.id, channel: 12 },
          { deviceId: mixer.id, channel: 12 },
        ],
      },
    });
    const ovChain = resolveInputSignalChain(overrideInput, devicesById);
    expect(ovChain.mixerChannel).toBe(12);
    expect(ovChain.hops[1]?.channel).toBe(12);

    const outPatch = makeOutput('out-1', 'act-1', 1, 'Wedge SL', {
      mixerDeviceId: mixer.id,
      mixerOutputLabel: 'Aux 1',
      returnDeviceId: snake.id,
      returnChannel: 2,
    });
    const outChain = resolveOutputSignalChain(outPatch, devicesById);
    expect(outChain.hops.map((h) => h.deviceId)).toEqual([mixer.id, stagebox.id, snake.id]);
    expect(outChain.hops[1]?.channel).toBe(4); // returnStartChannel 3 + (2 - 1) = 4
  });

  it('detects cyclic upstream links safely without looping infinitely', () => {
    const devA = makeDevice('a', 'subsnake', 'Box A', CATBOX_SEND_ONLY.id, {
      upstreamDeviceId: 'b',
      upstreamStartChannel: 1,
    });
    const devB = makeDevice('b', 'stagebox', 'Box B', STAGEBOX_MODEL.id, {
      upstreamDeviceId: 'a',
      upstreamStartChannel: 1,
    });
    const devicesById = new Map([devA, devB].map((d) => [d.id, d]));
    const chain = resolveInputSignalChain(
      makeInput('in-c', 'act-1', 1, 'Cycle', { entryDeviceId: 'a', entryChannel: 1 }),
      devicesById,
    );
    expect(chain.hasCycle).toBe(true);
  });
});

describe('Festival Base inheritance, stand display & Changeover Matrix', () => {
  it('propagates festival_base rows, applies replace/unused overrides, resolves shared stands, and builds matrix', () => {
    const base = makeAct('act-base', 'Festival House Base', {
      actKind: 'festival_base',
      sortOrder: 0,
    });
    const act1 = makeAct('act-1', 'Act 1: Opener', { sortOrder: 1 });
    const act2 = makeAct('act-2', 'Act 2: Headliner', { sortOrder: 2 });

    const baseIn1 = makeInput('in-b1', base.id, 1, 'Main L', {
      gearModelId: CONDENSER_MODEL.id,
      phantom48v: true,
      standType: 'extra_tall',
      standNote: 'K&M Stereo Bar',
      changeoverMode: 'shared_house',
    });
    const baseIn2 = makeInput('in-b2', base.id, 2, 'Main R', {
      gearModelId: CONDENSER_MODEL.id,
      phantom48v: true,
      standType: 'extra_tall',
      sharedStandWithPatchId: baseIn1.id,
      changeoverMode: 'shared_house',
    });
    const baseIn3 = makeInput('in-b3', base.id, 3, 'Lead Vox', {
      gearModelId: SM58_MODEL.id,
      standType: 'tall_boom',
      changeoverMode: 'reusable',
    });

    const act1Unused3 = makeInput('in-a1-u3', act1.id, 3, 'Lead Vox', {
      basePatchId: baseIn3.id,
      overrideAction: 'unused',
    });
    const act2Override3 = makeInput('in-a2-r3', act2.id, 3, 'Lead Vox (Condenser)', {
      basePatchId: baseIn3.id,
      overrideAction: 'replace',
      gearModelId: CONDENSER_MODEL.id,
      phantom48v: true,
      standType: 'tall_boom',
    });
    const act2Guest4 = makeInput('in-a2-g4', act2.id, 4, 'Guest Violin', {
      gearModelId: SM58_MODEL.id,
      standType: 'custom',
      standNote: 'Clip mount',
    });

    const resolved = resolveEffectiveActPatches(
      [act2, act1, base],
      [],
      [baseIn1, baseIn2, baseIn3, act1Unused3, act2Override3, act2Guest4],
      [],
    );
    expect(resolved.map((r) => r.act.id)).toEqual([base.id, act1.id, act2.id]);
    const rAct1 = resolved[1]!;
    expect(rAct1.inputs.find((i) => i.patch.channelNumber === 1)?.origin).toBe('inherited_base');
    expect(rAct1.inputs.find((i) => i.patch.channelNumber === 3)?.origin).toBe('unused_base');
    expect(rAct1.inputs.find((i) => i.patch.channelNumber === 3)?.isActive).toBe(false);

    expect(formatStandTypeLabel('extra_tall')).toBe('Extra-Tall / Light Stand');
    expect(formatPatchStandDisplay(baseIn1, rAct1.inputs)).toBe(
      'Extra-Tall / Light Stand · K&M Stereo Bar',
    );
    expect(formatPatchStandDisplay(baseIn2, rAct1.inputs)).toBe(
      '↳\u00a0Shared\u00a0w/ Ch 1 (Main L)',
    );

    const modelsById = new Map(ALL_MODELS.map((m) => [m.id, m]));
    const matrix = buildFestivalChangeoverMatrix(
      [base, act1, act2],
      [],
      [baseIn1, baseIn2, baseIn3, act1Unused3, act2Override3, act2Guest4],
      [],
      modelsById,
    );
    const ch3 = matrix.inputRows.find((r) => r.slotNumber === 3)!;
    expect(ch3.hasAnyChange).toBe(true);
    expect(ch3.cellsByActId[act1.id]?.status).toBe('unused');
    expect(ch3.cellsByActId[act2.id]?.status).toBe('changed');
    expect(ch3.cellsByActId[act2.id]?.changes).toContain('+48V ON');
    const ch4 = matrix.inputRows.find((r) => r.slotNumber === 4)!;
    expect(ch4.cellsByActId[act2.id]?.status).toBe('added');
  });
});

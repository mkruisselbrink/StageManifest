// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure-JSON `.wss-speaker.json` (`format: 'wss-speaker-v1'`) parser and
 * `AcousticProfileSummary` extractor handling all 3 `BalloonSymmetry` modes
 * (`'axial'`, `'quadrant'`, `'none'`) with exact `((fIdx * M + mIdx) * P + pIdx)` indexing.
 */

import type {
  AcousticProfileSummary,
  PolarSliceCurve,
  WssBalloonSymmetry,
  WssDirectivityBalloonJson,
  WssSpeakerJson,
} from './wss-types.js';

const POLAR_TARGET_BANDS_HZ: readonly number[] = [250, 500, 1000, 2000, 4000, 8000];

function foldMeridianDeg(meridianDeg: number, symmetry: WssBalloonSymmetry): number {
  if (symmetry === 'axial') return 0;
  let g = meridianDeg % 360;
  if (g < 0) g += 360;
  if (symmetry === 'quadrant') {
    if (g <= 90) return g;
    if (g <= 180) return 180 - g;
    if (g <= 270) return g - 180;
    return 360 - g;
  }
  return g;
}

function nearestIndex(arr: readonly number[], target: number): number {
  let bestIdx = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < arr.length; i++) {
    const d = Math.abs(arr[i] - target);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function nearestLogFreqIndex(freqs: readonly number[], targetHz: number): number {
  let bestIdx = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < freqs.length; i++) {
    const f = Math.max(1, freqs[i]);
    const d = Math.abs(Math.log2(f / targetHz));
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function extractPolarPlane(
  balloon: WssDirectivityBalloonJson,
  fIdx: number,
  positiveMeridianDeg: number,
  negativeMeridianDeg: number,
): PolarSliceCurve {
  const M = balloon.meridianAnglesDeg.length;
  const P = balloon.polarAnglesDeg.length;

  const posMIdx = nearestIndex(
    balloon.meridianAnglesDeg,
    foldMeridianDeg(positiveMeridianDeg, balloon.symmetry),
  );
  const negMIdx = nearestIndex(
    balloon.meridianAnglesDeg,
    foldMeridianDeg(negativeMeridianDeg, balloon.symmetry),
  );

  const anglesDeg: number[] = [];
  const attenuationDb: number[] = [];

  // Negative side: -180 .. -step (excluding 0 deg duplicate)
  for (let p = P - 1; p >= 1; p--) {
    const polar = balloon.polarAnglesDeg[p];
    anglesDeg.push(-polar);
    attenuationDb.push(Number(balloon.attenuationDb[(fIdx * M + negMIdx) * P + p].toFixed(2)));
  }

  // Positive side: 0 .. +180
  for (let p = 0; p < P; p++) {
    const polar = balloon.polarAnglesDeg[p];
    anglesDeg.push(polar);
    attenuationDb.push(Number(balloon.attenuationDb[(fIdx * M + posMIdx) * P + p].toFixed(2)));
  }

  return {
    frequencyHz: Math.round(balloon.frequenciesHz[fIdx]),
    anglesDeg,
    attenuationDb,
  };
}

/**
 * Parses and strictly validates a `.wss-speaker.json` (`wss-speaker-v1`) payload,
 * including contiguous `attenuationDb.length === F * M * P` invariant verification.
 */
export function parseWssSpeakerJson(jsonText: string): WssSpeakerJson {
  const raw = JSON.parse(jsonText) as Record<string, unknown>;
  if (!raw || typeof raw !== 'object' || typeof raw.name !== 'string' || !raw.balloon) {
    throw new Error('Invalid .wss-speaker.json: missing required name or balloon.');
  }
  if (raw.format !== undefined && raw.format !== 'wss-speaker-v1') {
    throw new Error(`Unsupported speaker format: "${String(raw.format)}"`);
  }

  const b = raw.balloon as Record<string, unknown>;
  if (
    !Array.isArray(b.frequenciesHz) ||
    !Array.isArray(b.polarAnglesDeg) ||
    !Array.isArray(b.meridianAnglesDeg) ||
    !Array.isArray(b.onAxisMagDb) ||
    !Array.isArray(b.attenuationDb)
  ) {
    throw new Error('Invalid .wss-speaker.json: balloon arrays are missing or malformed.');
  }

  const F = b.frequenciesHz.length;
  const M = b.meridianAnglesDeg.length;
  const P = b.polarAnglesDeg.length;
  if (F === 0 || M === 0 || P === 0) {
    throw new Error('Invalid .wss-speaker.json: balloon dimensions must be non-empty.');
  }
  if (b.onAxisMagDb.length !== F) {
    throw new Error(
      `Invalid .wss-speaker.json: onAxisMagDb length (${b.onAxisMagDb.length}) !== F (${F}).`,
    );
  }
  if (b.attenuationDb.length !== F * M * P) {
    throw new Error(
      `Invalid .wss-speaker.json: attenuationDb length (${b.attenuationDb.length}) !== F*M*P (${F * M * P}).`,
    );
  }

  const symmetry: WssBalloonSymmetry =
    b.symmetry === 'axial' || b.symmetry === 'quadrant' || b.symmetry === 'none'
      ? b.symmetry
      : 'quadrant';

  return {
    ...(raw as unknown as WssSpeakerJson),
    format: 'wss-speaker-v1',
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id : 'wss-speaker',
    manufacturer: typeof raw.manufacturer === 'string' ? raw.manufacturer : 'Unknown',
    category: raw.category === 'subwoofer' ? 'subwoofer' : 'point-source',
    balloon: {
      ...(b as unknown as WssDirectivityBalloonJson),
      symmetry,
    },
  };
}

/**
 * Extracts a compact, cacheable `AcousticProfileSummary` (`summaryVersion: 1`)
 * for zero-dep inline SVG FR & H/V polar rendering directly from `.wss-speaker.json`.
 */
export function buildAcousticProfileSummary(speaker: WssSpeakerJson): AcousticProfileSummary {
  const { balloon } = speaker;
  const seenFreqIndices = new Set<number>();
  const bandIndices: number[] = [];

  for (const targetHz of POLAR_TARGET_BANDS_HZ) {
    if (
      targetHz < balloon.frequenciesHz[0] * 0.8 ||
      targetHz > balloon.frequenciesHz[balloon.frequenciesHz.length - 1] * 1.25
    ) {
      continue;
    }
    const idx = nearestLogFreqIndex(balloon.frequenciesHz, targetHz);
    if (!seenFreqIndices.has(idx)) {
      seenFreqIndices.add(idx);
      bandIndices.push(idx);
    }
  }
  if (bandIndices.length === 0) {
    bandIndices.push(Math.floor(balloon.frequenciesHz.length / 2));
  }

  // Horizontal plane: +y_L (0 deg left) & -y_L (180 deg right)
  // Vertical plane: +z_L (90 deg top) & -z_L (270 deg bottom)
  const horizontalPolar = bandIndices.map((fIdx) => extractPolarPlane(balloon, fIdx, 0, 180));
  const verticalPolar = bandIndices.map((fIdx) => extractPolarPlane(balloon, fIdx, 90, 270));

  return {
    summaryVersion: 1,
    speakerId: speaker.id,
    name: speaker.name,
    manufacturer: speaker.manufacturer,
    category: speaker.category,
    symmetry: balloon.symmetry,
    dimensionsMeters: speaker.dimensionsMeters,
    nominalDispersionDeg: {
      horizontal: speaker.nominalDispersionDeg.horizontal,
      vertical: speaker.nominalDispersionDeg.vertical,
    },
    passbandHz: speaker.passbandHz,
    sensitivity1W1mDbSpl: speaker.sensitivity1W1mDbSpl,
    maxContinuousSpl1mDb: speaker.maxContinuousSpl1mDb,
    onAxis: {
      frequenciesHz: balloon.frequenciesHz.map((f) => Number(f.toFixed(1))),
      magDb: balloon.onAxisMagDb.map((m) => Number(m.toFixed(2))),
    },
    horizontalPolar,
    verticalPolar,
  };
}

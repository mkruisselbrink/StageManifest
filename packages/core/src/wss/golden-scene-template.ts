// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Complete golden `WebSpeakerSim` v1 `ProjectScene` & `ColormapConfig` template
 * synchronized with `WebSpeakerSim/src/library/demo-presets.ts` and `colormap-config.ts`.
 *
 * Refresh procedure: whenever `WebSpeakerSim`'s `ProjectScene` schema adds required fields,
 * export a fresh `.wss-project.json` from `WebSpeakerSim`, update this template, and run
 * `npm run verify:wss -- ../WebSoundTools`.
 */

import type { WssProjectBundle } from './wss-types.js';

/** Creates a complete, valid starter `WssProjectBundle` with empty speaker placements. */
export function createGoldenWssProjectTemplate(
  projectId: string,
  projectName: string,
  exportedAtIso: string,
): WssProjectBundle {
  return {
    format: 'wss-project-v1',
    exportedAtIso,
    scene: {
      id: projectId,
      name: projectName,
      driveOffsetDb: -6,
      atmosphere: {
        temperatureCelsius: 20,
        relativeHumidityPercent: 50,
        pressureKpa: 101.325,
      },
      reflectors: [
        {
          id: 'ground-plane',
          normal: { x: 0, y: 0, z: 1 },
          offset: 0,
          reflectionFactor: 0.9,
          enabled: true,
        },
      ],
      bandSelection: {
        kind: 'band-average',
        label: 'Broadband Pink (A-Weighted)',
        minHz: 31.5,
        maxHz: 16000,
        weighting: 'A',
        spectrumShape: 'pink',
      },
      planBounds: { xMin: -5, xMax: 20, yMin: -7, yMax: 7 },
      sectionBounds: { xMin: -5, xMax: 20, zMin: 0, zMax: 6, sliceYM: 0 },
      defaultListenerHeightM: 1.65,
      surfaces: [
        {
          id: 'surf-floor',
          name: 'Main Audience Floor',
          role: 'audience',
          enabled: true,
          xStart: 1.5,
          xEnd: 18.5,
          yCenter: 0,
          widthStart: 12,
          widthEnd: 12,
          zStart: 0,
          zEnd: 0,
          earHeightM: 1.65,
        },
        {
          id: 'surf-stage',
          name: 'Stage Deck',
          role: 'stage',
          enabled: true,
          xStart: -4.2,
          xEnd: -0.8,
          yCenter: 0,
          widthStart: 9,
          widthEnd: 9,
          zStart: 0.9,
          zEnd: 0.9,
          earHeightM: 1.55,
        },
      ],
      dspGroups: [
        {
          id: 'grp-mains',
          name: 'Main PA Tops',
          color: '#38bdf8',
          dsp: {
            gainDb: 0,
            delayMs: 0,
            invertPolarity: false,
            muted: false,
            highPass: { topology: 'linkwitz-riley-24', frequencyHz: 90 },
            lowPass: { topology: 'off', frequencyHz: 120 },
            eqBands: [],
          },
        },
        {
          id: 'grp-fills',
          name: 'Fills',
          color: '#10b981',
          dsp: {
            gainDb: -3,
            delayMs: 0,
            invertPolarity: false,
            muted: false,
            highPass: { topology: 'linkwitz-riley-24', frequencyHz: 100 },
            lowPass: { topology: 'off', frequencyHz: 120 },
            eqBands: [],
          },
        },
        {
          id: 'grp-subs',
          name: 'Subwoofers',
          color: '#f59e0b',
          dsp: {
            gainDb: 0,
            delayMs: 0,
            invertPolarity: false,
            muted: false,
            highPass: { topology: 'butterworth-24', frequencyHz: 32 },
            lowPass: { topology: 'linkwitz-riley-24', frequencyHz: 90 },
            eqBands: [],
          },
        },
      ],
      pointSources: [],
      subArrays: [],
      virtualMics: [
        {
          id: 'mic-foh',
          name: 'FOH Reference',
          color: '#38bdf8',
          position: { x: 12, y: 0, z: 1.65 },
          enabled: true,
        },
      ],
    },
    colormap: {
      palette: 'turbo',
      rangeMode: 'auto-21',
      stepped: false,
      minSplDb: 84,
      maxSplDb: 114,
      isolineStepDb: 3,
      showOutsideSurfaces: true,
    },
    customSpeakers: [],
  };
}

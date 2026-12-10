// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Portable `WebSpeakerSim` v1 JSON types (`.wss-speaker.json`, `.wss-project.json`)
 * and cached `AcousticProfileSummary` metadata schema (`summaryVersion: 1`).
 */

/** Symmetry class governing meridian angle folding in a `DirectivityBalloon`. */
export type WssBalloonSymmetry = 'axial' | 'quadrant' | 'none';

/** Serialized 3D loudspeaker directivity balloon with contiguous `((fIdx * M + mIdx) * P + pIdx)` layout. */
export interface WssDirectivityBalloonJson {
  readonly frequenciesHz: readonly number[];
  readonly symmetry: WssBalloonSymmetry;
  readonly polarAnglesDeg: readonly number[];
  readonly meridianAnglesDeg: readonly number[];
  readonly onAxisMagDb: readonly number[];
  readonly onAxisPhaseRad: readonly number[];
  readonly attenuationDb: readonly number[];
  readonly offAxisPhaseRad?: readonly number[];
}

/** Portable `.wss-speaker.json` (`format: 'wss-speaker-v1'`) payload. */
export interface WssSpeakerJson {
  readonly format?: 'wss-speaker-v1';
  readonly id: string;
  readonly name: string;
  readonly manufacturer: string;
  readonly category: 'point-source' | 'subwoofer';
  readonly origin?: string;
  readonly description?: string;
  readonly dimensionsMeters: {
    readonly width: number;
    readonly height: number;
    readonly depth: number;
  };
  readonly acousticCenterOffset: { readonly x: number; readonly y: number; readonly z: number };
  readonly nominalDispersionDeg: {
    readonly horizontal: number;
    readonly vertical: number;
    readonly asymmetricVertical?: { readonly upDeg: number; readonly downDeg: number };
  };
  readonly passbandHz: { readonly low3dB: number; readonly high3dB: number };
  readonly sensitivity1W1mDbSpl: number;
  readonly maxContinuousSpl1mDb: number;
  readonly balloon: WssDirectivityBalloonJson;
}

/** Single polar plot curve (angles `-180..+180` deg and relative attenuation in dB). */
export interface PolarSliceCurve {
  readonly frequencyHz: number;
  readonly anglesDeg: readonly number[];
  readonly attenuationDb: readonly number[];
}

/** Compact pre-sampled acoustic summary cached in `attachments.metadata_json` (`summaryVersion: 1`). */
export interface AcousticProfileSummary {
  readonly summaryVersion: 1;
  readonly speakerId: string;
  readonly name: string;
  readonly manufacturer: string;
  readonly category: 'point-source' | 'subwoofer';
  readonly symmetry: WssBalloonSymmetry;
  readonly dimensionsMeters: {
    readonly width: number;
    readonly height: number;
    readonly depth: number;
  };
  readonly nominalDispersionDeg: { readonly horizontal: number; readonly vertical: number };
  readonly passbandHz: { readonly low3dB: number; readonly high3dB: number };
  readonly sensitivity1W1mDbSpl: number;
  readonly maxContinuousSpl1mDb: number;
  readonly onAxis: {
    readonly frequenciesHz: readonly number[];
    readonly magDb: readonly number[];
  };
  readonly horizontalPolar: readonly PolarSliceCurve[];
  readonly verticalPolar: readonly PolarSliceCurve[];
}

/** Built-in `WebSpeakerSim` parametric speaker catalog entries for import/export matching. */
export interface WssBuiltinSpeakerInfo {
  readonly id: string;
  readonly name: string;
  readonly category: 'point-source' | 'subwoofer';
}

/** Built-in `WebSpeakerSim` speaker IDs (synchronized with `WebSpeakerSim/src/library/builtin-speakers.ts`). */
export const WSS_BUILTIN_SPEAKERS: readonly WssBuiltinSpeakerInfo[] = [
  {
    id: 'builtin-top-8-90x70',
    name: 'Compact 8" 2-Way Active Top (90°×70°)',
    category: 'point-source',
  },
  {
    id: 'builtin-top-10-90x60',
    name: 'Standard 10" 2-Way Active Top (90°×60°)',
    category: 'point-source',
  },
  {
    id: 'builtin-top-12-90x60',
    name: 'High-Output 12" 2-Way Active Top (90°×60°)',
    category: 'point-source',
  },
  {
    id: 'builtin-top-15-60x40',
    name: 'Long-Throw 15" 2-Way Active Top (60°×40°)',
    category: 'point-source',
  },
  { id: 'builtin-sub-15-reflex', name: 'Compact 15" Bass-Reflex Subwoofer', category: 'subwoofer' },
  { id: 'builtin-sub-18-reflex', name: 'Touring 18" Bass-Reflex Subwoofer', category: 'subwoofer' },
];

/** Placed full-range loudspeaker inside a `.wss-project.json` scene. */
export interface WssPointSource {
  readonly id: string;
  readonly name: string;
  readonly speakerId: string;
  readonly dspGroupId: string;
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  readonly orientation: {
    readonly azimuthDeg: number;
    readonly tiltDeg: number;
    readonly rollDeg: number;
  };
  readonly mirrorLeftRight: boolean;
  readonly trimGainDb: number;
  readonly trimDelayMs: number;
  readonly invertPolarity: boolean;
  readonly muted: boolean;
}

/** Parameterized subwoofer array inside a `.wss-project.json` scene. */
export interface WssSubArray {
  readonly id: string;
  readonly name: string;
  readonly speakerId: string;
  readonly dspGroupId: string;
  readonly mode: 'broadside' | 'cardioid-csa' | 'end-fire' | 'delay-arc';
  readonly boxCount: number;
  readonly origin: { readonly x: number; readonly y: number; readonly z: number };
  readonly azimuthDeg: number;
  readonly spacingM: number;
  readonly cardioidDepthOffsetM: number;
  readonly tuningFrequencyHz: number;
  readonly arcAngleDeg: number;
  readonly muted: boolean;
}

/** Complete `WebSpeakerSim` v1 `ProjectScene` JSON structure. */
export interface WssProjectScene {
  readonly id: string;
  readonly name: string;
  readonly driveOffsetDb: number;
  readonly atmosphere: {
    readonly temperatureCelsius: number;
    readonly relativeHumidityPercent: number;
    readonly pressureKpa: number;
  };
  readonly reflectors: readonly {
    readonly id: string;
    readonly normal: { readonly x: number; readonly y: number; readonly z: number };
    readonly offset: number;
    readonly reflectionFactor: number;
    readonly enabled: boolean;
  }[];
  readonly bandSelection:
    | { readonly kind: 'single'; readonly frequencyHz: number }
    | {
        readonly kind: 'band-average';
        readonly label: string;
        readonly minHz: number;
        readonly maxHz: number;
        readonly weighting: 'Z' | 'A' | 'C';
        readonly spectrumShape: 'pink' | 'music';
      };
  readonly planBounds: {
    readonly xMin: number;
    readonly xMax: number;
    readonly yMin: number;
    readonly yMax: number;
  };
  readonly sectionBounds: {
    readonly xMin: number;
    readonly xMax: number;
    readonly zMin: number;
    readonly zMax: number;
    readonly sliceYM: number;
  };
  readonly defaultListenerHeightM: number;
  readonly surfaces: readonly {
    readonly id: string;
    readonly name: string;
    readonly role: 'audience' | 'stage';
    readonly enabled: boolean;
    readonly xStart: number;
    readonly xEnd: number;
    readonly yCenter: number;
    readonly widthStart: number;
    readonly widthEnd: number;
    readonly zStart: number;
    readonly zEnd: number;
    readonly earHeightM: number;
  }[];
  readonly dspGroups: readonly {
    readonly id: string;
    readonly name: string;
    readonly color: string;
    readonly dsp: {
      readonly gainDb: number;
      readonly delayMs: number;
      readonly invertPolarity: boolean;
      readonly muted: boolean;
      readonly highPass: { readonly topology: string; readonly frequencyHz: number };
      readonly lowPass: { readonly topology: string; readonly frequencyHz: number };
      readonly eqBands: readonly unknown[];
    };
  }[];
  readonly pointSources: readonly WssPointSource[];
  readonly subArrays: readonly WssSubArray[];
  readonly virtualMics: readonly {
    readonly id: string;
    readonly name: string;
    readonly color: string;
    readonly position: { readonly x: number; readonly y: number; readonly z: number };
    readonly enabled: boolean;
  }[];
}

/** Complete portable `.wss-project.json` (`format: 'wss-project-v1'`) bundle. */
export interface WssProjectBundle {
  readonly format: 'wss-project-v1';
  readonly exportedAtIso: string;
  readonly scene: WssProjectScene;
  readonly colormap: {
    readonly palette: 'turbo' | 'inferno' | 'viridis';
    readonly rangeMode: 'auto-6' | 'auto-12' | 'auto-21' | 'auto-36' | 'manual';
    readonly stepped: boolean;
    readonly minSplDb: number;
    readonly maxSplDb: number;
    readonly isolineStepDb: 0 | 1 | 2 | 3 | 6;
    readonly showOutsideSurfaces: boolean;
  };
  readonly customSpeakers: readonly WssSpeakerJson[];
}

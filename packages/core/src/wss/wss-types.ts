// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Portable `WebSpeakerSim` v1 JSON types (`.wss-speaker.json`, `.wss-project.json`),
 * built-in speaker catalog, and cached `AcousticProfileSummary` metadata schema,
 * re-exported from `stagebus/contracts/wss`.
 */

export {
  WSS_BUILTIN_SPEAKERS,
  type AcousticProfileSummary,
  type PolarSliceCurve,
  type WssBalloonSymmetry,
  type WssBuiltinSpeakerInfo,
  type WssDirectivityBalloonJson,
  type WssPointSource,
  type WssProjectBundle,
  type WssProjectScene,
  type WssSpeakerJson,
  type WssSubArray,
} from 'stagebus/contracts/wss';

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Maps Snipe-IT `custom_fields`, `models_custom_fields`, and per-asset `_snipeit_*`
 * columns into StageManifest's typed `ModelSpecs` with unanimous-value hoisting (`S2`).
 */

import {
  emptyModelSpecs,
  JSON_SCHEMA_VERSION,
  migrateLegacyModelSpecs,
  normalizeBand,
  type ModelSpecs,
  type SpecCustomValue,
} from '@stagemanifest/core';
import { mapSnipeItWirelessType, SNIPEIT_CUSTOM_FIELD_MAP } from './field-maps.js';
import type { SqlCellValue } from './mysql-dump-parser.js';

/** Metadata describing one Snipe-IT custom field row (`custom_fields`). */
export interface SnipeItCustomFieldDef {
  readonly id: number;
  readonly name: string;
  readonly dbColumn: string;
}

const ARRAY_SPEC_KEYS = new Set(['pickupPatterns', 'useCases', 'tags']);
const NUMBER_SPEC_KEYS = new Set([
  'preampCount',
  'monoInputs',
  'stereoInputs',
  'outputCount',
  'usbCaptures',
  'usbPlaybacks',
  'recorderTracks',
  'maxSplDb',
  'rfChannelCount',
  'batteryCount',
]);

function applyFieldValue(
  target: Record<string, unknown>,
  custom: Record<string, SpecCustomValue>,
  fieldName: string,
  rawValue: string,
): void {
  const trimmed = rawValue.trim();
  if (!trimmed) return;

  const normName = fieldName.trim().toLowerCase();
  if (normName === 'length') {
    const numMatch = /-?\d+(?:\.\d+)?/.exec(trimmed);
    if (numMatch) {
      const ft = Math.max(0, Number(numMatch[0]));
      if (Number.isFinite(ft)) {
        const prev = (target.interconnect as Record<string, unknown> | undefined) ?? {
          signalTypes: [],
          endA: { form: 'flying', connectors: [] },
          endB: { form: 'flying', connectors: [] },
        };
        target.interconnect = {
          ...prev,
          lengthFt: ft,
          lengthM: Math.round(ft * 0.3048 * 100) / 100,
        };
        return;
      }
    }
    custom[fieldName.trim()] = trimmed;
    return;
  }

  const mappedKey = SNIPEIT_CUSTOM_FIELD_MAP[normName];
  if (!mappedKey) {
    custom[fieldName.trim()] = trimmed;
    return;
  }

  if (mappedKey === 'wirelessType') {
    const wt = mapSnipeItWirelessType(trimmed);
    if (wt) target.wirelessType = wt;
    return;
  }

  if (mappedKey === 'band') {
    target.band = normalizeBand(trimmed) ?? trimmed;
    return;
  }

  if (ARRAY_SPEC_KEYS.has(mappedKey)) {
    const items = trimmed
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (items.length > 0) target[mappedKey] = items;
    return;
  }

  if (NUMBER_SPEC_KEYS.has(mappedKey)) {
    const numMatch = /-?\d+(?:\.\d+)?/.exec(trimmed);
    if (numMatch) {
      const n = Number(numMatch[0]);
      if (Number.isFinite(n)) {
        target[mappedKey] = n;
        return;
      }
    }
    custom[fieldName.trim()] = trimmed;
    return;
  }

  target[mappedKey] = trimmed;
}

/**
 * Builds model-level `ModelSpecs` and per-asset `specOverrides` for all units of one model,
 * applying the unanimous-value hoisting rule (`S2`): if every unit of a model shares an
 * identical non-empty `_snipeit_*` value and the model default is empty, hoist it onto the model.
 */
export function buildModelAndUnitSpecs(
  modelName: string,
  categorySlug: string,
  fieldDefs: readonly SnipeItCustomFieldDef[],
  modelDefaultValues: ReadonlyMap<number, string>,
  assetRows: readonly Readonly<Record<string, SqlCellValue>>[],
): {
  readonly modelSpecs: ModelSpecs;
  readonly unitOverridesByAssetId: ReadonlyMap<string, ModelSpecs>;
} {
  const modelTarget: Record<string, unknown> = {};
  const modelCustom: Record<string, SpecCustomValue> = {};

  for (const field of fieldDefs) {
    const defVal = modelDefaultValues.get(field.id);
    if (defVal && defVal.trim()) {
      applyFieldValue(modelTarget, modelCustom, field.name, defVal);
    }
  }

  // Infer Speaker `role = 'sub'` when category is speakers and name matches sub/subwoofer (P10).
  if (categorySlug === 'speakers' && /\b(sub|subwoofer)\b/i.test(modelName)) {
    modelTarget.role = 'sub';
  }

  const unitTargets = new Map<
    string,
    { target: Record<string, unknown>; custom: Record<string, SpecCustomValue> }
  >();
  for (const row of assetRows) {
    unitTargets.set(String(row.id), { target: {}, custom: {} });
  }

  // Evaluate per-asset `_snipeit_*` columns with unanimous hoisting rule.
  for (const field of fieldDefs) {
    const col = field.dbColumn;
    if (!col) continue;
    const modelDefault = (modelDefaultValues.get(field.id) ?? '').trim();
    const assetValues: Array<{ assetId: string; value: string }> = [];

    for (const row of assetRows) {
      const raw = row[col];
      const str = raw == null ? '' : String(raw).trim();
      assetValues.push({ assetId: String(row.id), value: str });
    }

    const nonEmpty = assetValues.filter((v) => v.value !== '');
    if (nonEmpty.length === 0) continue;

    const allShareSame =
      !modelDefault &&
      nonEmpty.length === assetRows.length &&
      nonEmpty.every((v) => v.value === nonEmpty[0].value);

    if (allShareSame) {
      // Unanimous across all units of the model -> hoist to model specs!
      applyFieldValue(modelTarget, modelCustom, field.name, nonEmpty[0].value);
    } else {
      for (const { assetId, value } of nonEmpty) {
        if (value === modelDefault) continue;
        const entry = unitTargets.get(assetId);
        if (entry) {
          applyFieldValue(entry.target, entry.custom, field.name, value);
        }
      }
    }
  }

  const modelSpecs = migrateLegacyModelSpecs({
    ...emptyModelSpecs(),
    ...(modelTarget as Omit<ModelSpecs, 'schemaVersion' | 'custom'>),
    schemaVersion: JSON_SCHEMA_VERSION,
    custom: modelCustom,
  }).specs;

  const unitOverridesByAssetId = new Map<string, ModelSpecs>();
  for (const [assetId, { target, custom }] of unitTargets.entries()) {
    unitOverridesByAssetId.set(
      assetId,
      migrateLegacyModelSpecs({
        ...emptyModelSpecs(),
        ...(target as Omit<ModelSpecs, 'schemaVersion' | 'custom'>),
        schemaVersion: JSON_SCHEMA_VERSION,
        custom,
      }).specs,
    );
  }

  return { modelSpecs, unitOverridesByAssetId };
}

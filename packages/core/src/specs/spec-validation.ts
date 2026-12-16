// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Schema-aware spec validation (for strict API/MCP writes and enrichment proposals)
 * and non-blocking catalog hygiene auditing (stale non-schema keys, invalid enum
 * values, and microphone `formFactor` vs. `xlr-3m` default-port mismatches).
 */

import type { ModelPort } from '../types/requirements.js';
import type { ModelSpecs, SpecSchemaKey } from '../types/specs.js';
import {
  CATEGORY_SPEC_SCHEMAS,
  DEFAULT_STAND_TYPES,
  UNIVERSAL_SPEC_FIELDS,
  type SpecFieldDefinition,
} from './schema-registry.js';

/** Single non-blocking catalog hygiene warning surfaced on a model. */
export interface SpecHygieneWarning {
  readonly code: 'unknown_spec_key' | 'invalid_spec_value' | 'port_form_factor_mismatch';
  readonly key: string;
  readonly message: string;
}

/** Microphone form factors that rarely use a direct full-size `xlr-3m` output without an adapter. */
const NON_XLR_MIC_FORM_FACTORS = new Set(['Lavalier', 'Headworn', 'Miniature']);

/** Builds the map of allowed structured spec fields for a given category schema. */
export function getAllowedFieldMapForSchema(
  schemaKey: SpecSchemaKey | null | undefined,
): Map<string, SpecFieldDefinition> {
  const map = new Map<string, SpecFieldDefinition>();
  for (const field of UNIVERSAL_SPEC_FIELDS) {
    map.set(field.key, field);
  }
  if (schemaKey && CATEGORY_SPEC_SCHEMAS[schemaKey]) {
    for (const field of CATEGORY_SPEC_SCHEMAS[schemaKey].fields) {
      map.set(field.key, field);
    }
  }
  return map;
}

function validateSingleFieldValue(
  def: SpecFieldDefinition,
  value: unknown,
  standTypeIds: ReadonlySet<string>,
): string | null {
  switch (def.valueType) {
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        return `Spec "${def.key}" must be a finite number.`;
      }
      if (def.allowedNumbers && !def.allowedNumbers.includes(value)) {
        return `Spec "${def.key}" must be one of: ${def.allowedNumbers.join(', ')}.`;
      }
      return null;
    case 'boolean':
      if (typeof value !== 'boolean') {
        return `Spec "${def.key}" must be a boolean.`;
      }
      return null;
    case 'string':
      if (typeof value !== 'string') {
        return `Spec "${def.key}" must be a string.`;
      }
      if (def.allowedValues && !def.allowedValues.includes(value)) {
        return `Spec "${def.key}" value "${value}" is not in allowed values (${def.allowedValues.join(', ')}).`;
      }
      if (def.registryBinding === 'stand_types' && !standTypeIds.has(value)) {
        return `Spec "${def.key}" value "${value}" is not a registered Stand Type ID.`;
      }
      return null;
    case 'string[]':
      if (!Array.isArray(value) || !value.every((v) => typeof v === 'string')) {
        return `Spec "${def.key}" must be an array of strings.`;
      }
      if (def.allowedValues) {
        for (const item of value) {
          if (!def.allowedValues.includes(item)) {
            return `Spec "${def.key}" item "${item}" is not in allowed values (${def.allowedValues.join(', ')}).`;
          }
        }
      }
      return null;
  }
}

/** Options for `auditModelSpecsHygiene`. */
export interface AuditModelSpecsInput {
  readonly specs: ModelSpecs;
  readonly schemaKey: SpecSchemaKey | null | undefined;
  readonly standTypeIds?: ReadonlySet<string>;
  readonly ports?: readonly ModelPort[];
}

/**
 * Audits an existing model's `specs` and `ports` for hygiene issues without throwing.
 * Used both on `GET /api/models/:id` and `GET /api/models?hasNonSchemaSpecs=true`.
 */
export function auditModelSpecsHygiene(input: AuditModelSpecsInput): SpecHygieneWarning[] {
  const warnings: SpecHygieneWarning[] = [];
  const allowedFields = getAllowedFieldMapForSchema(input.schemaKey);
  const standTypeIds =
    input.standTypeIds ?? new Set(DEFAULT_STAND_TYPES.map((s) => s.id));

  const obj = input.specs as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(obj)) {
    if (key === 'schemaVersion' || key === 'custom' || value === undefined) continue;
    if (key === 'interconnect') {
      if (input.schemaKey !== 'cable') {
        warnings.push({
          code: 'unknown_spec_key',
          key,
          message: `Spec key "interconnect" does not belong to schema "${input.schemaKey ?? 'none'}".`,
        });
      }
      continue;
    }
    const def = allowedFields.get(key);
    if (!def) {
      const schemaLabel =
        input.schemaKey && CATEGORY_SPEC_SCHEMAS[input.schemaKey]
          ? CATEGORY_SPEC_SCHEMAS[input.schemaKey].label
          : 'uncategorized';
      warnings.push({
        code: 'unknown_spec_key',
        key,
        message: `Spec key "${key}" is not part of the "${schemaLabel}" schema.`,
      });
      continue;
    }
    const err = validateSingleFieldValue(def, value, standTypeIds);
    if (err) {
      warnings.push({ code: 'invalid_spec_value', key, message: err });
    }
  }

  // Flag microphone defaultPorts mismatch (e.g. xlr-3m stamped onto a Lavalier/Headworn/Miniature)
  if (
    input.schemaKey === 'microphone' &&
    typeof input.specs.formFactor === 'string' &&
    NON_XLR_MIC_FORM_FACTORS.has(input.specs.formFactor) &&
    input.ports &&
    input.ports.some((p) => p.connector === 'xlr-3m' && p.direction === 'out')
  ) {
    warnings.push({
      code: 'port_form_factor_mismatch',
      key: 'ports',
      message: `Form factor "${input.specs.formFactor}" typically uses a miniature or locking connector rather than full-size XLR. Verify Physical I/O Ports.`,
    });
  }

  return warnings;
}

/** Options for `validateModelSpecsForWrite`. */
export interface ValidateSpecsForWriteInput {
  readonly specs: Record<string, unknown>;
  readonly schemaKey: SpecSchemaKey | null | undefined;
  readonly standTypeIds?: ReadonlySet<string>;
  /** Allow `null` values in top-level keys and `custom` to represent explicit key removals (enrichment proposals). */
  readonly allowNullDeletions?: boolean;
  /** Optional existing specs object; untouched legacy keys already present with the exact same value are permitted on unrelated edits. */
  readonly existingSpecs?: ModelSpecs | null;
}

/**
 * Validates newly written or proposed `ModelSpecs` keys, types, and `allowedValues`.
 * Returns an array of error strings (empty if valid).
 */
export function validateModelSpecsForWrite(input: ValidateSpecsForWriteInput): string[] {
  const errors: string[] = [];
  const allowedFields = getAllowedFieldMapForSchema(input.schemaKey);
  const standTypeIds =
    input.standTypeIds ?? new Set(DEFAULT_STAND_TYPES.map((s) => s.id));
  const existingObj = (input.existingSpecs ?? null) as unknown as Record<string, unknown> | null;

  for (const [key, value] of Object.entries(input.specs)) {
    if (key === 'schemaVersion' || key === 'custom' || value === undefined) continue;
    if (value === null) {
      if (input.allowNullDeletions) continue;
      errors.push(`Spec "${key}" cannot be null.`);
      continue;
    }
    if (key === 'interconnect') {
      if (input.schemaKey !== 'cable') {
        errors.push(`Spec "interconnect" is only valid on categories using the "cable" schema.`);
      }
      continue;
    }

    // If editing an existing model and this key was untouched from its stored legacy value, don't block unrelated saves
    if (
      existingObj &&
      Object.prototype.hasOwnProperty.call(existingObj, key) &&
      JSON.stringify(existingObj[key]) === JSON.stringify(value)
    ) {
      continue;
    }

    const def = allowedFields.get(key);
    if (!def) {
      errors.push(
        `Unknown spec key "${key}" for schema "${input.schemaKey ?? 'none'}". Place ad-hoc fields under specs.custom.`,
      );
      continue;
    }
    const err = validateSingleFieldValue(def, value, standTypeIds);
    if (err) errors.push(err);
  }

  return errors;
}

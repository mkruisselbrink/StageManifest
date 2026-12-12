// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared Zod v4 validation helpers (`parseBody`, `parseQuery`, `readValidatedJsonBody`)
 * and domain-aligned primitive schemas for `@stagemanifest/server`.
 */

import type { IncomingMessage } from 'node:http';
import { z } from 'zod';
import { HttpError, readJsonBody } from './router.js';

/** Formats Zod v4 validation issues into StageManifest's `HttpError(400, 'invalid_input')`. */
function toValidationError(error: z.ZodError): HttpError {
  const issues = error.issues.map((issue) => ({
    path: issue.path.map(String).join('.'),
    message: issue.message,
    code: issue.code,
  }));
  const first = issues[0];
  const summary = first
    ? first.path
      ? `${first.path}: ${first.message}`
      : first.message
    : 'Invalid request payload.';
  return new HttpError(400, 'invalid_input', summary, { issues });
}

/** Validates an unknown request body against a Zod schema, throwing `HttpError(400)`. */
export function parseBody<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw toValidationError(result.error);
  }
  return result.data;
}

/** Validates URL query parameters against a Zod schema, throwing `HttpError(400)`. */
export function parseQuery<S extends z.ZodType>(schema: S, params: URLSearchParams): z.output<S> {
  const raw: Record<string, string> = {};
  for (const [k, v] of params.entries()) {
    raw[k] = v;
  }
  return parseBody(schema, raw);
}

/** Reads a JSON HTTP request body and validates it with Zod in a single call. */
export async function readValidatedJsonBody<S extends z.ZodType>(
  req: IncomingMessage,
  schema: S,
  maxBytes?: number,
): Promise<z.output<S>> {
  const raw = await readJsonBody<unknown>(req, maxBytes);
  return parseBody(schema, raw);
}

/** Trimmed non-empty string schema. */
export const NonEmptyString = z.string().trim().min(1);

/** Non-negative finite integer schema (e.g. cents, grams, quantities). */
export const NonNegInt = z.number().int().min(0);

/** Positive finite integer schema (`>= 1`). */
export const PosInt = z.number().int().min(1);

/** Optional nullable non-negative integer schema. */
export const NullableNonNegInt = z.number().int().min(0).nullable().optional();

/** Optional nullable string schema. */
export const NullableString = z.string().nullable().optional();

/** Valid inventory tracking modes. */
export const TrackingModeSchema = z.enum(['serialized', 'bulk', 'consumable']);

/** Valid serialized unit lifecycle statuses. */
export const UnitStatusSchema = z.enum(['available', 'needs_repair', 'missing', 'retired']);

/** Valid container attachment/mount modes. */
export const MountKindSchema = z.enum(['mounted', 'stored', 'attached']);

/** Valid AI enrichment statuses. */
export const EnrichmentStatusSchema = z.enum(['unreviewed', 'pending_review', 'verified']);

/** Valid category spec schema keys. */
export const SpecSchemaKeySchema = z.enum([
  'microphone',
  'speaker',
  'wireless',
  'mixer_interface',
  'camera',
  'lens',
  'headphone_amp',
  'cable',
  'stand',
]);

/** Valid API token scopes. */
export const TokenScopeSchema = z.enum([
  'catalog:read',
  'catalog:enrich',
  'catalog:write',
  'attachments:write',
  'events:read',
  'events:write',
  'admin',
]);

/** Valid physical connector genders. */
export const ConnectorGenderSchema = z.enum(['male', 'female']);

/** Valid maintenance issue severities. */
export const IssueSeveritySchema = z.enum(['info', 'warning', 'blocking']);

/** Valid maintenance issue lifecycle statuses. */
export const IssueStatusSchema = z.enum(['open', 'in_progress', 'resolved']);

/** Valid stage event kinds. */
export const EventKindSchema = z.enum(['gig', 'loan', 'repair']);

/** Valid stage event lifecycle statuses. */
export const EventStatusSchema = z.enum([
  'planned',
  'packing',
  'packed',
  'on_site',
  'returned',
  'cancelled',
]);

/** Valid event item sources. */
export const EventItemSourceSchema = z.enum([
  'manual',
  'kit',
  'requirement',
  'wss_import',
  'container_child',
]);

/** Valid container override actions. */
export const ContainerOverrideActionSchema = z.enum(['exclude', 'swap']);

/** Versioned specs JSON envelope (`schemaVersion: 1`). */
export const VersionedSpecsSchema = z
  .object({
    schemaVersion: z.literal(1),
    custom: z.record(z.string(), z.unknown()).optional(),
  })
  .loose();

/** Versioned list JSON envelope (`schemaVersion: 1, items: [...]`). */
export const VersionedListSchema = z.object({
  schemaVersion: z.literal(1),
  items: z.array(z.unknown()),
});

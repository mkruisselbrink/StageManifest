// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Zod v4 DTO schemas for embedded document CRUD, optimistic concurrency saves,
 * summary-only updates, and strict `EventDemandSummary` / `EmbeddedDerivedExports`
 * structural + byte-cap validation.
 */

import {
  validateEmbeddedDerivedExports,
  validateEventDemandSummary,
  type EmbeddedDerivedExports,
  type EventDemandSummary,
} from '@stagemanifest/core';
import { z } from 'zod';
import { NonEmptyString } from './validation.js';

/** Maximum UTF-8 byte length permitted for an opaque embedded `documentJson` string (8 MiB). */
export const MAX_DOCUMENT_JSON_BYTES = 8 * 1024 * 1024;

/** Maximum UTF-8 byte length permitted for a serialized `EventDemandSummary` payload (2 MiB). */
export const MAX_SUMMARY_JSON_BYTES = 2 * 1024 * 1024;

const textEncoder = new TextEncoder();

function utf8ByteLength(value: string): number {
  return textEncoder.encode(value).byteLength;
}

const DocumentJsonSchema = z.string().superRefine((val, ctx) => {
  if (val.trim().length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'documentJson must not be empty.',
    });
    return;
  }
  if (utf8ByteLength(val) > MAX_DOCUMENT_JSON_BYTES) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `documentJson exceeds maximum size of ${MAX_DOCUMENT_JSON_BYTES} bytes.`,
    });
    return;
  }
  try {
    JSON.parse(val);
  } catch {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'documentJson must be valid JSON.',
    });
  }
});

const DemandSummarySchema = z.custom<EventDemandSummary>().superRefine((val, ctx) => {
  const res = validateEventDemandSummary(val);
  if (!res.valid) {
    for (const issue of res.issues.slice(0, 10)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: issue.path ? issue.path.split('.') : [],
        message: issue.message,
      });
    }
    return;
  }
  const serializedBytes = utf8ByteLength(JSON.stringify(val));
  if (serializedBytes > MAX_SUMMARY_JSON_BYTES) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `summary exceeds maximum size of ${MAX_SUMMARY_JSON_BYTES} bytes.`,
    });
  }
});

const DerivedExportsSchema = z.custom<EmbeddedDerivedExports>().superRefine((val, ctx) => {
  const res = validateEmbeddedDerivedExports(val);
  if (!res.valid) {
    for (const issue of res.issues.slice(0, 10)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: issue.path ? issue.path.split('.') : [],
        message: issue.message,
      });
    }
  }
});

/** Schema for `POST /api/events/:id/documents`. */
export const CreateEmbeddedDocSchema = z
  .object({
    appKind: z.enum(['stageplot', 'speakersim']),
    label: z.string().trim().min(1).max(160).default('Main Stage'),
    sortOrder: z.number().int().min(0).optional(),
    documentJson: DocumentJsonSchema.optional(),
    summary: DemandSummarySchema.optional(),
    derivedExports: DerivedExportsSchema.nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.summary && val.summary.appKind !== val.appKind) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['summary', 'appKind'],
        message: `summary.appKind ("${val.summary.appKind}") must match document appKind ("${val.appKind}").`,
      });
    }
  });

/** Schema for `PUT /api/events/:id/documents/:docId`. */
export const SaveEmbeddedDocSchema = z.object({
  baseRevision: z.number().int().min(0).nullable(),
  documentJson: DocumentJsonSchema,
  removedAssetIds: z.array(NonEmptyString).max(500).optional(),
  label: z.string().trim().min(1).max(160).optional(),
  sortOrder: z.number().int().min(0).optional(),
  summary: DemandSummarySchema,
  derivedExports: DerivedExportsSchema.nullable().optional(),
});

/** Schema for `PATCH /api/events/:id/documents/:docId/summary`. */
export const UpdateSummaryOnlySchema = z.object({
  baseRevision: z.number().int().min(0),
  summary: DemandSummarySchema,
  derivedExports: DerivedExportsSchema.nullable().optional(),
});

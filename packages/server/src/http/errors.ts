// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Structured HTTP error converted into `{ error: { code, message, details? } }`. */

/** Structured HTTP error with status code, machine-readable `code`, and optional `details`. */
export class HttpError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** URL-safe slug normalization helper shared across catalog, taxonomy, kits, and importers. */

/** Generates a URL-safe lowercase slug from a display name, falling back to `fallback`. */
export function slugify(text: string, fallback = 'item'): string {
  const slug = text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallback;
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** URL-safe slug normalization helper delegating to `stagebus/utils` with `'item'` fallback. */

import { slugify as sbusSlugify } from 'stagebus/utils';

/** Generates a URL-safe lowercase slug from a display name, falling back to `fallback`. */
export function slugify(text: string, fallback = 'item'): string {
  return sbusSlugify(text, fallback);
}

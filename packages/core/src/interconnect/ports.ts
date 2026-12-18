// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Port label formatting, expansion, and signal-list helpers for `ModelPort`. */

import type { ModelPort } from '../types/requirements.js';

/** Formats a port's human label, appending `start–end` when `count > 1` (e.g. `"In 5–8"`). */
export function formatPortLabel(
  port: Pick<ModelPort, 'label' | 'count' | 'startNumber'>,
): string | null {
  const trimmed = port.label?.trim() ?? '';
  if (!trimmed) return null;
  const count = Math.max(1, Math.trunc(port.count));
  if (count <= 1) return trimmed;
  if (port.startNumber === undefined && /\d+\s*[–-]\s*\d+$/.test(trimmed)) {
    return trimmed;
  }
  const start = Math.max(1, Math.trunc(port.startNumber ?? 1));
  return `${trimmed} ${start}–${start + count - 1}`;
}

/** Expands a `ModelPort` bank into individual numbered port names (e.g. `["In 5", "In 6", "In 7", "In 8"]`). */
export function expandPortNames(
  port: Pick<ModelPort, 'label' | 'count' | 'startNumber'>,
): readonly string[] {
  const trimmed = port.label?.trim() ?? '';
  const count = Math.max(1, Math.trunc(port.count));
  if (count <= 1) return [trimmed || 'Port 1'];
  const start = Math.max(1, Math.trunc(port.startNumber ?? 1));
  const prefix = trimmed || 'Port';
  return Array.from({ length: count }, (_, i) => `${prefix} ${start + i}`);
}

/** Returns the deduplicated list of signal type IDs supported by a `ModelPort`. */
export function getPortSignals(port: Pick<ModelPort, 'signal' | 'signals'>): readonly string[] {
  const raw = port.signals && port.signals.length > 0 ? port.signals : [port.signal];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of raw) {
    if (id && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

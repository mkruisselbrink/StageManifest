// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure derivation of canonical readiness capabilities (`ModelCapability[]`) from a
 * model's physical `InterconnectSpec`, eliminating manual duplication between
 * Interconnect configuration and Readiness `Provides` rules.
 */

import type { ModelCapability } from '../types/requirements.js';
import type { CableEnd, InterconnectSpec } from './types.js';

const XLR_F = new Set(['xlr-3f']);
const XLR_M = new Set(['xlr-3m']);
const TRS_M = new Set(['trs-6.35-m']);
const TRS_F = new Set(['trs-6.35-f']);
const NL4_M = new Set(['nl4-m']);
const TOSLINK_M = new Set(['toslink-m']);
const NET_ALL = new Set(['ethercon-f', 'ethercon-m', 'rj45-f', 'rj45-m']);
const NET_PLUG = new Set(['ethercon-m', 'rj45-m']);
const IEC_CORD = new Set(['iec-c13-f']);
const IEC_FEED = new Set(['nema-5-15-m', 'iec-c14-m', 'powercon-grey-m']);
const POWERCON_CORD = new Set(['powercon-blue-m', 'powercon-true1-f']);
const POWERCON_FEED = new Set(['nema-5-15-m', 'powercon-grey-m', 'powercon-true1-m']);
const AC_PLUG = new Set(['nema-5-15-m', 'powercon-blue-m', 'powercon-true1-f']);
const AC_OUTLET = new Set(['nema-5-15-f']);

function countMatching(end: CableEnd, ids: ReadonlySet<string>): number {
  let total = 0;
  for (const c of end.connectors) {
    if (c.count > 0 && ids.has(c.connectorType)) {
      total += c.count;
    }
  }
  return total;
}

function pairedCount(
  spec: InterconnectSpec,
  idsA: ReadonlySet<string>,
  idsB: ReadonlySet<string>,
): number {
  if (idsA === idsB) {
    return Math.min(countMatching(spec.endA, idsA), countMatching(spec.endB, idsA));
  }
  const fwd = Math.min(countMatching(spec.endA, idsA), countMatching(spec.endB, idsB));
  const rev = Math.min(countMatching(spec.endA, idsB), countMatching(spec.endB, idsA));
  return fwd + rev;
}

function allowsAnySignal(spec: InterconnectSpec, allowed: readonly string[]): boolean {
  if (spec.signalTypes.length === 0) return true;
  return spec.signalTypes.some((s) => allowed.includes(s));
}

function isZeroLengthAdapter(spec: InterconnectSpec): boolean {
  return spec.lengthFt === 0 || (spec.lengthFt == null && spec.lengthM === 0);
}

/**
 * Derives canonical readiness capabilities (`ModelCapability[]`) from a physical
 * `InterconnectSpec`:
 * - CAT boxes & CAT tails (EtherCON/RJ45 ↔ XLR-3F/3M) derive `cat-box-send` / `cat-box-return`.
 * - Power strips & quad boxes (flying AC plug ↔ chassis NEMA 5-15R outlets) derive `power-outlet`.
 * - Non-zero-length flying-to-flying cables derive `xlr-cable`, `trs-cable`, `nl4-speaker-cable`,
 *   `adat-toslink`, `shielded-cat6`, `iec-c13-power`, or `powercon-power`.
 * - Stagebox snakes (`chassis` ends) and zero-length adapters never falsely satisfy mic/line cable
 *   requirements so individual mic-to-stagebox cables are still accounted for.
 */
export function deriveInterconnectCapabilities(
  spec: InterconnectSpec | null | undefined,
): readonly ModelCapability[] {
  if (!spec) return [];

  const derived: ModelCapability[] = [];
  const add = (kind: string, capacity: number): void => {
    if (capacity > 0) derived.push({ kind, capacity });
  };

  // 1. CAT snake boxes & CAT tails (EtherCON/RJ45 on one end, XLR-3F and/or XLR-3M on the other)
  if (allowsAnySignal(spec, ['audio-analog-cat', 'audio-analog-mic-line', 'audio-digital-aes3'])) {
    const aNet = countMatching(spec.endA, NET_ALL);
    const bNet = countMatching(spec.endB, NET_ALL);
    const xlrEnd = aNet > 0 && bNet === 0 ? spec.endB : bNet > 0 && aNet === 0 ? spec.endA : null;
    if (xlrEnd) {
      if (countMatching(xlrEnd, XLR_F) > 0) add('cat-box-send', 1);
      if (countMatching(xlrEnd, XLR_M) > 0) add('cat-box-return', 1);
    }
  }

  // 2. Power strips / quad boxes / multi-tap stringers (flying mains plug -> chassis/tap NEMA 5-15R outlets)
  if (allowsAnySignal(spec, ['power-ac'])) {
    let outlets = 0;
    const hasFlyingPlug =
      (spec.endA.form === 'flying' && countMatching(spec.endA, AC_PLUG) > 0) ||
      (spec.endB.form === 'flying' && countMatching(spec.endB, AC_PLUG) > 0);
    if (
      spec.endA.form === 'flying' &&
      spec.endB.form === 'chassis' &&
      countMatching(spec.endA, AC_PLUG) > 0
    ) {
      outlets = countMatching(spec.endB, AC_OUTLET);
    } else if (
      spec.endB.form === 'flying' &&
      spec.endA.form === 'chassis' &&
      countMatching(spec.endB, AC_PLUG) > 0
    ) {
      outlets = countMatching(spec.endA, AC_OUTLET);
    }
    if (hasFlyingPlug && spec.midTaps && spec.midTaps.length > 0) {
      for (const tap of spec.midTaps) {
        for (const c of tap.connectors) {
          if (c.count > 0 && AC_OUTLET.has(c.connectorType)) outlets += c.count;
        }
      }
    }
    add('power-outlet', outlets);
  }

  // 3. Flying-to-flying non-zero-length cables & looms
  if (spec.endA.form === 'flying' && spec.endB.form === 'flying' && !isZeroLengthAdapter(spec)) {
    if (allowsAnySignal(spec, ['audio-analog-mic-line', 'audio-digital-aes3'])) {
      add('xlr-cable', pairedCount(spec, XLR_F, XLR_M));
    }
    if (allowsAnySignal(spec, ['audio-analog-mic-line', 'audio-analog-inst'])) {
      add('trs-cable', pairedCount(spec, TRS_M, TRS_M) + pairedCount(spec, TRS_M, TRS_F));
    }
    if (allowsAnySignal(spec, ['audio-analog-speaker'])) {
      add('nl4-speaker-cable', pairedCount(spec, NL4_M, NL4_M));
    }
    if (allowsAnySignal(spec, ['audio-digital-adat', 'audio-digital-spdif'])) {
      add('adat-toslink', pairedCount(spec, TOSLINK_M, TOSLINK_M));
    }
    if (
      allowsAnySignal(spec, [
        'audio-analog-cat',
        'audio-digital-aes50',
        'audio-digital-dante',
        'audio-digital-slink',
        'network-ethernet',
      ])
    ) {
      add('shielded-cat6', pairedCount(spec, NET_PLUG, NET_PLUG));
    }
    if (allowsAnySignal(spec, ['power-ac'])) {
      add('iec-c13-power', pairedCount(spec, IEC_CORD, IEC_FEED));
      add('powercon-power', pairedCount(spec, POWERCON_CORD, POWERCON_FEED));
    }
  }

  return derived;
}

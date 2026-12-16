// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Non-destructive migration and backfill parsers converting legacy free-text
 * Snipe-IT spec strings and deprecated keys (`acPowerWatts`, `recordBitRate`, etc.)
 * into typed numeric `ModelSpecs` fields while parking unparseable strings under
 * `specs.custom["legacy_<key>"]`.
 */

import {
  JSON_SCHEMA_VERSION,
  type ModelSpecs,
  type SpecCustomValue,
} from '../types/specs.js';
import { AUDIO_BIT_DEPTHS, normalizeBatteryType } from './schema-registry.js';

/** Result of running `migrateLegacyModelSpecs` on a raw or stored specs payload. */
export interface LegacySpecMigrationResult {
  readonly specs: ModelSpecs;
  readonly changed: boolean;
  readonly migratedKeys: readonly string[];
  readonly parkedKeys: readonly string[];
}

function parseHzToken(numRaw: string, unitRaw: string | undefined): number | null {
  const n = Number(numRaw.replace(/,/g, ''));
  if (!Number.isFinite(n) || n <= 0) return null;
  const unit = (unitRaw ?? '').trim().toLowerCase();
  return unit === 'khz' ? Math.round(n * 1000 * 100) / 100 : n;
}

/** Parses `"50 to 15,000 Hz"`, `"40 - 20 kHz"`, `"55Hz-20kHz"` into `{ minHz, maxHz }`. */
export function parseFrequencyRangeHz(raw: string): { minHz: number; maxHz: number } | null {
  const cleaned = raw.trim().replace(/[–—]/g, '-');
  const m = /^([\d,]+(?:\.\d+)?)\s*(k?hz)?\s*(?:-|to)\s*([\d,]+(?:\.\d+)?)\s*(k?hz)?/i.exec(
    cleaned,
  );
  if (!m) return null;
  const maxHz = parseHzToken(m[3]!, m[4] ?? m[2]);
  // If first number has no unit and second is kHz, e.g. "40 - 20 kHz", 40 is Hz when 40 > 20
  let minUnit = m[2];
  if (!minUnit && m[4]?.toLowerCase() === 'khz') {
    const firstRaw = Number(m[1]!.replace(/,/g, ''));
    const secondRaw = Number(m[3]!.replace(/,/g, ''));
    minUnit = firstRaw > secondRaw ? 'hz' : 'khz';
  }
  const minHz = parseHzToken(m[1]!, minUnit);
  if (minHz === null || maxHz === null || minHz >= maxHz) return null;
  return { minHz, maxHz };
}

/** Parses `"470-516MHz"`, `"520 - 576 MHz"`, `"1880–1900"` into `{ minMhz, maxMhz }`. */
export function parseRfRangeMhz(raw: string): { minMhz: number; maxMhz: number } | null {
  const cleaned = raw.trim().replace(/[–—]/g, '-');
  const m = /^([\d,]+(?:\.\d+)?)\s*(?:mhz)?\s*(?:-|to)\s*([\d,]+(?:\.\d+)?)\s*(?:mhz)?$/i.exec(
    cleaned,
  );
  if (!m) return null;
  const minMhz = Number(m[1]!.replace(/,/g, ''));
  const maxMhz = Number(m[2]!.replace(/,/g, ''));
  if (!Number.isFinite(minMhz) || !Number.isFinite(maxMhz) || minMhz <= 0 || minMhz >= maxMhz) {
    return null;
  }
  return { minMhz, maxMhz };
}

/** Parses `"90° × 60°"`, `"100x50"`, `"90 deg H x 60 deg V"` into `{ h, v }`. */
export function parseCoverageDeg(raw: string): { h: number; v: number } | null {
  const cleaned = raw.trim().replace(/[×✕]/g, 'x');
  const m = /(\d+(?:\.\d+)?)\s*(?:°|deg)?\s*[hH]?\s*x\s*(\d+(?:\.\d+)?)\s*(?:°|deg)?\s*[vV]?/i.exec(
    cleaned,
  );
  if (!m) return null;
  const h = Number(m[1]);
  const v = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(v) || h <= 0 || h > 360 || v <= 0 || v > 360) {
    return null;
  }
  return { h, v };
}

/** Parses `"400W RMS"`, `"1000W Peak"`, `"500W RMS / 1000W Peak"`, `"400"` into RMS/Peak watts. */
export function parseSpeakerAmpPower(
  raw: string,
): { rms?: number; peak?: number } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const rmsMatch = /([\d,]+(?:\.\d+)?)\s*w(?:atts?)?\s*(?:rms|continuous|cont\.?)/i.exec(trimmed);
  const peakMatch = /([\d,]+(?:\.\d+)?)\s*w(?:atts?)?\s*(?:peak|max)/i.exec(trimmed);
  if (rmsMatch || peakMatch) {
    const rms = rmsMatch ? Number(rmsMatch[1]!.replace(/,/g, '')) : undefined;
    const peak = peakMatch ? Number(peakMatch[1]!.replace(/,/g, '')) : undefined;
    const out: { rms?: number; peak?: number } = {};
    if (rms !== undefined && Number.isFinite(rms) && rms > 0) out.rms = rms;
    if (peak !== undefined && Number.isFinite(peak) && peak > 0) out.peak = peak;
    if (out.rms !== undefined || out.peak !== undefined) return out;
  }
  // Simple single numeric wattage (e.g. "400W", "1000 W", "400")
  const plain = /^([\d,]+(?:\.\d+)?)\s*w(?:atts?)?$/i.exec(trimmed);
  if (plain) {
    const n = Number(plain[1]!.replace(/,/g, ''));
    if (Number.isFinite(n) && n > 0) return { rms: n };
  }
  return null;
}

/** Parses `"96 kHz"`, `"192kHz"`, `"48000 Hz"`, `"44.1 / 48 / 96 kHz"` into max kHz. */
export function parseMaxSampleRateKhz(raw: string): number | null {
  const matches = Array.from(raw.matchAll(/([\d,]+(?:\.\d+)?)\s*(k?hz)?/gi));
  if (matches.length === 0) return null;
  let maxKhz = 0;
  for (const m of matches) {
    const num = Number(m[1]!.replace(/,/g, ''));
    if (!Number.isFinite(num) || num <= 0) continue;
    const unit = (m[2] ?? '').toLowerCase();
    const khz = unit === 'hz' || num >= 8000 ? num / 1000 : num;
    if (khz > maxKhz) maxKhz = khz;
  }
  return maxKhz > 0 && maxKhz <= 768 ? Math.round(maxKhz * 10) / 10 : null;
}

/** Parses `"24"`, `"24-bit"`, `"32-bit float"` into a valid bit depth `[16, 24, 32]`. */
export function parseBitDepth(raw: string | number): number | null {
  if (typeof raw === 'number') {
    return AUDIO_BIT_DEPTHS.includes(raw) ? raw : null;
  }
  const m = /\b(16|24|32)\b/.exec(raw);
  if (!m) return null;
  const n = Number(m[1]);
  return AUDIO_BIT_DEPTHS.includes(n) ? n : null;
}

function toCm(val: number, unit: string): number {
  const u = unit.toLowerCase();
  if (u === 'm') return Math.round(val * 100 * 10) / 10;
  if (u === 'mm') return Math.round((val / 10) * 10) / 10;
  if (u === 'in' || u === '"' || u === 'inch' || u === 'inches') {
    return Math.round(val * 2.54 * 10) / 10;
  }
  if (u === 'ft' || u === "'" || u === 'feet') return Math.round(val * 30.48 * 10) / 10;
  return Math.round(val * 10) / 10;
}

/** Parses `"90-160 cm"`, `"36\" - 63\""`, `"150 cm"`, `"5 ft"` into `{ minCm, maxCm }`. */
export function parseHeightRangeCm(raw: string): { minCm: number; maxCm: number } | null {
  const cleaned = raw.trim().replace(/[–—]/g, '-');
  const rangeMatch =
    /^(\d+(?:\.\d+)?)\s*(cm|mm|m|in|inches|inch|"|ft|feet|')?\s*(?:-|to)\s*(\d+(?:\.\d+)?)\s*(cm|mm|m|in|inches|inch|"|ft|feet|')$/i.exec(
      cleaned,
    );
  if (rangeMatch) {
    const unitB = rangeMatch[4]!;
    const unitA = rangeMatch[2] ?? unitB;
    const minCm = toCm(Number(rangeMatch[1]), unitA);
    const maxCm = toCm(Number(rangeMatch[3]), unitB);
    if (minCm > 0 && maxCm >= minCm) return { minCm, maxCm };
    return null;
  }
  const singleMatch = /^(\d+(?:\.\d+)?)\s*(cm|mm|m|in|inches|inch|"|ft|feet|')$/i.exec(cleaned);
  if (singleMatch) {
    const cm = toCm(Number(singleMatch[1]), singleMatch[2]!);
    if (cm > 0) return { minCm: cm, maxCm: cm };
  }
  return null;
}

/**
 * Non-destructively migrates legacy free-text spec keys and deprecated fields
 * on a stored `ModelSpecs` (or unit `specOverrides`) object.
 */
export function migrateLegacyModelSpecs(input: ModelSpecs | Record<string, unknown>): LegacySpecMigrationResult {
  const next: Record<string, unknown> = { ...(input as Record<string, unknown>) };
  const custom: Record<string, SpecCustomValue> = {
    ...((next.custom && typeof next.custom === 'object' && !Array.isArray(next.custom)
      ? next.custom
      : {}) as Record<string, SpecCustomValue>),
  };
  const migratedKeys: string[] = [];
  const parkedKeys: string[] = [];

  const park = (legacyKey: string, rawVal: string) => {
    const trimmed = rawVal.trim();
    if (trimmed.length > 0 && custom[`legacy_${legacyKey}`] === undefined) {
      custom[`legacy_${legacyKey}`] = trimmed;
      parkedKeys.push(legacyKey);
    }
  };

  // 1. acPowerWatts -> powerDrawWatts
  if (next.acPowerWatts !== undefined) {
    if (typeof next.acPowerWatts === 'number' && next.powerDrawWatts === undefined) {
      next.powerDrawWatts = next.acPowerWatts;
    }
    delete next.acPowerWatts;
    migratedKeys.push('acPowerWatts');
  }

  // 2. Speaker power -> ampPowerWattsRms / ampPowerWattsPeak
  if (typeof next.power === 'string') {
    const parsed = parseSpeakerAmpPower(next.power);
    if (parsed) {
      if (parsed.rms !== undefined && next.ampPowerWattsRms === undefined) {
        next.ampPowerWattsRms = parsed.rms;
      }
      if (parsed.peak !== undefined && next.ampPowerWattsPeak === undefined) {
        next.ampPowerWattsPeak = parsed.peak;
      }
      migratedKeys.push('power');
    } else {
      park('power', next.power);
    }
    delete next.power;
  }

  // 3. Speaker coverage -> coverageHorizontalDeg / coverageVerticalDeg
  if (typeof next.coverage === 'string') {
    const parsed = parseCoverageDeg(next.coverage);
    if (parsed) {
      if (next.coverageHorizontalDeg === undefined) next.coverageHorizontalDeg = parsed.h;
      if (next.coverageVerticalDeg === undefined) next.coverageVerticalDeg = parsed.v;
      migratedKeys.push('coverage');
    } else {
      park('coverage', next.coverage);
    }
    delete next.coverage;
  }

  // 4. frequencyRange / frequencyResponse -> freqMinHz / freqMaxHz
  for (const key of ['frequencyRange', 'frequencyResponse'] as const) {
    if (typeof next[key] === 'string') {
      const parsed = parseFrequencyRangeHz(next[key] as string);
      if (parsed) {
        if (next.freqMinHz === undefined) next.freqMinHz = parsed.minHz;
        if (next.freqMaxHz === undefined) next.freqMaxHz = parsed.maxHz;
        migratedKeys.push(key);
      } else {
        park(key, next[key] as string);
      }
      delete next[key];
    }
  }

  // 5. radioFrequencyRange -> rfMinMhz / rfMaxMhz
  if (typeof next.radioFrequencyRange === 'string') {
    const parsed = parseRfRangeMhz(next.radioFrequencyRange);
    if (parsed) {
      if (next.rfMinMhz === undefined) next.rfMinMhz = parsed.minMhz;
      if (next.rfMaxMhz === undefined) next.rfMaxMhz = parsed.maxMhz;
      migratedKeys.push('radioFrequencyRange');
    } else {
      park('radioFrequencyRange', next.radioFrequencyRange);
    }
    delete next.radioFrequencyRange;
  }

  // 6. usbSampleRate / recordSampleRate -> maxUsbSampleRateKhz / maxRecordSampleRateKhz
  if (typeof next.usbSampleRate === 'string') {
    const parsed = parseMaxSampleRateKhz(next.usbSampleRate);
    if (parsed !== null) {
      if (next.maxUsbSampleRateKhz === undefined) next.maxUsbSampleRateKhz = parsed;
      migratedKeys.push('usbSampleRate');
    } else {
      park('usbSampleRate', next.usbSampleRate);
    }
    delete next.usbSampleRate;
  }
  if (typeof next.recordSampleRate === 'string') {
    const parsed = parseMaxSampleRateKhz(next.recordSampleRate);
    if (parsed !== null) {
      if (next.maxRecordSampleRateKhz === undefined) next.maxRecordSampleRateKhz = parsed;
      migratedKeys.push('recordSampleRate');
    } else {
      park('recordSampleRate', next.recordSampleRate);
    }
    delete next.recordSampleRate;
  }

  // 7. usbBitDepth (string -> number) & recordBitRate -> recordBitDepth
  if (typeof next.usbBitDepth === 'string') {
    const parsed = parseBitDepth(next.usbBitDepth);
    if (parsed !== null) {
      next.usbBitDepth = parsed;
      migratedKeys.push('usbBitDepth');
    } else {
      park('usbBitDepth', next.usbBitDepth);
      delete next.usbBitDepth;
    }
  }
  if (typeof next.recordBitRate === 'string' || typeof next.recordBitRate === 'number') {
    const parsed = parseBitDepth(next.recordBitRate);
    if (parsed !== null) {
      if (next.recordBitDepth === undefined) next.recordBitDepth = parsed;
      migratedKeys.push('recordBitRate');
    } else if (typeof next.recordBitRate === 'string') {
      park('recordBitRate', next.recordBitRate);
    }
    delete next.recordBitRate;
  }

  // 8. Stand height -> minHeightCm / maxHeightCm
  if (typeof next.height === 'string') {
    const parsed = parseHeightRangeCm(next.height);
    if (parsed) {
      if (next.minHeightCm === undefined) next.minHeightCm = parsed.minCm;
      if (next.maxHeightCm === undefined) next.maxHeightCm = parsed.maxCm;
      migratedKeys.push('height');
    } else {
      park('height', next.height);
    }
    delete next.height;
  }

  // 9. Normalize batteryType casing if present
  if (typeof next.batteryType === 'string') {
    const norm = normalizeBatteryType(next.batteryType);
    if (norm && norm !== next.batteryType) {
      next.batteryType = norm;
      migratedKeys.push('batteryType');
    }
  }

  const changed = migratedKeys.length > 0 || parkedKeys.length > 0;
  return {
    specs: {
      ...(next as Omit<ModelSpecs, 'schemaVersion' | 'custom'>),
      schemaVersion: JSON_SCHEMA_VERSION,
      custom,
    },
    changed,
    migratedKeys,
    parkedKeys,
  };
}

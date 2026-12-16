// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * RF / Wireless overview grouping transmitters, receivers, IEMs, and capsules
 * by effective normalized RF band, system family, and upcoming event assignments.
 */

import { expandPlannedEventContainers } from '../containers/expand-event.js';
import { getEffectiveUnitSpecs } from '../specs/effective-specs.js';
import { normalizeBand, normalizeSystemFamily } from '../specs/schema-registry.js';
import type { AssetUnit, ItemModel } from '../types/catalog.js';
import type {
  EventContainerOverride,
  EventItem,
  EventUnitAssignment,
  StageEvent,
} from '../types/events.js';
import type { WirelessType } from '../types/specs.js';

/** Single wireless unit entry inside an RF band group. */
export interface RfUnitEntry {
  readonly unit: AssetUnit;
  readonly model: ItemModel;
  readonly wirelessType: WirelessType;
  readonly systemFamily: string;
  readonly band: string;
  readonly rfMinMhz: number | null;
  readonly rfMaxMhz: number | null;
  readonly radioFrequencyRange: string | null;
  readonly rfChannelCount: number;
  readonly assignedEvents: readonly Pick<StageEvent, 'id' | 'name' | 'startAt' | 'status'>[];
}

/** Aggregated wireless inventory group for one `(systemFamily, band)` pair. */
export interface RfBandGroup {
  readonly systemFamily: string;
  readonly band: string;
  readonly rfMinMhz: number | null;
  readonly rfMaxMhz: number | null;
  readonly radioFrequencyRanges: readonly string[];
  readonly micRxChannels: number;
  readonly micTxCount: number;
  readonly iemTxChannels: number;
  readonly iemRxCount: number;
  readonly accessoryCount: number;
  readonly units: readonly RfUnitEntry[];
}

/** Pairwise MHz frequency overlap between two distinct RF band groups. */
export interface RfOverlapCluster {
  readonly overlapMinMhz: number;
  readonly overlapMaxMhz: number;
  readonly groups: readonly {
    readonly systemFamily: string;
    readonly band: string;
    readonly rfMinMhz: number;
    readonly rfMaxMhz: number;
    readonly totalChannels: number;
  }[];
}

/** Formats numeric `rfMinMhz`–`rfMaxMhz` into a canonical display string (e.g. `"470–526 MHz"`). */
export function formatRfRangeMhz(
  rfMinMhz: number | null | undefined,
  rfMaxMhz: number | null | undefined,
): string | null {
  if (rfMinMhz == null || rfMaxMhz == null) return null;
  return `${rfMinMhz}–${rfMaxMhz} MHz`;
}

/** Computes pairwise MHz overlap clusters across wireless band groups with numeric frequency bounds. */
export function computeRfOverlaps(groups: readonly RfBandGroup[]): RfOverlapCluster[] {
  const bounded = groups.filter(
    (g): g is RfBandGroup & { rfMinMhz: number; rfMaxMhz: number } =>
      g.rfMinMhz !== null && g.rfMaxMhz !== null && g.rfMinMhz < g.rfMaxMhz,
  );
  const overlaps: RfOverlapCluster[] = [];
  for (let i = 0; i < bounded.length; i++) {
    const a = bounded[i]!;
    for (let j = i + 1; j < bounded.length; j++) {
      const b = bounded[j]!;
      const overlapMinMhz = Math.max(a.rfMinMhz, b.rfMinMhz);
      const overlapMaxMhz = Math.min(a.rfMaxMhz, b.rfMaxMhz);
      if (overlapMinMhz < overlapMaxMhz) {
        overlaps.push({
          overlapMinMhz,
          overlapMaxMhz,
          groups: [
            {
              systemFamily: a.systemFamily,
              band: a.band,
              rfMinMhz: a.rfMinMhz,
              rfMaxMhz: a.rfMaxMhz,
              totalChannels: a.micRxChannels + a.iemTxChannels,
            },
            {
              systemFamily: b.systemFamily,
              band: b.band,
              rfMinMhz: b.rfMinMhz,
              rfMaxMhz: b.rfMaxMhz,
              totalChannels: b.micRxChannels + b.iemTxChannels,
            },
          ],
        });
      }
    }
  }
  return overlaps.sort(
    (a, b) => a.overlapMinMhz - b.overlapMinMhz || a.overlapMaxMhz - b.overlapMaxMhz,
  );
}

/** Inputs required by `buildRfOverview`. */
export interface BuildRfOverviewInput {
  readonly models: readonly ItemModel[];
  readonly units: readonly AssetUnit[];
  readonly wirelessCategoryIds: ReadonlySet<string>;
  readonly events: readonly StageEvent[];
  readonly assignments: readonly EventUnitAssignment[];
  readonly eventItems?: readonly EventItem[];
  readonly containerOverrides?: readonly EventContainerOverride[];
}

/**
 * Groups all non-retired wireless units by effective `(systemFamily, normalizedBand)`.
 */
export function buildRfOverview(input: BuildRfOverviewInput): RfBandGroup[] {
  const modelsById = new Map<string, ItemModel>(input.models.map((m) => [m.id, m]));
  const eventsById = new Map<string, StageEvent>(input.events.map((e) => [e.id, e]));

  const activeEventsByUnit = new Map<
    string,
    Pick<StageEvent, 'id' | 'name' | 'startAt' | 'status'>[]
  >();
  const addUnitEvent = (unitId: string, ev: StageEvent) => {
    const list = activeEventsByUnit.get(unitId) ?? [];
    if (!list.some((x) => x.id === ev.id)) {
      list.push({ id: ev.id, name: ev.name, startAt: ev.startAt, status: ev.status });
      activeEventsByUnit.set(unitId, list);
    }
  };
  for (const a of input.assignments) {
    const ev = eventsById.get(a.eventId);
    if (!ev || ev.status === 'returned' || ev.status === 'cancelled') continue;
    addUnitEvent(a.unitId, ev);
  }
  if (input.eventItems && input.eventItems.length > 0) {
    const overrides = input.containerOverrides ?? [];
    for (const ev of input.events) {
      if (ev.status !== 'planned') continue;
      const expanded = expandPlannedEventContainers({
        eventId: ev.id,
        eventItems: input.eventItems.filter((i) => i.eventId === ev.id),
        assignments: input.assignments.filter((a) => a.eventId === ev.id),
        overrides: overrides.filter((o) => o.eventId === ev.id),
        units: input.units,
        bulkStock: [],
      });
      for (const cu of expanded.childUnits) {
        addUnitEvent(cu.unit.id, ev);
      }
    }
  }

  const groupMap = new Map<
    string,
    {
      systemFamily: string;
      band: string;
      rfMinMhz: number | null;
      rfMaxMhz: number | null;
      ranges: Set<string>;
      micRxChannels: number;
      micTxCount: number;
      iemTxChannels: number;
      iemRxCount: number;
      accessoryCount: number;
      units: RfUnitEntry[];
    }
  >();

  for (const unit of input.units) {
    if (unit.status === 'retired') continue;
    const model = modelsById.get(unit.modelId);
    if (!model) continue;

    const specs = getEffectiveUnitSpecs(model, unit);
    const isWireless =
      input.wirelessCategoryIds.has(model.categoryId) ||
      specs.wirelessType != null ||
      specs.band != null;
    if (!isWireless) continue;

    const wirelessType: WirelessType = specs.wirelessType ?? 'other';
    const systemFamily = normalizeSystemFamily(specs.systemFamily);
    const band = normalizeBand(specs.band) ?? 'UNSPECIFIED';
    const rfChannelCount = Math.max(1, specs.rfChannelCount ?? 1);
    const key = `${systemFamily}::${band}`;

    let group = groupMap.get(key);
    if (!group) {
      group = {
        systemFamily,
        band,
        rfMinMhz: null,
        rfMaxMhz: null,
        ranges: new Set<string>(),
        micRxChannels: 0,
        micTxCount: 0,
        iemTxChannels: 0,
        iemRxCount: 0,
        accessoryCount: 0,
        units: [],
      };
      groupMap.set(key, group);
    }

    const rfMinMhz = typeof specs.rfMinMhz === 'number' ? specs.rfMinMhz : null;
    const rfMaxMhz = typeof specs.rfMaxMhz === 'number' ? specs.rfMaxMhz : null;
    const formattedRange = formatRfRangeMhz(rfMinMhz, rfMaxMhz);
    if (rfMinMhz !== null) {
      group.rfMinMhz = group.rfMinMhz === null ? rfMinMhz : Math.min(group.rfMinMhz, rfMinMhz);
    }
    if (rfMaxMhz !== null) {
      group.rfMaxMhz = group.rfMaxMhz === null ? rfMaxMhz : Math.max(group.rfMaxMhz, rfMaxMhz);
    }
    if (formattedRange) {
      group.ranges.add(formattedRange);
    }

    switch (wirelessType) {
      case 'mic-rx':
        group.micRxChannels += rfChannelCount;
        break;
      case 'mic-tx':
        group.micTxCount += 1;
        break;
      case 'iem-tx':
        group.iemTxChannels += rfChannelCount;
        break;
      case 'iem-rx':
        group.iemRxCount += 1;
        break;
      default:
        group.accessoryCount += 1;
        break;
    }

    const assignedEvents = (activeEventsByUnit.get(unit.id) ?? []).sort((a, b) =>
      a.startAt.localeCompare(b.startAt),
    );

    group.units.push({
      unit,
      model,
      wirelessType,
      systemFamily,
      band,
      rfMinMhz,
      rfMaxMhz,
      radioFrequencyRange: formattedRange,
      rfChannelCount,
      assignedEvents,
    });
  }

  return Array.from(groupMap.values())
    .map((g) => ({
      systemFamily: g.systemFamily,
      band: g.band,
      rfMinMhz: g.rfMinMhz,
      rfMaxMhz: g.rfMaxMhz,
      radioFrequencyRanges: Array.from(g.ranges).sort(),
      micRxChannels: g.micRxChannels,
      micTxCount: g.micTxCount,
      iemTxChannels: g.iemTxChannels,
      iemRxCount: g.iemRxCount,
      accessoryCount: g.accessoryCount,
      units: g.units.sort((a, b) => a.unit.assetTag.localeCompare(b.unit.assetTag)),
    }))
    .sort((a, b) => a.band.localeCompare(b.band) || a.systemFamily.localeCompare(b.systemFamily));
}

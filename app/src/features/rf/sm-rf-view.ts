// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * RF & Wireless Overview dashboard (`<sm-rf-view>`) grouped by `(systemFamily, band)`
 * with friendly family labels, clickable asset/event links, unmatched RX/TX warnings,
 * and repair/blocking-issue status indicators.
 */

import {
  buildRfOverview,
  computeRfOverlaps,
  formatRfRangeMhz,
  type RfBandGroup,
  type RfOverlapCluster,
  type WirelessFamilyRecord,
  type WirelessType,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { css, html, LitElement } from 'lit';
import { formatSpecValue, formatUnitStatus, unitStatusBadgeClass } from '../../lib/formatters.js';
import { handleSpaLinkClick } from '../../routing/router.js';

const ROLE_SECTION_LABELS: Readonly<Record<WirelessType, string>> = {
  'mic-rx': 'Mic Receivers',
  'mic-tx': 'Mic Transmitters',
  'iem-tx': 'IEM Transmitters',
  'iem-rx': 'IEM Receivers',
  distro: 'Accessories & Distribution',
  antenna: 'Accessories & Distribution',
  capsule: 'Accessories & Distribution',
  other: 'Accessories & Distribution',
};

function formatFamilyName(
  group: RfBandGroup,
  families: readonly WirelessFamilyRecord[] = [],
): string {
  const labelById = new Map(families.map((f) => [f.id, f.label]));
  const ids =
    group.systemFamilies && group.systemFamilies.length > 0
      ? group.systemFamilies
      : [group.systemFamily];
  const labels = ids.map((id) => {
    const known = labelById.get(id);
    if (known) return known;
    const fromModel = group.units.find((u) => u.systemFamily === id && u.model.specs.systemFamily)
      ?.model.specs.systemFamily;
    if (fromModel) return fromModel;
    return id.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  });
  return [...new Set(labels)].join(' / ');
}

const rfCss = css`
  @media (min-width: 641px) {
    .rf-table {
      table-layout: fixed;
      width: 100%;
    }
    .rf-table th:nth-child(1) {
      width: 10%;
    }
    .rf-table th:nth-child(2) {
      width: 23%;
    }
    .rf-table th:nth-child(3) {
      width: 12%;
    }
    .rf-table th:nth-child(4) {
      width: 21%;
    }
    .rf-table th:nth-child(5) {
      width: 14%;
    }
    .rf-table th:nth-child(6) {
      width: 20%;
    }
  }
  .rf-role-divider td {
    background: var(--sm-surface-2, var(--sm-surface-raised));
    font-size: 0.74rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--sm-text-muted);
    padding: 0.3rem 0.65rem;
  }
  @media (max-width: 640px) {
    .rf-table thead {
      display: none;
    }
    .rf-table tr {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      padding: 0.6rem;
      border-bottom: 1px solid var(--sm-border);
    }
    .rf-table tr.rf-role-divider {
      padding: 0;
    }
    .rf-table tr.rf-role-divider td {
      padding: 0.3rem 0.65rem;
    }
    .rf-table td {
      border: none;
      padding: 0.1rem 0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.5rem;
    }
    .rf-table td[data-label]::before {
      content: attr(data-label);
      font-size: 0.72rem;
      font-weight: 600;
      text-transform: uppercase;
      color: var(--sm-text-muted);
    }
  }
`;

/** Wireless RF band & frequency overview view (`<sm-rf-view>`). */
export class SmRfView extends LitElement {
  public static override styles = [baseControlStyles, rfCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    groups: { state: true },
    overlaps: { state: true },
    loading: { state: true },
    eventFilter: { state: true },
  };

  public store!: AppStateStore;
  public state: AppStateSnapshot | null = null;
  private groups: readonly RfBandGroup[] = [];
  private overlaps: readonly RfOverlapCluster[] = [];
  private loading = true;
  private eventFilter = '';
  private wasOffline = false;
  private loadSeq = 0;

  public override connectedCallback(): void {
    super.connectedCallback();
    this.wasOffline = Boolean(this.state?.offlineMode);
    void this.load();
  }

  protected override updated(): void {
    const nowOffline = Boolean(this.state?.offlineMode);
    if (this.wasOffline && !nowOffline) {
      this.wasOffline = false;
      void this.load();
    } else {
      this.wasOffline = nowOffline;
    }
  }

  private buildLocalGroups(s: AppStateSnapshot): readonly RfBandGroup[] {
    const wirelessCategoryIds = new Set(
      s.categories.filter((c) => c.specSchemaKey === 'wireless').map((c) => c.id),
    );
    return buildRfOverview({
      models: s.allModels,
      units: s.units,
      wirelessCategoryIds,
      events: s.events,
      assignments: [],
      wirelessFamilies: s.wirelessFamilies,
    });
  }

  private async load(): Promise<void> {
    const seq = ++this.loadSeq;
    this.loading = true;
    const s = this.state ?? this.store.getSnapshot();
    if (s.offlineMode) {
      this.groups = this.buildLocalGroups(s);
      this.overlaps = computeRfOverlaps(this.groups);
      this.loading = false;
      return;
    }
    try {
      const res = await this.store.client.catalog.getRfOverview();
      if (seq !== this.loadSeq) return;
      this.groups = res.groups;
      this.overlaps = res.overlaps ?? computeRfOverlaps(res.groups);
    } catch {
      if (seq !== this.loadSeq) return;
      this.groups = this.buildLocalGroups(s);
      this.overlaps = computeRfOverlaps(this.groups);
    } finally {
      if (seq === this.loadSeq) this.loading = false;
    }
  }

  protected override render() {
    const openBlockingByUnit = new Set(
      (this.state?.issues ?? [])
        .filter((i) => i.status === 'open' && i.severity === 'blocking')
        .map((i) => i.unitId),
    );

    const eventOptions = new Map<string, string>();
    for (const g of this.groups) {
      for (const u of g.units) {
        for (const ev of u.assignedEvents) eventOptions.set(ev.id, ev.name);
      }
    }
    const activeEventFilter =
      this.eventFilter && eventOptions.has(this.eventFilter) ? this.eventFilter : '';
    const visibleGroups: readonly RfBandGroup[] = activeEventFilter
      ? this.groups
          .map((g) => {
            const units = g.units.filter((u) =>
              u.assignedEvents.some((e) => e.id === activeEventFilter),
            );
            let micRxChannels = 0;
            let micTxCount = 0;
            let iemTxChannels = 0;
            let iemRxCount = 0;
            let accessoryCount = 0;
            let rfMinMhz: number | null = null;
            let rfMaxMhz: number | null = null;
            for (const u of units) {
              if (u.wirelessType === 'mic-rx') micRxChannels += u.rfChannelCount;
              else if (u.wirelessType === 'mic-tx') micTxCount += 1;
              else if (u.wirelessType === 'iem-tx') iemTxChannels += u.rfChannelCount;
              else if (u.wirelessType === 'iem-rx') iemRxCount += 1;
              else accessoryCount += 1;
              if (u.rfMinMhz !== null) {
                rfMinMhz = rfMinMhz === null ? u.rfMinMhz : Math.min(rfMinMhz, u.rfMinMhz);
              }
              if (u.rfMaxMhz !== null) {
                rfMaxMhz = rfMaxMhz === null ? u.rfMaxMhz : Math.max(rfMaxMhz, u.rfMaxMhz);
              }
            }
            return {
              ...g,
              units,
              micRxChannels,
              micTxCount,
              iemTxChannels,
              iemRxCount,
              accessoryCount,
              rfMinMhz,
              rfMaxMhz,
            };
          })
          .filter((g) => g.units.length > 0)
      : this.groups;
    const visibleOverlaps = activeEventFilter ? computeRfOverlaps(visibleGroups) : this.overlaps;
    const overlapBandKeys = new Set(
      visibleOverlaps.flatMap((ov) => ov.groups.map((gr) => `${gr.systemFamily}::${gr.band}`)),
    );
    const groupLabelByKey = new Map(
      visibleGroups.map((g) => [
        `${g.systemFamily}::${g.band}`,
        formatFamilyName(g, this.state?.wirelessFamilies),
      ]),
    );

    return html`
      <div
        style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap;margin-bottom:1rem"
      >
        <h1 style="margin:0;font-size:1.35rem">RF &amp; Wireless Overview</h1>
        ${
          eventOptions.size > 0
            ? html`<select
                class="select"
                style="width:auto"
                aria-label="Filter RF units by event"
                .value=${this.eventFilter}
                @change=${(e: Event) => {
                  this.eventFilter = (e.target as HTMLSelectElement).value;
                }}
              >
                <option value="">All events</option>
                ${[...eventOptions.entries()].map(
                  ([id, name]) => html`<option value=${id}>${name}</option>`,
                )}
              </select>`
            : ''
        }
      </div>
      ${
        this.state?.offlineMode
          ? html`<p style="margin:-0.5rem 0 0.85rem;font-size:0.84rem;color:var(--sm-text-muted)">
              Offline — showing cached wireless inventory (live event assignments unavailable
              offline).
            </p>`
          : ''
      }
      ${
        !this.loading && visibleOverlaps.length > 0
          ? html`
              <section
                class="card"
                data-testid="rf-overlap-warnings"
                style="margin-bottom:0.9rem;padding:0.8rem 1rem;border-left:4px solid var(--sm-warning)"
              >
                <strong style="display:block;margin-bottom:0.35rem;font-size:0.92rem">
                  Frequency Overlap Warnings (${visibleOverlaps.length})
                </strong>
                <ul
                  style="margin:0;padding-left:1.2rem;font-size:0.85rem;display:flex;flex-direction:column;gap:0.25rem"
                >
                  ${visibleOverlaps.map(
                    (ov) => html`
                      <li class="tabular">
                        <strong>${ov.overlapMinMhz}–${ov.overlapMaxMhz} MHz</strong> shared between
                        ${ov.groups
                          .map((gr) => {
                            const fam = groupLabelByKey.get(`${gr.systemFamily}::${gr.band}`);
                            return `${fam ? `${fam} ` : ''}${gr.band} (${gr.rfMinMhz}–${gr.rfMaxMhz} MHz)`;
                          })
                          .join(' and ')}
                      </li>
                    `,
                  )}
                </ul>
              </section>
            `
          : ''
      }
      ${
        this.loading
          ? html`<div class="card">Loading RF inventory…</div>`
          : visibleGroups.length === 0
            ? html`<div class="card" style="color:var(--sm-text-muted)">
                ${
                  this.eventFilter
                    ? 'No wireless units assigned to this event.'
                    : 'No wireless equipment registered yet.'
                }
              </div>`
            : html`
                <div style="display:flex;flex-direction:column;gap:0.9rem">
                  ${visibleGroups.map((g) => {
                    const unmatchedMic =
                      (g.micRxChannels > 0 && g.micTxCount === 0) ||
                      (g.micTxCount > 0 && g.micRxChannels === 0);
                    const unmatchedIem =
                      (g.iemTxChannels > 0 && g.iemRxCount === 0) ||
                      (g.iemRxCount > 0 && g.iemTxChannels === 0);
                    return html`
                      <section class="card">
                        <div
                          style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.6rem"
                        >
                          <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap">
                            <strong>${formatFamilyName(g, this.state?.wirelessFamilies)}</strong>
                            <span class="badge mono">Band ${g.band}</span>
                            ${
                              formatRfRangeMhz(g.rfMinMhz, g.rfMaxMhz)
                                ? html`<span class="badge tabular"
                                    >${formatRfRangeMhz(g.rfMinMhz, g.rfMaxMhz)}</span
                                  >`
                                : ''
                            }
                            ${
                              overlapBandKeys.has(`${g.systemFamily}::${g.band}`)
                                ? html`<span class="badge badge-warn">RF Overlap</span>`
                                : ''
                            }
                            ${
                              unmatchedMic
                                ? html`<span class="badge badge-warn">
                                    Unmatched Mic (RX ${g.micRxChannels} / TX ${g.micTxCount})
                                  </span>`
                                : ''
                            }
                            ${
                              unmatchedIem
                                ? html`<span class="badge badge-warn">
                                    Unmatched IEM (TX ${g.iemTxChannels} / RX ${g.iemRxCount})
                                  </span>`
                                : ''
                            }
                          </div>
                          <div style="display:flex;gap:0.4rem;flex-wrap:wrap" class="tabular">
                            ${
                              g.micRxChannels > 0 || g.micTxCount > 0
                                ? html`<span class="badge">Mic RX: ${g.micRxChannels} ch</span>
                                    <span class="badge">Mic TX: ${g.micTxCount} ch</span>`
                                : ''
                            }
                            ${
                              g.iemTxChannels > 0 || g.iemRxCount > 0
                                ? html`<span class="badge">IEM TX: ${g.iemTxChannels} ch</span>
                                    <span class="badge">IEM RX: ${g.iemRxCount} ch</span>`
                                : ''
                            }
                          </div>
                        </div>
                        <div class="table-wrap" tabindex="0">
                          <table class="rf-table">
                            <thead>
                              <tr>
                                <th scope="col">Tag</th>
                                <th scope="col">Model</th>
                                <th scope="col">Type</th>
                                <th scope="col">Status</th>
                                <th scope="col">Freq Range</th>
                                <th scope="col">Assigned Events</th>
                              </tr>
                            </thead>
                            <tbody>
                              ${(() => {
                                const distinctSections = new Set(
                                  g.units.map((u) => ROLE_SECTION_LABELS[u.wirelessType]),
                                );
                                const showDividers = distinctSections.size > 1;
                                let lastSection: string | null = null;
                                return g.units.map((u) => {
                                  const hasBlocking = openBlockingByUnit.has(u.unit.id);
                                  const section = ROLE_SECTION_LABELS[u.wirelessType];
                                  const divider =
                                    showDividers && section !== lastSection
                                      ? html`<tr class="rf-role-divider">
                                          <td colspan="6">${section}</td>
                                        </tr>`
                                      : '';
                                  lastSection = section;
                                  return html`
                                    ${divider}
                                    <tr>
                                      <td class="mono" data-label="Tag">
                                        <a
                                          href=${`/u/${encodeURIComponent(u.unit.assetTag)}`}
                                          class="link-btn mono"
                                          @click=${(e: MouseEvent) =>
                                            handleSpaLinkClick(
                                              e,
                                              `/u/${encodeURIComponent(u.unit.assetTag)}`,
                                            )}
                                        >
                                          ${u.unit.assetTag}
                                        </a>
                                      </td>
                                      <td data-label="Model">
                                        <a
                                          href=${`/models/${encodeURIComponent(u.model.id)}`}
                                          class="link-btn"
                                          @click=${(e: MouseEvent) =>
                                            handleSpaLinkClick(
                                              e,
                                              `/models/${encodeURIComponent(u.model.id)}`,
                                            )}
                                        >
                                          ${u.model.name}
                                        </a>
                                      </td>
                                      <td data-label="Type">
                                        <span class="badge"
                                          >${formatSpecValue('wirelessType', u.wirelessType)}</span
                                        >
                                      </td>
                                      <td data-label="Status">
                                        <span class="badge ${unitStatusBadgeClass(u.unit.status)}">
                                          ${formatUnitStatus(u.unit.status)}
                                        </span>
                                        ${
                                          hasBlocking
                                            ? html`<span class="badge badge-danger"
                                                >Blocking Issue</span
                                              >`
                                            : ''
                                        }
                                      </td>
                                      <td class="tabular" data-label="Freq Range">
                                        ${u.radioFrequencyRange ?? '—'}
                                      </td>
                                      <td data-label="Assigned Events">
                                        ${
                                          u.assignedEvents.length === 0
                                            ? '—'
                                            : html`<span
                                                style="display:inline-flex;flex-wrap:wrap;gap:0.35rem;justify-content:flex-end"
                                              >
                                                ${u.assignedEvents.map(
                                                  (ev) => html`
                                                    <a
                                                      href=${`/events/${encodeURIComponent(ev.id)}`}
                                                      class="link-btn"
                                                      style="font-size:0.84rem"
                                                      @click=${(e: MouseEvent) =>
                                                        handleSpaLinkClick(
                                                          e,
                                                          `/events/${encodeURIComponent(ev.id)}`,
                                                        )}
                                                    >
                                                      ${ev.name}
                                                    </a>
                                                  `,
                                                )}
                                              </span>`
                                        }
                                      </td>
                                    </tr>
                                  `;
                                });
                              })()}
                            </tbody>
                          </table>
                        </div>
                      </section>
                    `;
                  })}
                </div>
              `
      }
    `;
  }
}

if (!customElements.get('sm-rf-view')) {
  customElements.define('sm-rf-view', SmRfView);
}

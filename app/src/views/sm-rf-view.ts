// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** RF & Wireless Overview dashboard (`<sm-rf-view>`) grouped by `(systemFamily, band)`. */

import type { RfBandGroup } from '@stagemanifest/core';
import type { AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';

/** Wireless RF band & frequency overview view (`<sm-rf-view>`). */
export class SmRfView extends LitElement {
  public static override styles = [baseControlStyles];

  public static override properties = {
    store: { attribute: false },
    groups: { state: true },
    loading: { state: true },
  };

  public store!: AppStateStore;
  private groups: readonly RfBandGroup[] = [];
  private loading = true;

  public override connectedCallback(): void {
    super.connectedCallback();
    void this.load();
  }

  private async load(): Promise<void> {
    this.loading = true;
    try {
      const res = await this.store.client.getRfOverview();
      this.groups = res.groups;
    } catch {
      this.groups = [];
    } finally {
      this.loading = false;
    }
  }

  protected override render() {
    return html`
      <h1 style="margin:0 0 1rem;font-size:1.35rem">RF &amp; Wireless Overview</h1>
      ${
        this.loading
          ? html`<div class="card">Loading RF inventory…</div>`
          : this.groups.length === 0
            ? html`<div class="card" style="color:var(--sm-text-muted)">
                No wireless equipment registered yet.
              </div>`
            : html`
                <div style="display:flex;flex-direction:column;gap:0.9rem">
                  ${this.groups.map(
                    (g) => html`
                      <section class="card">
                        <div
                          style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.6rem"
                        >
                          <div>
                            <strong>${g.systemFamily}</strong>
                            <span class="badge mono">${g.band}</span>
                          </div>
                          <div style="display:flex;gap:0.4rem;flex-wrap:wrap" class="tabular">
                            <span class="badge">Mic RX: ${g.micRxChannels} ch</span>
                            <span class="badge">Mic TX: ${g.micTxCount}</span>
                            <span class="badge">IEM TX: ${g.iemTxChannels} ch</span>
                            <span class="badge">IEM RX: ${g.iemRxCount}</span>
                          </div>
                        </div>
                        <div class="table-wrap" tabindex="0">
                          <table>
                            <thead>
                              <tr>
                                <th scope="col">Tag</th>
                                <th scope="col">Model</th>
                                <th scope="col">Type</th>
                                <th scope="col">Freq Range</th>
                                <th scope="col">Assigned Events</th>
                              </tr>
                            </thead>
                            <tbody>
                              ${g.units.map(
                                (u) => html`
                                  <tr>
                                    <td class="mono">${u.unit.assetTag}</td>
                                    <td>${u.model.name}</td>
                                    <td><span class="badge">${u.wirelessType}</span></td>
                                    <td class="tabular">${u.radioFrequencyRange ?? '—'}</td>
                                    <td>
                                      ${
                                        u.assignedEvents.length === 0
                                          ? '—'
                                          : u.assignedEvents.map(
                                              (e) => html`<span class="badge">${e.name}</span> `,
                                            )
                                      }
                                    </td>
                                  </tr>
                                `,
                              )}
                            </tbody>
                          </table>
                        </div>
                      </section>
                    `,
                  )}
                </div>
              `
      }
    `;
  }
}

if (!customElements.get('sm-rf-view')) {
  customElements.define('sm-rf-view', SmRfView);
}

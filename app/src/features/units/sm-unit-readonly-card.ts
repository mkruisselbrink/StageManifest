// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Read-only Asset Unit overview card (`<sm-unit-readonly-card>`) showing unit
 * metadata and effective AV specifications (model defaults + highlighted unit overrides).
 */

import {
  CATEGORY_SPEC_SCHEMAS,
  formatCents,
  formatWeight,
  getEffectiveUnitSpecs,
  getEffectiveUnitWeightGrams,
  type AssetUnit,
  type ItemModel,
} from '@stagemanifest/core';
import type { AppStateSnapshot } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { css, html, LitElement } from 'lit';
import { formatSpecValue } from '../../lib/format/status.js';
import { formatMountKind } from '../../lib/format/location.js';
import { formatShortDate } from '../../lib/format/datetime.js';
import { formatLocationPath, resolveInheritedLocationId } from '../../lib/location-tree.js';
import { handleSpaLinkClick, navigateTo } from '../../routing/router.js';
import '@stagemanifest/ui/define/sm-interconnect-editor';

const roCss = css`
  .kv-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
    gap: 0.75rem 1rem;
  }
  .kv-label {
    font-size: 0.74rem;
    font-weight: 700;
    letter-spacing: 0.02em;
    color: var(--sm-text-muted);
    margin-bottom: 0.15rem;
  }
  .kv-val {
    font-size: 0.92rem;
    font-weight: 500;
  }
`;

/** Clean read-only metadata + effective specs card for `/u/:tag` (`<sm-unit-readonly-card>`). */
export class SmUnitReadonlyCard extends LitElement {
  public static override styles = [baseControlStyles, roCss];

  public static override properties = {
    state: { attribute: false },
    unit: { attribute: false },
    model: { attribute: false },
    isAdmin: { type: Boolean },
  };

  public state!: AppStateSnapshot;
  public unit!: AssetUnit;
  public model: ItemModel | null = null;
  public isAdmin = false;

  protected override render() {
    const s = this.state;
    const u = this.unit;
    const m = this.model;
    const sup = s.suppliers.find((x) => x.id === u.supplierId);
    const unitById = new Map(s.units.map((x) => [x.id, x]));
    const parent = u.parentUnitId ? unitById.get(u.parentUnitId) : undefined;
    const inheritedLocId = u.parentUnitId
      ? resolveInheritedLocationId(u.parentUnitId, unitById)
      : '';
    const effectiveLocId = u.parentUnitId ? inheritedLocId || null : u.homeLocationId;
    const cat = m ? s.categories.find((c) => c.id === m.categoryId) : null;
    const mfr = m?.manufacturerId ? s.manufacturers.find((x) => x.id === m.manufacturerId) : null;
    const schema = cat?.specSchemaKey ? CATEGORY_SPEC_SCHEMAS[cat.specSchemaKey] : null;
    const effectiveSpecs = m ? getEffectiveUnitSpecs(m, u) : u.specOverrides;
    const effectiveWeight = m ? getEffectiveUnitWeightGrams(m, u) : u.weightGramsOverride;

    const specRows: Array<{ label: string; value: string; overridden: boolean }> = [];
    if (schema) {
      for (const f of schema.fields) {
        const raw = (effectiveSpecs as unknown as Record<string, unknown>)[f.key];
        if (raw === undefined || raw === null || raw === '') continue;
        const ovRaw = (u.specOverrides as unknown as Record<string, unknown>)[f.key];
        const overridden = ovRaw !== undefined && ovRaw !== null && ovRaw !== '';
        specRows.push({
          label: f.label,
          value: formatSpecValue(f.key, raw),
          overridden,
        });
      }
    }
    for (const [k, v] of Object.entries(effectiveSpecs.custom ?? {})) {
      specRows.push({
        label: k,
        value: Array.isArray(v) ? v.join(', ') : String(v),
        overridden: k in (u.specOverrides.custom ?? {}),
      });
    }

    return html`
      <div style="display:flex;flex-direction:column;gap:1rem">
        <section class="card">
          <h2 style="margin:0 0 0.8rem;font-size:1.05rem">Unit Details</h2>
          <div class="kv-grid">
            <div>
              <div class="kv-label">Asset Tag</div>
              <div class="kv-val mono">${u.assetTag}</div>
            </div>
            <div>
              <div class="kv-label">Custom Name</div>
              <div class="kv-val">${u.name ?? '—'}</div>
            </div>
            <div>
              <div class="kv-label">Serial Number</div>
              <div class="kv-val mono">${u.serial ?? '—'}</div>
            </div>
            <div>
              <div class="kv-label">Category</div>
              <div class="kv-val">
                ${
                  cat
                    ? html`<a
                        class="entity-link"
                        href="/catalog?category=${encodeURIComponent(cat.id)}"
                        @click=${(e: MouseEvent) =>
                          handleSpaLinkClick(e, `/catalog?category=${encodeURIComponent(cat.id)}`)}
                        >${cat.name}</a
                      >`
                    : '—'
                }
              </div>
            </div>
            <div>
              <div class="kv-label">Manufacturer</div>
              <div class="kv-val">
                ${
                  mfr
                    ? html`<a
                        class="entity-link"
                        href="/catalog?manufacturer=${encodeURIComponent(mfr.id)}"
                        @click=${(e: MouseEvent) =>
                          handleSpaLinkClick(
                            e,
                            `/catalog?manufacturer=${encodeURIComponent(mfr.id)}`,
                          )}
                        >${mfr.name}</a
                      >`
                    : '—'
                }
              </div>
            </div>
            <div>
              <div class="kv-label">Home Location</div>
              <div class="kv-val">
                ${
                  effectiveLocId
                    ? html`<a
                        class="entity-link"
                        href="/assets?location=${encodeURIComponent(effectiveLocId)}"
                        @click=${(e: MouseEvent) =>
                          handleSpaLinkClick(
                            e,
                            `/assets?location=${encodeURIComponent(effectiveLocId)}`,
                          )}
                        >${formatLocationPath(effectiveLocId, s.locations)}</a
                      >`
                    : '—'
                }
                ${inheritedLocId ? html`<span class="badge">inherited</span>` : ''}
              </div>
            </div>
            <div>
              <div class="kv-label">
                ${
                  u.mountKind === 'attached'
                    ? 'Attached To'
                    : u.mountKind === 'mounted'
                      ? 'Mounted In'
                      : 'Parent Container'
                }
              </div>
              <div class="kv-val">
                ${
                  parent
                    ? html`<button
                          type="button"
                          class="link-btn"
                          @click=${() => navigateTo(`/u/${encodeURIComponent(parent.assetTag)}`)}
                        >
                          ${parent.name ?? parent.assetTag}
                        </button>
                        ${
                          u.mountKind
                            ? html`<span class="badge">${formatMountKind(u.mountKind)}</span>`
                            : ''
                        }`
                    : '—'
                }
              </div>
            </div>
            <div>
              <div class="kv-label">Effective Weight</div>
              <div class="kv-val tabular">
                ${effectiveWeight !== null ? formatWeight(effectiveWeight, s.unitSystem) : '—'}
                ${u.weightGramsOverride !== null ? html`<span class="badge">override</span>` : ''}
              </div>
            </div>
            <div>
              <div class="kv-label">Supplier</div>
              <div class="kv-val">
                ${
                  sup
                    ? html`<a
                        class="entity-link"
                        href="/assets?supplier=${encodeURIComponent(sup.id)}"
                        @click=${(e: MouseEvent) =>
                          handleSpaLinkClick(e, `/assets?supplier=${encodeURIComponent(sup.id)}`)}
                        >${sup.name}</a
                      >`
                    : '—'
                }
              </div>
            </div>
            ${
              this.isAdmin
                ? html`
                    <div>
                      <div class="kv-label">Order #</div>
                      <div class="kv-val">${u.orderNumber ?? '—'}</div>
                    </div>
                    <div>
                      <div class="kv-label">Purchase Date</div>
                      <div class="kv-val tabular">${formatShortDate(u.purchaseDate)}</div>
                    </div>
                    <div>
                      <div class="kv-label">Purchase Cost</div>
                      <div class="kv-val tabular">
                        ${
                          u.purchaseCostCents !== null
                            ? formatCents(u.purchaseCostCents, s.instanceCurrency)
                            : '—'
                        }
                      </div>
                    </div>
                  `
                : ''
            }
          </div>
          ${
            u.notes
              ? html`
                  <div
                    style="margin-top:0.85rem;padding-top:0.7rem;border-top:1px solid var(--sm-border)"
                  >
                    <div class="kv-label">Notes</div>
                    <div style="white-space:pre-wrap;font-size:0.88rem">${u.notes}</div>
                  </div>
                `
              : ''
          }
        </section>

        ${
          effectiveSpecs.interconnect
            ? html`
                <section class="card">
                  <h2 style="margin:0 0 0.6rem;font-size:1.02rem">Interconnect</h2>
                  <sm-interconnect-editor
                    readonly
                    .value=${effectiveSpecs.interconnect}
                    .signalTypes=${s.signalTypes}
                    .connectorTypes=${s.connectorTypes}
                    .unitSystem=${s.unitSystem}
                  ></sm-interconnect-editor>
                </section>
              `
            : ''
        }
        ${
          cat?.specSchemaKey !== 'cable' || specRows.length > 0
            ? html`
                <section class="card">
                  <h2 style="margin:0 0 0.7rem;font-size:1.02rem">
                    Effective Specifications
                    ${schema ? html`<span class="badge">${schema.label}</span>` : ''}
                  </h2>
                  ${
                    specRows.length > 0
                      ? html`
                          <div class="kv-grid">
                            ${specRows.map(
                              (r) => html`
                                <div>
                                  <div class="kv-label">
                                    ${r.label}
                                    ${
                                      r.overridden
                                        ? html`<span class="badge badge-accent">unit</span>`
                                        : ''
                                    }
                                  </div>
                                  <div class="kv-val">${r.value}</div>
                                </div>
                              `,
                            )}
                          </div>
                        `
                      : html`<p style="margin:0;color:var(--sm-text-muted);font-size:0.86rem">
                          No specifications recorded for this unit or its model yet.
                        </p>`
                  }
                </section>
              `
            : ''
        }
      </div>
    `;
  }
}

if (!customElements.get('sm-unit-readonly-card')) {
  customElements.define('sm-unit-readonly-card', SmUnitReadonlyCard);
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Read-only Model Overview panel (`<sm-model-readonly-overview>`) displaying
 * key model metadata, structured interconnect summary, AV specifications,
 * readiness/ports, and attached manuals.
 */

import {
  CATEGORY_SPEC_SCHEMAS,
  deriveInterconnectCapabilities,
  formatCents,
  formatPortLabel,
  formatWeight,
  getRequirementLabel,
  WSS_BUILTIN_SPEAKERS,
  type Attachment,
  type ItemModel,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import {
  formatAttachmentKind,
  formatSpecValue,
  formatTrackingMode,
} from '../../lib/format/status.js';
import { handleSpaLinkClick } from '../../routing/router.js';
import { modelOverviewStyles } from './sm-model-overview-tab.css.js';
import '@stagemanifest/ui/define/sm-interconnect-editor';

/** Read-only summary layout for one `ItemModel` (`<sm-model-readonly-overview>`). */
export class SmModelReadonlyOverview extends LitElement {
  public static override styles = [baseControlStyles, modelOverviewStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    model: { attribute: false },
    attachments: { attribute: false },
    canEdit: { type: Boolean },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public model!: ItemModel;
  public attachments: readonly Attachment[] = [];
  public canEdit = false;

  private openTab(tab: 'overview' | 'units' | 'specs' | 'files'): void {
    this.dispatchEvent(
      new CustomEvent('sm-open-tab', { detail: { tab }, bubbles: true, composed: true }),
    );
  }

  protected override render() {
    const s = this.state;
    const m = this.model;
    const mfr = s.manufacturers.find((x) => x.id === m.manufacturerId);
    const cat = s.categories.find((c) => c.id === m.categoryId);
    const isCable = cat?.specSchemaKey === 'cable';
    const schema = cat?.specSchemaKey ? CATEGORY_SPEC_SCHEMAS[cat.specSchemaKey] : null;
    const wssBuiltin = WSS_BUILTIN_SPEAKERS.find((b) => b.id === m.wssBuiltinSpeakerId);
    const explicitKinds = new Set(m.provides.items.map((p) => p.kind));
    const effectiveProvides: Array<{ kind: string; capacity: number; auto: boolean }> = [
      ...m.provides.items.map((p) => ({ kind: p.kind, capacity: p.capacity, auto: false })),
      ...deriveInterconnectCapabilities(m.specs.interconnect)
        .filter((cap) => !explicitKinds.has(cap.kind))
        .map((cap) => ({ kind: cap.kind, capacity: cap.capacity, auto: true })),
    ];

    const specEntries: Array<{ label: string; value: string; href?: string }> = [];
    if (schema) {
      for (const f of schema.fields) {
        const raw = (m.specs as unknown as Record<string, unknown>)[f.key];
        if (raw === undefined || raw === null || raw === '') continue;
        const href =
          f.key === 'standType' && typeof raw === 'string'
            ? `/catalog?standType=${encodeURIComponent(raw)}`
            : undefined;
        specEntries.push({ label: f.label, value: formatSpecValue(f.key, raw), href });
      }
    }
    for (const [k, v] of Object.entries(m.specs.custom ?? {})) {
      specEntries.push({ label: k, value: Array.isArray(v) ? v.join(', ') : String(v) });
    }

    const docs = this.attachments.filter((a) => a.id !== m.imageAttachmentId);

    const entityLink = (href: string, label: string) =>
      html`<a
        class="entity-link"
        href=${href}
        @click=${(ev: MouseEvent) => handleSpaLinkClick(ev, href)}
        >${label}</a
      >`;

    return html`
      <div class="ro-layout">
        <div style="display:flex;flex-direction:column;gap:1rem">
          <section class="card">
            <div
              style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.75rem"
            >
              <h2 style="margin:0;font-size:1.02rem">Model Summary</h2>
              ${
                this.canEdit
                  ? html`<button
                      type="button"
                      class="btn btn-primary btn-sm"
                      @click=${() =>
                        this.dispatchEvent(
                          new CustomEvent('sm-start-edit', { bubbles: true, composed: true }),
                        )}
                    >
                      Edit Overview
                    </button>`
                  : ''
              }
            </div>
            <div class="kv-grid">
              <div>
                <div class="kv-label">Manufacturer</div>
                <div class="kv-val">
                  ${mfr ? entityLink(`/catalog?manufacturer=${encodeURIComponent(mfr.id)}`, mfr.name) : '—'}
                </div>
              </div>
              <div>
                <div class="kv-label">Model / Part #</div>
                <div class="kv-val mono">${m.modelNumber ?? '—'}</div>
              </div>
              <div>
                <div class="kv-label">Category</div>
                <div class="kv-val">
                  ${cat ? entityLink(`/catalog?category=${encodeURIComponent(cat.id)}`, cat.name) : '—'}
                </div>
              </div>
              <div>
                <div class="kv-label">Tracking Mode</div>
                <div class="kv-val">${formatTrackingMode(m.trackingMode)}</div>
              </div>
              <div>
                <div class="kv-label">Weight</div>
                <div class="kv-val tabular">
                  ${m.weightGrams !== null ? formatWeight(m.weightGrams, s.unitSystem) : '—'}
                </div>
              </div>
              ${
                this.canEdit
                  ? html`
                      <div>
                        <div class="kv-label">Replacement Cost</div>
                        <div class="kv-val tabular">
                          ${
                            m.defaultReplacementCostCents !== null
                              ? formatCents(m.defaultReplacementCostCents, s.instanceCurrency)
                              : '—'
                          }
                        </div>
                      </div>
                    `
                  : ''
              }
              ${
                wssBuiltin
                  ? html`
                      <div>
                        <div class="kv-label">WebSpeakerSim Built-In</div>
                        <div class="kv-val">${wssBuiltin.name}</div>
                      </div>
                    `
                  : ''
              }
            </div>
            ${
              m.notes
                ? html`
                    <div
                      style="margin-top:0.9rem;padding-top:0.75rem;border-top:1px solid var(--sm-border)"
                    >
                      <div class="kv-label">Notes</div>
                      <div style="white-space:pre-wrap;font-size:0.88rem">${m.notes}</div>
                    </div>
                  `
                : ''
            }
          </section>

          ${
            m.specs.interconnect || cat?.specSchemaKey === 'cable'
              ? html`
                  <section class="card">
                    <div
                      style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.6rem"
                    >
                      <h2 style="margin:0;font-size:1.02rem">Interconnect</h2>
                      <button
                        type="button"
                        class="btn btn-sm"
                        @click=${() => this.openTab('specs')}
                      >
                        Full Specs &amp; Readiness →
                      </button>
                    </div>
                    ${
                      m.specs.interconnect
                        ? html`<sm-interconnect-editor
                            readonly
                            .value=${m.specs.interconnect}
                            .signalTypes=${s.signalTypes}
                            .connectorTypes=${s.connectorTypes}
                            .unitSystem=${s.unitSystem}
                          ></sm-interconnect-editor>`
                        : html`<p style="margin:0;color:var(--sm-text-muted);font-size:0.86rem">
                            No interconnect details configured yet.
                          </p>`
                    }
                  </section>
                `
              : ''
          }
          ${
            cat?.specSchemaKey !== 'cable' || specEntries.length > 0
              ? html`
                  <section class="card">
                    <div
                      style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.7rem"
                    >
                      <h2 style="margin:0;font-size:1.02rem">
                        AV Specifications
                        ${schema ? html`<span class="badge">${schema.label}</span>` : ''}
                      </h2>
                      <button
                        type="button"
                        class="btn btn-sm"
                        @click=${() => this.openTab('specs')}
                      >
                        Full Specs &amp; Readiness →
                      </button>
                    </div>
                    ${
                      specEntries.length > 0
                        ? html`
                            <div class="kv-grid">
                              ${specEntries.map(
                                (e) => html`
                                  <div>
                                    <div class="kv-label">${e.label}</div>
                                    <div class="kv-val">
                                      ${e.href ? entityLink(e.href, e.value) : e.value}
                                    </div>
                                  </div>
                                `,
                              )}
                            </div>
                          `
                        : html`<p style="margin:0;color:var(--sm-text-muted);font-size:0.86rem">
                            No specifications recorded yet.
                          </p>`
                    }
                  </section>
                `
              : ''
          }
        </div>

        <div style="display:flex;flex-direction:column;gap:1rem">
          <section class="card">
            <h2 style="margin:0 0 0.6rem;font-size:1rem">
              ${isCable ? 'Event Readiness' : 'Ports & Readiness'}
            </h2>
            <div style="display:flex;flex-direction:column;gap:0.45rem;font-size:0.85rem">
              ${
                isCable
                  ? ''
                  : html`
                      <div>
                        <span class="kv-label">Ports (${m.ports.items.length})</span>
                        <div style="display:flex;flex-wrap:wrap;gap:0.3rem;margin-top:0.2rem">
                          ${
                            m.ports.items.length > 0
                              ? m.ports.items.map((p) => {
                                  const connLabel =
                                    s.connectorTypes.find((c) => c.id === p.connector)?.label ??
                                    p.connector;
                                  const dirLabel =
                                    p.direction === 'in'
                                      ? 'In'
                                      : p.direction === 'out'
                                        ? 'Out'
                                        : 'Bidir';
                                  const formattedName = formatPortLabel(p);
                                  const namePart = formattedName ? `${formattedName} · ` : '';
                                  return html`<span class="badge"
                                    >${p.count}× ${namePart}${connLabel} (${dirLabel})</span
                                  >`;
                                })
                              : html`<span style="color:var(--sm-text-muted)">None declared</span>`
                          }
                        </div>
                      </div>
                    `
              }
              <div>
                <span class="kv-label">Needs (${m.requirements.items.length})</span>
                <div style="display:flex;flex-wrap:wrap;gap:0.3rem;margin-top:0.2rem">
                  ${
                    m.requirements.items.length > 0
                      ? m.requirements.items.map(
                          (r) =>
                            html`<span class="badge"
                              >${getRequirementLabel(r.kind)} ×${r.quantity}</span
                            >`,
                        )
                      : html`<span style="color:var(--sm-text-muted)">None</span>`
                  }
                </div>
              </div>
              <div>
                <span class="kv-label">Provides (${effectiveProvides.length})</span>
                <div style="display:flex;flex-wrap:wrap;gap:0.3rem;margin-top:0.2rem">
                  ${
                    effectiveProvides.length > 0
                      ? effectiveProvides.map(
                          (p) =>
                            html`<span class="badge tabular"
                              >${getRequirementLabel(p.kind)} (cap
                              ${p.capacity})${p.auto ? ' · auto' : ''}</span
                            >`,
                        )
                      : html`<span style="color:var(--sm-text-muted)">None</span>`
                  }
                </div>
              </div>
            </div>
          </section>

          <section class="card">
            <div
              style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.5rem"
            >
              <h2 style="margin:0;font-size:1rem">Manuals &amp; Files (${docs.length})</h2>
              <button type="button" class="btn btn-sm" @click=${() => this.openTab('files')}>
                Manage →
              </button>
            </div>
            ${
              docs.length > 0
                ? docs.map(
                    (a) => html`
                      <div class="att-row">
                        <a
                          href=${this.store.attachmentFileUrl(a.id)}
                          target="_blank"
                          rel="noopener"
                          style="color:var(--sm-accent);text-decoration:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"
                        >
                          ${a.filename}
                        </a>
                        <span class="badge">${formatAttachmentKind(a.kind)}</span>
                      </div>
                    `,
                  )
                : html`<p style="margin:0;color:var(--sm-text-muted);font-size:0.84rem">
                    No manuals or reference files attached yet.
                  </p>`
            }
          </section>
        </div>
      </div>
    `;
  }
}

if (!customElements.get('sm-model-readonly-overview')) {
  customElements.define('sm-model-readonly-overview', SmModelReadonlyOverview);
}

/** Renders the universal Power & Physical Traits card (read-only summary or edit inputs) for `<sm-model-specs-tab>`. */
export function renderModelAcRatingsCard(p: {
  readonly model: ItemModel;
  readonly draftSpecs: Record<string, unknown>;
  readonly outletCount: number;
  readonly isEditing: boolean;
  readonly onChange: (
    key: 'powerDrawWatts' | 'acPowerAmps' | 'acMaxAmps' | 'rackUnits',
    val: number | undefined,
  ) => void;
}) {
  const numInput = (
    id: string,
    label: string,
    key: 'powerDrawWatts' | 'acPowerAmps' | 'acMaxAmps' | 'rackUnits',
    ph: string,
  ) => html`
    <div class="field">
      <label for=${id}>${label}</label>
      <input
        id=${id}
        class="input tabular"
        type="number"
        min="0"
        step="any"
        placeholder=${ph}
        .value=${p.draftSpecs[key] == null ? '' : String(p.draftSpecs[key])}
        @input=${(e: Event) => {
          const raw = (e.target as HTMLInputElement).value;
          p.onChange(key, raw === '' ? undefined : Math.max(0, Number(raw)));
        }}
      />
    </div>
  `;
  return html`
    <section class="card" style="padding:0.9rem 1rem">
      <div
        style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.5rem"
      >
        <h3 style="margin:0;font-size:0.95rem">Power &amp; Physical Traits</h3>
        ${
          p.outletCount > 0
            ? html`<span class="badge"
                >${p.outletCount} AC ${p.outletCount === 1 ? 'outlet' : 'outlets'} (from
                ports/ends)</span
              >`
            : ''
        }
      </div>
      ${
        !p.isEditing
          ? html`<div style="display:flex;gap:1.25rem;flex-wrap:wrap;font-size:0.88rem">
              <span
                ><strong>Power Draw (W):</strong>
                <span class="tabular">${p.model.specs.powerDrawWatts ?? '—'}</span></span
              >
              <span
                ><strong>AC Current (A):</strong>
                <span class="tabular">${p.model.specs.acPowerAmps ?? '—'}</span></span
              >
              <span
                ><strong>Max Pass-Through (A):</strong>
                <span class="tabular">${p.model.specs.acMaxAmps ?? '—'}</span></span
              >
              <span
                ><strong>Rack Units (U):</strong>
                <span class="tabular"
                  >${p.model.specs.rackUnits != null ? `${p.model.specs.rackUnits}U` : '—'}</span
                ></span
              >
            </div>`
          : html`<div
              class="form-grid"
              style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:0.75rem"
            >
              ${numInput('spec-power-watts', 'Power Draw (W)', 'powerDrawWatts', 'e.g. 400')}
              ${numInput('spec-ac-amps', 'AC Current Draw (A)', 'acPowerAmps', 'e.g. 3.3')}
              ${numInput('spec-ac-max-amps', 'Max Pass-Through / Strip (A)', 'acMaxAmps', 'e.g. 15 or 20')}
              ${numInput('spec-rack-units', 'Rack Units (U)', 'rackUnits', 'e.g. 1 or 0.5')}
            </div>`
      }
    </section>
  `;
}

/** Renders a non-blocking Spec & Port Hygiene Warnings banner on `/models/:id` with one-click cleanup actions. */
export function renderModelHygieneBanner(p: {
  readonly warnings: readonly {
    readonly code: string;
    readonly key: string;
    readonly message: string;
  }[];
  readonly isAdmin: boolean;
  readonly onMoveUnknownToCustom: () => void;
  readonly onRemoveUnknown: () => void;
}) {
  if (!p.warnings || p.warnings.length === 0) return '';
  const hasUnknown = p.warnings.some((w) => w.code === 'unknown_spec_key');
  return html`
    <section
      class="card"
      data-testid="spec-hygiene-banner"
      style="margin-bottom:0.85rem;padding:0.75rem 1rem;border-left:4px solid var(--sm-warning)"
    >
      <div
        style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap;margin-bottom:0.35rem"
      >
        <strong style="font-size:0.9rem"
          >Spec &amp; Port Hygiene Warnings (${p.warnings.length})</strong
        >
        ${
          p.isAdmin && hasUnknown
            ? html`<div style="display:flex;gap:0.45rem;flex-wrap:wrap">
                <button type="button" class="btn btn-sm" @click=${p.onMoveUnknownToCustom}>
                  Move unknown keys to Custom
                </button>
                <button type="button" class="btn btn-sm btn-danger" @click=${p.onRemoveUnknown}>
                  Remove unknown keys
                </button>
              </div>`
            : ''
        }
      </div>
      <ul style="margin:0;padding-left:1.2rem;font-size:0.84rem;color:var(--sm-text-muted)">
        ${p.warnings.map((w) => html`<li>${w.message}</li>`)}
      </ul>
    </section>
  `;
}

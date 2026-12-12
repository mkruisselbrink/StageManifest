// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Admin AI Enrichment Review Queue (`<sm-enrichment-view>`) with 3-way stale check,
 * per-field approval checkboxes (`approvedFields`), and friendly field labels.
 */

import {
  CATEGORY_SPEC_SCHEMAS,
  formatCents,
  formatPortLabel,
  formatWeight,
  getPortSignals,
  type EnrichmentDiffResult,
  type EnrichmentProposal,
  type ModelPort,
  type UnitSystem,
} from '@stagemanifest/core';
import { ApiError, type AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import { formatSpecValue } from '../formatters.js';
import { navigateTo } from '../router.js';

interface ProposalRowItem {
  readonly proposal: EnrichmentProposal;
  readonly modelName: string | null;
  readonly diff: EnrichmentDiffResult | null;
}

const SCHEMA_FIELD_LABELS: ReadonlyMap<string, string> = (() => {
  const map = new Map<string, string>();
  for (const schema of Object.values(CATEGORY_SPEC_SCHEMAS)) {
    for (const field of schema.fields) {
      map.set(`specs.${field.key}`, field.label);
    }
  }
  return map;
})();

function humanFieldPath(path: string): string {
  const schemaLabel = SCHEMA_FIELD_LABELS.get(path);
  if (schemaLabel) return schemaLabel;
  const known: Record<string, string> = {
    weightGrams: 'Weight',
    defaultReplacementCostCents: 'Default Replacement Cost',
    modelNumber: 'Model / Part Number',
    ports: 'Physical I/O Ports',
    'specs.coverageH': 'Horizontal Coverage (°)',
    'specs.coverageV': 'Vertical Coverage (°)',
    'specs.interconnect': 'Interconnect Spec',
  };
  if (known[path]) return known[path];
  return path
    .replace(/^specs\./, '')
    .replace(/([A-Z])/g, ' $1')
    .replace(/[_.-]+/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase());
}

function formatPortListLines(
  val: unknown,
  connectorLabels: ReadonlyMap<string, string>,
  signalLabels: ReadonlyMap<string, string>,
): readonly string[] | null {
  const items = Array.isArray(val)
    ? (val as readonly ModelPort[])
    : val && typeof val === 'object' && Array.isArray((val as { items?: unknown }).items)
      ? ((val as { items: readonly ModelPort[] }).items ?? [])
      : null;
  if (!items) return null;
  return items.map((p) => {
    const dir = p.direction === 'in' ? 'Input' : p.direction === 'out' ? 'Output' : 'Bidirectional';
    const connName = connectorLabels.get(p.connector);
    const conn = connName ? `${connName} (${p.connector})` : p.connector;
    const sigs = getPortSignals(p)
      .map((id) => signalLabels.get(id) ?? id)
      .join(', ');
    const formattedLabel = formatPortLabel(p);
    const labelPart = formattedLabel ? `${formattedLabel} · ` : '';
    return `${p.count}× ${dir} · ${labelPart}${conn}${sigs ? ` · ${sigs}` : ''}`;
  });
}

function formatDiffValue(
  fieldPath: string,
  val: unknown,
  connectorLabels: ReadonlyMap<string, string>,
  signalLabels: ReadonlyMap<string, string>,
  unitSystem: UnitSystem,
  currency: string,
): string {
  if (val === null || val === undefined) return '—';
  if (fieldPath === 'ports') {
    const lines = formatPortListLines(val, connectorLabels, signalLabels);
    if (lines !== null) return lines.length === 0 ? '—' : lines.join('; ');
  }
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'number') {
    if (fieldPath === 'weightGrams') return `${formatWeight(val, unitSystem)} (${val} g)`;
    if (fieldPath === 'defaultReplacementCostCents') return formatCents(val, currency);
    return String(val);
  }
  if (typeof val === 'string') {
    if (!val.trim()) return '—';
    if (fieldPath === 'specs.role' || fieldPath === 'specs.wirelessType') {
      return formatSpecValue(fieldPath.slice('specs.'.length), val);
    }
    const connName = connectorLabels.get(val);
    return connName ? `${connName} (${val})` : val;
  }
  if (Array.isArray(val)) {
    if (val.length === 0) return '—';
    if (val.every((item) => item === null || typeof item !== 'object')) {
      return val
        .map((item) =>
          formatDiffValue(fieldPath, item, connectorLabels, signalLabels, unitSystem, currency),
        )
        .join(', ');
    }
    return JSON.stringify(val);
  }
  return JSON.stringify(val);
}

function renderDiffCell(
  fieldPath: string,
  val: unknown,
  connectorLabels: ReadonlyMap<string, string>,
  signalLabels: ReadonlyMap<string, string>,
  unitSystem: UnitSystem,
  currency: string,
  emphasize: boolean,
) {
  if (fieldPath === 'ports') {
    const lines = formatPortListLines(val, connectorLabels, signalLabels);
    if (lines !== null) {
      if (lines.length === 0) return html`—`;
      return html`
        <ul
          style=${`margin:0;padding-left:1.1rem;display:flex;flex-direction:column;gap:0.2rem;${emphasize ? 'font-weight:500;' : ''}`}
        >
          ${lines.map((line) => html`<li>${line}</li>`)}
        </ul>
      `;
    }
  }
  const text = formatDiffValue(fieldPath, val, connectorLabels, signalLabels, unitSystem, currency);
  return emphasize ? html`<strong>${text}</strong>` : text;
}

/** AI enrichment proposal review queue (`<sm-enrichment-view>`). */
export class SmEnrichmentView extends LitElement {
  public static override styles = [baseControlStyles];

  public static override properties = {
    store: { attribute: false },
    items: { state: true },
    loading: { state: true },
    selectedFieldsById: { state: true },
    confirmRejectItem: { state: true },
  };

  public store!: AppStateStore;
  private items: readonly ProposalRowItem[] = [];
  private loading = true;
  private selectedFieldsById: Record<string, Set<string>> = {};
  private confirmRejectItem: ProposalRowItem | null = null;

  public override connectedCallback(): void {
    super.connectedCallback();
    void this.load();
  }

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private async load(): Promise<void> {
    this.loading = true;
    try {
      const res = await this.store.client.listEnrichmentProposals('pending');
      this.items = res.proposals;
      const sel: Record<string, Set<string>> = {};
      for (const item of res.proposals) {
        sel[item.proposal.id] = new Set(item.diff?.changes.map((c) => c.fieldPath) ?? []);
      }
      this.selectedFieldsById = sel;
    } catch {
      this.items = [];
    } finally {
      this.loading = false;
    }
  }

  private toggleField(proposalId: string, fieldPath: string): void {
    const cur = new Set(this.selectedFieldsById[proposalId] ?? []);
    if (cur.has(fieldPath)) cur.delete(fieldPath);
    else cur.add(fieldPath);
    this.selectedFieldsById = { ...this.selectedFieldsById, [proposalId]: cur };
  }

  private setAllFields(proposalId: string, fields: readonly string[], checked: boolean): void {
    this.selectedFieldsById = {
      ...this.selectedFieldsById,
      [proposalId]: checked ? new Set(fields) : new Set(),
    };
  }

  private async handleReject(proposalId: string): Promise<void> {
    try {
      await this.store.client.rejectEnrichmentProposal(proposalId);
      await this.load();
      this.emitToast('Rejected proposal', 'info');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Rejection failed', 'error');
    }
  }

  protected override render() {
    const snap = this.store.getSnapshot();
    const connectorLabels = new Map(snap.connectorTypes.map((c) => [c.id, c.label]));
    const signalLabels = new Map(snap.signalTypes.map((s) => [s.id, s.label]));
    return html`
      <h1 style="margin:0 0 1rem;font-size:1.35rem">AI Enrichment Review Queue</h1>
      ${
        this.loading
          ? html`<div class="card">Loading pending proposals…</div>`
          : this.items.length === 0
            ? html`<div class="card" style="color:var(--sm-text-muted)">
                No pending AI enrichment proposals.
              </div>`
            : html`
                <div style="display:flex;flex-direction:column;gap:0.85rem">
                  ${this.items.map((item) => {
                    const allFields = item.diff?.changes.map((c) => c.fieldPath) ?? [];
                    const selected =
                      this.selectedFieldsById[item.proposal.id] ?? new Set(allFields);
                    const allChecked = allFields.length > 0 && selected.size === allFields.length;
                    return html`
                      <section class="card">
                        <div
                          style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap"
                        >
                          <div>
                            <button
                              type="button"
                              class="link-btn"
                              @click=${() =>
                                navigateTo(`/models/${encodeURIComponent(item.proposal.modelId)}`)}
                            >
                              ${item.modelName ?? item.proposal.modelId}
                            </button>
                            ${
                              item.diff?.isStale
                                ? html`<span class="badge badge-warning"
                                    >Stale (edited since proposal)</span
                                  >`
                                : ''
                            }
                          </div>
                          <div style="display:flex;gap:0.45rem">
                            <button
                              type="button"
                              class="btn btn-primary btn-sm"
                              ?disabled=${selected.size === 0}
                              @click=${async () => {
                                try {
                                  await this.store.client.approveEnrichmentProposal(
                                    item.proposal.id,
                                    [...selected],
                                    Boolean(item.diff?.isStale),
                                  );
                                  await this.store.refreshAll();
                                  await this.load();
                                  this.emitToast(
                                    `Approved ${selected.size} field(s) for ${item.modelName ?? 'model'}`,
                                    'success',
                                  );
                                } catch (err) {
                                  if (err instanceof ApiError && err.code === 'proposal_stale') {
                                    await this.load();
                                  }
                                  this.emitToast(
                                    err instanceof Error ? err.message : 'Approval failed',
                                    'error',
                                  );
                                }
                              }}
                            >
                              ${
                                allChecked
                                  ? 'Approve All'
                                  : `Approve Selected (${selected.size} of ${allFields.length})`
                              }
                            </button>
                            <button
                              type="button"
                              class="btn btn-danger btn-sm"
                              @click=${() => (this.confirmRejectItem = item)}
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                        <p style="font-size:0.85rem;color:var(--sm-text-muted);margin:0.4rem 0">
                          ${item.proposal.sourceSummary || 'No source summary provided.'}
                        </p>
                        ${
                          item.diff
                            ? html`
                                <div class="table-wrap" tabindex="0">
                                  <table>
                                    <thead>
                                      <tr>
                                        <th scope="col" style="width:42px">
                                          <input
                                            type="checkbox"
                                            aria-label="Select all fields for ${item.modelName ?? item.proposal.modelId}"
                                            .checked=${allChecked}
                                            @change=${(e: Event) =>
                                              this.setAllFields(
                                                item.proposal.id,
                                                allFields,
                                                (e.target as HTMLInputElement).checked,
                                              )}
                                          />
                                        </th>
                                        <th scope="col">Field</th>
                                        <th scope="col">Current</th>
                                        <th scope="col">Proposed</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      ${item.diff.changes.map(
                                        (c) => html`
                                          <tr>
                                            <td>
                                              <input
                                                type="checkbox"
                                                aria-label="Approve ${humanFieldPath(c.fieldPath)}"
                                                .checked=${selected.has(c.fieldPath)}
                                                @change=${() =>
                                                  this.toggleField(item.proposal.id, c.fieldPath)}
                                              />
                                            </td>
                                            <td>
                                              <strong>${humanFieldPath(c.fieldPath)}</strong>
                                              <div
                                                class="mono"
                                                style="font-size:0.74rem;color:var(--sm-text-muted)"
                                              >
                                                ${c.fieldPath}
                                              </div>
                                            </td>
                                            <td>
                                              ${renderDiffCell(
                                                c.fieldPath,
                                                c.currentValue,
                                                connectorLabels,
                                                signalLabels,
                                                snap.unitSystem,
                                                snap.instanceCurrency,
                                                false,
                                              )}
                                            </td>
                                            <td>
                                              ${renderDiffCell(
                                                c.fieldPath,
                                                c.proposedValue,
                                                connectorLabels,
                                                signalLabels,
                                                snap.unitSystem,
                                                snap.instanceCurrency,
                                                true,
                                              )}
                                            </td>
                                          </tr>
                                        `,
                                      )}
                                    </tbody>
                                  </table>
                                </div>
                              `
                            : ''
                        }
                      </section>
                    `;
                  })}
                </div>
              `
      }
      <sm-confirm-dialog
        heading="Reject Enrichment Proposal?"
        message=${
          this.confirmRejectItem
            ? `Reject proposed updates for "${this.confirmRejectItem.modelName ?? this.confirmRejectItem.proposal.modelId}"?`
            : ''
        }
        confirm-label="Reject"
        danger
        ?open=${this.confirmRejectItem !== null}
        @sm-cancel=${() => (this.confirmRejectItem = null)}
        @sm-confirm=${() => {
          const id = this.confirmRejectItem?.proposal.id;
          this.confirmRejectItem = null;
          if (id) void this.handleReject(id);
        }}
      ></sm-confirm-dialog>
    `;
  }
}

if (!customElements.get('sm-enrichment-view')) {
  customElements.define('sm-enrichment-view', SmEnrichmentView);
}

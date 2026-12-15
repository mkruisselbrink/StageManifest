// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit helpers for Stage Plot co-located stack switching ("At this spot")
 * and multi-channel Patch List linking on a single stage node.
 */

import {
  buildParallelRunKey,
  formatStageCableRunPillLabel,
  getRunCableCount,
  getRunLinkedInputIds,
  type EffectiveStagePlot,
  type EventInputPatch,
  type StageCableRun,
  type StagePlotNode,
} from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';

/** Renders a compact switcher when 2+ nodes/drops are stacked within 1.5 ft of the selected item. */
export function renderCoLocatedSpotSwitcher(props: {
  readonly effective: EffectiveStagePlot;
  readonly selectedKind: 'node' | 'power_drop';
  readonly selectedId: string;
  readonly xFt: number;
  readonly yFt: number;
  readonly emit: (name: string, detail?: unknown) => void;
}): TemplateResult | '' {
  const { effective, selectedKind, selectedId, xFt, yFt, emit } = props;
  const peers: {
    readonly kind: 'node' | 'power_drop';
    readonly id: string;
    readonly label: string;
    readonly meta: string;
  }[] = [];
  for (const n of effective.nodes) {
    if (Math.hypot(n.xFt - xFt, n.yFt - yFt) <= 1.5) {
      peers.push({
        kind: 'node',
        id: n.id,
        label: n.label,
        meta: n.elevationFt > 0 ? `↑${n.elevationFt}ft` : '0ft',
      });
    }
  }
  for (const d of effective.powerDrops) {
    if (Math.hypot(d.xFt - xFt, d.yFt - yFt) <= 1.5) {
      peers.push({ kind: 'power_drop', id: d.id, label: d.label, meta: '⚡' });
    }
  }
  if (peers.length < 2) return '';
  return html`
    <div
      style="padding:0.45rem 0.55rem;border:1px solid var(--sm-border);border-radius:var(--sm-radius-sm);background:var(--sm-surface-raised);margin-bottom:0.35rem"
    >
      <div
        style="font-size:0.74rem;font-weight:700;color:var(--sm-text-muted);margin-bottom:0.3rem"
      >
        At this spot (${peers.length})
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:0.3rem">
        ${peers.map((peer) => {
          const active = peer.kind === selectedKind && peer.id === selectedId;
          return html`<button
            type="button"
            class="btn btn-sm ${active ? 'btn-primary' : ''}"
            style="font-size:0.76rem;padding:0.15rem 0.45rem"
            @click=${() => emit('sm-select', { kind: peer.kind, id: peer.id })}
          >
            ${peer.label} <span style="opacity:0.8">(${peer.meta})</span>
          </button>`;
        })}
      </div>
    </div>
  `;
}

/** Renders a switcher when 2+ cable runs share the same start & end endpoints. */
export function renderParallelRunsSwitcher(props: {
  readonly effective: EffectiveStagePlot;
  readonly selectedRun: StageCableRun;
  readonly emit: (name: string, detail?: unknown) => void;
}): TemplateResult | '' {
  const { effective, selectedRun, emit } = props;
  const key = buildParallelRunKey(selectedRun);
  const peers = effective.cableRuns.filter((r) => buildParallelRunKey(r) === key);
  if (peers.length < 2) return '';
  return html`
    <div
      style="padding:0.45rem 0.55rem;border:1px solid var(--sm-border);border-radius:var(--sm-radius-sm);background:var(--sm-surface-raised);margin-bottom:0.35rem"
    >
      <div
        style="font-size:0.74rem;font-weight:700;color:var(--sm-text-muted);margin-bottom:0.3rem"
      >
        Between these endpoints (${peers.length})
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:0.3rem">
        ${peers.map((peer) => {
          const active = peer.id === selectedRun.id;
          const label =
            formatStageCableRunPillLabel(peer) || (peer.kind === 'power' ? 'AC Run' : 'Signal Run');
          return html`<button
            type="button"
            class="btn btn-sm ${active ? 'btn-primary' : ''}"
            style="font-size:0.76rem;padding:0.15rem 0.45rem"
            @click=${() => emit('sm-select', { kind: 'run', id: peer.id })}
          >
            ${peer.kind === 'power' ? '⚡ ' : ''}${label}
          </button>`;
        })}
      </div>
    </div>
  `;
}

/** Renders linked Patch List input chips + add dropdown for grouping stereo/shared-stand mics on one node. */
export function renderLinkedInputsField(props: {
  readonly node: StagePlotNode;
  readonly allPlacedInputIds?: ReadonlySet<string>;
  readonly inputPatches: readonly EventInputPatch[];
  readonly canEdit: boolean;
  readonly emit: (name: string, detail?: unknown) => void;
}): TemplateResult | '' {
  const { node, allPlacedInputIds, inputPatches, canEdit, emit } = props;
  if (inputPatches.length === 0) return '';
  const linked = node.inputPatchIds
    .map((id) => inputPatches.find((p) => p.id === id))
    .filter((p): p is EventInputPatch => Boolean(p));
  const unlinked = inputPatches.filter(
    (p) => !node.inputPatchIds.includes(p.id) && !(allPlacedInputIds?.has(p.id) ?? false),
  );
  if (linked.length === 0 && node.kind !== 'input' && node.kind !== 'station') return '';

  return html`
    <div class="field-sm">
      <label>Linked Patch Channels (${linked.length})</label>
      ${
        linked.length > 0
          ? html`<div style="display:flex;flex-wrap:wrap;gap:0.25rem;margin-bottom:0.25rem">
              ${linked.map(
                (p) =>
                  html`<span class="badge" style="gap:0.25rem">
                    Ch ${p.channelNumber}: ${p.sourceName}
                    ${
                      canEdit
                        ? html`<button
                            type="button"
                            aria-label="Unlink Ch ${p.channelNumber}"
                            style="border:none;background:none;cursor:pointer;padding:0 0.1rem;font:inherit;color:inherit"
                            @click=${() =>
                              emit('sm-update-node', {
                                id: node.id,
                                patch: {
                                  inputPatchIds: node.inputPatchIds.filter((id) => id !== p.id),
                                },
                              })}
                          >
                            ×
                          </button>`
                        : ''
                    }
                  </span>`,
              )}
            </div>`
          : ''
      }
      ${
        canEdit && unlinked.length > 0
          ? html`<select
              aria-label="Link patch channel to node"
              .value=${''}
              @change=${(e: Event) => {
                const el = e.target as HTMLSelectElement;
                const val = el.value;
                el.value = '';
                if (!val) return;
                emit('sm-update-node', {
                  id: node.id,
                  patch: { inputPatchIds: [...node.inputPatchIds, val] },
                });
              }}
            >
              <option value="">+ Link patch channel…</option>
              ${unlinked.map(
                (p) => html`<option value=${p.id}>Ch ${p.channelNumber}: ${p.sourceName}</option>`,
              )}
            </select>`
          : ''
      }
    </div>
  `;
}

/** Renders removable linked Patch List channel chips + add dropdown for single or bundled signal runs. */
export function renderRunPatchSyncField(props: {
  readonly run: StageCableRun;
  readonly inputPatches: readonly EventInputPatch[];
  readonly disabled: boolean;
  readonly emit: (name: string, detail?: unknown) => void;
}): TemplateResult | '' {
  const { run, inputPatches, disabled, emit } = props;
  if (run.kind !== 'signal' || inputPatches.length === 0) return '';
  const linkedIds = getRunLinkedInputIds(run);
  const currentQty = getRunCableCount(run);
  const unlinked = inputPatches.filter((p) => !linkedIds.includes(p.id));

  const applyLinked = (nextIds: readonly string[], prevCount: number) => {
    const nextQty =
      nextIds.length > currentQty
        ? nextIds.length
        : prevCount === currentQty && nextIds.length < prevCount
          ? Math.max(1, nextIds.length)
          : currentQty;
    emit('sm-update-run', {
      id: run.id,
      patch: {
        linkedInputPatchId: nextIds[0] ?? null,
        linkedInputPatchIds: [...nextIds],
        quantity: nextQty,
      },
    });
  };

  return html`
    <div class="field-sm">
      <label>
        ${
          linkedIds.length > 1
            ? `Bundled Patch Rows (${linkedIds.length})`
            : 'Sync Length to Patch Rows'
        }
      </label>
      ${
        linkedIds.length > 0
          ? html`<div style="display:flex;flex-wrap:wrap;gap:0.25rem;margin-bottom:0.25rem">
              ${linkedIds.map((id) => {
                const row = inputPatches.find((p) => p.id === id);
                return html`<span class="badge" style="gap:0.25rem">
                  ${row ? `Ch ${row.channelNumber}: ${row.sourceName}` : id}
                  ${
                    !disabled
                      ? html`<button
                          type="button"
                          aria-label="Unlink ${row ? `Ch ${row.channelNumber}` : 'channel'}"
                          style="border:none;background:none;cursor:pointer;padding:0 0.1rem;font:inherit;color:inherit"
                          @click=${() =>
                            applyLinked(
                              linkedIds.filter((x) => x !== id),
                              linkedIds.length,
                            )}
                        >
                          ×
                        </button>`
                      : ''
                  }
                </span>`;
              })}
            </div>`
          : ''
      }
      ${
        !disabled && unlinked.length > 0
          ? html`<select
              id="sp-r-patch"
              aria-label="Link patch channel to cable run"
              .value=${''}
              @change=${(e: Event) => {
                const el = e.target as HTMLSelectElement;
                const val = el.value;
                el.value = '';
                if (!val) return;
                applyLinked([...linkedIds, val], linkedIds.length);
              }}
            >
              <option value="">+ Link patch channel…</option>
              ${unlinked.map(
                (p) => html`<option value=${p.id}>Ch ${p.channelNumber}: ${p.sourceName}</option>`,
              )}
            </select>`
          : ''
      }
    </div>
  `;
}

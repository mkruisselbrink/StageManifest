// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pack & Return ergonomic helpers: Web Audio / haptic scan feedback, shared
 * Remaining-only filter & summary bar, and lightweight inline Report Issue modal.
 */

import {
  ALLOWED_EVENT_TRANSITIONS,
  canWritePackedCheckoffs,
  canWriteReturnCheckoffs,
  type AssetUnit,
  type EventStatus,
  type EventUnitAssignment,
  type ParsedScannedCode,
} from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import '@stagemanifest/ui/define/sm-modal';

/** Human-friendly button label for an event lifecycle transition. */
export function transitionLabel(from: EventStatus, to: EventStatus): string {
  if (to === 'planned') return 'Back to Planned';
  if (to === 'packing') return from === 'planned' ? 'Start Packing' : 'Reopen Packing';
  if (to === 'packed') return 'Mark Packed';
  if (to === 'on_site') return 'Depart / On Site';
  if (to === 'returned') return 'Mark Returned';
  if (to === 'cancelled') return 'Cancel Event';
  return to;
}

/** Renders the lifecycle transition bar and Packed-status Ready callout. */
export function renderPackTransitionHeader(p: {
  readonly status: EventStatus;
  readonly offlineMode: boolean;
  readonly isAdmin: boolean;
  readonly transitioning: boolean;
  readonly earlyReturnUnlocked: boolean;
  readonly onTransition: (next: EventStatus) => void;
  readonly onRequestRevert: () => void;
  readonly onRequestCancel: () => void;
  readonly onToggleEarlyReturn: () => void;
}): TemplateResult {
  const nextTransitions = ALLOWED_EVENT_TRANSITIONS[p.status].filter(
    (t) => (t !== 'cancelled' && t !== 'planned') || p.isAdmin,
  );
  const isDestructiveOrRevert = (next: EventStatus) =>
    next === 'cancelled' || next === 'planned' || (next === 'packing' && p.status !== 'planned');
  const primary = nextTransitions.filter((t) => !isDestructiveOrRevert(t));
  const secondary = nextTransitions.filter((t) => isDestructiveOrRevert(t));
  return html`
    <div class="no-print transition-bar">
      ${
        !p.offlineMode
          ? html`
              <div class="transition-group">
                ${primary.map(
                  (next) => html`
                    <button
                      type="button"
                      class="btn btn-primary btn-sm"
                      ?disabled=${p.transitioning}
                      @click=${() => p.onTransition(next)}
                    >
                      ${transitionLabel(p.status, next)}
                    </button>
                  `,
                )}
              </div>
              ${
                secondary.length > 0
                  ? html`<div class="transition-group">
                      ${secondary.map(
                        (next) => html`
                          <button
                            type="button"
                            class="btn ${next === 'cancelled' ? 'btn-danger' : ''} btn-sm"
                            ?disabled=${p.transitioning}
                            @click=${() => {
                              if (next === 'planned') p.onRequestRevert();
                              else if (next === 'cancelled') p.onRequestCancel();
                              else p.onTransition(next);
                            }}
                          >
                            ${transitionLabel(p.status, next)}
                          </button>
                        `,
                      )}
                    </div>`
                  : ''
              }
            `
          : ''
      }
    </div>
    ${
      p.status === 'packed' && !p.offlineMode
        ? html`
            <div
              class="no-print callout"
              style="display:flex;justify-content:space-between;align-items:center;gap:0.6rem;flex-wrap:wrap;margin-bottom:0.75rem"
            >
              <span>
                <strong>Packed &amp; Ready for Load-Out.</strong> Click
                <strong>Depart / On Site</strong> when the truck leaves.
                ${
                  p.earlyReturnUnlocked
                    ? ' Early return check-offs are unlocked below.'
                    : ' Return check-offs stay locked until On Site to prevent accidental clicks.'
                }
              </span>
              <button type="button" class="btn btn-sm" @click=${p.onToggleEarlyReturn}>
                ${p.earlyReturnUnlocked ? 'Lock Early Return' : 'Start Early Return'}
              </button>
            </div>
          `
        : ''
    }
  `;
}

/** Plays a subtle Web Audio chime and triggers haptics (if supported) for barcode scans. */
export function playScanFeedback(kind: 'ok' | 'warn' | 'error'): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      if (kind === 'ok') navigator.vibrate(35);
      else if (kind === 'warn') navigator.vibrate([40, 40, 40]);
      else navigator.vibrate(120);
    }
  } catch {
    // Ignore unsupported vibration environments
  }
  try {
    const AudioCtx =
      typeof window !== 'undefined'
        ? window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const playTone = (freq: number, start: number, dur: number, gainPeak: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.01);
    };
    if (kind === 'ok') {
      playTone(880, now, 0.075, 0.08);
    } else if (kind === 'warn') {
      playTone(520, now, 0.06, 0.07);
      playTone(520, now + 0.09, 0.06, 0.07);
    } else {
      playTone(260, now, 0.14, 0.09);
    }
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 350);
  } catch {
    // AudioContext may be blocked before user gesture
  }
}

/** Renders the shared Remaining-only filter toggle and clickable Units/Bulk summary pill. */
export function renderPackFilterBar(p: {
  readonly remainingOnly: boolean;
  readonly unitsDone: number;
  readonly unitsTotal: number;
  readonly bulkDone: number;
  readonly bulkTotal: number;
  readonly phaseLabel: string;
  readonly hasBulk: boolean;
  readonly onToggleRemaining: (checked: boolean) => void;
  readonly onJumpBulk: () => void;
}): TemplateResult {
  return html`
    <div
      class="no-print"
      style="display:flex;justify-content:space-between;align-items:center;gap:0.6rem;flex-wrap:wrap;margin-bottom:0.75rem;padding:0.45rem 0.65rem;border:1px solid var(--sm-border);border-radius:8px;background:var(--sm-surface-raised)"
    >
      <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;font-size:0.84rem">
        <span
          class="badge ${p.unitsDone >= p.unitsTotal && p.unitsTotal > 0 ? 'badge-ok' : ''}"
          style="min-height:28px;display:inline-flex;align-items:center"
        >
          Units: ${p.unitsDone}/${p.unitsTotal} ${p.phaseLabel}
        </span>
        ${
          p.hasBulk
            ? html`<button
                type="button"
                class="btn btn-sm"
                style="padding:0.15rem 0.5rem;font-size:0.78rem"
                title="Jump to Bulk &amp; Consumable checklist"
                @click=${p.onJumpBulk}
              >
                Bulk: ${p.bulkDone}/${p.bulkTotal} ${p.phaseLabel} ↓
              </button>`
            : ''
        }
      </div>
      <label
        style="display:inline-flex;align-items:center;gap:0.35rem;font-size:0.84rem;cursor:pointer"
      >
        <input
          type="checkbox"
          .checked=${p.remainingOnly}
          @change=${(e: Event) => p.onToggleRemaining((e.target as HTMLInputElement).checked)}
        />
        Remaining only
      </label>
    </div>
  `;
}

/** Renders the lightweight inline Report Issue modal for Pack & Return unit rows. */
export function renderQuickIssueModal(p: {
  readonly open: boolean;
  readonly unitLabel: string;
  readonly title: string;
  readonly severity: 'warning' | 'blocking';
  readonly description: string;
  readonly saving: boolean;
  readonly onTitle: (v: string) => void;
  readonly onSeverity: (v: 'warning' | 'blocking') => void;
  readonly onDescription: (v: string) => void;
  readonly onClose: () => void;
  readonly onSubmit: (e: Event) => void;
}): TemplateResult {
  return html`
    <sm-modal heading="Report Issue — ${p.unitLabel}" ?open=${p.open} @sm-close=${p.onClose}>
      <form style="display:flex;flex-direction:column;gap:0.75rem" @submit=${p.onSubmit}>
        <label style="display:flex;flex-direction:column;gap:0.25rem;font-size:0.88rem">
          <span>Issue Summary *</span>
          <input
            class="input"
            required
            placeholder="e.g. Intermittent XLR latch, blown driver, missing power cord"
            .value=${p.title}
            @input=${(e: Event) => p.onTitle((e.target as HTMLInputElement).value)}
          />
        </label>
        <label style="display:flex;flex-direction:column;gap:0.25rem;font-size:0.88rem">
          <span>Severity</span>
          <select
            class="select"
            .value=${p.severity}
            @change=${(e: Event) =>
              p.onSeverity((e.target as HTMLSelectElement).value as 'warning' | 'blocking')}
          >
            <option value="warning">Warning (usable with caution)</option>
            <option value="blocking">Blocking (do not deploy)</option>
          </select>
        </label>
        <label style="display:flex;flex-direction:column;gap:0.25rem;font-size:0.88rem">
          <span>Details (optional)</span>
          <textarea
            class="input"
            rows="3"
            placeholder="Notes for bench tech or warehouse…"
            .value=${p.description}
            @input=${(e: Event) => p.onDescription((e.target as HTMLTextAreaElement).value)}
          ></textarea>
        </label>
        <div style="display:flex;justify-content:flex-end;gap:0.5rem">
          <button type="button" class="btn" @click=${p.onClose}>Cancel</button>
          <button type="submit" class="btn btn-primary" ?disabled=${p.saving || !p.title.trim()}>
            ${p.saving ? 'Saving…' : 'Report Issue'}
          </button>
        </div>
      </form>
    </sm-modal>
  `;
}

/** Resolved barcode scan action for Event Pack & Return. */
export type PackScanDecision =
  | { readonly kind: 'ignore' }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'warn'; readonly message: string }
  | { readonly kind: 'snipeit_lookup'; readonly snipeitId: string }
  | { readonly kind: 'pack'; readonly unitId: string; readonly assignmentId?: string }
  | {
      readonly kind: 'pack_batch';
      readonly containerUnitId: string;
      readonly assignments: readonly EventUnitAssignment[];
    }
  | {
      readonly kind: 'return_batch';
      readonly containerUnitId: string;
      readonly assignments: readonly EventUnitAssignment[];
    }
  | { readonly kind: 'return'; readonly assignmentId: string; readonly assetTag: string };

/** Resolves a scanned barcode/QR into the exact Pack/Return action to perform. */
export function resolvePackScanDecision(p: {
  readonly code: ParsedScannedCode;
  readonly units: readonly AssetUnit[];
  readonly assignments: readonly EventUnitAssignment[];
  readonly status: EventStatus;
  readonly earlyReturnUnlocked: boolean;
}): PackScanDecision {
  let unit: AssetUnit | null = null;
  if (p.code.kind === 'snipeit_hardware_id') {
    return { kind: 'snipeit_lookup', snipeitId: p.code.snipeitId };
  } else if (p.code.kind === 'asset_tag') {
    const tag = p.code.assetTag;
    unit = p.units.find((u) => u.assetTag.toLowerCase() === tag.toLowerCase()) ?? null;
    if (!unit) return { kind: 'error', message: `Unknown asset tag "${tag}"` };
  } else {
    return { kind: 'ignore' };
  }

  const existing = p.assignments.find((a) => a.unitId === unit.id);
  const collectDescendantIds = (rootId: string): Set<string> => {
    const out = new Set<string>();
    const q = [rootId];
    while (q.length > 0) {
      const cur = q.shift()!;
      for (const u of p.units) {
        if (u.parentUnitId === cur && !out.has(u.id)) {
          out.add(u.id);
          q.push(u.id);
        }
      }
    }
    return out;
  };
  if (canWritePackedCheckoffs(p.status)) {
    if (existing?.packedAt) return { kind: 'warn', message: `${unit.assetTag} already packed` };
    const descIds = collectDescendantIds(unit.id);
    const children = p.assignments.filter((a) => descIds.has(a.unitId) && !a.packedAt);
    if (existing && children.length > 0) {
      return { kind: 'pack_batch', containerUnitId: unit.id, assignments: [existing, ...children] };
    }
    return { kind: 'pack', unitId: unit.id, assignmentId: existing?.id };
  }
  const allowReturn =
    canWriteReturnCheckoffs(p.status) && (p.status !== 'packed' || p.earlyReturnUnlocked);
  if (allowReturn) {
    if (!existing) {
      return { kind: 'error', message: `Unit ${unit.assetTag} is not assigned to this event` };
    }
    if (!existing.packedAt) {
      return { kind: 'error', message: `Unit ${unit.assetTag} was never packed for this event` };
    }
    if (existing.returnedAt) return { kind: 'warn', message: `${unit.assetTag} already returned` };
    const descIds = collectDescendantIds(unit.id);
    const childrenToReturn = p.assignments.filter(
      (a) => descIds.has(a.unitId) && a.packedAt !== null && !a.returnedAt,
    );
    if (childrenToReturn.length > 0) {
      return {
        kind: 'return_batch',
        containerUnitId: unit.id,
        assignments: [existing, ...childrenToReturn],
      };
    }
    return { kind: 'return', assignmentId: existing.id, assetTag: unit.assetTag };
  }
  return {
    kind: 'warn',
    message:
      p.status === 'packed'
        ? 'Event is Packed & Ready — click "Depart / On Site" or "Start Early Return" to scan returns'
        : `Cannot check off in "${p.status}" status`,
  };
}

/** Draft state for the inline quick-issue modal in `<sm-event-pack-tab>`. */
export interface QuickPackIssueDraft {
  readonly unitId: string;
  readonly label: string;
  readonly title: string;
  readonly severity: 'warning' | 'blocking';
  readonly desc: string;
  readonly saving: boolean;
}

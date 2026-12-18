// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Patch Row Details modal (`<sm-event-patch-row-modal>`) exposing secondary
 * properties cleanly out of the inline table: Owner (`Ours / Artist / Venue`),
 * Changeover mode, Structured Shared Stand picker, free-form Stand Note,
 * explicit Multi-Hop Routing Chain overrides, Explicit Cable Model, and Signal Type.
 */

import type {
  EffectiveInputPatch,
  EventInputPatch,
  EventOutputPatch,
  EventPatchDevice,
  ItemModel,
  PatchChangeoverMode,
  PatchGearOwner,
  PatchRoutingHop,
  SignalTypeRecord,
} from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { eventPatchStyles } from './sm-event-patch-tab.css.js';
import { eventPatchTableStyles } from './sm-event-patch-table.css.js';
import '@stagemanifest/ui/define/sm-model-picker';
import '@stagemanifest/ui/define/sm-modal';

/** Secondary properties & multi-hop override modal for a single input or output patch row. */
export class SmEventPatchRowModal extends LitElement {
  public static override styles = [baseControlStyles, eventPatchStyles, eventPatchTableStyles];

  public static override properties = {
    open: { type: Boolean },
    kind: { type: String },
    inputPatch: { attribute: false },
    outputPatch: { attribute: false },
    effectiveInputs: { attribute: false },
    devices: { attribute: false },
    models: { attribute: false },
    signalTypes: { attribute: false },
    // Draft state
    owner: { state: true },
    standOwner: { state: true },
    changeoverMode: { state: true },
    sharedStandId: { state: true },
    standNote: { state: true },
    signalType: { state: true },
    cableModelId: { state: true },
    hops: { state: true },
    notes: { state: true },
  };

  public open = false;
  public kind: 'input' | 'output' = 'input';
  public inputPatch: EventInputPatch | null = null;
  public outputPatch: EventOutputPatch | null = null;
  public effectiveInputs: readonly EffectiveInputPatch[] = [];
  public devices: readonly EventPatchDevice[] = [];
  public models: readonly ItemModel[] = [];
  public signalTypes: readonly SignalTypeRecord[] = [];

  private owner: PatchGearOwner = 'ours';
  private standOwner: PatchGearOwner = 'ours';
  private changeoverMode: PatchChangeoverMode = 'reusable';
  private sharedStandId = '';
  private standNote = '';
  private signalType = 'audio-analog-mic-line';
  private cableModelId = '';
  private hops: PatchRoutingHop[] = [];
  private notes = '';

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has('open') || changed.has('inputPatch') || changed.has('outputPatch')) {
      if (!this.open) return;
      if (this.kind === 'input' && this.inputPatch) {
        const p = this.inputPatch;
        this.owner = p.gearOwner;
        this.standOwner = p.standOwner;
        this.changeoverMode = p.changeoverMode;
        this.sharedStandId = p.sharedStandWithPatchId ?? '';
        this.standNote = p.standNote;
        this.signalType = p.signalType || 'audio-analog-mic-line';
        this.cableModelId = p.cableModelId ?? '';
        this.hops = p.routingHops.items.map((h) => ({ ...h }));
        this.notes = p.notes;
      } else if (this.kind === 'output' && this.outputPatch) {
        const p = this.outputPatch;
        this.owner = p.destinationOwner;
        this.standOwner = 'ours';
        this.changeoverMode = p.changeoverMode;
        this.sharedStandId = '';
        this.standNote = '';
        this.signalType = p.signalType || 'audio-analog-mic-line';
        this.cableModelId = p.cableModelId ?? '';
        this.hops = p.routingHops.items.map((h) => ({ ...h }));
        this.notes = p.notes;
      }
    }
  }

  private close(): void {
    this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }));
  }

  private handleSave(e: Event): void {
    e.preventDefault();
    const cleanHops = this.hops
      .filter((h) => h.deviceId)
      .map((h) => ({
        deviceId: h.deviceId,
        channel: Math.max(1, Math.trunc(Number(h.channel) || 1)),
        ...(h.portLabel?.trim() ? { portLabel: h.portLabel.trim() } : {}),
      }));

    if (this.kind === 'input' && this.inputPatch) {
      this.dispatchEvent(
        new CustomEvent('sm-save-row-details', {
          detail: {
            kind: 'input',
            patchId: this.inputPatch.id,
            body: {
              gearOwner: this.owner,
              standOwner: this.standOwner,
              changeoverMode: this.changeoverMode,
              sharedStandWithPatchId: this.sharedStandId || null,
              standNote: this.standNote,
              signalType: this.signalType,
              cableModelId: this.cableModelId || null,
              routingHops: { schemaVersion: 1, items: cleanHops },
              notes: this.notes,
            },
          },
          bubbles: true,
          composed: true,
        }),
      );
    } else if (this.kind === 'output' && this.outputPatch) {
      this.dispatchEvent(
        new CustomEvent('sm-save-row-details', {
          detail: {
            kind: 'output',
            patchId: this.outputPatch.id,
            body: {
              destinationOwner: this.owner,
              changeoverMode: this.changeoverMode,
              signalType: this.signalType,
              cableModelId: this.cableModelId || null,
              routingHops: { schemaVersion: 1, items: cleanHops },
              notes: this.notes,
            },
          },
          bubbles: true,
          composed: true,
        }),
      );
    }
  }

  protected override render() {
    const cableModels = this.models.filter(
      (m) => m.archivedAt === null && Boolean(m.specs.interconnect),
    );
    const currentId = this.kind === 'input' ? this.inputPatch?.id : this.outputPatch?.id;
    const shareCandidates = this.effectiveInputs.filter(
      (e) =>
        e.isActive &&
        e.patch.id !== currentId &&
        e.basePatch?.id !== currentId &&
        (e.patch.id === this.sharedStandId ||
          (e.patch.standType !== 'none' && !e.patch.sharedStandWithPatchId)),
    );
    const defaultHopDevice =
      this.devices.find((d) => d.role === 'subsnake') ??
      this.devices.find((d) => d.role === 'stagebox') ??
      this.devices[0];
    const heading =
      this.kind === 'input' && this.inputPatch
        ? `Ch ${this.inputPatch.channelNumber} (${this.inputPatch.sourceName || 'Input'}) — Details`
        : this.outputPatch
          ? `Out ${this.outputPatch.outputNumber} (${this.outputPatch.busName || 'Output'}) — Details`
          : 'Patch Row Details';

    const signalGroups = new Map<string, SignalTypeRecord[]>();
    for (const st of this.signalTypes) {
      const list = signalGroups.get(st.groupName) ?? [];
      list.push(st);
      signalGroups.set(st.groupName, list);
    }

    return html`
      <sm-modal heading=${heading} ?open=${this.open} @sm-close=${() => this.close()}>
        <form id="patch-row-form" class="patch-stack" @submit=${(e: Event) => this.handleSave(e)}>
          <div class="form-grid">
            <div class="field-group">
              <label for="rd-owner"
                >${this.kind === 'input' ? 'Mic / DI Owner' : 'Destination Gear Owner'}</label
              >
              <select
                id="rd-owner"
                class="select"
                .value=${this.owner}
                @change=${(e: Event) =>
                  (this.owner = (e.target as HTMLSelectElement).value as PatchGearOwner)}
              >
                <option value="ours" ?selected=${this.owner === 'ours'}>
                  Ours (Include in Pack List)
                </option>
                <option value="artist" ?selected=${this.owner === 'artist'}>Artist Provided</option>
                <option value="venue" ?selected=${this.owner === 'venue'}>Venue / House</option>
              </select>
            </div>

            <div class="field-group">
              <label for="rd-mode">Multi-Act Changeover Mode</label>
              <select
                id="rd-mode"
                class="select"
                .value=${this.changeoverMode}
                @change=${(e: Event) =>
                  (this.changeoverMode = (e.target as HTMLSelectElement)
                    .value as PatchChangeoverMode)}
              >
                <option value="reusable" ?selected=${this.changeoverMode === 'reusable'}>
                  Reusable Across Acts (Peak Max)
                </option>
                <option value="shared_house" ?selected=${this.changeoverMode === 'shared_house'}>
                  Shared House (Counted Once)
                </option>
                <option
                  value="dedicated_prewired"
                  ?selected=${this.changeoverMode === 'dedicated_prewired'}
                >
                  Dedicated Pre-Wired (Summed)
                </option>
              </select>
            </div>
          </div>

          ${
            this.kind === 'input'
              ? html`
                  <div class="form-grid">
                    <div class="field-group">
                      <label for="rd-shared-stand">Shared Stand With Channel</label>
                      <select
                        id="rd-shared-stand"
                        class="select"
                        .value=${this.sharedStandId}
                        @change=${(e: Event) =>
                          (this.sharedStandId = (e.target as HTMLSelectElement).value)}
                      >
                        <option value="">— Dedicated stand (not shared) —</option>
                        ${shareCandidates.map(
                          (c) =>
                            html`<option
                              value=${c.patch.id}
                              ?selected=${this.sharedStandId === c.patch.id}
                            >
                              Ch ${c.patch.channelNumber} — ${c.patch.sourceName || 'Untitled'}
                            </option>`,
                        )}
                      </select>
                    </div>
                    <div class="field-group">
                      <label for="rd-stand-owner">Stand Owner</label>
                      <select
                        id="rd-stand-owner"
                        class="select"
                        ?disabled=${Boolean(this.sharedStandId)}
                        .value=${this.standOwner}
                        @change=${(e: Event) =>
                          (this.standOwner = (e.target as HTMLSelectElement)
                            .value as PatchGearOwner)}
                      >
                        <option value="ours" ?selected=${this.standOwner === 'ours'}>Ours</option>
                        <option value="artist" ?selected=${this.standOwner === 'artist'}>
                          Artist Provided
                        </option>
                        <option value="venue" ?selected=${this.standOwner === 'venue'}>
                          Venue / House
                        </option>
                      </select>
                      ${
                        this.sharedStandId
                          ? html`<div class="cell-sub">Controlled by host stand channel</div>`
                          : ''
                      }
                    </div>
                  </div>
                  <div class="field-group">
                    <label for="rd-stand-note">Stand / Mount Note (optional free-form)</label>
                    <input
                      id="rd-stand-note"
                      class="input"
                      type="text"
                      placeholder="e.g. K&M Stereo Bar, Triad-Orbit O2X Dual Boom, Piano Magnet Mount"
                      .value=${this.standNote}
                      @input=${(e: Event) =>
                        (this.standNote = (e.target as HTMLInputElement).value)}
                    />
                  </div>
                `
              : ''
          }

          <div class="form-grid">
            <div class="field-group">
              <label for="rd-signal">Signal Type</label>
              <select
                id="rd-signal"
                class="select"
                .value=${this.signalType}
                @change=${(e: Event) => (this.signalType = (e.target as HTMLSelectElement).value)}
              >
                ${[...signalGroups.entries()].map(
                  ([groupName, list]) => html`
                    <optgroup label=${groupName}>
                      ${list.map(
                        (st) =>
                          html`<option value=${st.id} ?selected=${this.signalType === st.id}>
                            ${st.label}
                          </option>`,
                      )}
                    </optgroup>
                  `,
                )}
              </select>
            </div>
            <div class="field-group">
              <span class="field-label">Explicit Cable Model Override (optional)</span>
              <sm-model-picker
                accessible-label="Explicit Cable Model Override"
                .models=${cableModels}
                .value=${this.cableModelId}
                placeholder="Auto-match from packed cables"
                @sm-change=${(e: CustomEvent<{ value: string }>) => {
                  this.cableModelId = e.detail.value;
                }}
              ></sm-model-picker>
            </div>
          </div>

          <div class="field-group">
            <div class="section-head" style="margin-bottom:0.25rem">
              <span class="field-label">Custom Multi-Hop Routing Chain Override</span>
              ${
                defaultHopDevice
                  ? html`<button
                      type="button"
                      class="btn btn-sm"
                      @click=${() => {
                        this.hops = [...this.hops, { deviceId: defaultHopDevice.id, channel: 1 }];
                      }}
                    >
                      + Add Hop
                    </button>`
                  : ''
              }
            </div>
            ${
              this.hops.length === 0
                ? html`<div style="font-size:0.78rem;color:var(--sm-text-muted)">
                    Using automatic device upstream links. Add explicit hops only when a fanout or
                    channel breaks the device's default contiguous mapping.
                  </div>`
                : this.hops.map(
                    (hop, idx) => html`
                      <div class="hop-row">
                        <span class="badge">${idx + 1}</span>
                        <select
                          class="cell-select"
                          style="flex:1 1 160px"
                          aria-label="Hop ${idx + 1} device"
                          .value=${hop.deviceId}
                          @change=${(e: Event) => {
                            const next = [...this.hops];
                            next[idx] = { ...hop, deviceId: (e.target as HTMLSelectElement).value };
                            this.hops = next;
                          }}
                        >
                          ${this.devices.map(
                            (d) =>
                              html`<option value=${d.id} ?selected=${hop.deviceId === d.id}>
                                ${d.label} (${d.role})
                              </option>`,
                          )}
                        </select>
                        <input
                          type="number"
                          min="1"
                          class="cell-input cell-input-num"
                          aria-label="Hop ${idx + 1} channel"
                          .value=${String(hop.channel)}
                          @input=${(e: Event) => {
                            const next = [...this.hops];
                            const raw = (e.target as HTMLInputElement).value;
                            next[idx] = {
                              ...hop,
                              channel: Math.max(1, Math.trunc(Number(raw) || 1)),
                            };
                            this.hops = next;
                          }}
                        />
                        <input
                          type="text"
                          class="cell-input"
                          style="flex:0 1 95px"
                          aria-label="Hop ${idx + 1} port label"
                          placeholder="Port (opt)"
                          .value=${hop.portLabel ?? ''}
                          @input=${(e: Event) => {
                            const next = [...this.hops];
                            const lbl = (e.target as HTMLInputElement).value;
                            next[idx] = {
                              ...hop,
                              ...(lbl.trim() ? { portLabel: lbl } : { portLabel: undefined }),
                            };
                            this.hops = next;
                          }}
                        />
                        <button
                          type="button"
                          class="btn btn-sm"
                          aria-label="Move hop ${idx + 1} up"
                          ?disabled=${idx === 0}
                          @click=${() => {
                            const next = [...this.hops];
                            [next[idx - 1], next[idx]] = [next[idx]!, next[idx - 1]!];
                            this.hops = next;
                          }}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          class="btn btn-sm"
                          aria-label="Move hop ${idx + 1} down"
                          ?disabled=${idx === this.hops.length - 1}
                          @click=${() => {
                            const next = [...this.hops];
                            [next[idx], next[idx + 1]] = [next[idx + 1]!, next[idx]!];
                            this.hops = next;
                          }}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          class="btn btn-sm btn-danger"
                          aria-label="Remove hop ${idx + 1}"
                          @click=${() => {
                            this.hops = this.hops.filter((_, i) => i !== idx);
                          }}
                        >
                          ×
                        </button>
                      </div>
                    `,
                  )
            }
          </div>

          <div class="field-group">
            <label for="rd-notes">Row Notes</label>
            <input
              id="rd-notes"
              class="input"
              type="text"
              placeholder="Placement, clip, gain staging, or changeover note"
              .value=${this.notes}
              @input=${(e: Event) => (this.notes = (e.target as HTMLInputElement).value)}
            />
          </div>
        </form>
        <div slot="footer">
          <button type="button" class="btn btn-sm" @click=${() => this.close()}>Cancel</button>
          <button type="submit" form="patch-row-form" class="btn btn-primary btn-sm">
            Save Details
          </button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-event-patch-row-modal')) {
  customElements.define('sm-event-patch-row-modal', SmEventPatchRowModal);
}

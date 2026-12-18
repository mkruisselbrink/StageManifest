// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable compact single-row multi-select Signal Type token combobox
 * (`<sm-signal-multi-picker>`) using a top-layer `popover="manual"` grouped
 * listbox with inline removable tokens and keyboard navigation. Shared across
 * cable interconnect editing and hardware Physical I/O Port configuration.
 */

import { DEFAULT_SIGNAL_TYPES, type SignalTypeRecord } from '@stagemanifest/core';
import { html } from 'lit';
import { baseControlStyles } from './base-styles.css.js';
import { comboboxStyles } from './sm-combobox.css.js';
import { SmMultiComboboxBase } from './sm-multi-combobox.js';
import { signalMultiPickerCss } from './sm-signal-multi-picker.css.js';

/** Multi-select searchable Signal Type token combobox emitting `sm-change` with `{ value }`. */
export class SmSignalMultiPicker extends SmMultiComboboxBase<SignalTypeRecord> {
  public static override styles = [baseControlStyles, comboboxStyles, signalMultiPickerCss];

  public static override properties = {
    ...SmMultiComboboxBase.properties,
    label: { type: String },
    accessibleLabel: { type: String, attribute: 'accessible-label' },
    placeholder: { type: String },
    addPlaceholder: { type: String, attribute: 'add-placeholder' },
    signalTypes: { attribute: false },
    allSignalTypes: { attribute: false },
  };

  public label = 'Signal Types';
  public accessibleLabel = '';
  public placeholder = 'Select signal type…';
  public addPlaceholder = 'Add…';
  public signalTypes: readonly SignalTypeRecord[] = DEFAULT_SIGNAL_TYPES;
  public allSignalTypes?: readonly SignalTypeRecord[];

  protected override anchorSelector = '.token-box';
  protected override optionIdPrefix = 'sig-opt-';

  protected override getGroupName(rec: SignalTypeRecord): string {
    return rec.groupName;
  }

  protected override getCandidates(): readonly SignalTypeRecord[] {
    const q = this.searchQuery.trim().toLowerCase();
    return this.clusterByGroup(
      this.signalTypes.filter((st) => {
        if (this.value.includes(st.id)) return false;
        if (!q) return true;
        return (
          st.label.toLowerCase().includes(q) ||
          st.groupName.toLowerCase().includes(q) ||
          st.id.toLowerCase().includes(q) ||
          st.notes.toLowerCase().includes(q)
        );
      }),
    );
  }

  private addId(id: string): void {
    if (!id || this.value.includes(id)) return;
    const next = [...this.value, id];
    this.searchQuery = '';
    this.activeIndex = 0;
    this.emitValue(next);
    const remaining = this.signalTypes.filter((st) => !next.includes(st.id));
    if (remaining.length === 0) {
      this.closeDropdown();
    }
  }

  private removeId(id: string): void {
    const next = this.value.filter((x) => x !== id);
    this.activeIndex = 0;
    this.emitValue(next);
  }

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    this.handleComboboxKeyDown(e, {
      onAdd: (activeIndex) => {
        const target = this.getIndexedGroups().flat[activeIndex];
        if (target) this.addId(target.id);
      },
      onBackspaceRemove: () => {
        const last = this.value[this.value.length - 1];
        if (last) this.removeId(last);
      },
    });
  };

  protected override render() {
    const lookupSource = this.allSignalTypes ?? this.signalTypes;
    const labelById = new Map<string, string>();
    for (const st of lookupSource) labelById.set(st.id, st.label);
    for (const st of this.signalTypes) labelById.set(st.id, st.label);

    const { flat: candidates, groups } = this.getIndexedGroups();
    const unselectedTotal = this.signalTypes.filter((st) => !this.value.includes(st.id)).length;
    const inputPlaceholder =
      this.value.length === 0
        ? this.placeholder
        : !this.disabled && unselectedTotal > 0
          ? this.addPlaceholder
          : '';
    const isMinimalInput =
      this.value.length > 0 && unselectedTotal === 0 && this.searchQuery.length === 0;
    const controlLabel = this.label || this.accessibleLabel || 'Signal Types';
    const activeDescendant =
      this.open &&
      candidates.length > 0 &&
      this.activeIndex >= 0 &&
      this.activeIndex < candidates.length
        ? `sig-opt-${this.activeIndex}`
        : '';

    return html`
      <div class="field">
        ${this.label ? html`<label for="sig-token-input">${this.label}</label>` : ''}
        <div
          class="token-box ${this.disabled ? 'disabled' : ''}"
          @click=${() => {
            if (this.disabled) return;
            this.renderRoot.querySelector<HTMLInputElement>('#sig-token-input')?.focus();
            if (!this.open) this.openDropdown();
          }}
        >
          ${this.value.map((id) => {
            const text = labelById.get(id) ?? id;
            return html`
              <span class="token">
                <span class="token-label" title=${text}>${text}</span>
                ${
                  !this.disabled
                    ? html`
                        <button
                          type="button"
                          class="token-remove"
                          aria-label="Remove ${text}"
                          @mousedown=${(e: Event) => e.preventDefault()}
                          @click=${(e: Event) => {
                            e.stopPropagation();
                            this.removeId(id);
                          }}
                        >
                          ×
                        </button>
                      `
                    : ''
                }
              </span>
            `;
          })}
          <input
            id="sig-token-input"
            class="token-input ${isMinimalInput ? 'minimal' : ''}"
            type="text"
            role="combobox"
            autocomplete="off"
            aria-label=${controlLabel}
            aria-autocomplete="list"
            aria-expanded=${this.open ? 'true' : 'false'}
            aria-controls="sig-token-listbox"
            aria-activedescendant=${activeDescendant}
            placeholder=${inputPlaceholder}
            ?disabled=${this.disabled}
            .value=${this.searchQuery}
            @focus=${() => {
              if (!this.disabled && !this.open) this.openDropdown();
            }}
            @input=${(e: Event) => {
              this.searchQuery = (e.target as HTMLInputElement).value;
              this.activeIndex = 0;
              if (!this.open) this.openDropdown();
              else this.positionListbox();
            }}
            @keydown=${this.handleKeyDown}
          />
          <div class="combo-actions">
            <button
              type="button"
              class="combo-icon-btn"
              tabindex="-1"
              aria-label="Toggle ${controlLabel}"
              ?disabled=${this.disabled}
              @mousedown=${(e: Event) => e.preventDefault()}
              @click=${(e: Event) => {
                e.stopPropagation();
                if (this.disabled) return;
                if (this.open) this.closeDropdown();
                else {
                  this.renderRoot.querySelector<HTMLInputElement>('#sig-token-input')?.focus();
                  this.openDropdown();
                }
              }}
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 12 12"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M3 4.5L6 7.5L9 4.5" />
              </svg>
            </button>
          </div>
        </div>
        <div
          id="sig-token-listbox"
          popover="manual"
          role="listbox"
          aria-multiselectable="true"
          class="combo-listbox ${this.open ? 'open' : ''}"
          aria-label=${controlLabel}
        >
          ${
            this.open
              ? html`
                  ${groups.map(({ groupName, entries }, grpIdx) => {
                    const renderOption = ({
                      rec,
                      flatIdx,
                    }: {
                      readonly rec: SignalTypeRecord;
                      readonly flatIdx: number;
                    }) => html`
                      <div
                        id="sig-opt-${flatIdx}"
                        role="option"
                        class="combo-option ${this.activeIndex === flatIdx ? 'active' : ''}"
                        aria-selected="false"
                        @mousedown=${(e: MouseEvent) => {
                          if (e.button !== 0) return;
                          e.preventDefault();
                          this.addId(rec.id);
                        }}
                      >
                        <span>${rec.label}</span>
                      </div>
                    `;
                    if (groups.length <= 1) return entries.map(renderOption);
                    return html`
                      <div role="group" aria-labelledby="sig-grp-${grpIdx}">
                        <div id="sig-grp-${grpIdx}" class="group-header" role="presentation">
                          ${groupName}
                        </div>
                        ${entries.map(renderOption)}
                      </div>
                    `;
                  })}
                  ${
                    candidates.length === 0
                      ? html`<div class="combo-empty" role="option" aria-disabled="true">
                          ${
                            this.searchQuery.trim()
                              ? 'No matching signal types'
                              : 'All compatible signal types selected'
                          }
                        </div>`
                      : ''
                  }
                `
              : ''
          }
        </div>
      </div>
    `;
  }
}

if (!customElements.get('sm-signal-multi-picker')) {
  customElements.define('sm-signal-multi-picker', SmSignalMultiPicker);
}

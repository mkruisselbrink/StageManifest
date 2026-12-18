// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable Unit Status `<select>` primitive (`<sm-unit-status-select>`)
 * supporting optional empty/placeholder options, compact batch-bar sizing,
 * and standard `sm-change` event emission.
 */

import type { UnitStatus } from '@stagemanifest/core';
import { css, html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';

const UNIT_STATUS_OPTIONS: ReadonlyArray<{
  readonly value: UnitStatus;
  readonly label: string;
}> = [
  { value: 'available', label: 'Available' },
  { value: 'needs_repair', label: 'Needs Repair' },
  { value: 'missing', label: 'Missing' },
  { value: 'retired', label: 'Retired' },
];

const unitStatusSelectCss = css`
  :host {
    display: inline-block;
  }
  :host([full-width]) {
    display: block;
  }
  .field-wrap {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .field-wrap label {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--sm-text-muted);
  }
  select.compact {
    width: auto;
    min-height: 30px;
    padding: 0.2rem 1.8rem 0.2rem 0.5rem;
  }
  select.auto-width {
    width: auto;
  }
`;

/** Reusable UnitStatus `<select>` emitting `sm-change` with `{ value: UnitStatus | '' }`. */
export class SmUnitStatusSelect extends LitElement {
  public static override styles = [baseControlStyles, unitStatusSelectCss];

  public static override properties = {
    value: { type: String },
    label: { type: String },
    accessibleLabel: { type: String, attribute: 'accessible-label' },
    emptyLabel: { type: String, attribute: 'empty-label' },
    labelPrefix: { type: String, attribute: 'label-prefix' },
    compact: { type: Boolean },
    fullWidth: { type: Boolean, attribute: 'full-width', reflect: true },
    disabled: { type: Boolean },
  };

  public value: UnitStatus | '' = '';
  public label = '';
  public accessibleLabel = 'Unit status';
  public emptyLabel = '';
  public labelPrefix = '';
  public compact = false;
  public fullWidth = false;
  public disabled = false;

  private handleChange(e: Event): void {
    const next = (e.target as HTMLSelectElement).value as UnitStatus | '';
    this.value = next;
    this.dispatchEvent(
      new CustomEvent<{ value: UnitStatus | '' }>('sm-change', {
        detail: { value: next },
        bubbles: true,
        composed: true,
      }),
    );
  }

  protected override render() {
    const selectClass = `select${this.compact ? ' compact' : !this.fullWidth ? ' auto-width' : ''}`;
    const selectEl = html`
      <select
        id="sm-unit-status"
        class=${selectClass}
        aria-label=${this.label ? '' : this.accessibleLabel}
        .value=${this.value}
        ?disabled=${this.disabled}
        @change=${this.handleChange}
      >
        ${this.emptyLabel ? html`<option value="">${this.emptyLabel}</option>` : ''}
        ${UNIT_STATUS_OPTIONS.map(
          (opt) => html`<option value=${opt.value}>${this.labelPrefix}${opt.label}</option>`,
        )}
      </select>
    `;

    if (!this.label) return selectEl;
    return html`
      <div class="field-wrap">
        <label for="sm-unit-status">${this.label}</label>
        ${selectEl}
      </div>
    `;
  }
}

if (!customElements.get('sm-unit-status-select')) {
  customElements.define('sm-unit-status-select', SmUnitStatusSelect);
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Single-control ARIA 1.2 searchable combobox base class (`SmComboboxBase`)
 * extending `stagebus/ui`'s `SbusComboboxBase` and forwarding `sm-change` / `sm-create`
 * events for StageManifest domain pickers (`sm-pickers.ts`).
 */

import { css } from 'lit';
import { SbusComboboxBase, type ComboboxOption } from 'stagebus/ui';

export type { ComboboxOption };

const smComboboxThemeCss = css`
  .sbus-combo-field {
    gap: 0.3rem;
  }
  .sbus-combo-label {
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--sm-text-muted);
  }
  .sbus-combo-input {
    padding: 0.5rem 2.3rem 0.5rem 0.7rem;
    font-size: inherit;
    line-height: inherit;
    min-height: 36px;
    border-radius: var(--sm-radius-sm);
    border: 1px solid var(--sm-control-border);
    background-color: var(--sm-surface);
    color: var(--sm-text);
  }
  .sbus-combo-input.has-clear {
    padding-right: 3.75rem;
  }
  :host([compact]) .sbus-combo-field {
    gap: 0;
  }
  :host([compact]) .sbus-combo-input {
    min-height: 30px;
    padding: 0.28rem 1.55rem 0.28rem 0.44rem;
    font-size: 0.83rem;
  }
  .sbus-combo-listbox {
    max-height: 300px;
  }
  .sbus-combo-option {
    gap: 12px;
    padding: 6px 10px;
    font-size: 0.85rem;
    line-height: 1.3;
  }
  .sbus-combo-option > span:first-child {
    min-width: 0;
    flex: 1 1 auto;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .sbus-combo-sub {
    flex: 0 0 auto;
    max-width: 42%;
    font-size: 0.78rem;
    text-align: right;
  }
`;

/** Reusable single-control searchable selector base class extended by domain pickers. */
export abstract class SmComboboxBase extends SbusComboboxBase {
  public static override styles = [
    ...(Array.isArray(SbusComboboxBase.styles)
      ? SbusComboboxBase.styles
      : SbusComboboxBase.styles
        ? [SbusComboboxBase.styles]
        : []),
    smComboboxThemeCss,
  ];

  private readonly handleSmReposition = (): void => {
    if (this.open) this.syncListboxSizing();
  };

  public override connectedCallback(): void {
    super.connectedCallback();
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this.handleSmReposition);
      window.addEventListener('scroll', this.handleSmReposition, true);
    }
  }

  public override disconnectedCallback(): void {
    super.disconnectedCallback();
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this.handleSmReposition);
      window.removeEventListener('scroll', this.handleSmReposition, true);
    }
  }

  protected override openDropdown(): void {
    super.openDropdown();
    void this.updateComplete.then(() => this.syncListboxSizing());
  }

  protected override updated(changed: Map<PropertyKey, unknown>): void {
    super.updated(changed);
    if (this.open) this.syncListboxSizing();
  }

  private syncListboxSizing(): void {
    if (typeof window === 'undefined' || !this.open) return;
    const input = this.renderRoot.querySelector<HTMLElement>('.sbus-combo-input');
    const box = this.renderRoot.querySelector<HTMLElement>('.sbus-combo-listbox');
    if (!input || !box) return;
    const rect = input.getBoundingClientRect();
    const maxW = Math.min(560, window.innerWidth - 16);
    const minW = Math.min(maxW, Math.max(rect.width, this.compact ? 270 : 200));
    box.style.minWidth = `${minW}px`;
    box.style.maxWidth = `${maxW}px`;
    box.style.width = 'max-content';
    const measuredW = Math.min(maxW, Math.max(minW, Math.ceil(box.getBoundingClientRect().width)));
    box.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - measuredW - 8))}px`;
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const maxH = Math.min(300, Math.max(120, spaceBelow));
    box.style.maxHeight =
      spaceBelow < 160 && rect.top > spaceBelow ? `${Math.min(300, rect.top - 12)}px` : `${maxH}px`;
  }

  public override dispatchEvent(event: Event): boolean {
    const result = super.dispatchEvent(event);
    if (event.type === 'sbus-change' || event.type === 'sbus-create') {
      const custom = event as CustomEvent;
      super.dispatchEvent(
        new CustomEvent(event.type === 'sbus-change' ? 'sm-change' : 'sm-create', {
          detail: custom.detail,
          bubbles: true,
          composed: true,
        }),
      );
    }
    return result;
  }
}

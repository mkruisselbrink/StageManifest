// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable accessible WAI-ARIA tablist primitive (`<sm-tabs>`) with roving
 * `tabindex` and Arrow/Home/End keyboard navigation via `stagebus/ui`.
 */

import { css, html, LitElement } from 'lit';
import { handleTablistKeydown } from 'stagebus/ui/keyboard';
import { baseControlStyles } from './base-styles.css.js';

/** Tab item descriptor for `<sm-tabs>`. */
export interface SmTabItem {
  readonly id: string;
  readonly label: string;
  readonly tabId?: string;
  readonly controls?: string;
}

const tabsCss = css`
  :host {
    display: block;
  }
  .tablist {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
    align-items: center;
  }
  .tablist.underline {
    gap: 0.35rem;
    border-bottom: 1px solid var(--sm-border);
    padding-bottom: 0.5rem;
    margin-bottom: 0.9rem;
    overflow-x: auto;
    flex-wrap: nowrap;
  }
  .tablist.underline button[aria-selected='true'] {
    background: var(--sm-accent);
    color: #fff;
    border-color: var(--sm-accent);
  }
`;

/** Accessible horizontal tablist emitting `sm-tab-change` with `{ tab: string }`. */
export class SmTabs extends LitElement {
  public static override styles = [baseControlStyles, tabsCss];

  public static override properties = {
    tabs: { attribute: false },
    activeTab: { type: String, attribute: 'active-tab' },
    label: { type: String },
    variant: { type: String },
  };

  public tabs: readonly SmTabItem[] = [];
  public activeTab = '';
  public label = 'Tabs';
  public variant: 'pills' | 'underline' = 'pills';

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has('activeTab') && this.variant === 'underline') {
      const activeEl = this.renderRoot.querySelector<HTMLElement>(
        '[role="tab"][aria-selected="true"]',
      );
      activeEl?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    }
  }

  private emitSelect(tab: string): void {
    this.dispatchEvent(
      new CustomEvent<{ tab: string }>('sm-tab-change', {
        detail: { tab },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private handleKeydown(e: KeyboardEvent): void {
    const ids = this.tabs.map((t) => t.id);
    handleTablistKeydown(e, {
      tabs: ids,
      activeTab: this.activeTab,
      onSelect: (nextTab) => this.emitSelect(nextTab),
      focusTab: (_tab, nextIdx) => {
        void this.updateComplete.then(() => {
          this.renderRoot.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIdx]?.focus();
        });
      },
    });
  }

  protected override render() {
    const isPills = this.variant !== 'underline';
    return html`
      <div class="tablist ${this.variant}" role="tablist" aria-label=${this.label}>
        ${this.tabs.map((t) => {
          const active = this.activeTab === t.id;
          return html`
            <button
              type="button"
              role="tab"
              id=${t.tabId ?? ''}
              tabindex=${active ? '0' : '-1'}
              aria-selected=${String(active)}
              aria-controls=${t.controls ?? ''}
              class="btn btn-sm ${isPills && active ? 'btn-primary' : ''}"
              @click=${() => this.emitSelect(t.id)}
              @keydown=${(e: KeyboardEvent) => this.handleKeydown(e)}
            >
              ${t.label}
            </button>
          `;
        })}
      </div>
    `;
  }
}

if (!customElements.get('sm-tabs')) {
  customElements.define('sm-tabs', SmTabs);
}

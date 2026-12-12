// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-interconnect-editor>`. */

import { css } from 'lit';

/** Styles for the interconnect diagram, length row, two-step signal picker, and end cards. */
export const interconnectCss = css`
  :host {
    display: block;
  }
  .diagram {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
    padding: 0.7rem 0.9rem;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
  }
  .len-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem 1.15rem;
  }
  .len-input {
    width: 190px;
    max-width: 100%;
  }
  .coiled-toggle {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    font-weight: 500;
    font-size: 0.88rem;
    cursor: pointer;
  }
  .sig-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.45rem 0.65rem;
    margin-bottom: 0.3rem;
  }
  .selected-pills {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem;
  }
  .selected-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.14rem 0.35rem 0.14rem 0.55rem;
    border-radius: 999px;
    border: 1px solid var(--sm-border-strong);
    background: var(--sm-surface-raised);
    color: var(--sm-text);
    font-size: 0.76rem;
    font-weight: 500;
  }
  .pill-remove {
    background: none;
    border: none;
    color: var(--sm-text-muted);
    font: inherit;
    font-size: 0.92rem;
    line-height: 1;
    cursor: pointer;
    padding: 0 0.15rem;
    border-radius: 999px;
  }
  .pill-remove:hover {
    color: var(--sm-text);
  }
  .pill-remove:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 1px;
  }
  .sig-picker {
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface);
    overflow: hidden;
  }
  .sig-cats {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    padding: 0.35rem 0.45rem;
    background: var(--sm-surface-raised);
    border-bottom: 1px solid var(--sm-border);
  }
  .sig-cat-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.28rem 0.6rem;
    border: 1px solid transparent;
    border-radius: var(--sm-radius-sm);
    background: transparent;
    color: var(--sm-text-muted);
    font: inherit;
    font-size: 0.78rem;
    font-weight: 500;
    cursor: pointer;
  }
  .sig-cat-btn:hover {
    color: var(--sm-text);
    background: var(--sm-surface);
  }
  .sig-cat-btn.active {
    background: var(--sm-surface);
    color: var(--sm-text);
    border-color: var(--sm-border-strong);
    box-shadow: inset 0 -2px 0 var(--sm-accent);
    font-weight: 600;
  }
  .sig-cat-btn:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 1px;
  }
  .cat-count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 1.15rem;
    height: 1.15rem;
    padding: 0 0.3rem;
    border-radius: 999px;
    background: var(--sm-accent-fill);
    color: var(--sm-accent-text);
    font-size: 0.68rem;
    font-weight: 700;
    line-height: 1;
  }
  .sig-subtypes {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    padding: 0.6rem 0.65rem;
  }
  .sig-chip {
    display: inline-flex;
    align-items: center;
    padding: 0.24rem 0.6rem;
    border-radius: 999px;
    border: 1px solid var(--sm-control-border);
    font-size: 0.78rem;
    cursor: pointer;
    background: var(--sm-surface);
    color: inherit;
    font-family: inherit;
  }
  .sig-chip.active {
    background: var(--sm-accent-fill);
    color: var(--sm-accent-text);
    border-color: var(--sm-accent-fill);
  }
  .sig-chip:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 2px;
  }
  .ends-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 0.85rem;
    margin-top: 0.75rem;
  }
  .end-card {
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    padding: 0.7rem;
    background: var(--sm-surface);
  }
  .conn-head {
    display: grid;
    grid-template-columns: 1fr 64px 32px;
    gap: 0.4rem;
    margin-top: 0.5rem;
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--sm-text-muted);
  }
  .conn-row {
    display: grid;
    grid-template-columns: 1fr 64px auto;
    gap: 0.4rem;
    margin-top: 0.35rem;
    align-items: center;
  }
  .field-hint {
    font-size: 0.75rem;
    color: var(--sm-text-muted);
  }
  .field-label {
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--sm-text-muted);
  }
  @media (max-width: 720px) {
    .sig-cat-btn,
    .sig-chip {
      min-height: 44px;
      min-width: 44px;
      justify-content: center;
      padding: 0.4rem 0.75rem;
    }
    .selected-pill {
      min-height: 36px;
      padding-left: 0.65rem;
    }
    .pill-remove {
      min-width: 36px;
      min-height: 36px;
    }
  }
`;

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shared styles for single-control ARIA 1.2 searchable comboboxes (`SmComboboxBase`). */

import { css } from 'lit';

/** Combobox input, clear button, and top-layer popover listbox styles. */
export const comboboxStyles = css`
  :host {
    display: block;
    min-width: 0;
  }
  .combo-control {
    position: relative;
    display: flex;
    align-items: center;
  }
  .combo-input {
    width: 100%;
    padding-right: 2.3rem;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .combo-input.has-clear {
    padding-right: 3.75rem;
  }
  .combo-actions {
    position: absolute;
    right: 0.4rem;
    display: inline-flex;
    align-items: center;
    gap: 0.1rem;
  }
  .combo-icon-btn {
    background: none;
    border: none;
    color: var(--sm-text-muted);
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border-radius: 4px;
    font: inherit;
    font-size: 0.8rem;
    line-height: 1;
  }
  .combo-icon-btn:hover:not(:disabled) {
    color: var(--sm-text);
    background: var(--sm-surface-raised);
  }
  .combo-listbox {
    position: fixed;
    inset: auto;
    margin: 0;
    padding: 0.25rem;
    border: 1px solid var(--sm-border-strong);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface);
    color: var(--sm-text);
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.24);
    max-height: 240px;
    overflow-y: auto;
    z-index: 1200;
    box-sizing: border-box;
  }
  .combo-listbox:not(:popover-open):not(.open) {
    display: none;
  }
  .combo-option {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    width: 100%;
    text-align: left;
    padding: 0.4rem 0.55rem;
    border-radius: 5px;
    cursor: pointer;
    font-size: 0.88rem;
    color: var(--sm-text);
  }
  .combo-option:hover,
  .combo-option.active {
    background: var(--sm-surface-raised);
  }
  .combo-option[aria-selected='true'] {
    font-weight: 600;
    color: var(--sm-accent);
  }
  .combo-sub {
    font-size: 0.78rem;
    color: var(--sm-text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .combo-empty {
    padding: 0.45rem 0.6rem;
    font-size: 0.84rem;
    color: var(--sm-text-muted);
  }
  @media (max-width: 720px) {
    .combo-input {
      min-height: 44px;
      padding-right: 3rem;
    }
    .combo-input.has-clear {
      padding-right: 5.75rem;
    }
    .combo-actions {
      right: 0;
      gap: 0;
    }
    .combo-icon-btn {
      width: 44px;
      height: 44px;
      min-width: 44px;
      min-height: 44px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0;
      font-size: 0.95rem;
    }
  }
`;

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shared styles for single-control ARIA 1.2 searchable comboboxes (`SmComboboxBase`). */

import { css } from 'lit';

/** Combobox input, clear button, and top-layer popover listbox styles. */
export const comboboxStyles = css`
  :host {
    display: block;
    width: 100%;
    min-width: 0;
  }
  .field {
    width: 100%;
    min-width: 0;
  }
  .combo-control {
    position: relative;
    display: flex;
    align-items: center;
    width: 100%;
    min-width: 0;
  }
  .combo-input {
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
    padding-right: 2.3rem;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .combo-input.has-clear {
    padding-right: 3.75rem;
  }
  :host([compact]) .field {
    gap: 0;
  }
  :host([compact]) .combo-input {
    min-height: 30px;
    padding: 0.28rem 1.55rem 0.28rem 0.44rem;
    font-size: 0.83rem;
    border-radius: 5px;
    border-color: color-mix(in srgb, var(--sm-control-border) 68%, transparent);
    transition: border-color 120ms ease;
  }
  :host([compact]) .combo-input:hover {
    border-color: var(--sm-control-border);
  }
  :host([compact]) .combo-input:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 1px;
    border-color: var(--sm-accent);
  }
  :host([compact]) .combo-input.has-clear {
    padding-right: 1.55rem;
  }
  :host([compact]) .combo-actions {
    right: 0.22rem;
    gap: 0;
  }
  :host([compact]) .combo-icon-btn {
    width: 20px;
    height: 20px;
    font-size: 0.72rem;
  }
  :host([compact]) .combo-clear-btn {
    display: none;
  }
  :host([compact]) .combo-control:hover .combo-clear-btn,
  :host([compact]) .combo-control:focus-within .combo-clear-btn {
    display: inline-flex;
  }
  :host([compact]) .combo-control:hover .combo-input.has-clear,
  :host([compact]) .combo-control:focus-within .combo-input.has-clear {
    padding-right: 2.75rem;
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
  .combo-group {
    padding: 0.34rem 0.55rem 0.18rem;
    font-size: 0.7rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--sm-text-muted);
    user-select: none;
  }
  .combo-group:not(:first-child) {
    margin-top: 0.22rem;
    padding-top: 0.42rem;
    border-top: 1px solid var(--sm-border);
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
  @media (hover: none) {
    :host([compact]) .combo-clear-btn {
      display: inline-flex;
    }
    :host([compact]) .combo-input.has-clear {
      padding-right: 2.75rem;
    }
  }
  @media (max-width: 720px) {
    .combo-input,
    :host([compact]) .combo-input {
      min-height: 44px;
      padding-right: 3rem;
    }
    .combo-input.has-clear,
    :host([compact]) .combo-input.has-clear,
    :host([compact]) .combo-control:hover .combo-input.has-clear,
    :host([compact]) .combo-control:focus-within .combo-input.has-clear {
      padding-right: 5.75rem;
    }
    :host([compact]) .combo-clear-btn {
      display: inline-flex;
    }
    .combo-actions,
    :host([compact]) .combo-actions {
      right: 0;
      gap: 0;
    }
    .combo-icon-btn,
    :host([compact]) .combo-icon-btn {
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

/** StageManifest combobox theme overrides layered onto `SbusComboboxBase`. */
export const smComboboxThemeCss = css`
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
  .sbus-combo-option {
    padding: 6px 10px;
    font-size: 0.85rem;
  }
  .sbus-combo-sub {
    font-size: 0.78rem;
  }
`;

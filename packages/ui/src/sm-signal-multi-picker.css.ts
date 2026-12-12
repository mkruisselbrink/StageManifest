// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for the compact inline token combobox `<sm-signal-multi-picker>`. */

import { css } from 'lit';

/** Styles for inline signal tokens, input wrapper, and grouped dropdown headers. */
export const signalMultiPickerCss = css`
  :host {
    display: block;
    min-width: 0;
  }
  .token-box {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem;
    min-height: 36px;
    width: 100%;
    padding: 0.2rem 2.25rem 0.2rem 0.4rem;
    border-radius: var(--sm-radius-sm);
    border: 1px solid var(--sm-control-border);
    background-color: var(--sm-surface);
    color: var(--sm-text);
    cursor: text;
  }
  .token-box:focus-within:not(.disabled) {
    outline: 2px solid var(--sm-accent);
    outline-offset: 1px;
  }
  .token-box.disabled {
    opacity: 0.65;
    cursor: not-allowed;
    background-color: var(--sm-surface-raised);
  }
  .token-box .combo-actions {
    top: 50%;
    transform: translateY(-50%);
  }
  .token {
    display: inline-flex;
    align-items: center;
    gap: 0.18rem;
    max-width: 100%;
    padding: 0.1rem 0.22rem 0.1rem 0.48rem;
    border-radius: 999px;
    border: 1px solid var(--sm-border-strong);
    background: var(--sm-surface-raised);
    color: var(--sm-text);
    font-size: 0.78rem;
    font-weight: 500;
    line-height: 1.3;
  }
  .token-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .token-remove {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    padding: 0;
    border: none;
    border-radius: 999px;
    background: none;
    color: var(--sm-text-muted);
    font: inherit;
    font-size: 0.9rem;
    line-height: 1;
    cursor: pointer;
    flex-shrink: 0;
  }
  .token-remove:hover {
    background: var(--sm-surface-hover);
    color: var(--sm-text);
  }
  .token-remove:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 1px;
  }
  .token-input {
    flex: 1 1 56px;
    min-width: 44px;
    border: none;
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 0.88rem;
    padding: 0.16rem 0.25rem;
    outline: none;
    line-height: 1.3;
  }
  .token-input.minimal {
    flex: 0 1 4px;
    min-width: 4px;
    width: 4px;
    padding: 0;
  }
  .token-input:disabled {
    cursor: not-allowed;
  }
  .group-header {
    padding: 0.3rem 0.55rem 0.15rem;
    font-size: 0.72rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--sm-text-muted);
  }
  @media (max-width: 720px) {
    .token-box {
      min-height: 44px;
      padding: 0.25rem 3rem 0.25rem 0.45rem;
    }
    .token {
      min-height: 32px;
      padding-left: 0.55rem;
    }
    .token-remove {
      width: 28px;
      height: 28px;
      font-size: 1rem;
    }
  }
`;

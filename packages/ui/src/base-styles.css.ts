// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared Shadow DOM CSS utilities: native control inheritance (`font: inherit; color: inherit`),
 * tabular numeric alignment, responsive tables, badges, buttons, and form controls.
 */

import { css } from 'lit';

/** Base Shadow DOM styles shared across `@stagemanifest/ui` and `app` components. */
export const baseControlStyles = css`
  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  button,
  input,
  select,
  textarea {
    font: inherit;
    color: inherit;
  }

  .tabular {
    font-variant-numeric: tabular-nums;
  }

  .mono {
    font-family: var(--sm-font-mono);
    font-variant-numeric: tabular-nums;
  }

  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
    padding: 0.48rem 0.9rem;
    border-radius: var(--sm-radius-sm);
    border: 1px solid var(--sm-border);
    background: var(--sm-surface);
    color: var(--sm-text);
    cursor: pointer;
    font-weight: 500;
    line-height: 1.2;
    min-height: 36px;
    text-decoration: none;
  }
  .btn:hover:not(:disabled) {
    background: var(--sm-surface-hover);
  }
  .btn:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
  .btn-primary {
    background: var(--sm-accent);
    border-color: var(--sm-accent);
    color: var(--sm-accent-text);
  }
  .btn-primary:hover:not(:disabled) {
    background: var(--sm-accent-strong);
  }
  .btn-danger {
    background: var(--sm-danger-bg);
    border-color: var(--sm-danger);
    color: var(--sm-danger);
  }
  .btn-sm {
    min-height: 30px;
    padding: 0.25rem 0.6rem;
    font-size: 0.85rem;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }
  .field label {
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--sm-text-muted);
  }
  .input,
  .select,
  .textarea {
    width: 100%;
    padding: 0.5rem 0.7rem;
    border-radius: var(--sm-radius-sm);
    border: 1px solid var(--sm-border);
    background: var(--sm-surface);
    color: var(--sm-text);
    min-height: 36px;
  }
  .input:focus,
  .select:focus,
  .textarea:focus {
    outline: 2px solid var(--sm-accent);
    outline-offset: 1px;
  }

  .card {
    background: var(--sm-surface);
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius);
    padding: 1rem;
    box-shadow: var(--sm-shadow);
  }

  .badge {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.15rem 0.55rem;
    border-radius: 999px;
    font-size: 0.76rem;
    font-weight: 600;
    border: 1px solid var(--sm-border);
    background: var(--sm-surface-raised);
    color: var(--sm-text);
    white-space: nowrap;
  }
  .badge-success {
    background: var(--sm-success-bg);
    border-color: var(--sm-success);
    color: var(--sm-success);
  }
  .badge-warning {
    background: var(--sm-warning-bg);
    border-color: var(--sm-warning);
    color: var(--sm-warning);
  }
  .badge-danger {
    background: var(--sm-danger-bg);
    border-color: var(--sm-danger);
    color: var(--sm-danger);
  }

  .table-wrap {
    width: 100%;
    overflow-x: auto;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius);
    background: var(--sm-surface);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.9rem;
  }
  th,
  td {
    padding: 0.6rem 0.75rem;
    text-align: left;
    border-bottom: 1px solid var(--sm-border);
  }
  th {
    font-size: 0.78rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--sm-text-muted);
    background: var(--sm-surface-raised);
    white-space: nowrap;
  }
  tbody tr:last-child td {
    border-bottom: none;
  }
  tbody tr:hover {
    background: var(--sm-surface-raised);
  }
  .sort-btn {
    background: none;
    border: none;
    padding: 0;
    margin: 0;
    font: inherit;
    color: inherit;
    text-transform: inherit;
    letter-spacing: inherit;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;
  }
  .sort-btn:hover {
    color: var(--sm-text);
  }
  .sort-btn:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 2px;
    border-radius: 2px;
  }
`;

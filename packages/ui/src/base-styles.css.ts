// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared Shadow DOM CSS utilities: native control inheritance (`font: inherit; color: inherit`),
 * tabular numeric alignment, responsive tables, badges, buttons, link-buttons, focus rings,
 * accessible screen-reader helpers, and mobile touch targets.
 */

import { css, type CSSResult } from 'lit';
import { layoutUtilityStyles } from './layout-styles.css.js';

const coreControlStyles = css`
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

  ::placeholder {
    color: var(--sm-placeholder);
    opacity: 1;
  }

  .tabular {
    font-variant-numeric: tabular-nums;
  }

  .mono {
    font-family: var(--sm-font-mono);
    font-variant-numeric: tabular-nums;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  .file-trigger {
    cursor: pointer;
    position: relative;
  }
  .file-trigger:focus-within {
    outline: 2px solid var(--sm-accent);
    outline-offset: 2px;
  }

  .link-btn {
    background: none;
    border: none;
    padding: 0;
    color: var(--sm-accent);
    cursor: pointer;
    font: inherit;
    font-weight: 600;
    text-align: left;
    text-decoration: none;
  }
  .link-btn:hover:not(:disabled) {
    text-decoration: underline;
  }
  .link-btn:focus-visible,
  a:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 2px;
    border-radius: 3px;
  }

  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
    padding: 0.48rem 0.9rem;
    border-radius: var(--sm-radius-sm);
    border: 1px solid var(--sm-control-border);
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
  .btn:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 2px;
  }
  .btn:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
  .btn-primary {
    background: var(--sm-accent-fill);
    border-color: var(--sm-accent-fill);
    color: var(--sm-accent-text);
    font-weight: 600;
  }
  .btn-primary:disabled {
    background: light-dark(var(--sm-border-strong), #2c313b);
    border-color: light-dark(var(--sm-border-strong), #444b59);
    color: light-dark(var(--sm-text-muted), #9ca3af);
    opacity: 0.85;
    filter: none;
  }
  .btn-primary:hover:not(:disabled) {
    background: var(--sm-accent-fill-hover);
    border-color: var(--sm-accent-fill-hover);
  }
  .btn-success {
    background: var(--sm-success-bg);
    border-color: var(--sm-success);
    color: var(--sm-success);
    font-weight: 600;
  }
  .btn-success:hover:not(:disabled) {
    background: var(--sm-success-bg-hover);
    color: var(--sm-success-hover);
  }
  .btn-danger {
    background: var(--sm-danger-bg);
    border-color: var(--sm-danger);
    color: var(--sm-danger);
  }
  .btn-danger:hover:not(:disabled) {
    background: var(--sm-danger-bg-hover);
    color: var(--sm-danger-hover);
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
    border: 1px solid var(--sm-control-border);
    background-color: var(--sm-surface);
    color: var(--sm-text);
    min-height: 36px;
  }
  input[type='number'].input {
    -moz-appearance: textfield;
    appearance: textfield;
  }
  input[type='number'].input::-webkit-inner-spin-button,
  input[type='number'].input::-webkit-outer-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }
  .select {
    appearance: none;
    padding-right: 2.25rem;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none' stroke='%2364748b' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3 4.5L6 7.5L9 4.5'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-position: right 0.75rem center;
    background-size: 12px 12px;
  }
  .select-sm {
    min-height: 30px;
    padding: 0.25rem 2rem 0.25rem 0.6rem;
    font-size: 0.85rem;
    background-position: right 0.6rem center;
  }
  .input:focus,
  .select:focus,
  .textarea:focus {
    outline: 2px solid var(--sm-accent);
    outline-offset: 1px;
  }
  .input:disabled,
  .select:disabled,
  .textarea:disabled {
    opacity: 0.65;
    cursor: not-allowed;
    background-color: var(--sm-surface-raised);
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
  .badge-ok,
  .badge-success {
    background: var(--sm-success-bg);
    border-color: var(--sm-success);
    color: var(--sm-success);
  }
  .badge-warn,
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
  .badge-accent {
    background: var(--sm-accent-bg);
    border-color: var(--sm-accent);
    color: var(--sm-accent);
  }
  .badge-info {
    background: var(--sm-info-bg);
    border-color: var(--sm-info);
    color: var(--sm-info);
  }
  a.badge-link {
    text-decoration: none;
    cursor: pointer;
    transition:
      border-color 120ms ease,
      color 120ms ease,
      background 120ms ease;
  }
  a.badge-link:hover,
  a.badge-link:focus-visible {
    border-color: var(--sm-accent);
    color: var(--sm-accent);
    outline: none;
  }

  .entity-link {
    color: var(--sm-accent);
    text-decoration: none;
    font-weight: 500;
  }
  .entity-link:hover,
  .entity-link:focus-visible {
    text-decoration: underline;
    outline: none;
  }
  .entity-link-subtle {
    color: inherit;
    text-decoration: none;
  }
  .entity-link-subtle:hover,
  .entity-link-subtle:focus-visible {
    color: var(--sm-accent);
    text-decoration: underline;
    outline: none;
  }

  .table-wrap {
    width: 100%;
    overflow-x: auto;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius);
    background: var(--sm-surface);
  }
  .table-wrap:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 2px;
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

  @media (max-width: 720px) {
    .btn,
    .btn-sm,
    .input,
    .select {
      min-height: 44px;
    }
    .btn-sm {
      min-width: 44px;
      padding: 0.35rem 0.7rem;
    }
  }
`;

/** Base Shadow DOM styles shared across `@stagemanifest/ui` and `app` components. */
export const baseControlStyles: CSSResult[] = [coreControlStyles, layoutUtilityStyles];

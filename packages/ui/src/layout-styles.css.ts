// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shared layout, typography, spacing, and modal sizing utility classes for StageManifest Shadow DOM views. */

import { css } from 'lit';

export const layoutUtilityStyles = css`
  .sm-stack-xs {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .sm-stack-sm {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }
  .sm-stack {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .sm-stack-lg {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  .sm-row-sm {
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }
  .sm-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .sm-row-lg {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }
  .sm-row-wrap {
    flex-wrap: wrap;
  }
  .sm-row-end {
    align-items: flex-end;
  }
  .sm-row-start {
    align-items: flex-start;
  }
  .sm-row-between {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .sm-inline-row {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }
  .sm-flex-1 {
    flex: 1;
  }
  .sm-flex-1-min {
    flex: 1;
    min-width: 200px;
  }
  .sm-min-w-0 {
    min-width: 0;
  }
  .sm-shrink-0 {
    flex-shrink: 0;
  }
  .sm-w-auto {
    width: auto;
  }
  .sm-w-full {
    width: 100%;
  }
  .sm-muted {
    color: var(--sm-text-muted);
  }
  .sm-muted-sm {
    font-size: 0.85rem;
    color: var(--sm-text-muted);
  }
  .sm-muted-xs {
    font-size: 0.78rem;
    color: var(--sm-text-muted);
  }
  .sm-danger-text {
    color: var(--sm-danger);
  }
  .sm-warn-text {
    color: var(--sm-warning);
  }
  .sm-success-text {
    color: var(--sm-success);
  }
  .sm-text-xs {
    font-size: 0.78rem;
  }
  .sm-text-sm {
    font-size: 0.85rem;
  }
  .sm-text-md {
    font-size: 0.9rem;
  }
  .sm-fw-600 {
    font-weight: 600;
  }
  .sm-fw-700 {
    font-weight: 700;
  }
  .sm-page-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
    margin-bottom: 1rem;
  }
  .sm-page-title {
    margin: 0;
    font-size: 1.35rem;
  }
  .sm-card-title {
    margin: 0;
    font-size: 1.05rem;
  }
  .sm-section-title {
    margin: 0 0 0.5rem;
    font-size: 1.05rem;
  }
  .sm-card-sub {
    margin: 0.25rem 0 0;
    font-size: 0.84rem;
    color: var(--sm-text-muted);
  }
  .sm-text-right {
    text-align: right;
  }
  .sm-text-center {
    text-align: center;
  }
  .sm-nowrap {
    white-space: nowrap;
  }
  .sm-clickable {
    cursor: pointer;
  }
  .sm-m-0 {
    margin: 0;
  }
  .sm-block {
    display: block;
  }
  .sm-dim {
    opacity: 0.55;
  }
  .sm-line-through {
    text-decoration: line-through;
    color: var(--sm-text-muted);
  }
  .sm-check-label {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.86rem;
    cursor: pointer;
  }
  .sm-callout {
    padding: 0.55rem 0.75rem;
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
    border: 1px solid var(--sm-border);
    font-size: 0.86rem;
  }
  .sm-divider-top {
    margin-top: 0.75rem;
    padding-top: 0.65rem;
    border-top: 1px solid var(--sm-border);
  }
  .sm-mt-xs {
    margin-top: 0.25rem;
  }
  .sm-mt-sm {
    margin-top: 0.5rem;
  }
  .sm-mt-md {
    margin-top: 0.75rem;
  }
  .sm-mt-lg {
    margin-top: 1rem;
  }
  .sm-mb-sm {
    margin-bottom: 0.5rem;
  }
  .sm-mb-md {
    margin-bottom: 0.85rem;
  }
  .sm-mb-lg {
    margin-bottom: 1rem;
  }
  .sm-empty-card {
    text-align: center;
    color: var(--sm-text-muted);
    padding: 1.5rem 1rem;
  }
  .sm-empty-row {
    color: var(--sm-text-muted);
    font-size: 0.86rem;
    padding: 0.4rem 0;
  }
  .sm-modal-wide {
    --sm-modal-max-width: 760px;
  }
  .sm-modal-xl {
    --sm-modal-max-width: 780px;
  }
`;

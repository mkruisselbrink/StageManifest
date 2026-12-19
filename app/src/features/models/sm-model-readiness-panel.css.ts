// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-model-readiness-panel>`. */

import { css } from 'lit';

/** Pack readiness rules grid and disclosure styles for `<sm-model-readiness-panel>`. */
export const modelReadinessPanelStyles = css`
  .rules-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
    gap: 1rem;
  }
  .section-hint {
    margin: 0 0 0.75rem;
    font-size: 0.84rem;
    color: var(--sm-text-muted);
  }
  .sub-title {
    margin: 0 0 0.55rem;
    font-size: 0.94rem;
    font-weight: 650;
  }
  .stack {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }
  .rule-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.45rem 0.65rem;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
    font-size: 0.86rem;
  }
  .add-row {
    display: grid;
    grid-template-columns: 1fr 68px auto;
    gap: 0.4rem;
    margin-top: 0.35rem;
  }
  details.card {
    padding: 0;
  }
  summary.disclosure-summary {
    list-style: none;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem;
    padding: 0.85rem 1rem;
    cursor: pointer;
    font-weight: 600;
    font-size: 0.94rem;
    user-select: none;
  }
  summary.disclosure-summary::-webkit-details-marker {
    display: none;
  }
  summary.disclosure-summary::before {
    content: '▸';
    display: inline-block;
    flex-shrink: 0;
    color: var(--sm-text-muted);
    transition: transform 0.18s ease;
  }
  details[open] > summary.disclosure-summary::before {
    transform: rotate(90deg);
  }
  .summary-hint {
    font-weight: 400;
    font-size: 0.82rem;
    color: var(--sm-text-muted);
  }
  .disclosure-body {
    padding: 0 1rem 1rem;
    border-top: 1px solid var(--sm-border);
    padding-top: 0.85rem;
  }
  details::details-content {
    interpolate-size: allow-keywords;
    overflow: clip;
    contain: layout;
  }
  details:not([open])::details-content {
    block-size: 0;
  }
  @media (prefers-reduced-motion: no-preference) {
    details::details-content {
      transition:
        block-size 0.22s ease,
        content-visibility 0.22s ease;
      transition-behavior: allow-discrete;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    summary.disclosure-summary::before {
      transition: none;
    }
  }
  .panel-title {
    margin: 0 0 0.25rem;
    font-size: 1.05rem;
  }
`;

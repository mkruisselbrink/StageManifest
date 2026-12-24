// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-share-view>`. */

import { css } from 'lit';

export const shareViewStyles = css`
  :host {
    display: block;
    min-height: 100vh;
    background: var(--sm-bg);
    color: var(--sm-text);
  }
  .page {
    max-width: 1120px;
    margin: 0 auto;
    padding: 1.5rem 1.25rem 3rem;
    display: grid;
    gap: 1rem;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
    padding-bottom: 0.85rem;
    border-bottom: 1px solid var(--sm-border);
  }
  .svg-frame {
    overflow: auto;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius);
    background: #ffffff;
    padding: 0.5rem;
  }
  .svg-frame svg,
  .svg-frame .embedded-svg-img {
    display: block;
    max-width: 100%;
    height: auto;
    margin: 0 auto;
  }
  .share-tabs {
    display: flex;
    gap: 0.25rem;
    flex-wrap: nowrap;
    overflow-x: auto;
    scrollbar-width: none;
    border-bottom: 1px solid var(--sm-border);
  }
  .share-tabs::-webkit-scrollbar {
    display: none;
  }
  .share-tab {
    background: transparent;
    border: none;
    border-bottom: 2px solid transparent;
    padding: 0.5rem 0.9rem;
    margin-bottom: -1px;
    font: inherit;
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--sm-text-muted);
    cursor: pointer;
    white-space: nowrap;
    flex-shrink: 0;
    border-radius: var(--sm-radius) var(--sm-radius) 0 0;
  }
  .share-tab:hover {
    color: var(--sm-text);
    background: var(--sm-surface-alt);
  }
  .share-tab.active {
    color: var(--sm-accent);
    border-bottom-color: var(--sm-accent);
  }
  .seg-group {
    display: inline-flex;
    align-items: center;
    padding: 2px;
    border-radius: var(--sm-radius);
    border: 1px solid var(--sm-border);
    background: var(--sm-surface-alt);
    gap: 2px;
  }
  .seg-btn {
    background: transparent;
    border: none;
    border-radius: calc(var(--sm-radius) - 2px);
    padding: 0.3rem 0.7rem;
    font: inherit;
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--sm-text-muted);
    cursor: pointer;
  }
  .seg-btn:hover {
    color: var(--sm-text);
  }
  .seg-btn.active {
    background: color-mix(in srgb, var(--sm-accent) 12%, var(--sm-surface));
    color: var(--sm-accent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--sm-accent) 30%, transparent);
  }
  .print-section {
    display: grid;
    gap: 0.75rem;
  }
  .print-section.is-hidden {
    display: none;
  }
  .print-only-heading {
    display: none;
  }
  .sort-btn {
    background: none;
    border: none;
    padding: 0;
    margin: 0;
    font: inherit;
    font-weight: inherit;
    color: inherit;
    text-transform: inherit;
    letter-spacing: inherit;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
  }
  .sort-btn:hover {
    color: var(--sm-text);
  }
  .sort-btn:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 2px;
    border-radius: 3px;
  }
  @media print {
    .no-print {
      display: none !important;
    }
    .page {
      padding: 0;
      max-width: none;
    }
    .print-section.is-hidden {
      display: grid !important;
      break-inside: avoid;
      margin-top: 0.85rem;
    }
    .print-only-heading {
      display: block;
      margin: 0 0 0.35rem;
      font-size: 1rem;
    }
  }
  .share-error-card {
    max-width: 520px;
    margin: 3rem auto;
    text-align: center;
    display: grid;
    gap: 0.65rem;
  }
  .share-error-title {
    margin: 0;
    font-size: 1.3rem;
  }
  .share-company {
    font-size: 0.82rem;
    font-weight: 700;
    color: var(--sm-accent);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .share-title {
    margin: 0.15rem 0 0;
    font-size: 1.4rem;
  }
  .share-search {
    max-width: 300px;
  }
  .share-table-card {
    padding: 0;
    overflow: hidden;
  }
  .adv-header-card {
    display: grid;
    gap: 0.65rem;
  }
  .adv-title {
    margin: 0;
    font-size: 1.25rem;
  }
  .adv-section-title {
    margin: 0;
    font-size: 1rem;
  }
  .adv-output-title {
    margin: 0.35rem 0 0;
    font-size: 1rem;
  }
`;

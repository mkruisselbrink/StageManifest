// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-settings-view>`. */

import { css } from 'lit';

export const settingsStyles = css`
  .settings-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(320px, 100%), 1fr));
    gap: 1rem;
    align-items: start;
  }
  .settings-grid.single-col {
    grid-template-columns: minmax(0, 560px);
  }
  .tok-form-row {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.5rem;
  }
  @media (max-width: 600px) {
    .tok-form-row {
      grid-template-columns: 1fr;
    }
  }
  .field-label {
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--sm-text-muted);
  }
  .scope-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(140px, 1fr));
    gap: 0.45rem 0.9rem;
    font-size: 0.84rem;
  }
  .scope-grid label {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-weight: 500;
    cursor: pointer;
  }
  .tok-row {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.65rem;
    padding: 0.55rem 0;
    border-bottom: 1px solid var(--sm-border);
  }
  .tok-row:last-child {
    border-bottom: none;
  }
  .admin-warn {
    margin-top: 0.35rem;
    padding: 0.45rem 0.65rem;
    border-radius: var(--sm-radius-sm);
    background: var(--sm-warning-bg);
    border: 1px solid var(--sm-warning);
    font-size: 0.8rem;
  }
  .settings-card-stack {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }
  .settings-card-compact {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }
  .settings-sub {
    margin: 0 0 0.75rem;
    font-size: 0.84rem;
    color: var(--sm-text-muted);
  }
  .settings-title-spaced {
    margin: 0 0 0.4rem;
    font-size: 1.05rem;
  }
  .settings-title-lg {
    margin: 0 0 0.75rem;
    font-size: 1.05rem;
  }
  .branding-form {
    display: flex;
    gap: 0.5rem;
    align-items: flex-end;
    flex-wrap: wrap;
  }
  .branding-footer {
    margin-top: 0.85rem;
    padding-top: 0.75rem;
    border-top: 1px solid var(--sm-border);
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .autotag-grid {
    display: grid;
    grid-template-columns: 1fr 110px 90px;
    gap: 0.5rem;
    align-items: end;
  }
  .tok-prefix {
    font-size: 0.8rem;
    color: var(--sm-text-muted);
    margin-left: 0.35rem;
  }
  .tok-scopes {
    display: flex;
    gap: 0.25rem;
    flex-wrap: wrap;
    margin-top: 0.25rem;
  }
  .tok-meta {
    font-size: 0.76rem;
    color: var(--sm-text-muted);
    margin-top: 0.2rem;
  }
  .admin-scope-toggle {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.84rem;
    font-weight: 600;
    margin-top: 0.45rem;
    padding-top: 0.4rem;
    border-top: 1px solid var(--sm-border);
    cursor: pointer;
  }
  .scope-disabled {
    opacity: 0.6;
  }
  .minted-box {
    padding: 0.7rem;
    border-radius: var(--sm-radius-sm);
    background: var(--sm-success-bg);
    border: 1px solid var(--sm-success);
  }
  .minted-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 0.3rem;
  }
  .minted-code {
    word-break: break-all;
    font-size: 0.82rem;
  }
  .share-links-card {
    display: grid;
    gap: 0.75rem;
  }
  .share-links-sub {
    margin: 0.25rem 0 0;
    font-size: 0.84rem;
    color: var(--sm-text-muted);
  }
  .share-logs-cell {
    background: var(--sm-surface-raised);
    padding: 0.65rem 0.65rem 0.65rem 0.9rem;
    border-left: 3px solid var(--sm-accent);
  }
  .share-logs-list {
    display: grid;
    gap: 0.35rem;
    font-size: 0.8rem;
  }
  .share-log-row {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    min-width: 0;
  }
  .share-log-badge {
    flex-shrink: 0;
    min-width: 3.6rem;
    text-align: center;
  }
  .share-log-ua {
    color: var(--sm-text-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    flex: 1;
    min-width: 0;
  }
`;

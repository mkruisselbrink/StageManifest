// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-port-list-editor>`. */

import { css } from 'lit';

export const portListEditorCss = css`
  .stack {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }
  .row {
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
  .row-main {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem;
  }
  .row-actions {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    flex-shrink: 0;
  }
  .empty {
    color: var(--sm-text-muted);
    font-size: 0.85rem;
  }
  .add-trigger-row {
    display: flex;
    justify-content: flex-start;
    margin-top: 0.1rem;
  }
  .port-editor {
    container-type: inline-size;
    padding: 0.7rem 0.75rem;
    border: 1px solid var(--sm-border-strong);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }
  .port-row-primary {
    display: grid;
    grid-template-columns: 126px minmax(180px, 1fr) minmax(180px, 1fr);
    gap: 0.5rem;
    align-items: end;
  }
  .port-row-secondary {
    display: grid;
    grid-template-columns: 74px minmax(0, 1fr);
    gap: 0.5rem;
    align-items: end;
  }
  .port-row-secondary.has-start {
    grid-template-columns: 74px 86px minmax(0, 1fr);
  }
  .bank-preview {
    font-size: 0.78rem;
    color: var(--sm-text-muted);
    margin-top: -0.2rem;
  }
  .extra-selected {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem;
  }
  .extra-label {
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--sm-text-muted);
  }
  .extra-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.14rem 0.4rem 0.14rem 0.55rem;
    border: 1px solid var(--sm-accent-fill);
    border-radius: 999px;
    background: var(--sm-accent-fill);
    color: var(--sm-accent-text);
    font: inherit;
    font-size: 0.76rem;
    font-weight: 600;
    cursor: pointer;
  }
  .extra-pill:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 1px;
  }
  .extra-select {
    width: auto;
    max-width: 240px;
    padding: 0.24rem 2.1rem 0.24rem 0.55rem;
    font-size: 0.8rem;
  }
  .editor-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem;
    padding-top: 0.35rem;
    border-top: 1px solid var(--sm-border);
  }
  .editor-caption {
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--sm-text-muted);
  }
  .editor-actions {
    display: inline-flex;
    gap: 0.4rem;
  }
  @container (max-width: 560px) {
    .port-row-primary {
      grid-template-columns: 1fr;
    }
    .port-row-secondary,
    .port-row-secondary.has-start {
      grid-template-columns: 1fr 1fr;
    }
    .port-row-secondary .name-field {
      grid-column: 1 / -1;
    }
  }
`;

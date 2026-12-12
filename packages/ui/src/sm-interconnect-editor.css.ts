// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-interconnect-editor>`. */

import { css } from 'lit';

/** Styles for the interconnect diagram, length row, and end cards. */
export const interconnectCss = css`
  :host {
    display: block;
  }
  .diagram {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
    padding: 0.7rem 0.9rem;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
  }
  .len-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem 1.15rem;
  }
  .len-input {
    width: 190px;
    max-width: 100%;
  }
  .coiled-toggle {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    font-weight: 500;
    font-size: 0.88rem;
    cursor: pointer;
  }
  .ends-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 0.85rem;
    margin-top: 0.75rem;
  }
  .end-card {
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    padding: 0.7rem;
    background: var(--sm-surface);
  }
  .conn-head {
    display: grid;
    grid-template-columns: 1fr 64px 32px;
    gap: 0.4rem;
    margin-top: 0.5rem;
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--sm-text-muted);
  }
  .conn-row {
    display: grid;
    grid-template-columns: 1fr 64px auto;
    gap: 0.4rem;
    margin-top: 0.35rem;
    align-items: center;
  }
  .end-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin-top: 0.45rem;
  }
  .field-hint {
    font-size: 0.75rem;
    color: var(--sm-text-muted);
  }
`;

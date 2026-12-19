// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-interconnect-editor>`. */

import { css } from 'lit';

/** Styles for the interconnect diagram, connector end cards, and compact metadata row. */
export const interconnectCss = css`
  :host {
    display: block;
  }
  .ic-wrap {
    container-type: inline-size;
  }
  .diagram {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
    padding: 0.65rem 0.85rem;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
  }
  .diagram-muted {
    font-size: 0.85rem;
    color: var(--sm-text-muted);
  }
  .ends-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 0.75rem;
    margin-top: 0.65rem;
  }
  .end-card {
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    padding: 0.65rem 0.7rem;
    background: var(--sm-surface);
  }
  .end-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
  }
  .end-title {
    font-size: 0.88rem;
  }
  .end-form-select {
    width: auto;
    padding: 0.2rem 2.1rem 0.2rem 0.5rem;
    font-size: 0.8rem;
  }
  .conn-head {
    display: grid;
    grid-template-columns: 1fr 64px 32px;
    gap: 0.4rem;
    margin-top: 0.45rem;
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
  .starter-row {
    margin-top: 0.45rem;
  }
  .end-empty-hint {
    margin-top: 0.45rem;
    font-size: 0.8rem;
    color: var(--sm-text-muted);
  }
  .end-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin-top: 0.45rem;
  }
  .meta-row {
    display: grid;
    grid-template-columns: minmax(220px, 1fr) auto;
    gap: 0.7rem 0.9rem;
    align-items: start;
    margin-top: 0.65rem;
  }
  .len-controls {
    display: flex;
    align-items: center;
    gap: 0.65rem;
  }
  .len-input {
    width: 118px;
    max-width: 100%;
  }
  .hint-inline {
    font-weight: 400;
    color: var(--sm-text-muted);
  }
  .coiled-toggle {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-weight: 500;
    font-size: 0.86rem;
    cursor: pointer;
    white-space: nowrap;
  }
  .diagram-summary-ro {
    font-size: 0.9rem;
  }
  .diagram-summary {
    font-size: 0.86rem;
    font-weight: 600;
  }
  .midtaps-readonly {
    margin-top: 0.5rem;
    font-size: 0.84rem;
    color: var(--sm-text-muted);
  }
  .midtaps-section {
    margin-top: 0.65rem;
    padding-top: 0.55rem;
    border-top: 1px solid var(--sm-border);
  }
  .midtaps-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .midtaps-title {
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--sm-text-muted);
  }
  .midtaps-list {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    margin-top: 0.45rem;
  }
  .midtaps-col-head {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--sm-text-muted);
  }
  .midtaps-row {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    flex-wrap: wrap;
  }
  .midtap-offset {
    width: 72px;
  }
  .midtap-qty {
    width: 58px;
  }
  .midtap-conn {
    flex: 1;
    min-width: 170px;
  }
  .midtap-remove-spacer {
    width: 28px;
  }
  @container (max-width: 600px) {
    .meta-row {
      grid-template-columns: 1fr;
    }
    .len-input {
      width: 140px;
    }
  }
`;

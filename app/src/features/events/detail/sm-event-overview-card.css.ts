// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shadow DOM styles for `<sm-event-overview-card>` and the shared
 * 5-step event lifecycle stepper used in both the Plan summary card
 * and the Event Header status popover.
 */

import { css } from 'lit';

/** Shared styles for the 5-step event lifecycle stepper (`Planned → … → Returned`). */
export const lifecycleStepperStyles = css`
  .lifecycle-stepper {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    flex-wrap: wrap;
    font-size: 0.76rem;
  }
  .lc-step {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.14rem 0.5rem;
    border-radius: 999px;
    border: 1px solid var(--sm-border);
    color: var(--sm-text-muted);
    background: var(--sm-surface);
    font-weight: 500;
    white-space: nowrap;
  }
  .lc-step.done {
    border-color: light-dark(#bbf7d0, #166534);
    background: light-dark(#f0fdf4, #052e16);
    color: light-dark(#15803d, #86efac);
  }
  .lc-step.active {
    border-color: var(--sm-accent);
    background: light-dark(#eff6ff, #172554);
    color: var(--sm-accent);
    font-weight: 700;
  }
  .lc-arrow {
    color: var(--sm-text-muted);
    opacity: 0.55;
    font-size: 0.7rem;
  }
  @media (max-width: 640px) {
    .lifecycle-stepper {
      gap: 0.18rem;
      font-size: 0.72rem;
    }
    .lc-step {
      padding: 0.12rem 0.42rem;
    }
    .lc-arrow {
      font-size: 0.65rem;
    }
  }
`;

/** Stylesheet for `<sm-event-overview-card>`. */
export const eventOverviewCardStyles = css`
  :host {
    display: block;
    margin-bottom: 0.85rem;
  }
  .overview-card {
    padding: 0.8rem 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .overview-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 0.85rem;
    flex-wrap: wrap;
  }
  .overview-title {
    margin: 0;
    font-size: 0.96rem;
    font-weight: 600;
  }
  .overview-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 0.95rem;
    font-size: 0.84rem;
    color: var(--sm-text-muted);
  }
  .overview-meta strong {
    color: var(--sm-text);
    font-weight: 600;
  }
  .overview-notes {
    font-size: 0.84rem;
    color: var(--sm-text);
    padding-top: 0.4rem;
    border-top: 1px solid var(--sm-border);
    overflow-wrap: break-word;
  }
`;

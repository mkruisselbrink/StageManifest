// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-events-view>`. */

import { css } from 'lit';

/** Styles for events grid, cards, offline states, and section headings. */
export const eventsViewStyles = css`
  .event-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
    gap: 0.85rem;
  }
  .event-card {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    cursor: pointer;
  }
  .event-card:hover {
    border-color: var(--sm-accent);
  }
  .event-card.offline-unavailable {
    opacity: 0.58;
  }
  .section-heading {
    margin: 1.25rem 0 0.65rem;
    font-size: 0.95rem;
    color: var(--sm-text-muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .section-heading:first-of-type {
    margin-top: 0;
  }
  .events-toolbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    margin-bottom: 1rem;
    flex-wrap: wrap;
  }
  .events-toolbar-group {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
  }
  .events-page-title {
    margin: 0;
    font-size: 1.35rem;
  }
  .events-search {
    max-width: 220px;
  }
  .events-card-head {
    display: flex;
    justify-content: space-between;
    align-items: start;
    gap: 0.5rem;
  }
  .events-card-title {
    font-size: 1rem;
  }
  .events-card-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-top: 0.25rem;
  }
  .events-badges-row {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
  }
`;

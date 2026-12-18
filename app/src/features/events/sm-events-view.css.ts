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
`;

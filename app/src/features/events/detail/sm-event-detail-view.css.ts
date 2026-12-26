// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shadow DOM styles for `<sm-event-detail-view>`.
 */

import { css } from 'lit';

/** Stylesheet for `<sm-event-detail-view>`. */
export const eventDetailStyles = css`
  :host([data-embedded-fill]),
  :host([data-embedded-fill]) .screen-only,
  :host([data-embedded-fill]) #ev-tabpanel,
  :host([data-embedded-fill]) sm-event-embedded-doc-host:not([hidden]) {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
  }

  :host([data-embedded-fill]) sm-event-detail-header {
    flex-shrink: 0;
  }

  .split {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
    gap: 1rem;
  }

  .fallback-msg {
    margin: 0 0 0.75rem;
  }

  .fallback-actions {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  @media print {
    .screen-only {
      display: none !important;
    }
  }
`;

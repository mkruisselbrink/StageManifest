// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-event-stage-plot-host>` multi-stage switcher and modal controls. */

import { css } from 'lit';

/** Styles for `<sm-event-stage-plot-host>`. */
export const eventStagePlotHostStyles = css`
  :host([hidden]) {
    display: none !important;
  }

  .sp-host-stack {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .sp-doc-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.65rem;
    flex-wrap: wrap;
    padding: 0.6rem 0.85rem;
  }

  .sp-doc-tabs {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    flex-wrap: wrap;
  }

  .sp-doc-actions {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    flex-wrap: wrap;
  }

  .sp-empty-card {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.75rem;
    padding: 1.25rem;
  }

  .sp-modal-form {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .sp-modal-footer {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
  }
`;

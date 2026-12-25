// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-event-embedded-doc-host>` multi-document switcher and modal controls. */

import { css } from 'lit';

/** Styles for `<sm-event-embedded-doc-host>` and `<sm-embedded-doc-modals>`. */
export const eventEmbeddedDocHostStyles = css`
  :host([hidden]) {
    display: none !important;
  }

  .ed-host-stack {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .ed-doc-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.65rem;
    flex-wrap: wrap;
    padding: 0.4rem 0.65rem;
  }

  .ed-desktop-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.65rem;
    flex-wrap: wrap;
    width: 100%;
  }

  .ed-doc-tabs-row {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    flex-wrap: wrap;
  }

  .ed-doc-tabs {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    flex-wrap: wrap;
  }

  .ed-doc-tab.active {
    background: var(--sm-accent-fill);
    border-color: var(--sm-accent-fill);
    color: var(--sm-accent-text);
    font-weight: 600;
  }

  .ed-doc-actions {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    flex-wrap: wrap;
  }

  .ed-mobile-bar {
    display: none;
    align-items: center;
    gap: 0.4rem;
    width: 100%;
  }

  .ed-mobile-select {
    flex: 1 1 auto;
    min-width: 0;
    min-height: 34px;
    padding: 0.25rem 2rem 0.25rem 0.6rem;
    font-size: 0.88rem;
  }

  .ed-more {
    position: relative;
  }

  .ed-more summary {
    list-style: none;
    cursor: pointer;
  }

  .ed-more summary::-webkit-details-marker {
    display: none;
  }

  .ed-more-menu {
    position: absolute;
    right: 0;
    top: calc(100% + 0.3rem);
    z-index: 30;
    min-width: 9.5rem;
    background: var(--sm-surface);
    border: 1px solid var(--sm-border);
    border-radius: 8px;
    padding: 0.35rem;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.16);
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .ed-more-menu .btn {
    width: 100%;
    justify-content: flex-start;
  }

  @media (max-width: 640px) {
    .ed-host-stack {
      gap: 0.4rem;
    }

    .ed-doc-bar {
      padding: 0.4rem 0.55rem;
    }

    .ed-desktop-bar {
      display: none;
    }

    .ed-mobile-bar {
      display: flex;
    }
  }

  .ed-empty-card {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.75rem;
    padding: 1.25rem;
  }

  .ed-modal-form {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .ed-modal-footer {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
  }
`;

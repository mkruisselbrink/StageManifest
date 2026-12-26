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
    gap: 0.5rem;
    flex-wrap: wrap;
    flex-shrink: 0;
    padding: 0.35rem 0.6rem;
  }

  .ed-desktop-tabs {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    flex-wrap: wrap;
    flex: 1 1 auto;
    min-width: 0;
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
    flex-shrink: 0;
  }

  .ed-mobile-select-row {
    display: none;
    align-items: center;
    gap: 0.4rem;
    flex: 1 1 auto;
    min-width: 0;
  }

  .ed-mobile-select {
    flex: 1 1 auto;
    min-width: 0;
    min-height: 34px;
    padding: 0.25rem 2rem 0.25rem 0.6rem;
    font-size: 0.88rem;
  }

  .btn-quiet {
    background: var(--sm-surface-subtle, color-mix(in srgb, var(--sm-text) 5%, transparent));
    border-color: var(--sm-border-strong, var(--sm-border));
    color: var(--sm-text);
  }

  .btn-quiet:hover:not(:disabled) {
    background: var(--sm-surface-hover);
    border-color: var(--sm-control-border);
    color: var(--sm-text);
  }

  .ed-more-anchor {
    display: inline-flex;
    align-items: center;
    position: relative;
  }

  .sbus-popover[data-open] {
    display: block;
  }

  .ed-more-popover {
    background: var(--sm-surface);
    border-color: var(--sm-border-strong);
    color: var(--sm-text);
    box-shadow: light-dark(0 10px 26px rgba(15, 23, 42, 0.14), 0 16px 38px rgba(0, 0, 0, 0.68));
  }

  .ed-more-list {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .ed-more-list .btn {
    width: 100%;
    justify-content: flex-start;
    text-align: left;
  }

  @media (min-width: 680px) {
    .ed-more-popover {
      min-inline-size: 185px;
      max-inline-size: min(260px, 94vw);
    }

    @supports (position-area: block-end) {
      .ed-more-popover {
        position-area: block-end span-inline-start;
      }
    }
  }

  @media (min-width: 641px) {
    :host,
    .ed-host-stack,
    #ed-doc-tabpanel,
    sm-embed-app-frame {
      display: flex;
      flex-direction: column;
      flex: 1 1 auto;
      min-height: 0;
    }
  }

  @media (max-width: 640px) {
    .ed-host-stack {
      gap: 0.4rem;
    }

    .ed-doc-bar {
      padding: 0.4rem 0.55rem;
    }

    .ed-desktop-tabs {
      display: none;
    }

    .ed-mobile-select-row {
      display: flex;
    }

    .ed-more-btn {
      min-width: 44px;
    }
  }

  .ed-empty-card {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.75rem;
    padding: 1.25rem;
  }
`;

/** Stylesheet for `<sm-embedded-doc-modals>` (zero layout box inside host flex stack). */
export const embeddedDocModalsStyles = css`
  :host {
    display: contents;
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

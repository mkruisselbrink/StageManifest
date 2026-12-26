// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-embed-app-frame>` host container, toolbar, fullscreen shell, and offline fallbacks. */

import { css } from 'lit';

/** Styles for `<sm-embed-app-frame>`. */
export const embedAppFrameStyles = css`
  :host {
    display: block;
  }

  .embed-shell {
    display: flex;
    flex-direction: column;
    border: 1px solid var(--sm-border);
    border-radius: 10px;
    background: var(--sm-surface);
    overflow: hidden;
  }

  .embed-shell.is-fullscreen {
    position: fixed;
    inset: 0;
    z-index: 950;
    border-radius: 0;
    border: none;
  }

  .embed-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.65rem;
    flex-wrap: wrap;
    padding: 0.5rem 0.75rem;
    border-bottom: 1px solid var(--sm-border);
    background: var(--sm-surface-raised, var(--sm-surface));
  }

  .embed-toolbar-left,
  .embed-toolbar-right {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .embed-iframe {
    width: 100%;
    border: none;
    display: block;
    background: var(--sm-bg, #ffffff);
  }

  @media (min-width: 641px) {
    :host {
      display: flex;
      flex-direction: column;
      flex: 1 1 auto;
      min-height: 0;
    }

    .embed-shell {
      flex: 1 1 auto;
      min-height: 0;
    }

    .embed-iframe {
      flex: 1 1 auto;
      height: 100%;
      min-height: 460px;
    }

    .embed-fallback {
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto;
    }
  }

  @media (max-width: 640px) {
    .embed-iframe {
      height: min(72dvh, 680px);
      min-height: 400px;
    }
  }

  .embed-shell.is-fullscreen .embed-iframe {
    flex: 1 1 auto;
    height: 100%;
    min-height: 0;
  }

  .embed-shell.is-fullscreen .embed-fallback {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
  }

  .embed-fallback {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    padding: 1rem;
  }

  .embed-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
    padding: 0.7rem 0.9rem;
    border-radius: 8px;
    border: 1px solid var(--sm-border);
    background: light-dark(rgba(15, 23, 42, 0.04), rgba(255, 255, 255, 0.06));
  }

  .embed-banner-warn {
    border-color: var(--sm-warn, #d97706);
    background: color-mix(in srgb, var(--sm-warn, #d97706) 10%, var(--sm-surface));
  }

  .embed-banner-danger {
    border-color: var(--sm-danger, #dc2626);
    background: color-mix(in srgb, var(--sm-danger, #dc2626) 10%, var(--sm-surface));
  }

  .svg-preview-card {
    border: 1px solid var(--sm-border);
    border-radius: 8px;
    padding: 0.75rem;
    background: light-dark(#ffffff, #f8fafc);
    color: #0f172a;
  }

  .svg-preview-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    flex-wrap: wrap;
    padding-bottom: 0.5rem;
    margin-bottom: 0.5rem;
    border-bottom: 1px solid #e2e8f0;
    font-weight: 600;
    font-size: 0.9rem;
  }

  .svg-preview-head .seg-group {
    display: inline-flex;
    align-items: center;
    padding: 2px;
    border-radius: var(--sm-radius-sm);
    border: 1px solid #cbd5e1;
    background: #f1f5f9;
    gap: 2px;
  }

  .svg-preview-head .seg-btn {
    background: transparent;
    border: none;
    border-radius: calc(var(--sm-radius-sm) - 2px);
    padding: 0.25rem 0.65rem;
    font: inherit;
    font-size: 0.8rem;
    font-weight: 600;
    color: #475569;
    cursor: pointer;
    min-height: 28px;
  }

  .svg-preview-head .seg-btn:hover {
    color: #0f172a;
  }

  .svg-preview-head .seg-btn.active {
    background: #ffffff;
    color: #a36535;
    box-shadow: inset 0 0 0 1px rgba(163, 101, 53, 0.35);
  }

  .embedded-svg-img {
    display: block;
    width: auto;
    max-width: 100%;
    height: auto;
    max-height: 460px;
    margin: 0 auto;
    object-fit: contain;
  }

  .derived-act-block {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }

  .derived-act-block h3,
  .derived-act-block h4 {
    margin: 0.35rem 0 0;
  }

  .file-trigger {
    position: relative;
    cursor: pointer;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
  }

  .tabular {
    font-variant-numeric: tabular-nums;
  }

  .offline-preview-controls {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .offline-act-pills,
  .offline-color-toggle {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    flex-wrap: wrap;
  }

  .offline-act-pill {
    border-radius: 999px;
    border-color: var(--sm-border-strong);
    color: var(--sm-text-muted);
    background: transparent;
  }

  .offline-act-pill.active {
    background: var(--sm-accent-bg);
    border-color: var(--sm-accent);
    color: var(--sm-accent);
    font-weight: 600;
  }

  .mobile-scroll-hint {
    display: none;
  }

  .offline-section-tabs {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    flex-wrap: nowrap;
    overflow-x: auto;
    scrollbar-width: none;
    border-bottom: 1px solid var(--sm-border);
  }

  .offline-section-tabs::-webkit-scrollbar {
    display: none;
  }

  .offline-tab {
    background: transparent;
    border: none;
    border-bottom: 2px solid transparent;
    padding: 0.45rem 0.85rem;
    margin-bottom: -1px;
    font: inherit;
    font-size: 0.88rem;
    font-weight: 600;
    color: var(--sm-text-muted);
    cursor: pointer;
    white-space: nowrap;
    flex-shrink: 0;
    border-radius: var(--sm-radius-sm) var(--sm-radius-sm) 0 0;
  }

  .offline-tab:hover {
    color: var(--sm-text);
    background: var(--sm-surface-hover);
  }

  .offline-tab.active {
    color: var(--sm-accent);
    border-bottom-color: var(--sm-accent);
  }

  .offline-color-toggle {
    margin-left: auto;
    padding-bottom: 0.2rem;
  }

  @media screen and (max-width: 640px) {
    .offline-section-tabs {
      flex-wrap: wrap;
      gap: 0.35rem;
      border-bottom: none;
      padding-right: 0;
      mask-image: none;
      overflow-x: visible;
    }
    .offline-tab {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      padding: 0.45rem 0.8rem;
      font-size: 0.82rem;
      margin-bottom: 0;
      border: 1px solid var(--sm-border);
      border-radius: 999px;
      background: var(--sm-surface);
    }
    .offline-tab.active {
      background: var(--sm-accent-fill);
      border-color: var(--sm-accent-fill);
      color: var(--sm-accent-text);
    }
    .mobile-scroll-hint {
      display: none;
    }
    .table-wrap {
      border: none;
      background: transparent;
      overflow: visible;
      box-shadow: none;
    }
    .table-wrap table {
      display: block;
    }
    .table-wrap thead {
      display: none;
    }
    .table-wrap tbody {
      display: grid;
      gap: 0.6rem;
    }
    .table-wrap tr {
      display: block;
      border: 1px solid var(--sm-border);
      border-radius: var(--sm-radius);
      background: var(--sm-surface);
      padding: 0.25rem 0.65rem;
    }
    .table-wrap td {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 0.75rem;
      padding: 0.32rem 0;
      border-bottom: 1px solid var(--sm-border);
      text-align: right;
      white-space: normal;
      position: static;
      box-shadow: none;
    }
    .table-wrap td:last-child {
      border-bottom: none;
    }
    .table-wrap td[colspan] {
      display: block;
      text-align: center;
    }
    .table-wrap td[colspan]::before {
      content: none;
    }
    .table-wrap td::before {
      content: attr(data-label);
      font-weight: 600;
      font-size: 0.74rem;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      color: var(--sm-text-muted);
      text-align: left;
      flex-shrink: 0;
    }
  }
`;

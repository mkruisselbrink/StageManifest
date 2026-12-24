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
    height: clamp(420px, calc(100vh - 340px), 780px);
    min-height: 420px;
    border: none;
    display: block;
    background: var(--sm-bg, #ffffff);
  }

  @media (max-width: 640px) {
    .embed-iframe {
      height: min(68dvh, 620px);
      min-height: 400px;
    }
  }

  .embed-shell.is-fullscreen .embed-iframe {
    flex: 1 1 auto;
    height: 100%;
    min-height: 0;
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
    margin-bottom: 0.5rem;
    font-weight: 600;
    font-size: 0.9rem;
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

  @media (max-width: 640px) {
    .offline-section-tabs {
      padding-right: 1.1rem;
      mask-image: linear-gradient(to right, #000 88%, transparent);
    }
    .offline-tab {
      padding: 0.35rem 0.5rem;
      font-size: 0.78rem;
    }
    .mobile-scroll-hint {
      display: block;
      margin-bottom: 0.25rem;
    }
    .table-wrap {
      box-shadow: inset -12px 0 12px -12px rgba(15, 23, 42, 0.22);
    }
    .table-wrap th:first-child,
    .table-wrap td:first-child {
      position: sticky;
      left: 0;
      z-index: 1;
      background: var(--sm-surface);
      box-shadow: 2px 0 4px -2px rgba(15, 23, 42, 0.14);
    }
    .table-wrap th:first-child {
      z-index: 2;
      background: var(--sm-surface-raised);
    }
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
`;

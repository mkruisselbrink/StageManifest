// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-label-sheet-panel>`. */

import { css } from 'lit';

/** Screen and `@media print` layouts (Grid, Avery 5160, Thermal) for `<sm-label-sheet-panel>`. */
export const labelSheetPanelStyles = css`
  .controls {
    display: flex;
    flex-wrap: wrap;
    gap: 0.55rem;
    align-items: center;
    margin-bottom: 0.85rem;
  }
  .label-search {
    max-width: 240px;
  }
  .label-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
    gap: 0.65rem;
  }
  .label-grid.avery5160 {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.125in;
  }
  @media screen and (max-width: 600px) {
    .label-grid.avery5160 {
      grid-template-columns: repeat(auto-fill, minmax(min(210px, 100%), 1fr));
    }
  }
  .label-grid.thermal {
    grid-template-columns: 1fr;
    max-width: 2.4in;
    gap: 0.15in;
  }
  .label-card {
    box-sizing: border-box;
    border: 1.5px solid var(--sm-accent);
    border-radius: var(--sm-radius-sm);
    padding: 0.45rem 0.5rem;
    background: #ffffff;
    color: #000000;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    min-height: 124px;
    gap: 0.25rem;
    break-inside: avoid;
    position: relative;
    cursor: pointer;
  }
  .label-card svg {
    max-width: 100%;
    height: auto;
    display: block;
  }
  .label-card.hidden-selected {
    display: none;
  }
  .label-header {
    min-height: 2.85rem;
    width: 100%;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
  }
  .label-title {
    font-size: 0.74rem;
    font-weight: 700;
    text-align: center;
    padding: 0 1.65rem;
    line-height: 1.25;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .label-subtitle {
    font-size: 0.68rem;
    color: #374151;
    text-align: center;
    padding: 0 1rem;
    line-height: 1.2;
    max-width: 100%;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .label-tag {
    font-size: 0.78rem;
    font-weight: 600;
  }
  .label-card.unselected {
    border: 1px dashed #cbd5e1;
    background: #f8fafc;
  }
  .label-card.unselected svg {
    opacity: 0.3;
  }
  .label-pick {
    position: absolute;
    top: 0.35rem;
    left: 0.35rem;
  }
  @media print {
    .no-print,
    .label-pick,
    .label-card.unselected {
      display: none !important;
    }
    .label-title,
    .label-subtitle {
      padding: 0;
    }
    .label-card svg {
      max-width: 100%;
      height: auto;
      display: block;
    }
    .label-card.hidden-selected {
      display: flex !important;
    }
    .label-grid.avery5160 {
      grid-template-columns: repeat(3, 2.625in);
      gap: 0 0.125in;
    }
    .label-grid.avery5160 .label-card {
      height: 1in;
      min-height: 0;
      overflow: hidden;
      border: none;
      padding: 0.04in 0.07in;
      gap: 0.08rem;
      justify-content: center;
    }
    .label-grid.avery5160 .label-header,
    .label-grid.thermal .label-header {
      min-height: 0;
    }
    .label-grid.avery5160 .label-title {
      font-size: 0.68rem;
      line-height: 1.12;
    }
    .label-grid.avery5160 .label-subtitle {
      font-size: 0.62rem;
      line-height: 1.1;
    }
    .label-grid.avery5160 .label-card svg {
      max-height: 28px;
      width: auto;
      max-width: 100%;
    }
    .label-grid.avery5160 .label-tag {
      font-size: 0.7rem;
      line-height: 1.1;
    }
    .label-grid.thermal {
      display: block;
      max-width: none;
      gap: 0;
    }
    .label-grid.thermal .label-card {
      width: 2.25in;
      height: 1.25in;
      min-height: 0;
      overflow: hidden;
      border: none;
      padding: 0.05in 0.08in;
      gap: 0.1rem;
      page-break-after: always;
      break-after: page;
      justify-content: center;
    }
    .label-grid.thermal .label-title {
      font-size: 0.72rem;
      line-height: 1.15;
    }
    .label-grid.thermal .label-subtitle {
      font-size: 0.64rem;
      line-height: 1.1;
    }
    .label-grid.thermal .label-card svg {
      max-height: 36px;
      width: auto;
      max-width: 100%;
    }
    .label-grid.thermal .label-tag {
      font-size: 0.74rem;
      line-height: 1.1;
    }
    .label-grid.thermal .label-card.last-selected {
      page-break-after: auto;
      break-after: auto;
    }
  }
`;

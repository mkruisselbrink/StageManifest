// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shared Shadow DOM styles for the Stage Plot workspace, SVG canvas, inspector, and power schedule. */

import { css, type CSSResult } from 'lit';
import { stagePlotExtrasStyles } from './sm-stage-plot-extras.css.js';

const stagePlotCoreStyles = css`
  :host {
    display: block;
  }
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.65rem 0.85rem;
    background: var(--sm-surface);
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius);
    margin-bottom: 0.75rem;
  }
  .toolbar-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
  }
  .layer-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.25rem 0.55rem;
    font-size: 0.8rem;
    border-radius: 999px;
    border: 1px solid var(--sm-border);
    background: var(--sm-surface-2);
    cursor: pointer;
    user-select: none;
  }
  .layer-pill input {
    margin: 0;
  }
  .workspace {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 310px;
    gap: 0.75rem;
    align-items: start;
  }
  @media (max-width: 980px) {
    .workspace {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .canvas-shell {
    position: relative;
    background: var(--sm-surface);
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius);
    overflow: hidden;
  }
  .canvas-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.4rem;
    padding: 0.45rem 0.7rem;
    border-top: 1px solid var(--sm-border);
    background: var(--sm-surface-2);
    font-size: 0.82rem;
  }
  .svg-viewport {
    width: 100%;
    height: auto;
    max-height: 680px;
    overflow: auto;
    background: light-dark(#f1f5f9, #0f172a);
    touch-action: pan-x pan-y;
    user-select: none;
    -webkit-user-select: none;
  }
  .svg-viewport svg {
    display: block;
    margin: 0 auto;
  }
  .stage-node {
    cursor: grab;
    touch-action: none;
  }
  .stage-node.dragging {
    cursor: grabbing;
  }
  .stage-node:focus:not(:focus-visible),
  .stage-interactive:focus:not(:focus-visible) {
    outline: none;
  }
  .stage-node:focus-visible,
  .stage-interactive:focus-visible {
    outline: 2px solid var(--sm-accent);
  }
  .inspector {
    background: var(--sm-surface);
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius);
    padding: 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
    max-height: 600px;
    overflow-y: auto;
  }
  .inspector h3 {
    margin: 0;
    font-size: 0.92rem;
  }
  .inspector-section {
    border-top: 1px solid var(--sm-border);
    padding-top: 0.55rem;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }
  .inspector-section:first-child {
    border-top: none;
    padding-top: 0;
  }
  .field-row {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.45rem;
  }
  .field-sm {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
  }
  .field-sm label {
    font-size: 0.76rem;
    font-weight: 600;
    color: var(--sm-text-muted);
  }
  .field-sm input,
  .field-sm select,
  .field-sm textarea {
    font: inherit;
    color: inherit;
    font-size: 0.83rem;
    padding: 0.3rem 0.45rem;
    border-radius: 6px;
    border: 1px solid var(--sm-border);
    background: var(--sm-surface);
    min-width: 0;
  }
  .field-sm select {
    padding-right: 1.65rem;
    text-overflow: ellipsis;
  }
  .btn-danger-outline {
    color: light-dark(#b91c1c, #fca5a5);
    border-color: light-dark(#fca5a5, #7f1d1d);
  }
  .btn-danger-outline:hover {
    background: light-dark(#fef2f2, #3b1219);
  }
  .tray-list {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    max-height: 310px;
    overflow-y: auto;
  }
  @media (max-width: 960px) {
    .inspector,
    .tray-list {
      max-height: none;
      overflow-y: visible;
    }
  }
  .tray-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.35rem;
    padding: 0.3rem 0.45rem;
    border: 1px solid var(--sm-border);
    border-radius: 6px;
    background: var(--sm-surface-2);
    font-size: 0.8rem;
  }
  .breakdown-box {
    padding: 0.45rem 0.55rem;
    border-radius: 6px;
    background: var(--sm-surface-2);
    border: 1px solid var(--sm-border);
    font-size: 0.8rem;
    font-variant-numeric: tabular-nums;
  }
  .power-panel {
    margin-top: 0.75rem;
    background: var(--sm-surface);
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius);
    padding: 0.75rem 0.9rem;
  }
  .power-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.84rem;
    margin-top: 0.45rem;
  }
  .power-table th,
  .power-table td {
    padding: 0.4rem 0.5rem;
    border-bottom: 1px solid var(--sm-border);
    text-align: left;
    vertical-align: middle;
  }
  .power-table th {
    font-size: 0.75rem;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    color: var(--sm-text-muted);
  }
  .field-sm select {
    appearance: none;
    padding-right: 1.85rem;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='none' stroke='%2364748b' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round' d='M3 4.5 6 7.5 9 4.5'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-position: right 0.55rem center;
    background-size: 12px 12px;
  }
  @media (max-width: 640px) {
    .power-table thead {
      display: none;
    }
    .power-table,
    .power-table tbody,
    .power-table tr,
    .power-table td {
      display: block;
      width: 100%;
    }
    .power-table tr {
      border: 1px solid var(--sm-border);
      border-radius: 6px;
      padding: 0.45rem 0.6rem;
      margin-bottom: 0.55rem;
      background: var(--sm-surface-2);
    }
    .power-table tr:last-child {
      margin-bottom: 0;
    }
    .power-table tbody tr td {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 0.6rem;
      padding: 0.22rem 0;
      border-bottom: 1px solid color-mix(in srgb, var(--sm-border) 55%, transparent);
      text-align: right;
    }
    .power-table tbody tr td:last-child {
      border-bottom: none;
    }
    .power-table td::before {
      content: attr(data-label);
      font-size: 0.72rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      color: var(--sm-text-muted);
      text-align: left;
      flex-shrink: 0;
    }
  }
  .load-bar {
    width: 96px;
    height: 8px;
    border-radius: 999px;
    background: var(--sm-surface-2);
    border: 1px solid var(--sm-border);
    overflow: hidden;
    display: inline-block;
    vertical-align: middle;
    margin-right: 0.4rem;
  }
  .load-fill {
    display: block;
    height: 100%;
    border-radius: 999px;
  }
  .load-fill.ok {
    background: light-dark(#16a34a, #22c55e);
  }
  .load-fill.warning_80pct {
    background: light-dark(#d97706, #f59e0b);
  }
  .load-fill.overload_100pct {
    background: light-dark(#dc2626, #ef4444);
  }
  .issue-list {
    margin: 0.55rem 0 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }
  .issue-row {
    font-size: 0.82rem;
    padding: 0.35rem 0.55rem;
    border-radius: 6px;
    border: 1px solid var(--sm-border);
  }
  .issue-row.error {
    background: light-dark(#fef2f2, #3b1219);
    border-color: light-dark(#fecaca, #7f1d1d);
    color: light-dark(#991b1b, #fecaca);
  }
  .issue-row.warning {
    background: light-dark(#fffbeb, #3b2a0c);
    border-color: light-dark(#fde68a, #78350f);
    color: light-dark(#92400e, #fde68a);
  }
  .mode-banner {
    padding: 0.45rem 0.7rem;
    background: light-dark(#eff6ff, #172554);
    border-bottom: 1px solid light-dark(#bfdbfe, #1d4ed8);
    color: light-dark(#1e40af, #bfdbfe);
    font-size: 0.82rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
`;

/** Styles for `<sm-event-stage-plot-tab>`, `<sm-stage-plot-canvas>`, and `<sm-stage-plot-inspector>`. */
export const stagePlotStyles: CSSResult[] = [stagePlotCoreStyles, stagePlotExtrasStyles];

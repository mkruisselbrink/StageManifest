// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Companion Shadow DOM styles for Stage Plot inspector forms, legends, power schedule, and settings panels. */

import { css } from 'lit';

export const stagePlotExtrasStyles = css`
  .sp-head-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.4rem;
  }
  .sp-head-actions {
    display: flex;
    align-items: center;
    gap: 0.3rem;
  }
  .sp-unplaced-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.35rem;
  }
  .sp-unplaced-title {
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }
  .sp-btn-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin-top: 0.2rem;
  }
  .sp-ver-error {
    color: light-dark(#b91c1c, #fca5a5);
  }
  .sp-ver-warning {
    color: light-dark(#b45309, #fcd34d);
  }
  .sp-ver-ok {
    color: light-dark(#15803d, #86efac);
  }
  .sp-run-label-row {
    grid-template-columns: minmax(0, 1fr) 5.5rem;
  }
  .sp-tip-xs {
    font-size: 0.75rem;
    color: var(--sm-text-muted);
  }
  .sp-cursor-pointer {
    cursor: pointer;
  }
  .sp-cursor-grab {
    cursor: grab;
  }
  .sp-cursor-crosshair {
    cursor: crosshair;
  }
  .sp-no-pointer {
    pointer-events: none;
  }
  .sp-legend-items {
    display: inline-flex;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
  }
  .sp-legend-signal {
    color: light-dark(#2563eb, #60a5fa);
    font-weight: 600;
  }
  .sp-legend-power {
    color: light-dark(#ea580c, #fb923c);
    font-weight: 600;
  }
  .sp-legend-warn {
    color: light-dark(#d97706, #fbbf24);
    font-weight: 600;
  }
  .sp-legend-error {
    color: light-dark(#dc2626, #f87171);
    font-weight: 600;
  }
  .sp-legend-hint {
    color: var(--sm-text-muted);
    font-size: 0.78rem;
  }
  .sp-spot-box {
    padding: 0.45rem 0.55rem;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
    margin-bottom: 0.35rem;
  }
  .sp-spot-title {
    font-size: 0.74rem;
    font-weight: 700;
    color: var(--sm-text-muted);
    margin-bottom: 0.3rem;
  }
  .sp-spot-peers {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
  }
  .sp-spot-btn {
    font-size: 0.76rem;
    padding: 0.15rem 0.45rem;
  }
  .sp-spot-meta {
    opacity: 0.8;
  }
  .sp-chips-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    margin-bottom: 0.25rem;
  }
  .sp-chip-badge {
    gap: 0.25rem;
  }
  .sp-chip-x {
    border: none;
    background: none;
    cursor: pointer;
    padding: 0 0.1rem;
    font: inherit;
    color: inherit;
  }
  .sp-act-label {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--sm-text-muted);
  }
  .sp-act-select {
    width: auto;
    min-width: 150px;
    padding: 0.28rem 1.85rem 0.28rem 0.5rem;
    font-size: 0.82rem;
    height: 30px;
  }
  .sp-label-mode-select {
    width: auto;
    padding: 0.2rem 1.65rem 0.2rem 0.45rem;
    font-size: 0.78rem;
    height: 28px;
  }
  .sp-adv-stack {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }
  .sp-adv-act-field {
    margin-bottom: 0.25rem;
  }
  .sp-adv-intro {
    margin: 0;
    font-size: 0.86rem;
    color: var(--sm-text-muted);
  }
  .sp-adv-check {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    font-size: 0.9rem;
  }
  .sp-power-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .sp-power-title {
    margin: 0;
    font-size: 0.95rem;
  }
  .sp-power-badges {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
  }
  .sp-power-empty {
    margin: 0.45rem 0 0;
    font-size: 0.84rem;
    color: var(--sm-text-muted);
  }
  .sp-power-table-wrap {
    overflow-x: auto;
  }
  .sp-power-sub {
    font-size: 0.76rem;
    color: var(--sm-text-muted);
  }
  .sp-power-conn {
    font-size: 0.75rem;
    color: var(--sm-text-muted);
  }
  .sp-power-gear {
    font-size: 0.8rem;
    color: var(--sm-text-muted);
  }
  .sp-add-btns {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }
  .sp-settings-details {
    padding-top: 0.2rem;
  }
  .sp-settings-summary {
    cursor: pointer;
    font-size: 0.84rem;
    font-weight: 700;
    color: var(--sm-text);
    list-style: none;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .sp-settings-body {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    margin-top: 0.5rem;
  }
  .sp-check-sm {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.8rem;
  }
  .sp-underlay-box {
    margin-top: 0.35rem;
    padding-top: 0.45rem;
    border-top: 1px solid var(--sm-border);
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  .sp-underlay-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .sp-danger-btn {
    color: var(--sm-danger);
  }
  .sp-hidden-list {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    margin-top: 0.45rem;
  }
  .sp-hidden-kind {
    font-size: 0.74rem;
    color: var(--sm-text-muted);
  }
  .sp-empty-plot-card {
    padding: 1.25rem;
    text-align: center;
  }
  .sp-empty-plot-msg {
    margin: 0 0 0.65rem;
    color: var(--sm-text-muted);
  }
  .sp-calib-bar {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
    margin-bottom: 0.5rem;
  }
  .sp-calib-input {
    width: 90px;
    padding: 0.25rem 0.45rem;
    font-size: 0.84rem;
  }
  .sp-base-banner {
    margin-bottom: 0.55rem;
    padding: 0.5rem 0.75rem;
    border-radius: var(--sm-radius-sm);
    font-size: 0.84rem;
    background: color-mix(in srgb, var(--sm-ok) 10%, var(--sm-surface));
    border: 1px solid color-mix(in srgb, var(--sm-ok) 45%, var(--sm-border));
  }
`;

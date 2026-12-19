// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-model-detail-view>`. */

import { css } from 'lit';

/** Hero header and tab-bar styles for the Model Detail workspace. */
export const modelDetailViewStyles = css`
  .hero {
    display: flex;
    gap: 1rem;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    margin-bottom: 1rem;
  }
  .hero-left {
    display: flex;
    gap: 1rem;
    align-items: center;
    min-width: 0;
  }
  .tabs {
    display: flex;
    gap: 0.45rem;
    flex-wrap: wrap;
    border-bottom: 1px solid var(--sm-border);
    padding-bottom: 0.55rem;
    margin-bottom: 1rem;
  }
  .hero-photo-link {
    display: inline-flex;
    border-radius: var(--sm-radius, 10px);
  }
  .hero-title {
    margin: 0;
    font-size: 1.4rem;
  }
  .hero-badges {
    display: flex;
    gap: 0.45rem;
    flex-wrap: wrap;
    margin-top: 0.35rem;
  }
  .hygiene-banner {
    margin-bottom: 0.85rem;
    padding: 0.75rem 1rem;
    border-left: 4px solid var(--sm-warning);
  }
  .hygiene-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
    margin-bottom: 0.35rem;
  }
  .hygiene-list {
    margin: 0;
    padding-left: 1.2rem;
    font-size: 0.84rem;
    color: var(--sm-text-muted);
  }
  .charts-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 0.85rem;
  }
  .chart-figure {
    margin: 0;
    padding: 0.65rem;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }
  .chart-link {
    font-size: 0.8rem;
    color: var(--sm-accent);
    text-decoration: none;
  }
  .chart-frame {
    display: block;
    border-radius: 6px;
    overflow: hidden;
    background: #fff;
    border: 1px solid var(--sm-border);
  }
  .chart-img {
    display: block;
    width: 100%;
    max-height: 280px;
    object-fit: contain;
  }
  .chart-caption {
    font-size: 0.78rem;
    color: var(--sm-text-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-unit-detail-view>`. */

import { css } from 'lit';

/** Unit detail hero, whereabouts card, form layout, and barcode badge styles. */
export const unitDetailStyles = css`
  .hero {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    flex-wrap: wrap;
    margin-bottom: 1rem;
  }
  .where-card {
    padding: 0.75rem 1rem;
    border-radius: var(--sm-radius);
    border: 1px solid var(--sm-border-strong);
    background: var(--sm-surface-raised);
    margin-bottom: 1rem;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
  }
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr);
    gap: 1rem;
    align-items: start;
  }
  @media (max-width: 960px) {
    .layout {
      grid-template-columns: 1fr;
    }
  }
  .barcode-box {
    background: #ffffff;
    color: #000000;
    padding: 0.35rem 0.55rem;
    border-radius: var(--sm-radius-sm);
    border: 1px solid var(--sm-border);
    display: inline-flex;
    flex-direction: column;
    align-items: center;
  }
  .barcode-tag {
    font-size: 0.72rem;
    font-weight: 700;
  }
  .back-bar {
    display: flex;
    gap: 0.5rem;
    margin-bottom: 0.6rem;
    flex-wrap: wrap;
  }
  .hero-main {
    display: flex;
    gap: 0.9rem;
    align-items: center;
  }
  .photo-link {
    display: inline-flex;
    border-radius: var(--sm-radius-sm, 6px);
  }
  .unit-subtitle {
    color: var(--sm-text-muted);
    font-size: 0.9rem;
  }
  .where-label {
    font-size: 0.76rem;
    font-weight: 700;
    text-transform: uppercase;
    color: var(--sm-text-muted);
  }
  .where-value {
    margin-top: 0.2rem;
    font-weight: 600;
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
    align-items: center;
  }
`;

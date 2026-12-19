// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-kits-view>`. */

import { css } from 'lit';

/** Kit card grid and kit item row styles for `<sm-kits-view>`. */
export const kitsViewStyles = css`
  .kit-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(360px, 100%), 1fr));
    gap: 0.85rem;
  }
  .item-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.35rem 0;
    border-bottom: 1px solid var(--sm-border);
    font-size: 0.88rem;
  }
  .item-row:last-child {
    border-bottom: none;
  }
  .kit-desc {
    margin: 0.35rem 0 0;
    color: var(--sm-text-muted);
    font-size: 0.85rem;
  }
  .kit-add-row {
    display: grid;
    grid-template-columns: 1fr 80px auto;
    gap: 0.5rem;
    align-items: end;
  }
  .draft-item-row {
    flex-direction: column;
    align-items: stretch;
    gap: 0.35rem;
  }
  .draft-qty-input {
    width: 68px;
    padding: 0.2rem 0.4rem;
  }
  .draft-unit-col {
    flex: 1 1 200px;
  }
  .draft-notes-input {
    flex: 1 1 160px;
    padding: 0.22rem 0.45rem;
    font-size: 0.8rem;
  }
`;

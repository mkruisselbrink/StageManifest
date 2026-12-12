// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-port-list-editor>`. */

import { css } from 'lit';

export const portListEditorCss = css`
  .stack {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }
  .row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.45rem 0.65rem;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
    font-size: 0.86rem;
  }
  .row-main {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem;
  }
  .empty {
    color: var(--sm-text-muted);
    font-size: 0.85rem;
  }
  .add-port-box {
    container-type: inline-size;
    margin-top: 0.25rem;
    padding: 0.7rem;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .port-controls {
    display: grid;
    grid-template-columns: 118px minmax(165px, 1fr) 64px minmax(140px, 1fr) auto;
    gap: 0.45rem;
    align-items: end;
  }
  @container (max-width: 600px) {
    .port-controls {
      grid-template-columns: 1fr 1fr;
    }
    .add-btn {
      grid-column: 1 / -1;
      justify-self: end;
    }
  }
`;

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-attachment-manager>`. */

import { css } from 'lit';

/** Upload toolbar and attachment row styles for `<sm-attachment-manager>`. */
export const attachmentManagerStyles = css`
  .upload-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
    margin-bottom: 0.85rem;
  }
  .att-list {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .att-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.55rem 0.75rem;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
  }
  .att-meta {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    min-width: 0;
  }
  .att-name {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

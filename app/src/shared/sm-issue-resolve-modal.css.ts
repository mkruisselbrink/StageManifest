// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-issue-resolve-modal>`. */

import { css } from 'lit';

/** Styles for issue resolution summary box and unit-restore checkbox row. */
export const issueResolveModalStyles = css`
  .summary-box {
    padding: 0.6rem 0.75rem;
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
    border: 1px solid var(--sm-border);
    font-size: 0.86rem;
    margin-bottom: 0.75rem;
  }
  .chk-row {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    font-size: 0.88rem;
  }
  .chk-help {
    display: block;
    font-size: 0.78rem;
    color: var(--sm-text-muted);
    margin-top: 0.12rem;
  }
  .summary-title {
    margin-top: 0.2rem;
  }
  .chk-box {
    margin-top: 0.2rem;
  }
`;

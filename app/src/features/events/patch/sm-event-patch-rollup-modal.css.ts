// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-event-patch-rollup-modal>`. */

import { css } from 'lit';

/** Modal sizing styles for `<sm-event-patch-rollup-modal>`. */
export const eventPatchRollupModalStyles = css`
  sm-modal {
    --sm-modal-max-width: 780px;
  }
  .rollup-banner {
    font-size: 0.82rem;
  }
  .rollup-intro {
    font-size: 0.84rem;
    color: var(--sm-text-muted);
  }
  .rollup-heading {
    margin: 0 0 0.4rem;
    font-size: 0.94rem;
  }
  .rollup-empty {
    font-size: 0.82rem;
    color: var(--sm-text-muted);
  }
  .rollup-sync-col {
    width: 38px;
  }
  .rollup-num-col {
    text-align: right;
  }
  .rollup-delta-cell {
    text-align: right;
    font-weight: 600;
  }
  .rollup-muted-xs {
    color: var(--sm-text-muted);
    font-size: 0.78rem;
  }
  .rollup-ext-note {
    margin-top: 0.4rem;
    font-size: 0.78rem;
    color: var(--sm-text-muted);
  }
`;

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-advancing-packet-modal>`. */

import { css } from 'lit';

/** Stylesheet for `<sm-advancing-packet-modal>`. */
export const advancingPacketModalStyles = css`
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
`;

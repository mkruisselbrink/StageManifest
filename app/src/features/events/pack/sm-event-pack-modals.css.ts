// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-event-pack-modals>`. */

import { css } from 'lit';

/** Incomplete-checkoff list and checkbox row styles for `<sm-event-pack-modals>`. */
export const eventPackModalsStyles = css`
  .inc-list {
    margin: 0.6rem 0;
    padding-left: 1.2rem;
    font-size: 0.88rem;
  }
  .inc-list li {
    margin-bottom: 0.25rem;
  }
  .chk-row {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    margin-top: 0.65rem;
    font-size: 0.88rem;
  }
  .chk-help {
    display: block;
    font-size: 0.78rem;
    color: var(--sm-text-muted);
    margin-top: 0.15rem;
  }
  .modal-msg {
    margin: 0 0 0.5rem;
    font-size: 0.9rem;
  }
  .modal-msg-tight {
    margin: 0;
    font-size: 0.9rem;
  }
  .chk-box {
    margin-top: 0.2rem;
  }
  .admin-hint {
    margin: 0.65rem 0 0;
    font-size: 0.82rem;
    color: var(--sm-text-muted);
  }
`;

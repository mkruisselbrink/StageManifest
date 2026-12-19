// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-modal>`. */

import { css } from 'lit';

/** Modal width token bridge styles for `<sm-modal>`. */
export const modalWrapperStyles = css`
  sbus-modal {
    --sbus-modal-max-width: var(--sm-modal-max-width, 640px);
  }
`;

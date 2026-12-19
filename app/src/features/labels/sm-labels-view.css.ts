// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-labels-view>`. */

import { css } from 'lit';

/** Print suppression styles for `<sm-labels-view>`. */
export const labelsViewStyles = css`
  @media print {
    .no-print {
      display: none !important;
    }
  }
`;

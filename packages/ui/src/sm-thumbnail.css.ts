// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-thumbnail>`. */

import { css } from 'lit';

/** Thumbnail sizing and fallback monogram box styles for `<sm-thumbnail>`. */
export const thumbnailStyles = css`
  :host {
    display: inline-flex;
    flex-shrink: 0;
  }
  .box {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    box-sizing: border-box;
    border-radius: var(--sm-radius-sm, 6px);
    border: 1px solid var(--sm-border, #cbd5e1);
    background: var(--sm-surface-raised, #f1f5f9);
    color: var(--sm-text-muted, #64748b);
    font-weight: 700;
    user-select: none;
  }
  .box.has-image {
    background: #ffffff;
  }
  .sm {
    width: 38px;
    height: 38px;
    font-size: 0.72rem;
  }
  .sm.has-image.fit-contain {
    padding: 2px;
  }
  .md {
    width: 60px;
    height: 60px;
    font-size: 0.9rem;
  }
  .md.has-image.fit-contain {
    padding: 3px;
  }
  .lg {
    width: 112px;
    height: 112px;
    font-size: 1.25rem;
    border-radius: var(--sm-radius, 10px);
  }
  .lg.has-image.fit-contain {
    padding: 4px;
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
  }
  .fit-cover img {
    object-fit: cover;
  }
`;

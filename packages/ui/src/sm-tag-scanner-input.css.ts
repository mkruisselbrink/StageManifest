// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-tag-scanner-input>`. */

import { css } from 'lit';

/** Barcode scanner input and camera dialog styles for `<sm-tag-scanner-input>`. */
export const tagScannerInputStyles = css`
  .scan-form {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }
  .scan-form input {
    flex: 1 1 auto;
    min-width: 0;
    text-overflow: ellipsis;
  }
  .scan-form button {
    white-space: nowrap;
    flex-shrink: 0;
  }
  @media (max-width: 420px) {
    .scan-form {
      gap: 0.35rem;
    }
    .scan-form button {
      padding-left: 0.55rem;
      padding-right: 0.55rem;
    }
  }
  dialog.camera-dialog {
    padding: 0;
    border: 1px solid var(--sm-border);
    border-radius: 12px;
    background: var(--sm-surface);
    color: var(--sm-text);
    max-width: min(440px, 94vw);
    width: 100%;
    box-shadow: 0 18px 40px rgba(0, 0, 0, 0.35);
  }
  dialog.camera-dialog::backdrop {
    background: rgba(0, 0, 0, 0.55);
  }
  .cam-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.65rem 0.85rem;
    border-bottom: 1px solid var(--sm-border);
  }
  .cam-body {
    padding: 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .cam-video {
    width: 100%;
    border-radius: 8px;
    background: #000;
    aspect-ratio: 4 / 3;
    object-fit: cover;
  }
`;

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-login-view>`. */

import { css } from 'lit';

/** Login screen and bootstrap instructions panel styles for `<sm-login-view>`. */
export const loginViewStyles = css`
  .wrap {
    min-height: 100dvh;
    display: grid;
    place-items: center;
    padding: 1.5rem;
  }
  .panel {
    width: 100%;
    max-width: 400px;
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  .brand {
    margin: 0;
    font-size: 1.45rem;
    font-weight: 700;
    letter-spacing: -0.02em;
  }
  .sub {
    margin: 0.25rem 0 0;
    color: var(--sm-text-muted);
    font-size: 0.9rem;
  }
  .error {
    padding: 0.65rem 0.8rem;
    border-radius: var(--sm-radius-sm);
    background: var(--sm-danger-bg);
    border: 1px solid var(--sm-danger);
    color: var(--sm-danger);
    font-size: 0.88rem;
  }
  .hint {
    padding: 0.75rem;
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
    border: 1px solid var(--sm-border);
    font-size: 0.84rem;
    color: var(--sm-text-muted);
  }
  pre {
    margin: 0.5rem 0 0;
    padding: 0.55rem 0.65rem;
    background: var(--sm-bg);
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-family: var(--sm-font-mono);
    font-size: 0.78rem;
    line-height: 1.45;
    color: var(--sm-text);
  }
  .hint-actions {
    display: flex;
    justify-content: flex-end;
    margin-top: 0.5rem;
  }
  .login-form {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }
`;

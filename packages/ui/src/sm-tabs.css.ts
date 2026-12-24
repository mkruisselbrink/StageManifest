// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-tabs>`. */

import { css } from 'lit';

/** Horizontal tablist styles for `<sm-tabs>`. */
export const tabsStyles = css`
  :host {
    display: block;
  }
  .tablist {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
    align-items: center;
  }
  .tablist.underline {
    gap: 0.35rem;
    border-bottom: 1px solid var(--sm-border);
    padding-bottom: 0.4rem;
    margin-bottom: 0.65rem;
    overflow-x: auto;
    flex-wrap: nowrap;
    scrollbar-width: none;
  }
  .tablist.underline::-webkit-scrollbar {
    display: none;
  }
  .tablist.underline button {
    white-space: nowrap;
    flex-shrink: 0;
  }
  .tablist.underline button[aria-selected='true'] {
    background: var(--sm-accent);
    color: var(--sm-accent-text);
    border-color: var(--sm-accent);
    font-weight: 600;
  }
  @media (max-width: 640px) {
    .tablist.underline {
      gap: 0.25rem;
      padding-right: 0.9rem;
      mask-image: linear-gradient(to right, #000 94%, transparent);
    }
    .tablist.underline button {
      padding: 0.3rem 0.5rem;
      font-size: 0.8rem;
      min-height: 44px;
    }
  }
`;

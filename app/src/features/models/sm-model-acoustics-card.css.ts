// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-model-acoustics-card>`. */

import { css } from 'lit';

/** Styles for live embedded WebSpeakerSim speaker-card iframe and cached fallback states. */
export const modelAcousticsCardStyles = css`
  :host {
    display: block;
  }

  .acoustics-stack {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .acoustics-embed-shell {
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius, 10px);
    background: var(--sm-surface);
    box-shadow: var(--sm-shadow);
    overflow: hidden;
  }

  .acoustics-iframe {
    width: 100%;
    height: clamp(440px, 58vh, 580px);
    min-height: 420px;
    border: none;
    display: block;
    background: var(--sm-bg, #ffffff);
  }

  @media (max-width: 640px) {
    .acoustics-iframe {
      height: 620px;
      min-height: 420px;
    }
  }

  .acoustics-notice {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
    padding: 0.75rem 0.95rem;
    border-radius: var(--sm-radius-sm, 6px);
    border: 1px solid var(--sm-border);
    background: light-dark(rgba(15, 23, 42, 0.04), rgba(255, 255, 255, 0.06));
    font-size: 0.88rem;
  }

  .acoustics-notice-warn {
    border-color: var(--sm-warning, #d97706);
    background: color-mix(in srgb, var(--sm-warning, #d97706) 10%, var(--sm-surface));
  }

  .acoustics-notice-danger {
    border-color: var(--sm-danger, #dc2626);
    background: color-mix(in srgb, var(--sm-danger, #dc2626) 10%, var(--sm-surface));
  }
`;

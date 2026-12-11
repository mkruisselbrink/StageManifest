// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Single-source light + dark design tokens using CSS `light-dark()` and semantic
 * colors tuned for WCAG AA contrast on both bright warehouse desktops and dim
 * live-venue tablets.
 */

import { css, unsafeCSS } from 'lit';

const TOKEN_DECLARATIONS = `
  --sm-bg: light-dark(#f8fafc, #0b0d12);
  --sm-surface: light-dark(#ffffff, #141821);
  --sm-surface-raised: light-dark(#f1f5f9, #1c2230);
  --sm-surface-hover: light-dark(#e2e8f0, #252d3f);
  --sm-border: light-dark(#cbd5e1, #46546c);
  --sm-control-border: light-dark(#7c8b9e, #5f708a);
  --sm-border-strong: light-dark(#94a3b8, #64748b);
  --sm-text: light-dark(#0f172a, #f1f5f9);
  --sm-text-muted: light-dark(#475569, #94a3b8);
  --sm-placeholder: light-dark(#64748b, #94a3b8);
  --sm-accent: light-dark(#2563eb, #60a5fa);
  --sm-accent-strong: light-dark(#1d4ed8, #3b82f6);
  --sm-accent-fill: #2563eb;
  --sm-accent-fill-hover: #1d4ed8;
  --sm-accent-bg: light-dark(#eff6ff, #172554);
  --sm-accent-text: #ffffff;
  --sm-info: light-dark(#0369a1, #38bdf8);
  --sm-info-bg: light-dark(#e0f2fe, #0c2940);
  --sm-success: light-dark(#15803d, #4ade80);
  --sm-success-hover: light-dark(#166534, #86efac);
  --sm-success-bg: light-dark(#dcfce7, #122c1d);
  --sm-success-bg-hover: light-dark(#bbf7d0, #16402a);
  --sm-warning: light-dark(#b45309, #fbbf24);
  --sm-warning-bg: light-dark(#fef3c7, #33250d);
  --sm-danger: light-dark(#b91c1c, #f87171);
  --sm-danger-hover: light-dark(#991b1b, #fca5a5);
  --sm-danger-bg: light-dark(#fee2e2, #381518);
  --sm-danger-bg-hover: light-dark(#fecaca, #4c1d22);
  --sm-radius-sm: 6px;
  --sm-radius: 10px;
  --sm-radius-lg: 14px;
  --sm-shadow: light-dark(0 1px 3px rgba(15, 23, 42, 0.08), 0 2px 8px rgba(0, 0, 0, 0.4));
  --sm-font-sans: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  --sm-font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
`;

/** Root CSS custom properties applied to shadow hosts when rendered standalone. */
export const themeTokensCss = css`
  :host {
    ${unsafeCSS(TOKEN_DECLARATIONS)}
  }
`;

/** Single-source global stylesheet injected onto `:root` at app bootstrap. */
export const ROOT_TOKENS_CSS = `
:root {
  color-scheme: light dark;
${TOKEN_DECLARATIONS}
}
:root[data-theme="light"] { color-scheme: light; }
:root[data-theme="dark"] { color-scheme: dark; }
`;

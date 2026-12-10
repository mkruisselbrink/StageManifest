// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared light + dark design tokens using CSS `light-dark()` and semantic colors
 * tuned for both bright warehouse desktops and dim live-venue tablets.
 */

import { css } from 'lit';

/** Root CSS custom properties applied to the document or shadow hosts. */
export const themeTokensCss = css`
  :host {
    --sm-bg: light-dark(#f8fafc, #0b0d12);
    --sm-surface: light-dark(#ffffff, #141821);
    --sm-surface-raised: light-dark(#f1f5f9, #1c2230);
    --sm-surface-hover: light-dark(#e2e8f0, #252d3f);
    --sm-border: light-dark(#cbd5e1, #2a3346);
    --sm-border-strong: light-dark(#94a3b8, #3d4963);
    --sm-text: light-dark(#0f172a, #f1f5f9);
    --sm-text-muted: light-dark(#475569, #94a3b8);
    --sm-accent: light-dark(#2563eb, #60a5fa);
    --sm-accent-strong: light-dark(#1d4ed8, #3b82f6);
    --sm-accent-text: #ffffff;
    --sm-success: light-dark(#15803d, #4ade80);
    --sm-success-bg: light-dark(#dcfce7, #122c1d);
    --sm-warning: light-dark(#b45309, #fbbf24);
    --sm-warning-bg: light-dark(#fef3c7, #33250d);
    --sm-danger: light-dark(#b91c1c, #f87171);
    --sm-danger-bg: light-dark(#fee2e2, #381518);
    --sm-radius-sm: 6px;
    --sm-radius: 10px;
    --sm-radius-lg: 14px;
    --sm-shadow: light-dark(0 1px 3px rgba(15, 23, 42, 0.08), 0 2px 8px rgba(0, 0, 0, 0.4));
    --sm-font-sans: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    --sm-font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  }
`;

/** Global stylesheet string injected into `app/src/styles.css` for `:root` light-dark tokens. */
export const ROOT_TOKENS_CSS = `
:root {
  color-scheme: light dark;
  --sm-bg: light-dark(#f8fafc, #0b0d12);
  --sm-surface: light-dark(#ffffff, #141821);
  --sm-surface-raised: light-dark(#f1f5f9, #1c2230);
  --sm-surface-hover: light-dark(#e2e8f0, #252d3f);
  --sm-border: light-dark(#cbd5e1, #2a3346);
  --sm-border-strong: light-dark(#94a3b8, #3d4963);
  --sm-text: light-dark(#0f172a, #f1f5f9);
  --sm-text-muted: light-dark(#475569, #94a3b8);
  --sm-accent: light-dark(#2563eb, #60a5fa);
  --sm-accent-strong: light-dark(#1d4ed8, #3b82f6);
  --sm-accent-text: #ffffff;
  --sm-success: light-dark(#15803d, #4ade80);
  --sm-success-bg: light-dark(#dcfce7, #122c1d);
  --sm-warning: light-dark(#b45309, #fbbf24);
  --sm-warning-bg: light-dark(#fef3c7, #33250d);
  --sm-danger: light-dark(#b91c1c, #f87171);
  --sm-danger-bg: light-dark(#fee2e2, #381518);
  --sm-radius-sm: 6px;
  --sm-radius: 10px;
  --sm-radius-lg: 14px;
  --sm-shadow: light-dark(0 1px 3px rgba(15, 23, 42, 0.08), 0 2px 8px rgba(0, 0, 0, 0.4));
  --sm-font-sans: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  --sm-font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}
:root[data-theme="light"] { color-scheme: light; }
:root[data-theme="dark"] { color-scheme: dark; }
`;

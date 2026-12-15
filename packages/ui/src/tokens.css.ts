// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Single-source light + dark design tokens using CSS `light-dark()` aligned with
 * the `stagebus` High-Contrast MKR Copper palette (`--sbus-*`), with `--sm-*`
 * aliased downstream from `--sbus-*` so StageManifest and all `stagebus` tools
 * share one cohesive visual identity across bright warehouse desktops and dim
 * live-venue tablets.
 */

const TOKEN_DECLARATIONS = `
  /* StageBus High-Contrast MKR Copper base tokens (--sbus-*) */
  --sbus-color-scheme: light dark;
  --sbus-bg-app: light-dark(#f2f0ec, #0c0c0d);
  --sbus-bg-panel: light-dark(#ffffff, #131315);
  --sbus-bg-header: light-dark(#eae7e1, #19191c);
  --sbus-bg-elevated: light-dark(#e3dfd8, #212125);
  --sbus-bg-hover: light-dark(#d8d3ca, #2a2a30);
  --sbus-bg-card: light-dark(#faf9f6, #101012);
  --sbus-bg-input: light-dark(#ffffff, #0a0a0b);
  --sbus-border-subtle: light-dark(#d8d3ca, #262529);
  --sbus-border-card: light-dark(#cbc5ba, #323136);
  --sbus-border-strong: light-dark(#9e978c, #444248);
  --sbus-control-border: light-dark(#878076, #525057);
  --sbus-text-primary: light-dark(#161514, #f4f1ec);
  --sbus-text-secondary: light-dark(#3b3834, #d4cfc8);
  --sbus-text-muted: light-dark(#5c564f, #9c958d);
  --sbus-placeholder: light-dark(#6b645c, #8c857d);
  --sbus-text-on-accent: light-dark(#ffffff, #0c0c0d);
  --sbus-accent: light-dark(#a4541a, #c66f2b);
  --sbus-accent-hover: light-dark(#8b4513, #b26122);
  --sbus-accent-bright: light-dark(#9a4e16, #e5964e);
  --sbus-accent-bg: light-dark(#f8ece2, rgba(229, 150, 78, 0.16));
  --sbus-info: light-dark(#0369a1, #64b5d9);
  --sbus-info-bg: light-dark(#e6f3f8, rgba(100, 181, 217, 0.14));
  --sbus-success: light-dark(#157a3c, #4cc382);
  --sbus-success-hover: light-dark(#116330, #3aa96c);
  --sbus-success-bg: light-dark(#e3f5ea, rgba(76, 195, 130, 0.14));
  --sbus-success-bg-hover: light-dark(#ccebd8, rgba(76, 195, 130, 0.24));
  --sbus-warning: light-dark(#a15c07, #f0b243);
  --sbus-warning-bg: light-dark(#fdf3dc, rgba(240, 178, 67, 0.15));
  --sbus-danger: light-dark(#b91c1c, #e5534b);
  --sbus-danger-hover: light-dark(#991b1b, #f0726b);
  --sbus-danger-text: light-dark(#b91c1c, #f79b96);
  --sbus-danger-bg: light-dark(#fce8e8, rgba(229, 83, 75, 0.14));
  --sbus-danger-bg-hover: light-dark(#f8d0d0, rgba(229, 83, 75, 0.26));
  --sbus-danger-border: light-dark(#dc2626, rgba(229, 83, 75, 0.48));
  --sbus-bevel-top: light-dark(rgba(255, 255, 255, 0.72), rgba(255, 255, 255, 0.06));
  --sbus-bevel-bottom: light-dark(rgba(22, 21, 20, 0.08), rgba(0, 0, 0, 0.38));
  --sbus-inset-shadow: light-dark(rgba(22, 21, 20, 0.06), rgba(0, 0, 0, 0.52));
  --sbus-shadow: light-dark(0 1px 2px rgba(22, 21, 20, 0.08), 0 2px 8px rgba(0, 0, 0, 0.45));
  --sbus-font-sans: 'IBM Plex Sans', 'Space Grotesk', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  --sbus-font-mono: 'IBM Plex Mono', 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  --sbus-radius-sm: 3px;
  --sbus-radius-md: 4px;
  --sbus-radius-lg: 6px;

  /* StageManifest semantic aliases downstream from --sbus-* */
  --sm-bg: var(--sbus-bg-app);
  --sm-surface: var(--sbus-bg-panel);
  --sm-surface-raised: var(--sbus-bg-header);
  --sm-surface-hover: var(--sbus-bg-hover);
  --sm-border: var(--sbus-border-subtle);
  --sm-control-border: var(--sbus-control-border);
  --sm-border-strong: var(--sbus-border-strong);
  --sm-text: var(--sbus-text-primary);
  --sm-text-muted: var(--sbus-text-muted);
  --sm-placeholder: var(--sbus-placeholder);
  --sm-accent: var(--sbus-accent-bright);
  --sm-accent-fill: var(--sbus-accent);
  --sm-accent-fill-hover: var(--sbus-accent-hover);
  --sm-accent-bg: var(--sbus-accent-bg);
  --sm-accent-text: var(--sbus-text-on-accent);
  --sm-info: var(--sbus-info);
  --sm-info-bg: var(--sbus-info-bg);
  --sm-success: var(--sbus-success);
  --sm-success-hover: var(--sbus-success-hover);
  --sm-success-bg: var(--sbus-success-bg);
  --sm-success-bg-hover: var(--sbus-success-bg-hover);
  --sm-warning: var(--sbus-warning);
  --sm-warning-bg: var(--sbus-warning-bg);
  --sm-danger: var(--sbus-danger);
  --sm-danger-hover: var(--sbus-danger-hover);
  --sm-danger-bg: var(--sbus-danger-bg);
  --sm-danger-bg-hover: var(--sbus-danger-bg-hover);
  --sm-radius-sm: var(--sbus-radius-sm);
  --sm-radius: var(--sbus-radius-md);
  --sm-radius-lg: var(--sbus-radius-lg);
  --sm-shadow: var(--sbus-shadow);
  --sm-font-sans: var(--sbus-font-sans);
  --sm-font-mono: var(--sbus-font-mono);
`;

/** Single-source global stylesheet injected onto `:root` at app bootstrap. */
export const ROOT_TOKENS_CSS = `
:root {
  color-scheme: light dark;
${TOKEN_DECLARATIONS}
}
:root[data-theme="light"] { color-scheme: light; --sbus-color-scheme: light; }
:root[data-theme="dark"] { color-scheme: dark; --sbus-color-scheme: dark; }
`;

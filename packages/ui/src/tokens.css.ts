// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Single-source light + dark design tokens inheriting directly from `stagebus/ui/styles`'s
 * `SBUS_ROOT_TOKENS_CSS` (`--sbus-*`), with `--sm-*` aliased downstream so StageManifest
 * and all `stagebus` tools share one cohesive High-Contrast MKR Copper visual identity
 * across bright warehouse desktops and dim live-venue tablets.
 */

import { SBUS_COMFORTABLE_DENSITY_CSS, SBUS_ROOT_TOKENS_CSS } from 'stagebus/ui/styles';

const SM_TOKEN_ALIASES = `
  --sbus-color-scheme: light dark;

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
  --sm-accent-fill: light-dark(var(--sbus-accent), var(--sbus-accent-bright));
  --sm-accent-fill-hover: light-dark(var(--sbus-accent-hover), #de9d67);
  --sm-accent-bg: var(--sbus-accent-bg);
  --sm-accent-text: light-dark(var(--sbus-text-on-accent), #15181c);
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
${SBUS_ROOT_TOKENS_CSS}
${SBUS_COMFORTABLE_DENSITY_CSS}
:root {
  color-scheme: light dark;
${SM_TOKEN_ALIASES}
}
:root[data-theme="light"] { color-scheme: light; --sbus-color-scheme: light; }
:root[data-theme="dark"] { color-scheme: dark; --sbus-color-scheme: dark; }
`;

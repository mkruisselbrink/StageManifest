// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * CLI wrapper around `stagebus/doc-tools` (`runSliceScreenshotCli`) for 1:1 visual
 * inspection of dense Retina CUJ screenshots.
 *
 * Usage:
 *   node .agents/skills/cuj-visual-review/scripts/slice-screenshot.mjs <input.png> <out-dir> \
 *     [--trim-sidebar <px>] [--band-height <px>] [--overlap <px>] [--crop x,y,w,h]
 */

import { runSliceScreenshotCli } from 'stagebus/doc-tools';

const outputs = runSliceScreenshotCli(process.argv.slice(2));
for (const out of outputs) {
  console.log(`${out.path} (${out.cw}x${out.ch} at ${out.cx},${out.cy})`);
}

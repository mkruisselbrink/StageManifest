// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Ambient `HTMLElementEventMap` augmentation for composed `sm-*` custom events
 * dispatched across `@stagemanifest/ui` and `@stagemanifest/app`.
 */

import type { SmEventMap } from './events.js';

declare global {
  interface HTMLElementEventMap extends Omit<SmEventMap, 'sm-toast'> {
    'sm-toast': SmEventMap['sm-toast'];
  }
}

export {};

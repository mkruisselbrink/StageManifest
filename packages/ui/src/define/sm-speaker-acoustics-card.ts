// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sm-speaker-acoustics-card>`. */

import 'stagebus/define/sbus-speaker-acoustics-card';
import { SmSpeakerAcousticsCard } from '../sm-speaker-acoustics-card.js';

export { SmSpeakerAcousticsCard };

/** Idempotently registers `<sm-speaker-acoustics-card>` in `customElements`. */
export function defineSmSpeakerAcousticsCard(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sm-speaker-acoustics-card')) {
    customElements.define('sm-speaker-acoustics-card', SmSpeakerAcousticsCard);
  }
}

defineSmSpeakerAcousticsCard();

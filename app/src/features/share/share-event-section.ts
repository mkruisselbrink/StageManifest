// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Read-only Event / Single-Act Advancing renderer for `<sm-share-view>`
 * delegating Stage Plot SVG (`<img src="blob:...">`), AC Power Schedule,
 * Patch List, and Pack List rendering to `renderSharedEmbeddedAdvancing`.
 */

import type { ShareLinkScope } from '@stagemanifest/core';
import { type TemplateResult } from 'lit';
import type { SvgBlobUrlCache } from '../../shared/svg-blob-url.js';
import {
  renderSharedEmbeddedAdvancing,
  type SharedEmbeddedStagePayload,
} from './share-embedded-section.js';

/** Shape of `eventAdvancing` returned by `GET /api/share/:token`. */
export interface SharedEventAdvancingPayload {
  readonly event: {
    readonly id: string;
    readonly name: string;
    readonly venue: string;
    readonly startAt: string;
    readonly endAt: string;
    readonly status: string;
    readonly notes: string;
  };
  readonly singleActOnly: boolean;
  readonly embeddedStages: readonly SharedEmbeddedStagePayload[];
  readonly packList:
    | readonly {
        readonly modelName: string;
        readonly categoryName: string;
        readonly quantity: number;
        readonly notes: string;
      }[]
    | null;
}

/** Renders the Event / Single-Act Advancing sections for a public read-only share link. */
export function renderSharedEventAdvancing(p: {
  readonly data: SharedEventAdvancingPayload;
  readonly scope: ShareLinkScope;
  readonly selectedActId: string;
  readonly activeTab: 'stage-plot' | 'power' | 'patch' | 'pack';
  readonly embedColorMode: 'print_bw' | 'print_color';
  readonly svgCache: SvgBlobUrlCache;
  readonly onSelectAct: (actId: string) => void;
  readonly onSelectTab: (tab: 'stage-plot' | 'power' | 'patch' | 'pack') => void;
  readonly onEmbedColorMode: (mode: 'print_bw' | 'print_color') => void;
}): TemplateResult {
  const { data, scope } = p;
  const startDate = new Date(data.event.startAt).toLocaleDateString();
  const endDate = new Date(data.event.endAt).toLocaleDateString();
  const dateDisplay = startDate === endDate ? startDate : `${startDate} – ${endDate}`;

  return renderSharedEmbeddedAdvancing({
    eventName: data.event.name,
    stages: data.embeddedStages ?? [],
    scope,
    selectedActId: p.selectedActId,
    activeTab: p.activeTab,
    colorMode: p.embedColorMode,
    svgCache: p.svgCache,
    onSelectAct: p.onSelectAct,
    onSelectTab: p.onSelectTab,
    onColorMode: p.onEmbedColorMode,
    packList: data.packList,
    singleActOnly: data.singleActOnly,
    eventVenue: data.event.venue,
    dateDisplay,
    eventNotes: data.event.notes,
  });
}

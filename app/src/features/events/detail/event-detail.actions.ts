// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** API and file-I/O actions for `<sm-event-detail-view>` (line item removal, WSS import/export). */

import type { EmbeddedDocumentSummaryResponse } from '@stagemanifest/core';
import { requestPersistentStorage } from '@stagemanifest/pwa/client';
import type { AppStateStore } from '@stagemanifest/state';
import { downloadTextFile } from 'stagebus/utils';
import type { AdvancingActOption } from './sm-advancing-packet-modal.js';

/** Builds advancing act summaries from saved embedded exports. */
export function deriveAdvancingActs(
  embeddedDocs: readonly EmbeddedDocumentSummaryResponse[],
): readonly AdvancingActOption[] {
  const out: AdvancingActOption[] = [];
  const seen = new Set<string>();
  for (const doc of embeddedDocs) {
    for (const act of doc.derivedExports?.patchSheet?.acts ?? []) {
      const key = `${doc.id}::${act.actId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        id: act.actId,
        docId: doc.id,
        name:
          embeddedDocs.length > 1 && doc.label !== act.actName
            ? `${doc.label}: ${act.actName}`
            : act.actName,
        actKind: act.actKind === 'festival_base' ? 'festival_base' : 'act',
      });
    }
    for (const svg of doc.derivedExports?.plotSvgs ?? []) {
      const key = `${doc.id}::${svg.actId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        id: svg.actId,
        docId: doc.id,
        name:
          embeddedDocs.length > 1 && doc.label !== svg.actName
            ? `${doc.label}: ${svg.actName}`
            : svg.actName,
        actKind: 'act',
      });
    }
  }
  return out;
}

/** Pins or unpins an event's read-only venue bundle in offline storage and returns a toast message. */
export async function toggleEventOfflinePin(
  store: AppStateStore,
  eventId: string,
  currentlyPinned: boolean,
  cacheManuals: (urls: readonly string[]) => Promise<void>,
): Promise<{ readonly message: string; readonly variant: 'info' | 'success' }> {
  if (currentlyPinned) {
    await store.unpinEventOffline(eventId);
    return { message: 'Unpinned event from offline storage', variant: 'info' };
  }
  await requestPersistentStorage();
  await store.pinEventOffline(eventId, cacheManuals);
  return { message: 'Pinned read-only venue bundle offline', variant: 'success' };
}

/** Deletes an event line item and returns an error string on failure. */
export async function removeEventLineItem(
  store: AppStateStore,
  eventId: string,
  itemId: string,
): Promise<string | null> {
  try {
    await store.events.deleteEventItem(eventId, itemId);
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : 'Failed to remove item';
  }
}

/** Downloads an event's `.wss-project.json` speaker projection file. */
export async function exportEventWssFile(
  store: AppStateStore,
  eventId: string,
  eventName: string,
): Promise<void> {
  const res = await store.events.exportWssProject(eventId);
  downloadTextFile(
    res.json,
    `${eventName.replace(/\s+/g, '-') || 'event'}.wss-project.json`,
    'application/json',
  );
}

/** Imports speakers from a `.wss-project.json` file input into an event. */
export async function importEventWssFile(
  store: AppStateStore,
  eventId: string,
  e: Event,
): Promise<string | null> {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return null;
  await store.events.importWssProject(eventId, await file.text());
  return file.name;
}

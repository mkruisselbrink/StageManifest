// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Verifies StageManifest's WebSpeakerSim `.wss-project.json` export round-trip
 * compatibility, and optionally validates against a local `WebSoundTools` checkout
 * when `WEBSOUNDTOOLS_DIR` is set.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import {
  buildWssProjectFromEvent,
  parseWssProjectSpeakers,
  type ItemModel,
} from '@stagemanifest/core';

const sampleTop: ItemModel = {
  id: 'm-top',
  slug: 'ev-everse-8',
  name: 'EV Everse 8',
  modelNumber: 'EVERSE8',
  manufacturerId: null,
  categoryId: 'cat-spk',
  trackingMode: 'serialized',
  isContainer: false,
  isPublic: false,
  defaultReplacementCostCents: 79900,
  weightGrams: 7600,
  imageAttachmentId: null,
  wssBuiltinSpeakerId: 'builtin-top-8-90x70',
  specs: { schemaVersion: 1, role: 'main', custom: {} },
  ports: { schemaVersion: 1, items: [] },
  requirements: { schemaVersion: 1, items: [] },
  provides: { schemaVersion: 1, items: [] },
  providesInternally: { schemaVersion: 1, items: [] },
  enrichmentStatus: 'verified',
  archivedAt: null,
  notes: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const exported = buildWssProjectFromEvent(
  { id: 'evt-verify', name: 'WSS Verification Scene' },
  [{ model: sampleTop, quantity: 2, attachedSpeaker: null }],
  { includeMonitors: false, exportedAtIso: '2026-06-01T00:00:00.000Z' },
);

const reimported = parseWssProjectSpeakers(exported.json, [sampleTop]);
if (reimported.speakers.length !== 1 || reimported.speakers[0].activeCount !== 2) {
  process.stderr.write('WSS round-trip verification failed!\n');
  process.exit(1);
}

process.stdout.write(
  `WSS round-trip verified (${reimported.speakers[0].speakerId} ×${reimported.speakers[0].activeCount})\n`,
);

const wssDir = process.env.WEBSOUNDTOOLS_DIR;
if (wssDir && fs.existsSync(wssDir)) {
  const res = spawnSync('npm', ['test'], { cwd: wssDir, stdio: 'inherit' });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

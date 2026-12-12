// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared fixture seeder and sample `.wss-speaker.json` builder for the
 * automated CUJ verification & screenshot generator (`docs/scripts/capture-cujs.ts`).
 */

import { createId } from '@stagemanifest/core';
import { hashPassword, type DatabaseAdapter } from '@stagemanifest/server';

/** Builds a minimal valid PDF byte buffer for live manual upload verification. */
export function buildSampleManualPdf(): Buffer {
  return Buffer.from(
    '%PDF-1.4\n1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] >>endobj\ntrailer<< /Root 1 0 R >>\n%%EOF\n',
    'utf-8',
  );
}

/** Builds a minimal valid 1×1 PNG image buffer for live photo upload verification. */
export function buildSamplePng(): Buffer {
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  );
}

/** Builds a realistic `.wss-speaker.json` payload for live upload in CUJ-3. */
export function buildSampleWssSpeakerJson(): string {
  const frequenciesHz = [125, 250, 500, 1000, 2000, 4000, 8000];
  const polarAnglesDeg = [0, 15, 30, 45, 60, 75, 90, 120, 150, 180];
  const meridianAnglesDeg = [0, 45, 90];
  const attenuationDb: number[] = [];
  for (let f = 0; f < frequenciesHz.length; f++) {
    for (let m = 0; m < meridianAnglesDeg.length; m++) {
      for (let p = 0; p < polarAnglesDeg.length; p++) {
        const angle = polarAnglesDeg[p];
        const hfTight = 1 + f * 0.14;
        const db = angle === 0 ? 0 : -Math.min(28, Number(((angle / 50) * 6 * hfTight).toFixed(1)));
        attenuationDb.push(db);
      }
    }
  }
  return JSON.stringify({
    format: 'wss-speaker-v1',
    id: 'ev-everse-8',
    name: 'EV Everse 8 Powered Speaker',
    manufacturer: 'Electro-Voice',
    category: 'point-source',
    dimensionsMeters: { width: 0.275, height: 0.4, depth: 0.272 },
    acousticCenterOffset: { x: 0, y: 0, z: 0 },
    nominalDispersionDeg: { horizontal: 100, vertical: 100 },
    passbandHz: { low3dB: 60, high3dB: 18500 },
    sensitivity1W1mDbSpl: 95,
    maxContinuousSpl1mDb: 121,
    balloon: {
      frequenciesHz,
      symmetry: 'quadrant',
      polarAnglesDeg,
      meridianAnglesDeg,
      onAxisMagDb: [-3, -1, 0, 0, 0.5, 0, -1.5],
      onAxisPhaseRad: [0, 0, 0, 0, 0, 0, 0],
      attenuationDb,
    },
  });
}

/** Seeds realistic AV inventory, users, kits, issues, enrichment proposal, and overlapping events. */
export async function seedCujDatabase(db: DatabaseAdapter): Promise<void> {
  const now = new Date().toISOString();
  const adminPass = await hashPassword('admin-pass-123');
  const crewPass = await hashPassword('crew-pass-123');

  db.run(
    `INSERT INTO users (id, email, name, password_hash, role, created_at, updated_at) VALUES (?, ?, ?, ?, 'admin', ?, ?)`,
    createId(),
    'admin@stagemanifest.local',
    'Alex Rivera',
    adminPass,
    now,
    now,
  );
  db.run(
    `INSERT INTO users (id, email, name, password_hash, role, created_at, updated_at) VALUES (?, ?, ?, ?, 'crew', ?, ?)`,
    createId(),
    'crew@stagemanifest.local',
    'Jordan Crew',
    crewPass,
    now,
    now,
  );

  const micDefaultPorts = JSON.stringify({
    schemaVersion: 1,
    items: [
      {
        direction: 'out',
        connector: 'xlr-3m',
        signal: 'audio-analog-mic-line',
        count: 1,
        label: 'Mic Out',
      },
    ],
  });
  db.run(`INSERT INTO categories (id, slug, name, spec_schema_key, default_tracking_mode, default_ports_json, sort_order) VALUES
    ('cat-spk', 'speakers', 'Speakers', 'speaker', 'serialized', '{"schemaVersion":1,"items":[]}', 1),
    ('cat-mix', 'mixers', 'Mixers & Interfaces', 'mixer_interface', 'serialized', '{"schemaVersion":1,"items":[]}', 2),
    ('cat-mic', 'mics', 'Microphones', 'microphone', 'serialized', '${micDefaultPorts}', 3),
    ('cat-rf', 'wireless', 'Wireless Systems', 'wireless', 'serialized', '{"schemaVersion":1,"items":[]}', 4),
    ('cat-cab', 'cables', 'Cables', 'cable', 'bulk', '{"schemaVersion":1,"items":[]}', 5),
    ('cat-rack', 'racks', 'Racks & Cases', NULL, 'serialized', '{"schemaVersion":1,"items":[]}', 6),
    ('cat-cons', 'consumables', 'Consumables', NULL, 'consumable', '{"schemaVersion":1,"items":[]}', 7)`);

  db.run(`INSERT INTO manufacturers (id, slug, name, url, notes, created_at, updated_at) VALUES
    ('mfr-ev', 'ev', 'Electro-Voice', 'https://electrovoice.com', '', '${now}', '${now}'),
    ('mfr-ah', 'ah', 'Allen & Heath', 'https://allen-heath.com', '', '${now}', '${now}'),
    ('mfr-shure', 'shure', 'Shure', 'https://shure.com', '', '${now}', '${now}'),
    ('mfr-senn', 'sennheiser', 'Sennheiser', 'https://sennheiser.com', '', '${now}', '${now}'),
    ('mfr-gator', 'gator', 'Gator Cases', 'https://gatorcases.com', '', '${now}', '${now}')`);

  db.run(`INSERT INTO suppliers (id, name, url, contact_info, notes, created_at, updated_at) VALUES
    ('sup-sw', 'Sweetwater', 'https://sweetwater.com', 'sales@sweetwater.com', '', '${now}', '${now}')`);

  db.run(`INSERT INTO locations (id, name, parent_location_id, notes, created_at, updated_at) VALUES
    ('loc-shop', 'Main Warehouse', NULL, 'Primary gear room', '${now}', '${now}'),
    ('loc-shelf', 'Cable Bin A', 'loc-shop', 'XLR & snakes', '${now}', '${now}')`);

  const spkSpecs = JSON.stringify({
    schemaVersion: 1,
    custom: {},
    role: 'main',
    powered: true,
    coverage: '100° × 100°',
    maxSplDb: 121,
  });
  const spkReqs = JSON.stringify({
    schemaVersion: 1,
    items: [
      { kind: 'xlr-cable', quantity: 1 },
      { kind: 'speaker-stand', quantity: 1 },
    ],
  });
  const mixSpecs = JSON.stringify({
    schemaVersion: 1,
    custom: {},
    preampCount: 16,
    monoInputs: 16,
    stereoInputs: 3,
    outputCount: 14,
    usbCaptures: 32,
    usbPlaybacks: 32,
    recorderTracks: 16,
  });
  const mixPorts = JSON.stringify({
    schemaVersion: 1,
    items: [
      { direction: 'in', connector: 'xlr-3f', signal: 'audio-analog-mic-line', count: 16 },
      { direction: 'out', connector: 'xlr-3m', signal: 'audio-analog-mic-line', count: 12 },
      {
        direction: 'bidirectional',
        connector: 'ethercon-f',
        signal: 'audio-digital-slink',
        count: 1,
      },
    ],
  });
  const micSpecs = JSON.stringify({
    schemaVersion: 1,
    custom: {},
    micType: 'Dynamic',
    pickupPatterns: ['Cardioid'],
    formFactor: 'Handheld',
    phantomPowerRequired: false,
  });
  const rfSpecs = JSON.stringify({
    schemaVersion: 1,
    custom: {},
    wirelessType: 'mic-rx',
    systemFamily: 'Sennheiser EW-D',
    formFactor: 'Half-rack',
  });
  const xlr25Specs = JSON.stringify({
    schemaVersion: 1,
    custom: {},
    interconnect: {
      signalTypes: ['audio-analog-mic-line'],
      lengthFt: 25,
      lengthM: 7.62,
      endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
      endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
    },
  });
  const snakeSpecs = JSON.stringify({
    schemaVersion: 1,
    custom: {},
    interconnect: {
      signalTypes: ['audio-analog-mic-line'],
      lengthFt: 30,
      lengthM: 9.14,
      endA: {
        form: 'chassis',
        connectors: [
          { connectorType: 'xlr-3f', count: 6 },
          { connectorType: 'xlr-3m', count: 2 },
        ],
      },
      endB: {
        form: 'flying',
        connectors: [
          { connectorType: 'xlr-3m', count: 6 },
          { connectorType: 'xlr-3f', count: 2 },
        ],
      },
    },
  });
  db.run(`INSERT INTO item_models
    (id, slug, name, model_number, manufacturer_id, category_id, tracking_mode, is_container, default_replacement_cost_cents, weight_grams, specs_json, ports_json, requirements_json, provides_json, created_at, updated_at)
    VALUES
    ('mod-ev8', 'ev-everse-8', 'EV Everse 8 Powered Speaker', 'EVERSE8-US', 'mfr-ev', 'cat-spk', 'serialized', 0, 79900, 7600, '${spkSpecs}', '{"schemaVersion":1,"items":[]}', '${spkReqs}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}'),
    ('mod-ev8-bag', 'ev-everse-8-bag', 'EV Everse 8 Tote Bag', 'EVERSE8-TOTE', 'mfr-ev', 'cat-rack', 'serialized', 0, 8900, 900, '{"schemaVersion":1,"custom":{}}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}'),
    ('mod-sq5', 'ah-sq5', 'Allen & Heath SQ-5 Console', 'AH-SQ-5', 'mfr-ah', 'cat-mix', 'serialized', 0, 399900, 10500, '${mixSpecs}', '${mixPorts}', '{"schemaVersion":1,"items":[{"kind":"iec-c13-power","quantity":1}]}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}'),
    ('mod-sm58', 'shure-sm58', 'Shure SM58 Vocal Mic', 'SM58-LC', 'mfr-shure', 'cat-mic', 'serialized', 0, 9900, 298, '${micSpecs}', '{"schemaVersion":1,"items":[{"direction":"out","connector":"xlr-3m","signal":"audio-analog-mic-line","count":1}]}', '{"schemaVersion":1,"items":[{"kind":"xlr-cable","quantity":1},{"kind":"mic-stand","quantity":1}]}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}'),
    ('mod-ewd', 'senn-ewd-em', 'Sennheiser EW-D EM Receiver', 'EW-D EM', 'mfr-senn', 'cat-rf', 'serialized', 0, 59900, 1000, '${rfSpecs}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}'),
    ('mod-rack', 'gator-4u', 'Gator 4U Wireless Rack', 'GR-4S', 'mfr-gator', 'cat-rack', 'serialized', 1, 24900, 5400, '{"schemaVersion":1,"custom":{}}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}'),
    ('mod-xlr25', 'xlr-25ft', 'XLR Cable 25 ft', 'XLR-25', NULL, 'cat-cab', 'bulk', 0, 2800, 380, '${xlr25Specs}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}'),
    ('mod-snake', 'little-bro-6x2', 'Little Bro 6x2 30ft Snake', 'LB-6X2-30', NULL, 'cat-cab', 'serialized', 0, 18900, 3200, '${snakeSpecs}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}'),
    ('mod-gaff', 'gaffer-tape-2in', 'Black Gaffer Tape 2"', 'GAFF-2-BLK', NULL, 'cat-cons', 'consumable', 0, 1800, 450, '{"schemaVersion":1,"custom":{}}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}')`);

  db.run(`INSERT INTO asset_units
    (id, model_id, asset_tag, name, serial, order_number, purchase_date, parent_unit_id, mount_kind, home_location_id, purchase_cost_cents, supplier_id, spec_overrides_json, status, created_at, updated_at)
    VALUES
    ('u-ev1', 'mod-ev8', '00001', 'Everse 8 #1', 'EV8-24001', 'SW-2026-8841', '2026-02-14', NULL, NULL, 'loc-shop', 74900, 'sup-sw', '{"schemaVersion":1,"custom":{}}', 'available', '${now}', '${now}'),
    ('u-ev2', 'mod-ev8', '00002', 'Everse 8 #2', 'EV8-24002', NULL, NULL, NULL, NULL, 'loc-shop', 74900, 'sup-sw', '{"schemaVersion":1,"custom":{}}', 'available', '${now}', '${now}'),
    ('u-bag1', 'mod-ev8-bag', '00003', 'Everse 8 Bag #1', NULL, NULL, NULL, 'u-ev1', 'attached', NULL, 7900, 'sup-sw', '{"schemaVersion":1,"custom":{}}', 'available', '${now}', '${now}'),
    ('u-sq5', 'mod-sq5', '00005', 'FOH SQ-5', 'SQ5-8821', NULL, NULL, NULL, NULL, 'loc-shop', 379900, 'sup-sw', '{"schemaVersion":1,"custom":{}}', 'available', '${now}', '${now}'),
    ('u-rack', 'mod-rack', '00010', 'RF Rack A', 'GR4-101', NULL, NULL, NULL, NULL, 'loc-shop', 22900, 'sup-sw', '{"schemaVersion":1,"custom":{}}', 'available', '${now}', '${now}'),
    ('u-rf1', 'mod-ewd', '00011', 'EW-D Ch 1', 'EWD-101', NULL, NULL, 'u-rack', 'mounted', NULL, 57900, 'sup-sw', '{"schemaVersion":1,"custom":{},"band":"Q1-6","radioFrequencyRange":"470.2–526 MHz"}', 'available', '${now}', '${now}'),
    ('u-rf2', 'mod-ewd', '00012', 'EW-D Ch 2', 'EWD-102', NULL, NULL, 'u-rack', 'mounted', NULL, 57900, 'sup-sw', '{"schemaVersion":1,"custom":{},"band":"R1-6","radioFrequencyRange":"520–576 MHz"}', 'needs_repair', '${now}', '${now}'),
    ('u-sm58', 'mod-sm58', '00020', 'SM58 #1', 'SM-001', NULL, NULL, NULL, NULL, 'loc-shop', 9900, 'sup-sw', '{"schemaVersion":1,"custom":{}}', 'available', '${now}', '${now}'),
    ('u-snake', 'mod-snake', '00030', 'Stage Snake A', 'LB-01', NULL, NULL, NULL, NULL, 'loc-shelf', 18900, 'sup-sw', '{"schemaVersion":1,"custom":{}}', 'available', '${now}', '${now}')`);

  db.run(`INSERT INTO bulk_stock (id, model_id, location_id, container_unit_id, quantity, notes, updated_at) VALUES
    ('bs-xlr-shop', 'mod-xlr25', 'loc-shelf', NULL, 12, 'Coiled in bin A', '${now}'),
    ('bs-xlr-rack', 'mod-xlr25', NULL, 'u-rack', 4, 'Spare patch cables in rack drawer', '${now}'),
    ('bs-gaff-shop', 'mod-gaff', 'loc-shelf', NULL, 10, 'Shelf 2 tape bin', '${now}')`);

  db.run(`INSERT INTO kits (id, slug, name, description, created_at, updated_at) VALUES
    ('kit-acoustic', 'small-acoustic-pa', 'Small Acoustic PA', 'Pair of Everse 8s + SQ-5 + XLRs', '${now}', '${now}')`);
  db.run(`INSERT INTO kit_items (id, kit_id, model_id, pinned_unit_id, quantity, notes) VALUES
    ('ki-1', 'kit-acoustic', 'mod-ev8', NULL, 2, 'Mains'),
    ('ki-2', 'kit-acoustic', 'mod-sq5', 'u-sq5', 1, 'FOH'),
    ('ki-3', 'kit-acoustic', 'mod-xlr25', NULL, 4, 'Main + mic runs')`);

  db.run(`INSERT INTO unit_issues (id, unit_id, title, description, severity, status, created_at) VALUES
    ('iss-1', 'u-rf2', 'Loose BNC antenna jack', 'Intermittent RF drop on Antenna B', 'blocking', 'open', '${now}')`);

  db.run(`INSERT INTO enrichment_proposals
    (id, model_id, base_updated_at, proposed_specs_json, proposed_ports_json, proposed_weight_grams, source_summary, status, created_at)
    VALUES
    ('prop-1', 'mod-sm58', '${now}', '{"schemaVersion":1,"custom":{},"frequencyResponse":"50 Hz – 15 kHz"}', '${micDefaultPorts}', 298, 'Shure SM58 official datasheet PDF', 'pending', '${now}'),
    ('prop-2', 'mod-sq5', '${now}', '{"schemaVersion":1,"custom":{"firmwareVersion":"1.5.10"}}', NULL, 10500, 'Allen & Heath SQ-5 firmware release notes', 'pending', '${now}')`);

  db.run(`INSERT INTO events (id, name, event_kind, venue, address, client, contact_name, contact_phone, crew_notes, start_at, end_at, status, created_at, updated_at) VALUES
    ('evt-gala', 'Civic Center Summer Gala', 'gig', 'Civic Center Ballroom', '400 Main Plaza', 'City Arts Foundation', 'Maya Lin', '555-0142', 'Load-in via South Dock at 14:00; house provides speaker stands.', '2026-07-18T17:00:00.000Z', '2026-07-19T05:00:00.000Z', 'planned', '${now}', '${now}'),
    ('evt-jazz', 'Courtyard Jazz Quartet', 'gig', 'Botanical Gardens', '1200 Park Ave', 'Friends of Jazz', 'Sam Carter', '555-0188', 'Acoustic set on terrace.', '2026-07-18T19:00:00.000Z', '2026-07-19T02:00:00.000Z', 'planned', '${now}', '${now}')`);

  db.run(`INSERT INTO event_items (id, event_id, model_id, quantity, source, created_at) VALUES
    ('ei-1', 'evt-gala', 'mod-ev8', 2, 'manual', '${now}'),
    ('ei-2', 'evt-gala', 'mod-sq5', 1, 'manual', '${now}'),
    ('ei-3', 'evt-gala', 'mod-xlr25', 2, 'manual', '${now}'),
    ('ei-4', 'evt-gala', 'mod-rack', 1, 'manual', '${now}'),
    ('ei-gaff', 'evt-gala', 'mod-gaff', 2, 'manual', '${now}'),
    ('ei-5', 'evt-jazz', 'mod-sq5', 1, 'manual', '${now}'),
    ('ei-6', 'evt-jazz', 'mod-ewd', 1, 'manual', '${now}')`);

  // Pin RF Rack A on Civic Center Gala so container child exclusions & affected upcoming event on u-rf2 are active
  db.run(`INSERT INTO event_unit_assignments (id, event_id, event_item_id, unit_id, binding_mode) VALUES
    ('eua-rack', 'evt-gala', 'ei-4', 'u-rack', 'pinned'),
    ('eua-rf2', 'evt-jazz', 'ei-6', 'u-rf2', 'pinned')`);
}

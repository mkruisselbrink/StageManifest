// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests for taxonomy hierarchy (location merge reparenting and cycle detection),
 * model tracking-mode lock, unit delete dependency guards, nested unit location inheritance,
 * and maintenance issue ↔ unit status synchronization.
 */

import { describe, expect, it } from 'vitest';
import { dispatch, useTestServer } from './test-fixtures.js';

const setupServer = useTestServer('sm-tax-cat-');

describe('Taxonomy, catalog & maintenance issue invariants', () => {
  it('reparents child locations safely on Merge & Delete (including parent -> descendant) and rejects reparent cycles', async () => {
    const { handle, adminHeaders } = await setupServer();

    const warehouse = (
      await dispatch(handle, 'POST', '/api/locations', {
        headers: adminHeaders,
        json: { name: 'Main Warehouse' },
      })
    ).json<{ location: { id: string } }>().location;
    const binA = (
      await dispatch(handle, 'POST', '/api/locations', {
        headers: adminHeaders,
        json: { name: 'Cable Bin A', parentLocationId: warehouse.id },
      })
    ).json<{ location: { id: string } }>().location;
    const binB = (
      await dispatch(handle, 'POST', '/api/locations', {
        headers: adminHeaders,
        json: { name: 'Cable Bin B', parentLocationId: warehouse.id },
      })
    ).json<{ location: { id: string } }>().location;
    const subBin = (
      await dispatch(handle, 'POST', '/api/locations', {
        headers: adminHeaders,
        json: { name: 'Sub Bin', parentLocationId: binA.id },
      })
    ).json<{ location: { id: string } }>().location;

    // Multi-hop cycle (warehouse -> binA -> subBin, then warehouse.parent = subBin) rejected
    const cycleRes = await dispatch(handle, 'PATCH', `/api/locations/${warehouse.id}`, {
      headers: adminHeaders,
      json: { parentLocationId: subBin.id },
    });
    expect(cycleRes.status).toBe(400);
    expect(cycleRes.json<{ error: { code: string } }>().error.code).toBe('cycle_detected');

    // Delete parent warehouse merging into its child binA -> must NOT throw FK or create cycle
    const delRes = await dispatch(
      handle,
      'DELETE',
      `/api/locations/${warehouse.id}?mergeBulkIntoLocationId=${encodeURIComponent(binA.id)}`,
      { headers: adminHeaders },
    );
    expect(delRes.status).toBe(204);

    const locs = (await dispatch(handle, 'GET', '/api/locations', { headers: adminHeaders })).json<{
      locations: Array<{ id: string; parentLocationId: string | null }>;
    }>().locations;
    expect(locs.find((l) => l.id === warehouse.id)).toBeUndefined();
    expect(locs.find((l) => l.id === binA.id)?.parentLocationId).toBeNull();
    expect(locs.find((l) => l.id === binB.id)?.parentLocationId).toBeNull();
  });

  it('locks model trackingMode once units exist, clears nested unit homeLocationId, and enforces unit delete guards', async () => {
    const { handle, adminHeaders } = await setupServer();

    const locA = (
      await dispatch(handle, 'POST', '/api/locations', {
        headers: adminHeaders,
        json: { name: 'Warehouse A' },
      })
    ).json<{ location: { id: string } }>().location.id;
    const locB = (
      await dispatch(handle, 'POST', '/api/locations', {
        headers: adminHeaders,
        json: { name: 'Warehouse B' },
      })
    ).json<{ location: { id: string } }>().location.id;
    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Cases' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const rackModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: '4U Rack', categoryId: catId, isContainer: true },
      })
    ).json<{ model: { id: string } }>().model.id;
    const rxModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'Wireless RX', categoryId: catId },
      })
    ).json<{ model: { id: string } }>().model.id;
    const cableModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: '25ft XLR', categoryId: catId, trackingMode: 'bulk' },
      })
    ).json<{ model: { id: string } }>().model.id;

    const rackId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: rackModelId, assetTag: '00010', homeLocationId: locA },
      })
    ).json<{ unit: { id: string } }>().unit.id;

    // Tracking mode locked once units exist
    const lockRes = await dispatch(handle, 'PATCH', `/api/models/${rackModelId}`, {
      headers: adminHeaders,
      json: { trackingMode: 'bulk' },
    });
    expect(lockRes.status).toBe(409);
    expect(lockRes.json<{ error: { code: string } }>().error.code).toBe('tracking_mode_locked');

    // Nested unit clears homeLocationId and is found via parent container location filter
    const childUnit = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: {
          modelId: rxModelId,
          assetTag: '00011',
          parentUnitId: rackId,
          mountKind: 'mounted',
          homeLocationId: locB,
        },
      })
    ).json<{ unit: { id: string; homeLocationId: string | null } }>().unit;
    expect(childUnit.homeLocationId).toBeNull();

    const byLocA = (
      await dispatch(handle, 'GET', `/api/units?locationId=${locA}`, { headers: adminHeaders })
    ).json<{ units: Array<{ id: string }> }>().units;
    expect(byLocA.map((u) => u.id)).toContain(childUnit.id);

    // Container holding bulk stock cannot be deleted (409)
    expect(
      (
        await dispatch(handle, 'PUT', '/api/bulk-stock', {
          headers: adminHeaders,
          json: { modelId: cableModelId, containerUnitId: rackId, quantity: 4 },
        })
      ).status,
    ).toBe(200);
    expect(
      (await dispatch(handle, 'DELETE', `/api/units/${rackId}`, { headers: adminHeaders })).status,
    ).toBe(409);

    // Unit referenced as replacement_unit_id in a container override returns 409 in_use
    const spareRxId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: rxModelId, assetTag: '00012' },
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const evId = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Swap Show',
          startAt: '2026-09-01T18:00:00.000Z',
          endAt: '2026-09-01T23:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;
    await dispatch(handle, 'POST', `/api/events/${evId}/items`, {
      headers: adminHeaders,
      json: { modelId: rackModelId, quantity: 1, pinnedUnitId: rackId },
    });
    expect(
      (
        await dispatch(handle, 'PUT', `/api/events/${evId}/container-overrides`, {
          headers: adminHeaders,
          json: {
            containerUnitId: rackId,
            targetUnitId: childUnit.id,
            action: 'swap',
            replacementUnitId: spareRxId,
          },
        })
      ).status,
    ).toBe(200);
    const delReplaced = await dispatch(handle, 'DELETE', `/api/units/${spareRxId}`, {
      headers: adminHeaders,
    });
    expect(delReplaced.status).toBe(409);
    expect(delReplaced.json<{ error: { code: string } }>().error.code).toBe('in_use');

    // Deleting an unreferenced unit also cleans up its attachment rows
    const disposableId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: rxModelId },
      })
    ).json<{ unit: { id: string } }>().unit.id;
    handle.db.run(
      `INSERT INTO attachments (id, entity_type, entity_id, kind, filename, mime_type, byte_size, sha256, storage_path, created_at)
       VALUES ('att-u-del', 'unit', ?, 'photo', 'p.jpg', 'image/jpeg', 5, 'aa', 'p.jpg', ?)`,
      disposableId,
      new Date().toISOString(),
    );
    expect(
      (await dispatch(handle, 'DELETE', `/api/units/${disposableId}`, { headers: adminHeaders }))
        .status,
    ).toBe(204);
    expect(
      handle.db.get<{ c: number }>(
        'SELECT COUNT(*) AS c FROM attachments WHERE id = ?',
        'att-u-del',
      )?.c,
    ).toBe(0);
  });

  it('syncs unit status on blocking issue open/resolve/reopen while leaving retired units untouched', async () => {
    const { handle, adminHeaders } = await setupServer();

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Mics' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const modelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'KSM9', categoryId: catId },
      })
    ).json<{ model: { id: string } }>().model.id;
    const activeMicId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId, status: 'available' },
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const retiredMicId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId, status: 'retired' },
      })
    ).json<{ unit: { id: string } }>().unit.id;

    // Blocking issue on retired unit must NOT overwrite retired -> needs_repair
    await dispatch(handle, 'POST', '/api/issues', {
      headers: adminHeaders,
      json: { unitId: retiredMicId, severity: 'blocking', title: 'Dead capsule' },
    });
    expect(
      (
        await dispatch(handle, 'GET', `/api/units/${retiredMicId}`, { headers: adminHeaders })
      ).json<{
        unit: { status: string };
      }>().unit.status,
    ).toBe('retired');

    // Open blocking issue -> needs_repair; resolve with markUnitAvailable -> available; reopen -> needs_repair
    const issueId = (
      await dispatch(handle, 'POST', '/api/issues', {
        headers: adminHeaders,
        json: { unitId: activeMicId, severity: 'blocking', title: 'Loose capsule' },
      })
    ).json<{ issue: { id: string } }>().issue.id;
    expect(
      (await dispatch(handle, 'GET', `/api/units/${activeMicId}`, { headers: adminHeaders })).json<{
        unit: { status: string };
      }>().unit.status,
    ).toBe('needs_repair');

    const resolved = await dispatch(handle, 'PATCH', `/api/issues/${issueId}`, {
      headers: adminHeaders,
      json: { status: 'resolved', resolutionNotes: 'Replaced capsule', markUnitAvailable: true },
    });
    expect(resolved.status).toBe(200);
    expect(
      (await dispatch(handle, 'GET', `/api/units/${activeMicId}`, { headers: adminHeaders })).json<{
        unit: { status: string };
      }>().unit.status,
    ).toBe('available');

    await dispatch(handle, 'PATCH', `/api/issues/${issueId}`, {
      headers: adminHeaders,
      json: { status: 'open' },
    });
    expect(
      (await dispatch(handle, 'GET', `/api/units/${activeMicId}`, { headers: adminHeaders })).json<{
        unit: { status: string };
      }>().unit.status,
    ).toBe('needs_repair');
  });

  it('auto-populates category defaultPorts from spec schema, seeds newly created models, and isolates edits', async () => {
    const { handle, adminHeaders } = await setupServer();

    // Creating a Microphone category auto-populates starter XLR-3M Output default port
    const micCat = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Microphones', specSchemaKey: 'microphone' },
      })
    ).json<{
      category: {
        id: string;
        defaultPorts: {
          schemaVersion: number;
          items: Array<{ connector: string; direction: string; label?: string }>;
        };
      };
    }>().category;
    expect(micCat.defaultPorts.items).toHaveLength(1);
    expect(micCat.defaultPorts.items[0]).toMatchObject({
      direction: 'out',
      connector: 'xlr-3m',
      label: 'Mic Out',
    });

    // Creating a model without explicit ports inherits the category's defaultPorts
    const sm57 = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'Shure SM57', categoryId: micCat.id },
      })
    ).json<{
      model: { id: string; ports: { items: Array<{ connector: string; label?: string }> } };
    }>().model;
    expect(sm57.ports.items).toHaveLength(1);
    expect(sm57.ports.items[0]).toMatchObject({ connector: 'xlr-3m', label: 'Mic Out' });

    // Customizing category defaultPorts applies to subsequent models without mutating SM57
    const updatedCat = (
      await dispatch(handle, 'PATCH', `/api/categories/${micCat.id}`, {
        headers: adminHeaders,
        json: {
          defaultPorts: {
            schemaVersion: 1,
            items: [
              {
                direction: 'out',
                connector: 'ta3-m',
                signal: 'audio-analog-mic-line',
                count: 1,
                label: 'Mini-XLR Out',
              },
            ],
          },
        },
      })
    ).json<{ category: { defaultPorts: { items: Array<{ connector: string }> } } }>().category;
    expect(updatedCat.defaultPorts.items[0]?.connector).toBe('ta3-m');

    const audix = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'Audix M1280B', categoryId: micCat.id },
      })
    ).json<{ model: { ports: { items: Array<{ connector: string }> } } }>().model;
    expect(audix.ports.items[0]?.connector).toBe('ta3-m');

    const sm57After = (
      await dispatch(handle, 'GET', `/api/models/${sm57.id}`, { headers: adminHeaders })
    ).json<{ model: { ports: { items: Array<{ connector: string }> } } }>().model;
    expect(sm57After.ports.items[0]?.connector).toBe('xlr-3m');

    // Explicit empty ports array on POST /api/models overrides category defaults
    const usbMic = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: {
          name: 'USB Desk Mic',
          categoryId: micCat.id,
          ports: { schemaVersion: 1, items: [] },
        },
      })
    ).json<{ model: { id: string; ports: { items: unknown[] } } }>().model;
    expect(usbMic.ports.items).toEqual([]);

    // Applying category defaultPorts fills only models with 0 ports (usbMic), leaving sm57 & audix untouched
    const applyRes = await dispatch(
      handle,
      'POST',
      `/api/categories/${micCat.id}/apply-default-ports`,
      { headers: adminHeaders },
    );
    expect(applyRes.status).toBe(200);
    expect(applyRes.json<{ updatedCount: number }>().updatedCount).toBe(1);

    const usbMicAfter = (
      await dispatch(handle, 'GET', `/api/models/${usbMic.id}`, { headers: adminHeaders })
    ).json<{ model: { ports: { items: Array<{ connector: string }> } } }>().model;
    expect(usbMicAfter.ports.items[0]?.connector).toBe('ta3-m');

    const sm57StillUnchanged = (
      await dispatch(handle, 'GET', `/api/models/${sm57.id}`, { headers: adminHeaders })
    ).json<{ model: { ports: { items: Array<{ connector: string }> } } }>().model;
    expect(sm57StillUnchanged.ports.items[0]?.connector).toBe('xlr-3m');

    // Re-running is idempotent (0 models left without ports)
    const applyAgain = await dispatch(
      handle,
      'POST',
      `/api/categories/${micCat.id}/apply-default-ports`,
      { headers: adminHeaders },
    );
    expect(applyAgain.json<{ updatedCount: number }>().updatedCount).toBe(0);
  });
});

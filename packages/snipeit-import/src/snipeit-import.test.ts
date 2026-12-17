// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { buildSyntheticSnipeItZip, buildTestZip } from './fixtures/synthetic-snipeit.js';
import { parseMysqlDump } from './mysql-dump-parser.js';
import { parseSnipeItBackupZip } from './snipeit-mapper.js';
import { readZipEntries } from './zip-reader.js';

describe('zero-dep ZIP reader & MySQL dump parser', () => {
  it('rejects encrypted/password-protected ZIP archives clearly', async () => {
    const encryptedZip = buildTestZip([
      { name: 'secret.sql', data: new Uint8Array([1, 2, 3]), encrypted: true },
    ]);
    await expect(readZipEntries(encryptedZip)).rejects.toThrow(/Encrypted\/password-protected/);
  });

  it('enforces maxTotalBytes cap on extraction', async () => {
    const zip = buildTestZip([{ name: 'big.txt', data: new Uint8Array(1024) }]);
    await expect(readZipEntries(zip, { maxTotalBytes: 100 })).rejects.toThrow(/size cap/);
  });

  it('decodes MySQL string escapes, NULLs, DEFAULT clauses in CREATE TABLE, and multi-row inserts cleanly', () => {
    const sql = `
CREATE TABLE \`t\` (\`id\` int, \`tag\` varchar(191) DEFAULT NULL, \`txt\` text, \`num\` decimal(10,2) DEFAULT NULL) ENGINE=InnoDB;
INSERT INTO \`t\` VALUES
(1,'001','O\\'Reilly\\\\Path\\nLine2',12.50),
(2,NULL,NULL,NULL),
(3,'003','Parens (a, b) and ; inside',0);
`;
    const tables = parseMysqlDump(sql);
    const rows = tables.get('t')?.rows ?? [];
    expect(rows).toHaveLength(3);
    expect(rows[0].tag).toBe('001');
    expect(rows[0].txt).toBe("O'Reilly\\Path\nLine2");
    expect(rows[0].num).toBe('12.50');
    expect(rows[1].txt).toBeNull();
    expect(rows[2].txt).toBe('Parens (a, b) and ; inside');
  });
});

describe('parseSnipeItBackupZip (synthetic fixture lossless verification)', () => {
  it('migrates all entities with exact per-table row accounting, spec hoisting, containment, and sensitive logs', async () => {
    const zip = buildSyntheticSnipeItZip();
    const plan = await parseSnipeItBackupZip(zip, { nowIso: '2026-06-01T00:00:00.000Z' });

    // Every accounted table satisfies imported + softDeleted + intentionallySkipped === totalRows
    for (const row of plan.tableAccounting) {
      expect(row.imported + row.softDeleted + row.intentionallySkipped).toBe(row.totalRows);
    }

    // Categories consolidated (2 Cables -> 1)
    expect(plan.categories.filter((c) => c.slug === 'cables')).toHaveLength(1);

    // 4 asset models + 1 accessory bulk model + 1 component model = 6 models
    expect(plan.models).toHaveLength(6);

    // Unanimous per-asset `_snipeit_form_factor_3 = 'Half-rack'` hoisted to EW-D EM model,
    // while differing bands (Q1-6 vs R1-6) stay on per-unit specOverrides!
    const ewdModel = plan.models.find((m) => m.name === 'EW-D EM Receiver')!;
    expect(ewdModel.specs.wirelessType).toBe('mic-rx');
    expect(ewdModel.specs.formFactor).toBe('Half-rack');
    expect(ewdModel.specs.band).toBeUndefined();

    const u114 = plan.units.find((u) => u.assetTag === '00114')!;
    const u115 = plan.units.find((u) => u.assetTag === '00115')!;
    expect(u114.specOverrides.band).toBe('Q1-6');
    expect(u115.specOverrides.band).toBe('R1-6');

    // Containment: 00114 & 00115 mounted in 02030 Gator 3U Rack Case
    const rack = plan.units.find((u) => u.assetTag === '02030')!;
    expect(u114.parentUnitId).toBe(rack.id);
    expect(u114.mountKind).toBe('mounted');
    expect(u115.parentUnitId).toBe(rack.id);

    // Component `Everse 8 Bag` attached as child of EV Everse 8 (00500)
    const everse8 = plan.units.find((u) => u.assetTag === '00500')!;
    const bag = plan.units.find((u) => u.assetTag === 'COMP-1')!;
    expect(bag.parentUnitId).toBe(everse8.id);
    expect(bag.mountKind).toBe('attached');

    // Subwoofer role heuristic inferred (P10)
    const subModel = plan.models.find((m) => m.name.includes('EKX-18SP'))!;
    expect(subModel.specs.role).toBe('sub');

    // Bulk XLR accessory -> bulk_stock + provides xlr-cable
    const xlrModel = plan.models.find((m) => m.name === '25ft XLR Cable')!;
    expect(xlrModel.trackingMode).toBe('bulk');
    expect(xlrModel.provides.items).toEqual([{ kind: 'xlr-cable', capacity: 1 }]);
    expect(plan.bulkStock.find((b) => b.modelId === xlrModel.id)?.quantity).toBe(4);

    // Kit imported with 1 Everse 8 + 2 XLR cables
    expect(plan.kits).toHaveLength(1);
    expect(plan.kitItems).toHaveLength(2);

    // Maintenances -> unit_issues (Repair -> warning/open, Calibration -> info/resolved)
    expect(plan.issues).toHaveLength(2);
    expect(plan.issues.find((i) => i.title === 'Loose BNC connector')?.severity).toBe('warning');
    expect(plan.issues.find((i) => i.title === 'Annual check')?.status).toBe('resolved');

    // Action logs -> activity_logs with legacyActorName and sensitive cost diff separated (P3, N11)
    expect(plan.activityLogs).toHaveLength(4);
    const priceLog = plan.activityLogs.find((l) => l.summary === 'Updated price')!;
    expect(priceLog.details.legacyActorName).toBe('Alex Engineer');
    expect(priceLog.sensitiveDetails).not.toBeNull();

    // Attachments: 1 model photo + 1 unit photo + 1 model manual PDF + 1 unit receipt PDF
    expect(plan.attachments).toHaveLength(4);
    const manual = plan.attachments.find((a) => a.attachment.filename === 'everse8-manual.pdf');
    expect(manual?.attachment.entityType).toBe('model');
    expect(manual?.attachment.kind).toBe('manual_pdf');
    expect(manual?.attachment.mimeType).toBe('application/pdf');
    const receipt = plan.attachments.find((a) => a.attachment.filename === 'ord-2-receipt.pdf');
    expect(receipt?.attachment.entityType).toBe('unit');
    expect(receipt?.attachment.kind).toBe('receipt');
  });

  it('seeds imported models with default Physical I/O Ports from their category', async () => {
    const sql = `
CREATE TABLE \`categories\` (\`id\` int, \`name\` varchar(191), \`category_type\` varchar(191), \`deleted_at\` timestamp NULL) ENGINE=InnoDB;
INSERT INTO \`categories\` VALUES (1,'Microphones','asset',NULL),(2,'Speakers','asset',NULL);
CREATE TABLE \`models\` (\`id\` int, \`name\` varchar(191), \`model_number\` varchar(191), \`manufacturer_id\` int, \`category_id\` int, \`image\` varchar(191), \`notes\` text, \`deleted_at\` timestamp NULL) ENGINE=InnoDB;
INSERT INTO \`models\` VALUES (10,'Shure SM58','SM58',NULL,1,NULL,'',NULL),(11,'EV Everse 8','EVERSE8',NULL,2,NULL,'',NULL);
`;
    const zip = buildTestZip([{ name: 'backup.sql', data: new TextEncoder().encode(sql) }]);
    const plan = await parseSnipeItBackupZip(zip, { nowIso: '2026-06-01T00:00:00.000Z' });

    const micCat = plan.categories.find((c) => c.slug === 'microphones')!;
    expect(micCat.defaultPorts.items).toHaveLength(1);
    expect(micCat.defaultPorts.items[0]).toMatchObject({
      direction: 'out',
      connector: 'xlr-3m',
      label: 'Mic Out',
    });

    // Category retains defaultPorts as a UI pre-fill, while imported models are not blindly stamped.
    const sm58 = plan.models.find((m) => m.name === 'Shure SM58')!;
    expect(sm58.ports.items).toEqual([]);

    const everse8 = plan.models.find((m) => m.name === 'EV Everse 8')!;
    expect(everse8.ports.items).toEqual([]);
  });

  it('classifies uploaded polar plots, frequency response PNGs, and .gll files into dedicated attachment kinds', async () => {
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const gllBytes = new Uint8Array([0x45, 0x47, 0x4c, 0x4c, 0x01, 0x00, 0x00, 0x00]);
    const sql = `
CREATE TABLE \`categories\` (\`id\` int, \`name\` varchar(191), \`category_type\` varchar(191), \`deleted_at\` timestamp NULL) ENGINE=InnoDB;
INSERT INTO \`categories\` VALUES (1,'Microphones','asset',NULL);
CREATE TABLE \`models\` (\`id\` int, \`name\` varchar(191), \`model_number\` varchar(191), \`manufacturer_id\` int, \`category_id\` int, \`image\` varchar(191), \`notes\` text, \`deleted_at\` timestamp NULL) ENGINE=InnoDB;
INSERT INTO \`models\` VALUES (10,'Shure SM58','SM58',NULL,1,NULL,'',NULL);
CREATE TABLE \`action_logs\` (\`id\` int, \`action_type\` varchar(191), \`item_type\` varchar(191), \`item_id\` int, \`filename\` varchar(191), \`note\` text, \`created_at\` timestamp NULL, \`deleted_at\` timestamp NULL) ENGINE=InnoDB;
INSERT INTO \`action_logs\` VALUES
  (1,'uploaded','App\\\\Models\\\\AssetModel',10,'sm58-polar-pattern.png','','2026-01-01 00:00:00',NULL),
  (2,'uploaded','App\\\\Models\\\\AssetModel',10,'sm58-frequency-response.png','','2026-01-01 00:00:01',NULL),
  (3,'uploaded','App\\\\Models\\\\AssetModel',10,'tt12a.gll','','2026-01-01 00:00:02',NULL);
`;
    const zip = buildTestZip([
      { name: 'backup.sql', data: new TextEncoder().encode(sql) },
      { name: 'private_uploads/assetmodels/sm58-polar-pattern.png', data: pngBytes },
      { name: 'private_uploads/assetmodels/sm58-frequency-response.png', data: pngBytes },
      { name: 'private_uploads/assetmodels/tt12a.gll', data: gllBytes },
    ]);
    const plan = await parseSnipeItBackupZip(zip, { nowIso: '2026-06-01T00:00:00.000Z' });
    const byName = new Map(plan.attachments.map((a) => [a.attachment.filename, a.attachment.kind]));
    expect(byName.get('sm58-polar-pattern.png')).toBe('polar_pattern_chart');
    expect(byName.get('sm58-frequency-response.png')).toBe('frequency_response_chart');
    expect(byName.get('tt12a.gll')).toBe('gll_data');
  });
});

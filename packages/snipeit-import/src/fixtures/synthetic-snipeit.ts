// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Synthetic Snipe-IT backup `.zip` builder for CI unit & verification tests.
 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/** Builds a minimal valid stored (method 0) ZIP archive from `{ name, data, encrypted? }` entries. */
export function buildTestZip(
  files: readonly {
    readonly name: string;
    readonly data: Uint8Array;
    readonly encrypted?: boolean;
  }[],
): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const cdParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const crc = crc32(file.data);
    const flags = file.encrypted ? 0x0001 : 0x0000;

    // Local File Header (30 bytes + name)
    const lfh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lfh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, flags, true);
    lv.setUint16(8, 0, true); // stored
    lv.setUint32(14, crc, true);
    lv.setUint32(18, file.data.byteLength, true);
    lv.setUint32(22, file.data.byteLength, true);
    lv.setUint16(26, nameBytes.length, true);
    lfh.set(nameBytes, 30);

    // Central Directory Header (46 bytes + name)
    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, flags, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, file.data.byteLength, true);
    cv.setUint32(24, file.data.byteLength, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);

    localParts.push(lfh, file.data);
    cdParts.push(cd);
    offset += lfh.byteLength + file.data.byteLength;
  }

  const cdSize = cdParts.reduce((s, p) => s + p.byteLength, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);

  const totalSize = offset + cdSize + eocd.byteLength;
  const out = new Uint8Array(totalSize);
  let pos = 0;
  for (const p of [...localParts, ...cdParts, eocd]) {
    out.set(p, pos);
    pos += p.byteLength;
  }
  return out;
}

const TINY_PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const TINY_PDF = new TextEncoder().encode('%PDF-1.4\n% synthetic manual\n');

/** Returns a synthetic Snipe-IT backup `.zip` covering all mapped tables and edge cases. */
export function buildSyntheticSnipeItZip(): Uint8Array {
  const sql = `
CREATE TABLE \`users\` (
  \`id\` int unsigned NOT NULL,
  \`first_name\` varchar(191),
  \`last_name\` varchar(191),
  \`username\` varchar(191),
  \`deleted_at\` timestamp NULL
) ENGINE=InnoDB;
INSERT INTO \`users\` VALUES (1,'Alex','Engineer','alex',NULL);

CREATE TABLE \`manufacturers\` (
  \`id\` int unsigned NOT NULL,
  \`name\` varchar(191),
  \`url\` varchar(191),
  \`notes\` text,
  \`deleted_at\` timestamp NULL
) ENGINE=InnoDB;
INSERT INTO \`manufacturers\` VALUES (1,'Sennheiser','https://sennheiser.com','',NULL),(2,'Electro-Voice',NULL,'',NULL),(3,'Deleted Co',NULL,'','2025-01-01 00:00:00');

CREATE TABLE \`suppliers\` (
  \`id\` int unsigned NOT NULL,
  \`name\` varchar(191),
  \`url\` varchar(191),
  \`contact\` varchar(191),
  \`email\` varchar(191),
  \`phone\` varchar(191),
  \`notes\` text,
  \`deleted_at\` timestamp NULL
) ENGINE=InnoDB;
INSERT INTO \`suppliers\` VALUES (1,'Sweetwater','https://sweetwater.com',NULL,NULL,NULL,'',NULL);

CREATE TABLE \`locations\` (
  \`id\` int unsigned NOT NULL,
  \`name\` varchar(191),
  \`notes\` text,
  \`deleted_at\` timestamp NULL
) ENGINE=InnoDB;
INSERT INTO \`locations\` VALUES (1,'Studio','',NULL);

CREATE TABLE \`categories\` (
  \`id\` int unsigned NOT NULL,
  \`name\` varchar(191),
  \`category_type\` varchar(191),
  \`deleted_at\` timestamp NULL
) ENGINE=InnoDB;
INSERT INTO \`categories\` VALUES (1,'Wireless','asset',NULL),(2,'Speakers','asset',NULL),(18,'Cables','accessory',NULL),(22,'Cables','asset',NULL),(30,'Bags/Covers','component',NULL);

CREATE TABLE \`status_labels\` (
  \`id\` int unsigned NOT NULL,
  \`name\` varchar(191),
  \`deployable\` tinyint(1),
  \`pending\` tinyint(1),
  \`archived\` tinyint(1)
) ENGINE=InnoDB;
INSERT INTO \`status_labels\` VALUES (1,'Ready to Deploy',1,0,0),(2,'Pending Setup',0,1,0),(3,'Broken',0,0,0);

CREATE TABLE \`custom_fields\` (
  \`id\` int unsigned NOT NULL,
  \`name\` varchar(191),
  \`db_column\` varchar(191)
) ENGINE=InnoDB;
INSERT INTO \`custom_fields\` VALUES (1,'Band','_snipeit_band_1'),(2,'Wireless type','_snipeit_wireless_type_2'),(3,'Form Factor','_snipeit_form_factor_3');

CREATE TABLE \`models\` (
  \`id\` int unsigned NOT NULL,
  \`name\` varchar(191),
  \`model_number\` varchar(191),
  \`manufacturer_id\` int,
  \`category_id\` int,
  \`image\` varchar(191),
  \`notes\` text,
  \`deleted_at\` timestamp NULL
) ENGINE=InnoDB;
INSERT INTO \`models\` VALUES (10,'EW-D EM Receiver','EW-D EM',1,1,'ewd.png','Note with \\'escaped\\' quote',NULL),(11,'Gator 3U Rack Case','GR-3S',NULL,1,NULL,'',NULL),(12,'EV Everse 8','EVERSE8',2,2,NULL,'',NULL),(13,'EV EKX-18SP Subwoofer','EKX-18SP',2,2,NULL,'',NULL);

CREATE TABLE \`models_custom_fields\` (
  \`id\` int unsigned NOT NULL,
  \`asset_model_id\` int,
  \`custom_field_id\` int,
  \`default_value\` varchar(191)
) ENGINE=InnoDB;
INSERT INTO \`models_custom_fields\` VALUES (1,10,2,'Receiver');

CREATE TABLE \`assets\` (
  \`id\` int unsigned NOT NULL,
  \`name\` varchar(191),
  \`asset_tag\` varchar(191),
  \`model_id\` int,
  \`serial\` varchar(191),
  \`purchase_date\` date,
  \`purchase_cost\` decimal(20,2),
  \`order_number\` varchar(191),
  \`assigned_to\` int,
  \`assigned_type\` varchar(191),
  \`rtd_location_id\` int,
  \`location_id\` int,
  \`status_id\` int,
  \`supplier_id\` int,
  \`warranty_months\` int,
  \`image\` varchar(191),
  \`notes\` text,
  \`deleted_at\` timestamp NULL,
  \`_snipeit_band_1\` varchar(191),
  \`_snipeit_wireless_type_2\` varchar(191),
  \`_snipeit_form_factor_3\` varchar(191)
) ENGINE=InnoDB;
INSERT INTO \`assets\` VALUES
(100,NULL,'02030',11,NULL,'2025-01-10',149.99,'ORD-1',NULL,NULL,1,1,1,1,12,NULL,'',NULL,NULL,NULL,NULL),
(101,NULL,'00114',10,'SN-114','2025-02-01',599.00,'ORD-2',100,'App\\\\Models\\\\Asset',1,1,1,1,24,'unit114.png','',NULL,'Q1-6 (470-526 MHz)',NULL,'Half-rack'),
(102,NULL,'00115',10,'SN-115','2025-02-01',599.00,'ORD-2',100,'App\\\\Models\\\\Asset',1,1,1,1,24,NULL,'',NULL,'R1-6',NULL,'Half-rack'),
(103,NULL,'00500',12,'SN-E8','2025-03-01',749.00,NULL,NULL,NULL,1,1,1,1,36,NULL,'',NULL,NULL,NULL,NULL),
(104,NULL,'00501',13,NULL,'2025-03-01',1299.00,NULL,NULL,NULL,1,1,2,1,36,NULL,'',NULL,NULL,NULL,NULL),
(105,NULL,'00999',12,NULL,NULL,NULL,NULL,NULL,NULL,1,1,1,1,NULL,NULL,'','2025-04-01 00:00:00',NULL,NULL,NULL);

CREATE TABLE \`accessories\` (
  \`id\` int unsigned NOT NULL,
  \`name\` varchar(191),
  \`category_id\` int,
  \`manufacturer_id\` int,
  \`qty\` int,
  \`purchase_cost\` decimal(20,2),
  \`location_id\` int,
  \`model_number\` varchar(191),
  \`notes\` text,
  \`deleted_at\` timestamp NULL
) ENGINE=InnoDB;
INSERT INTO \`accessories\` VALUES (1,'25ft XLR Cable',18,NULL,4,24.50,1,NULL,'',NULL);

CREATE TABLE \`accessories_users\` (\`id\` int unsigned NOT NULL) ENGINE=InnoDB;

CREATE TABLE \`components\` (
  \`id\` int unsigned NOT NULL,
  \`name\` varchar(191),
  \`category_id\` int,
  \`manufacturer_id\` int,
  \`location_id\` int,
  \`purchase_cost\` decimal(20,2),
  \`purchase_date\` date,
  \`supplier_id\` int,
  \`serial\` varchar(191),
  \`order_number\` varchar(191),
  \`notes\` text,
  \`deleted_at\` timestamp NULL
) ENGINE=InnoDB;
INSERT INTO \`components\` VALUES (1,'Everse 8 Bag',30,2,1,79.00,'2025-03-01',1,NULL,NULL,'',NULL);

CREATE TABLE \`components_assets\` (
  \`id\` int unsigned NOT NULL,
  \`component_id\` int,
  \`asset_id\` int
) ENGINE=InnoDB;
INSERT INTO \`components_assets\` VALUES (1,1,103);

CREATE TABLE \`kits\` (\`id\` int unsigned NOT NULL, \`name\` varchar(191)) ENGINE=InnoDB;
INSERT INTO \`kits\` VALUES (1,'EV Everse 8 Set');

CREATE TABLE \`kits_models\` (\`id\` int unsigned NOT NULL, \`kit_id\` int, \`model_id\` int, \`quantity\` int) ENGINE=InnoDB;
INSERT INTO \`kits_models\` VALUES (1,1,12,1);

CREATE TABLE \`kits_accessories\` (\`id\` int unsigned NOT NULL, \`kit_id\` int, \`accessory_id\` int, \`quantity\` int) ENGINE=InnoDB;
INSERT INTO \`kits_accessories\` VALUES (1,1,1,2);

CREATE TABLE \`asset_maintenances\` (
  \`id\` int unsigned NOT NULL,
  \`asset_id\` int,
  \`asset_maintenance_type\` varchar(191),
  \`title\` varchar(191),
  \`start_date\` date,
  \`completion_date\` date,
  \`notes\` text,
  \`deleted_at\` timestamp NULL
) ENGINE=InnoDB;
INSERT INTO \`asset_maintenances\` VALUES (1,101,'Repair','Loose BNC connector','2025-06-01',NULL,'Needs solder',NULL),(2,102,'Calibration','Annual check','2025-05-01','2025-05-02','OK',NULL);

CREATE TABLE \`action_logs\` (
  \`id\` int unsigned NOT NULL,
  \`user_id\` int,
  \`action_type\` varchar(191),
  \`item_type\` varchar(191),
  \`item_id\` int,
  \`filename\` varchar(191),
  \`note\` text,
  \`log_meta\` text,
  \`created_at\` timestamp,
  \`deleted_at\` timestamp NULL
) ENGINE=InnoDB;
INSERT INTO \`action_logs\` VALUES
(1,1,'update','App\\\\Models\\\\Asset',101,NULL,'Updated price','{"purchase_cost":{"old":"550.00","new":"599.00"}}','2025-02-02 10:00:00',NULL),
(2,1,'checkout','App\\\\Models\\\\Asset',101,NULL,'Mounted in 3U rack',NULL,'2025-02-03 10:00:00',NULL),
(3,1,'uploaded','App\\\\Models\\\\AssetModel',12,'everse8-manual.pdf','User Manual',NULL,'2025-03-02 10:00:00',NULL),
(4,1,'uploaded','App\\\\Models\\\\Asset',101,'ord-2-receipt.pdf','Sweetwater Invoice',NULL,'2025-03-03 10:00:00',NULL);

CREATE TABLE \`consumables\` (\`id\` int unsigned NOT NULL) ENGINE=InnoDB;
CREATE TABLE \`licenses\` (\`id\` int unsigned NOT NULL) ENGINE=InnoDB;
`;

  return buildTestZip([
    { name: 'db-dumps/mysql-snipeit.sql', data: new TextEncoder().encode(sql) },
    { name: 'public/uploads/models/ewd.png', data: TINY_PNG },
    { name: 'public/uploads/assets/unit114.png', data: TINY_PNG },
    { name: 'storage/private_uploads/assetmodels/everse8-manual.pdf', data: TINY_PDF },
    { name: 'storage/private_uploads/assets/ord-2-receipt.pdf', data: TINY_PDF },
  ]);
}

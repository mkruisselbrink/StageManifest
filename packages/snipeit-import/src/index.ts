// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Public entrypoint for `@stagemanifest/snipeit-import`. */

export { readZipEntries, type ReadZipOptions, type ZipEntry } from './zip-reader.js';
export { parseMysqlDump, type ParsedSqlTable, type SqlCellValue } from './mysql-dump-parser.js';
export {
  DEFAULT_CATEGORY_MERGE_RULES,
  SNIPEIT_CUSTOM_FIELD_MAP,
  detectMimeFromMagicBytes,
  mapSnipeItStatusLabel,
  mapSnipeItWirelessType,
  sha256Hex,
  slugify,
  type CategoryMergeRule,
} from './field-maps.js';
export { buildModelAndUnitSpecs, type SnipeItCustomFieldDef } from './spec-mapper.js';
export {
  parseSnipeItBackupZip,
  type ExternalRefRecord,
  type ImportedAttachmentBlob,
  type SnipeItImportOptions,
  type SnipeItImportPlan,
  type TableAccountingRow,
} from './snipeit-mapper.js';
export { buildSyntheticSnipeItZip, buildTestZip } from './fixtures/synthetic-snipeit.js';

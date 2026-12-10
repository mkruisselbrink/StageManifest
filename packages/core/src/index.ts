// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Public entrypoint for `@stagemanifest/core`. */

export { allocateNextAssetTag, createId } from './id.js';
export { formatCents, parseDecimalToCents, sumCents } from './money.js';
export {
  formatWeight,
  gramsToKg,
  gramsToLb,
  parseWeightToGrams,
  sumWeights,
  type UnitSystem,
  type WeightInputUnit,
} from './weight.js';
export {
  addHoursToInstant,
  effectiveEventWindow,
  isValidIsoDate,
  normalizeInstant,
  todayIsoDate,
  windowsOverlap,
  type EffectiveEventWindow,
  type EventWindowInput,
} from './dates.js';

export type { ApiTokenSummary, TokenScope, UserRole, UserSummary } from './types/auth.js';
export {
  JSON_SCHEMA_VERSION,
  emptyModelSpecs,
  emptyVersionedList,
  type ModelSpecs,
  type SpecCustomValue,
  type SpecSchemaKey,
  type SpeakerRole,
  type UnitSpecOverrides,
  type VersionedList,
  type WirelessType,
} from './types/specs.js';
export type {
  InternalProvision,
  ModelCapability,
  ModelPort,
  ModelRequirement,
} from './types/requirements.js';
export type {
  ActivityEntityType,
  ActivityLog,
  AssetUnit,
  Attachment,
  AttachmentEntityType,
  AttachmentKind,
  BulkStock,
  Category,
  EnrichmentStatus,
  IssueSeverity,
  IssueStatus,
  ItemModel,
  Kit,
  KitItem,
  Location,
  Manufacturer,
  MountKind,
  Supplier,
  TrackingMode,
  UnitIssue,
  UnitStatus,
} from './types/catalog.js';
export type {
  ContainerOverrideAction,
  EventContainerOverride,
  EventItem,
  EventItemSource,
  EventKind,
  EventRequirementOverride,
  EventStatus,
  EventUnitAssignment,
  StageEvent,
  UnitBindingMode,
} from './types/events.js';
export type {
  EnrichmentDiffResult,
  EnrichmentFieldDiff,
  EnrichmentProposal,
  ProposalStatus,
} from './types/enrichment.js';

export {
  CATEGORY_SPEC_SCHEMAS,
  SPEAKER_ROLES,
  WIRELESS_TYPES,
  normalizeBand,
  normalizeSystemFamily,
  validateModelSpecs,
  validateVersionedList,
  type CategorySpecSchema,
  type SpecFieldDefinition,
} from './specs/schema-registry.js';
export { getEffectiveUnitSpecs, getEffectiveUnitWeightGrams } from './specs/effective-specs.js';
export {
  filterCatalogModels,
  type CatalogFilterContext,
  type CatalogFilterQuery,
} from './specs/facet-filter.js';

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

export {
  MAX_CONTAINER_DEPTH,
  buildContainerTree,
  validateParentAssignment,
  type ContainerRollups,
  type ContainerTreeNode,
  type ParentAssignmentValidation,
} from './containers/tree.js';
export {
  deriveUnitLocation,
  type DerivedUnitLocation,
  type DerivedUnitLocationState,
  type UnitLocationContext,
} from './containers/unit-location.js';
export {
  expandPlannedEventContainers,
  materializeEventPackSnapshot,
  type EventContainerExpansion,
  type ExpandEventContainersInput,
  type ExpandedChildBulk,
  type ExpandedChildUnit,
  type MaterializedPackSnapshot,
} from './containers/expand-event.js';

export {
  REQUIREMENT_VOCABULARY,
  getRequirementLabel,
  isValidRequirementKind,
  wirelessIemTxKind,
  wirelessMicRxKind,
  type RequirementKindDefinition,
} from './readiness/vocabulary.js';
export {
  solveBipartiteAllocation,
  type BipartiteAllocationResult,
  type FlowAllocation,
  type FlowDemandNode,
  type FlowSupplyNode,
} from './readiness/max-flow.js';
export {
  solveEventReadiness,
  type EventReadinessReport,
  type ReadinessCandidateModel,
  type RequirementReadinessItem,
  type SolveEventReadinessInput,
} from './readiness/solver.js';

export {
  maxConcurrentDemand,
  type ConcurrentDemandResult,
  type DemandInterval,
} from './availability/sweep-line.js';
export {
  ALLOWED_EVENT_TRANSITIONS,
  canTransitionEventStatus,
  canWritePackedCheckoffs,
  canWriteReturnCheckoffs,
  validateEventTransition,
  type EventTransitionValidation,
  type IncompleteCheckoffItem,
} from './availability/state-machine.js';
export {
  evaluateEventConflicts,
  type ConflictSeverity,
  type EvaluateEventConflictsInput,
  type EventConflict,
} from './availability/conflicts.js';

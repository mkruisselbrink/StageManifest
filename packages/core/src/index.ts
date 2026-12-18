// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Public entrypoint for `@stagemanifest/core`. */

export {
  allocateNextAssetTag,
  createId,
  DEFAULT_AUTO_TAG_FORMAT,
  type AutoTagFormat,
} from './id.js';
export { slugify } from './slug.js';
export { detectMagicByteMime, isVerifiedPdfBytes, sniffImageMime } from './mime.js';
export {
  CONNECTOR_GENDERS,
  CONTAINER_OVERRIDE_ACTIONS,
  ENRICHMENT_STATUSES,
  EVENT_ITEM_SOURCES,
  EVENT_KINDS,
  EVENT_STATUSES,
  ISSUE_SEVERITIES,
  ISSUE_STATUSES,
  MOUNT_KINDS,
  SPEC_SCHEMA_KEYS,
  TOKEN_SCOPES,
  TRACKING_MODES,
  UNIT_STATUSES,
} from './vocabularies.js';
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
  type StandType,
  type UnitSpecOverrides,
  type VersionedList,
  type WirelessType,
} from './types/specs.js';
export {
  expandPortNames,
  formatPortLabel,
  getPortSignals,
  type InternalProvision,
  type ModelCapability,
  type ModelPort,
  type ModelRequirement,
} from './types/requirements.js';
export {
  ACOUSTIC_CHART_ATTACHMENT_KINDS,
  RASTER_IMAGE_ATTACHMENT_KINDS,
  formatAttachmentKind,
  isRasterImageAttachmentKind,
  type ActivityEntityType,
  type ActivityLog,
  type AssetUnit,
  type Attachment,
  type AttachmentEntityType,
  type AttachmentKind,
  type BulkStock,
  type Category,
  type EnrichmentStatus,
  type IssueSeverity,
  type IssueStatus,
  type ItemModel,
  type Kit,
  type KitItem,
  type Location,
  type Manufacturer,
  type MountKind,
  type Supplier,
  type TrackingMode,
  type UnitIssue,
  type UnitStatus,
} from './types/catalog.js';
export {
  findPossibleDuplicateModels,
  type BulkStockProposal,
  type BulkStockProposalMode,
  type CreationProposalStatus,
  type DuplicateModelMatch,
  type KitProposal,
  type ModelCreationProposal,
  type ProposedKitItem,
  type StagedModelCreationAttachment,
  type StagedUnitCreationAttachment,
  type UnitCreationProposal,
} from './types/creation-proposals.js';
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
  ShareLinkAccessLogRecord,
  ShareLinkRecord,
  ShareLinkScope,
  ShareLinkStatus,
  ShareLinkTargetKind,
} from './types/share-links.js';
export type {
  AttachmentReclassificationProposal,
  EnrichmentDiffResult,
  EnrichmentFieldDiff,
  EnrichmentProposal,
  ProposalStatus,
  StagedProposalAttachment,
  StagedProposalAttachmentKind,
  StagedUnitProposalAttachment,
  StagedUnitProposalAttachmentKind,
  UnitEnrichmentDiffResult,
  UnitEnrichmentProposal,
  UnitFieldDiff,
} from './types/enrichment.js';

export {
  AUDIO_BIT_DEPTHS,
  CATEGORY_SPEC_SCHEMAS,
  DEFAULT_STAND_TYPES,
  HEADPHONE_BACK_TYPES,
  HEADPHONE_FORM_FACTORS,
  MIC_FORM_FACTORS,
  MIC_STAND_TYPES,
  MIC_TYPES,
  PICKUP_PATTERNS,
  SPEAKER_ROLES,
  STAND_TYPES,
  STAND_TYPE_LABELS,
  SUGGESTED_BATTERY_TYPES,
  UNIVERSAL_SPEC_FIELDS,
  VIDEO_RESOLUTIONS,
  WIRELESS_TYPES,
  formatStandTypeLabel,
  getDefaultPortsForSchema,
  normalizeBand,
  normalizeBatteryType,
  normalizeSystemFamily,
  validateModelSpecs,
  validateVersionedList,
  type CategorySpecSchema,
  type SpecFieldDefinition,
  type StandTypeRecord,
} from './specs/schema-registry.js';
export {
  migrateLegacyModelSpecs,
  parseBitDepth,
  parseCoverageDeg,
  parseFrequencyRangeHz,
  parseHeightRangeCm,
  parseMaxSampleRateKhz,
  parseRfRangeMhz,
  parseSpeakerAmpPower,
  type LegacySpecMigrationResult,
} from './specs/spec-migration.js';
export {
  auditModelSpecsHygiene,
  getAllowedFieldMapForSchema,
  validateModelSpecsForWrite,
  type AuditModelSpecsInput,
  type SpecHygieneWarning,
  type ValidateSpecsForWriteInput,
} from './specs/spec-validation.js';
export { getEffectiveUnitSpecs, getEffectiveUnitWeightGrams } from './specs/effective-specs.js';
export {
  filterCatalogModels,
  matchesModelSpecFacets,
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
  READINESS_LIST_SCHEMAS,
  REQUIREMENT_VOCABULARY,
  getRequirementLabel,
  wirelessIemTxKind,
  wirelessMicRxKind,
  type ReadinessItemSchemaDoc,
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

export {
  buildRfOverview,
  computeRfOverlaps,
  formatRfRangeMhz,
  type BuildRfOverviewInput,
  type RfBandGroup,
  type RfOverlapCluster,
  type RfUnitEntry,
} from './rf/rf-overview.js';
export {
  buildWirelessCompatibilityMap,
  DEFAULT_WIRELESS_FAMILIES,
  resolveWirelessFamilyGroupKey,
  type WirelessCompatibilityGroup,
  type WirelessCompatibilityMap,
  type WirelessFamilyRecord,
} from './rf/wireless-families.js';
export {
  computeEventValuation,
  computeInventoryValuation,
  type CategoryValuationRow,
  type InventoryValuationReport,
  type MissingCostAuditItem,
} from './valuation/valuation.js';
export { applyApprovedEnrichment, computeEnrichmentDiff } from './enrichment/diff.js';
export { applyApprovedUnitEnrichment, computeUnitEnrichmentDiff } from './enrichment/unit-diff.js';

export {
  WSS_BUILTIN_SPEAKERS,
  type AcousticProfileSummary,
  type PolarSliceCurve,
  type WssBalloonSymmetry,
  type WssBuiltinSpeakerInfo,
  type WssDirectivityBalloonJson,
  type WssPointSource,
  type WssProjectBundle,
  type WssProjectScene,
  type WssSpeakerJson,
  type WssSubArray,
} from './wss/wss-types.js';
export { buildAcousticProfileSummary, parseWssSpeakerJson } from './wss/wss-speaker-parser.js';
export { createGoldenWssProjectTemplate } from './wss/golden-scene-template.js';
export {
  parseWssProjectSpeakers,
  type WssImportedSpeakerTally,
  type WssProjectImportResult,
} from './wss/wss-project-import.js';
export {
  buildWssProjectFromEvent,
  type EventSpeakerExportItem,
  type SkippedExportSpeaker,
  type WssProjectExportOptions,
  type WssProjectExportResult,
} from './wss/wss-project-export.js';

export { parseScannedCode, type ParsedScannedCode } from './labels/parse-code.js';
export { encodeCode128Widths, renderCode128Svg, type Code128SvgOptions } from './labels/code128.js';

export type {
  CableEnd,
  CableEndConnector,
  CableEndForm,
  CableMidTap,
  ConnectorGender,
  ConnectorMateStatus,
  ConnectorTypeRecord,
  InterconnectSpec,
  SignalTypeRecord,
} from './interconnect/types.js';
export { DEFAULT_CONNECTOR_TYPES, DEFAULT_SIGNAL_TYPES } from './interconnect/defaults.js';
export {
  SIGNAL_CONNECTOR_RULES,
  getCounterpartConnector,
  getDefaultCableEndsForSignals,
  type SignalConnectorRule,
} from './interconnect/compatibility.js';
export {
  CONNECTOR_SIGNAL_DEFAULTS,
  getCompatibleSignalTypesForCableEnds,
  getCompatibleSignalTypesForConnector,
  getDefaultSignalsForCableEnds,
  getDefaultSignalsForPortConnector,
  type CompatibleSignalOptions,
} from './interconnect/connector-signals.js';
export {
  suggestInterconnectModelName,
  type SuggestInterconnectNameOptions,
} from './interconnect/naming.js';
export { deriveInterconnectCapabilities } from './interconnect/capabilities.js';
export {
  cableMatchesEndpoints,
  checkConnectorMating,
  deriveInterconnectKindLabel,
  formatInterconnectSummary,
  matchCableRunsToInventory,
  type CableRunDemand,
  type CableRunMatchResult,
  type CableRunMatchStatus,
  type InventoryCableSupply,
} from './interconnect/matcher.js';

export type {
  ChangeoverCellStatus,
  ChangeoverMatrixCell,
  ChangeoverMatrixRow,
  EffectiveInputPatch,
  EffectiveOutputPatch,
  EffectivePatchOrigin,
  EventAct,
  EventActKind,
  EventInputPatch,
  EventOutputPatch,
  EventPatchDevice,
  EventPatchDeviceRole,
  EventPatchRollup,
  ExternalPatchStandItem,
  EventPatchSheetPayload,
  FestivalChangeoverMatrix,
  PatchCableDemandItem,
  PatchCableRunResult,
  PatchChangeoverMode,
  PatchGearDemandItem,
  PatchGearOwner,
  PatchOverrideAction,
  PatchRoutingHop,
  PatchStandDemandItem,
  PatchStandType,
  PatchValidationCode,
  PatchValidationIssue,
  PatchValidationSeverity,
  ResolvedPatchChain,
  ResolvedPatchHop,
} from './patch/types.js';
export {
  getDeviceChannelCapabilities,
  inferModelInputConnector,
  inferModelOutputConnector,
  resolveInputSignalChain,
  resolveOutputSignalChain,
  signalTypeToReadinessKind,
  type DeviceChannelCapabilities,
} from './patch/routing.js';
export {
  formatPatchStandDisplay,
  resolveEffectiveActPatches,
  type ResolvedActPatches,
} from './patch/effective-patch.js';
export {
  findKitPairedCatTails,
  isCatBoxModel,
  isCatTailsModel,
  type CatTailsKitMatch,
} from './patch/cat-pairing.js';
export { buildFestivalChangeoverMatrix } from './patch/changeover-matrix.js';
export { computeEventPatchRollup, type ComputeEventPatchRollupInput } from './patch/rollup.js';
export { validateEventPatches, type ValidateEventPatchesInput } from './patch/validation.js';

export type {
  CableRunLengthBreakdown,
  ComputedStringerTap,
  EffectiveStageItemOrigin,
  EffectiveStagePlot,
  EventStagePlot,
  EventStagePlotVerification,
  PowerCircuitSummary,
  StageCableCordOwner,
  StageCableRun,
  StageCableRunEndEndpoint,
  StageCableRunKind,
  StageCableRunStartEndpoint,
  StagePlotCableLabelMode,
  StagePlotCableRunVerification,
  StagePlotDisplayUnit,
  StagePlotIssueCode,
  StagePlotIssueSeverity,
  StagePlotNode,
  StagePlotNodeKind,
  StagePlotNodeLabelPosition,
  StagePlotValidationIssue,
  StagePlotViewMode,
  StagePointFt,
  StagePowerDrop,
  StageUnderlayConfig,
} from './stage-plot/types.js';
export {
  buildParallelRunKey,
  computeCableRunLengthBreakdown,
  computePolylineHorizontalFt,
  computeTwoPointUnderlaySize,
  extractWssSpeakerPositions,
  findNearestSegmentIndex,
  formatStageCableRunPillLabel,
  formatStageDistance,
  ftToM,
  getRunCableCount,
  getRunLinkedInputIds,
  interpolatePolylineAtDistance,
  mToFt,
  offsetParallelPolylineFt,
  placeNonOverlappingCableLabel,
  resolveEndpointPosition,
  suggestNodeElevationFt,
  type SvgLabelBox,
  type WssStageSpeakerPosition,
} from './stage-plot/geometry.js';
export { createEmptyStagePlot, resolveEffectiveStagePlot } from './stage-plot/inheritance.js';
export {
  computeStringerTapsForRun,
  extractModelPowerProfile,
  resolveNodePowerWatts,
  verifyStagePlotPower,
  type ModelPowerProfile,
  type StagePlotPowerVerificationResult,
} from './stage-plot/power-verifier.js';
export { verifyEventStagePlots, type VerifyEventStagePlotsInput } from './stage-plot/verifier.js';
export {
  computeStageNodeLabelLayouts,
  filterStagePlotForMode,
  formatStageCableLabel,
  getSignalRunVisualStyle,
  isCompactStagePlotNode,
  isInterDeviceTrunkRun,
  type PlacedNodeLabel,
  type StagePlotModeFilterResult,
} from './stage-plot/label-layout.js';
export {
  renderStagePlotSvg,
  type RenderStagePlotSvgOptions,
  type StagePlotExportMode,
} from './stage-plot/svg-export.js';

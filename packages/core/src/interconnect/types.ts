// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Unified physical interconnect model (cables, snakes, CAT-tails, CAT-boxes, adapters)
 * and user-extensible Signal Type / Connector Type registry contracts.
 */

/** Physical termination form of one end of an interconnect. */
export type CableEndForm = 'flying' | 'chassis';

/** Physical gender of a connector (every connector is explicitly male or female). */
export type ConnectorGender = 'male' | 'female';

/** Compatibility verdict when checking whether two connectors mate. */
export type ConnectorMateStatus = 'clean' | 'warn' | 'incompatible';

/** One connector group present on a cable/snake/box end. */
export interface CableEndConnector {
  readonly connectorType: string;
  readonly count: number;
}

/** One physical end (`endA` or `endB`) of an interconnect. */
export interface CableEnd {
  readonly form: CableEndForm;
  readonly connectors: readonly CableEndConnector[];
}

/** One intermediate outlet/tap placed along a multi-tap cable (e.g. a 50 ft stage stringer with taps every 10 ft). */
export interface CableMidTap {
  readonly offsetFt: number;
  readonly connectors: readonly CableEndConnector[];
}

/** Unified interconnect specification stored in `ModelSpecs.interconnect`. */
export interface InterconnectSpec {
  readonly signalTypes: readonly string[];
  readonly lengthFt: number | null;
  readonly lengthM: number | null;
  readonly coiled?: boolean;
  readonly endA: CableEnd;
  readonly endB: CableEnd;
  /** Optional intermediate taps spaced along the cable between `endA` (`0 ft`) and `endB` (`lengthFt`). */
  readonly midTaps?: readonly CableMidTap[];
}

/** User-extensible signal type definition stored in SQLite (`signal_types`). */
export interface SignalTypeRecord {
  readonly id: string;
  readonly label: string;
  readonly groupName: string;
  readonly notes: string;
  readonly sortOrder: number;
  readonly isBuiltin: boolean;
}

/** User-extensible connector type definition stored in SQLite (`connector_types`). */
export interface ConnectorTypeRecord {
  readonly id: string;
  readonly label: string;
  readonly family: string;
  readonly gender: ConnectorGender;
  readonly matesWith: readonly string[];
  readonly warnMatesWith: readonly string[];
  readonly sortOrder: number;
  readonly isBuiltin: boolean;
}

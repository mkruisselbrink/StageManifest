// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared connector endpoint compatibility and multi-port device connector selection
 * helpers used by Patch List hardware validation and cable rollup matching.
 */

import { cableMatchesEndpoints, checkConnectorMating } from '../interconnect/matcher.js';
import type { ConnectorMateStatus, ConnectorTypeRecord } from '../interconnect/types.js';
import type { ItemModel } from '../types/catalog.js';

/**
 * Evaluates whether `srcConn` and any connector in `targetConns` mate cleanly (either via an
 * explicit adapter `explicitCable`, directly for M→F XLR chains, or via a standard symmetric
 * M-to-M cable bridging two female chassis jacks such as NL4 / 1/4" TRS / EtherCON / BNC / TOSLINK).
 */
export function checkPatchEndpointCompatibility(
  srcConn: string,
  targetConns: readonly string[],
  registry: readonly ConnectorTypeRecord[],
  explicitCable: ItemModel | undefined,
): { readonly status: ConnectorMateStatus; readonly matchedTarget?: string } {
  let best: ConnectorMateStatus = 'incompatible';
  let warnTarget: string | undefined;

  if (explicitCable?.specs.interconnect) {
    for (const dstConn of targetConns) {
      const m = cableMatchesEndpoints(explicitCable.specs.interconnect, srcConn, dstConn, registry);
      if (m.ok && !m.warn) return { status: 'clean', matchedTarget: dstConn };
      if (m.ok) {
        best = 'warn';
        warnTarget ??= dstConn;
      }
    }
    return best === 'warn' && warnTarget
      ? { status: 'warn', matchedTarget: warnTarget }
      : { status: best };
  }

  for (const dstConn of targetConns) {
    const direct = checkConnectorMating(srcConn, dstConn, registry);
    if (direct === 'clean') return { status: 'clean', matchedTarget: dstConn };
    if (direct === 'warn') {
      best = 'warn';
      warnTarget ??= dstConn;
    }

    for (const plug of registry) {
      if (plug.gender !== 'male' || plug.family === 'XLR' || plug.family === 'Power AC') continue;
      const m1 = checkConnectorMating(plug.id, srcConn, registry);
      if (m1 === 'incompatible') continue;
      const m2 = checkConnectorMating(plug.id, dstConn, registry);
      if (m2 === 'incompatible') continue;
      if (m1 === 'clean' && m2 === 'clean') return { status: 'clean', matchedTarget: dstConn };
      best = 'warn';
      warnTarget ??= dstConn;
    }
  }
  return best === 'warn' && warnTarget
    ? { status: 'warn', matchedTarget: warnTarget }
    : { status: best };
}

/**
 * Picks the best-matching connector from a multi-port device's connector list for `peerConn`
 * (honoring any explicit adapter `explicitCable` first, then direct clean M→F, clean symmetric
 * M-to-M jack-to-jack, direct caveat match, and symmetric caveat match).
 */
export function pickBestDeviceConnector(
  candidates: readonly string[],
  peerConn: string,
  connectorTypes: readonly ConnectorTypeRecord[],
  fallback: string,
  explicitCable?: ItemModel,
): string {
  if (candidates.length === 0) return fallback;
  if (candidates.length === 1) return candidates[0]!;

  if (explicitCable?.specs.interconnect) {
    let warnCandidate: string | null = null;
    for (const c of candidates) {
      const m = cableMatchesEndpoints(
        explicitCable.specs.interconnect,
        peerConn,
        c,
        connectorTypes,
      );
      if (m.ok && !m.warn) return c;
      if (m.ok && warnCandidate === null) warnCandidate = c;
    }
    if (warnCandidate !== null) return warnCandidate;
  }

  for (const c of candidates) {
    if (checkConnectorMating(peerConn, c, connectorTypes) === 'clean') return c;
  }
  let symWarnCandidate: string | null = null;
  for (const c of candidates) {
    for (const plug of connectorTypes) {
      if (plug.gender !== 'male' || plug.family === 'XLR' || plug.family === 'Power AC') continue;
      const m1 = checkConnectorMating(plug.id, peerConn, connectorTypes);
      if (m1 === 'incompatible') continue;
      const m2 = checkConnectorMating(plug.id, c, connectorTypes);
      if (m2 === 'incompatible') continue;
      if (m1 === 'clean' && m2 === 'clean') return c;
      if (symWarnCandidate === null) symWarnCandidate = c;
    }
  }
  for (const c of candidates) {
    if (checkConnectorMating(peerConn, c, connectorTypes) === 'warn') return c;
  }
  if (symWarnCandidate !== null) return symWarnCandidate;
  return candidates[0]!;
}

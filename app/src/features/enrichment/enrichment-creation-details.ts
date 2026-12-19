// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit renderers for proposed field previews (specs, custom specs, I/O ports,
 * readiness requirements/provides, unit overrides, and notes) on AI/MCP Creation
 * Proposal cards inside `<sm-enrichment-creations>`.
 */

import {
  formatWeight,
  getRequirementLabel,
  type AssetUnit,
  type ModelCreationProposal,
  type UnitCreationProposal,
  type UnitSystem,
} from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import { formatUnitStatus } from '../../lib/format/status.js';
import { formatMountKind } from '../../lib/format/location.js';
import {
  formatDiffValue,
  formatInterconnectDetails,
  formatPortListLines,
  humanFieldPath,
} from './enrichment-formatters.js';

/** Shared lookup maps for rendering human-readable creation proposal fields. */
export interface CreationFieldFormatContext {
  readonly connectorLabels: ReadonlyMap<string, string>;
  readonly signalLabels: ReadonlyMap<string, string>;
  readonly unitLabels?: ReadonlyMap<string, string>;
  readonly unitSystem: UnitSystem;
  readonly currency: string;
}

interface FieldEntry {
  readonly label: string;
  readonly value: string;
}

function collectSpecEntries(
  specs: Readonly<Record<string, unknown>>,
  prefix: 'specs' | 'specOverrides',
  ctx: CreationFieldFormatContext,
  skipInterconnect = false,
): FieldEntry[] {
  const entries: FieldEntry[] = [];
  for (const [key, val] of Object.entries(specs)) {
    if (key === 'schemaVersion' || key === 'custom') continue;
    if (skipInterconnect && key === 'interconnect') continue;
    if (val === null || val === undefined || val === '') continue;
    if (Array.isArray(val) && val.length === 0) continue;
    const fieldPath = `${prefix}.${key}`;
    entries.push({
      label: humanFieldPath(fieldPath),
      value: formatDiffValue(
        fieldPath,
        val,
        ctx.connectorLabels,
        ctx.signalLabels,
        ctx.unitSystem,
        ctx.currency,
      ),
    });
  }
  const custom = specs.custom;
  if (custom && typeof custom === 'object' && !Array.isArray(custom)) {
    for (const [key, val] of Object.entries(custom as Record<string, unknown>)) {
      if (val === null || val === undefined || val === '') continue;
      const fieldPath = `${prefix}.custom.${key}`;
      entries.push({
        label: humanFieldPath(fieldPath),
        value: formatDiffValue(
          fieldPath,
          val,
          ctx.connectorLabels,
          ctx.signalLabels,
          ctx.unitSystem,
          ctx.currency,
        ),
      });
    }
  }
  return entries;
}

/** Renders proposed specs, I/O ports, requirements/provides, and notes on a New Model card. */
export function renderModelCreationDetails(
  proposal: ModelCreationProposal,
  ctx: CreationFieldFormatContext,
): TemplateResult | '' {
  const entries: FieldEntry[] = [];
  if (proposal.isContainer) {
    entries.push({ label: 'Container / Case', value: 'Yes (holds child gear)' });
  }
  entries.push(
    ...collectSpecEntries(
      proposal.specs as unknown as Readonly<Record<string, unknown>>,
      'specs',
      ctx,
      true,
    ),
  );
  const interconnect = formatInterconnectDetails(
    proposal.specs.interconnect,
    ctx.connectorLabels,
    ctx.signalLabels,
  );
  const portLines =
    formatPortListLines(proposal.ports, ctx.connectorLabels, ctx.signalLabels) ?? [];
  const reqItems = proposal.requirements.items;
  const provItems = proposal.provides.items;
  const internalItems = proposal.providesInternally.items;
  const notes = proposal.notes.trim();

  if (
    entries.length === 0 &&
    !interconnect &&
    portLines.length === 0 &&
    reqItems.length === 0 &&
    provItems.length === 0 &&
    internalItems.length === 0 &&
    !notes
  ) {
    return '';
  }

  const summaryParts = [
    interconnect ? 'interconnect' : '',
    entries.length > 0 ? `${entries.length} spec${entries.length === 1 ? '' : 's'}` : '',
    portLines.length > 0 ? `${portLines.length} port${portLines.length === 1 ? '' : 's'}` : '',
    reqItems.length > 0 ? `${reqItems.length} req${reqItems.length === 1 ? '' : 's'}` : '',
    provItems.length + internalItems.length > 0
      ? `${provItems.length + internalItems.length} provides`
      : '',
    notes ? 'notes' : '',
  ].filter(Boolean);

  return html`
    <details class="creation-details" open>
      <summary class="creation-details-summary">
        Proposed Model Fields (${summaryParts.join(' · ')})
      </summary>
      <div class="creation-details-body">
        ${
          entries.length > 0
            ? html`
                <dl class="creation-kv-grid">
                  ${entries.map(
                    (e) => html`
                      <div class="creation-kv-item">
                        <dt>${e.label}</dt>
                        <dd>${e.value}</dd>
                      </div>
                    `,
                  )}
                </dl>
              `
            : ''
        }
        ${
          interconnect
            ? html`
                <div
                  class="creation-subblock ${entries.length === 0 ? 'creation-subblock-first' : ''}"
                >
                  <div class="creation-subblock-label">Interconnect Spec</div>
                  <div class="creation-interconnect-summary">${interconnect.summary}</div>
                  ${
                    interconnect.signals.length > 0
                      ? html`<div class="creation-chip-row creation-subblock-gap">
                          ${interconnect.signals.map(
                            (sig) => html`<span class="badge">${sig}</span>`,
                          )}
                        </div>`
                      : ''
                  }
                  ${
                    interconnect.midTapLines.length > 0
                      ? html`<ul class="creation-plain-list creation-subblock-gap">
                          ${interconnect.midTapLines.map((line) => html`<li>${line}</li>`)}
                        </ul>`
                      : ''
                  }
                </div>
              `
            : ''
        }
        ${
          portLines.length > 0
            ? html`
                <div class="creation-subblock">
                  <div class="creation-subblock-label">Physical I/O Ports</div>
                  <ul class="creation-plain-list">
                    ${portLines.map((line) => html`<li>${line}</li>`)}
                  </ul>
                </div>
              `
            : ''
        }
        ${
          reqItems.length > 0
            ? html`
                <div class="creation-subblock">
                  <div class="creation-subblock-label">Requires (per unit)</div>
                  <div class="creation-chip-row">
                    ${reqItems.map(
                      (r) => html`
                        <span class="badge">
                          ${r.quantity}× ${getRequirementLabel(r.kind, r.label)}
                        </span>
                      `,
                    )}
                  </div>
                </div>
              `
            : ''
        }
        ${
          provItems.length > 0 || internalItems.length > 0
            ? html`
                <div class="creation-subblock">
                  <div class="creation-subblock-label">Provides</div>
                  <div class="creation-chip-row">
                    ${provItems.map(
                      (pr) => html`
                        <span class="badge"> ${pr.capacity}× ${getRequirementLabel(pr.kind)} </span>
                      `,
                    )}
                    ${internalItems.map(
                      (ip) => html`
                        <span class="badge">
                          Internal:
                          ${ip.capacity ? `${ip.capacity}× ` : ''}${getRequirementLabel(ip.kind)}
                        </span>
                      `,
                    )}
                  </div>
                </div>
              `
            : ''
        }
        ${
          notes
            ? html`
                <div class="creation-subblock">
                  <div class="creation-subblock-label">Notes</div>
                  <div class="creation-notes-body">${notes}</div>
                </div>
              `
            : ''
        }
      </div>
    </details>
  `;
}

/** Renders proposed unit nickname, status, warranty, parent mount, weight/spec overrides, and notes. */
export function renderUnitCreationDetails(
  proposal: UnitCreationProposal,
  unitsById: ReadonlyMap<string, AssetUnit>,
  ctx: CreationFieldFormatContext,
): TemplateResult | '' {
  const entries: FieldEntry[] = [];
  if (proposal.name?.trim()) {
    entries.push({ label: 'Unit Name', value: proposal.name.trim() });
  }
  entries.push({ label: 'Initial Status', value: formatUnitStatus(proposal.status) });
  if (proposal.warrantyMonths !== null) {
    entries.push({
      label: 'Warranty',
      value: `${proposal.warrantyMonths} ${proposal.warrantyMonths === 1 ? 'month' : 'months'}`,
    });
  }
  if (proposal.weightGramsOverride !== null) {
    entries.push({
      label: 'Weight Override',
      value: formatWeight(proposal.weightGramsOverride, ctx.unitSystem),
    });
  }
  if (proposal.parentUnitId) {
    const parent = unitsById.get(proposal.parentUnitId);
    const parentLabel =
      ctx.unitLabels?.get(proposal.parentUnitId) ??
      (parent
        ? parent.name
          ? `${parent.name} (${parent.assetTag})`
          : parent.assetTag
        : proposal.parentUnitId);
    const mount = proposal.mountKind ? ` (${formatMountKind(proposal.mountKind)})` : '';
    entries.push({
      label: 'Parent Container',
      value: `${parentLabel}${mount}`,
    });
  }
  entries.push(
    ...collectSpecEntries(
      proposal.specOverrides as unknown as Readonly<Record<string, unknown>>,
      'specOverrides',
      ctx,
    ),
  );
  const notes = proposal.notes.trim();

  if (entries.length === 0 && !notes) return '';

  return html`
    <details class="creation-details" open>
      <summary class="creation-details-summary">
        Proposed Unit Fields (${entries.length}${notes ? ' + notes' : ''})
      </summary>
      <div class="creation-details-body">
        ${
          entries.length > 0
            ? html`
                <dl class="creation-kv-grid">
                  ${entries.map(
                    (e) => html`
                      <div class="creation-kv-item">
                        <dt>${e.label}</dt>
                        <dd>${e.value}</dd>
                      </div>
                    `,
                  )}
                </dl>
              `
            : ''
        }
        ${
          notes
            ? html`
                <div class="creation-subblock">
                  <div class="creation-subblock-label">Notes</div>
                  <div class="creation-notes-body">${notes}</div>
                </div>
              `
            : ''
        }
      </div>
    </details>
  `;
}

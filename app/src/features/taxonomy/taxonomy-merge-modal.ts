// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit template helper rendering the Location Merge & Delete modal
 * used inside `<sm-taxonomy-modals>`.
 */

import type { Location } from '@stagemanifest/core';
import type { AppStateSnapshot } from '@stagemanifest/state';
import { html } from 'lit';
import '@stagemanifest/ui/define/sm-location-picker';
import '@stagemanifest/ui/define/sm-modal';

/** Options passed to `renderLocationMergeModal`. */
export interface LocationMergeModalProps {
  readonly state: AppStateSnapshot;
  readonly location: Location | null;
  readonly mergeTargetId: string;
  readonly saving: boolean;
  readonly onTargetChange: (nextId: string) => void;
  readonly onSubmit: (e: Event) => void;
  readonly onClose: () => void;
}

/** Renders the Merge & Delete Location modal with live impact summary counts. */
export function renderLocationMergeModal(props: LocationMergeModalProps) {
  const { state, location, mergeTargetId, saving, onTargetChange, onSubmit, onClose } = props;
  const otherLocs = location ? state.locations.filter((l) => l.id !== location.id) : [];
  const impact = location
    ? {
        units: state.units.filter((u) => u.homeLocationId === location.id).length,
        bulk: state.bulkStock.filter((b) => b.locationId === location.id).length,
        children: state.locations.filter((l) => l.parentLocationId === location.id).length,
      }
    : { units: 0, bulk: 0, children: 0 };
  const impactParts = [
    impact.units > 0 ? `${impact.units} ${impact.units === 1 ? 'unit' : 'units'}` : '',
    impact.bulk > 0 ? `${impact.bulk} bulk ${impact.bulk === 1 ? 'pool' : 'pools'}` : '',
    impact.children > 0
      ? `${impact.children} ${impact.children === 1 ? 'sub-location' : 'sub-locations'}`
      : '',
  ].filter(Boolean);

  return html`
    <sm-modal
      heading=${location ? `Merge & Delete "${location.name}"` : 'Merge & Delete Location'}
      ?open=${location !== null}
      @sm-close=${onClose}
    >
      <form
        id="loc-merge-form"
        style="display:flex;flex-direction:column;gap:0.75rem"
        @submit=${onSubmit}
      >
        <p style="margin:0;font-size:0.88rem">
          ${
            impactParts.length > 0
              ? html`Deleting <strong>${location?.name}</strong> will move
                  <strong>${impactParts.join(', ')}</strong> into the selected destination location.`
              : 'Select a destination location to receive reassigned items before deleting.'
          }
        </p>
        <sm-location-picker
          label="Merge into Location"
          .locations=${otherLocs}
          .value=${mergeTargetId}
          .allowEmpty=${false}
          @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
            onTargetChange(e.detail.value ?? '');
          }}
        ></sm-location-picker>
      </form>
      <div slot="footer">
        <button type="button" class="btn" @click=${onClose}>Cancel</button>
        <button
          type="submit"
          form="loc-merge-form"
          class="btn btn-danger"
          ?disabled=${saving || !mergeTargetId}
        >
          ${saving ? 'Merging…' : 'Merge & Delete'}
        </button>
      </div>
    </sm-modal>
  `;
}

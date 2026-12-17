// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Thin coordinator (`<sm-catalog-modals>`) hosting the redesigned Add Equipment
 * Model (`<sm-add-model-modal>`) and Add Serialized Unit (`<sm-add-unit-modal>`)
 * dialogs used across Catalog, Assets, and Model Detail views.
 */

import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { html, LitElement } from 'lit';
import './sm-add-model-modal.js';
import './sm-add-unit-modal.js';

/**
 * Modal dialogs for creating new `ItemModel` and `AssetUnit` records.
 *
 * @fires sm-modals-close
 * @fires sm-unit-created
 */
export class SmCatalogModals extends LitElement {
  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    openModel: { type: Boolean },
    openUnit: { type: Boolean },
    defaultCategoryId: { type: String },
    defaultUnitModelId: { type: String },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public openModel = false;
  public openUnit = false;
  public defaultCategoryId = '';
  public defaultUnitModelId = '';

  protected override render() {
    return html`
      <sm-add-model-modal
        .store=${this.store}
        .state=${this.state}
        ?open=${this.openModel}
        defaultCategoryId=${this.defaultCategoryId}
      ></sm-add-model-modal>

      <sm-add-unit-modal
        .store=${this.store}
        .state=${this.state}
        ?open=${this.openUnit}
        defaultModelId=${this.defaultUnitModelId}
      ></sm-add-unit-modal>
    `;
  }
}

if (!customElements.get('sm-catalog-modals')) {
  customElements.define('sm-catalog-modals', SmCatalogModals);
}

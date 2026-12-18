// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Verifies that pure `packages/ui/src/sm-*.ts` element modules never invoke
 * `customElements.define()` on import and that every `define/*.ts` entrypoint
 * registers idempotently on double-import and repeated helper invocation.
 */

import { describe, expect, it, vi } from 'vitest';

const DEFINE_MODULES = [
  ['./define/sm-attachment-manager.js', 'sm-attachment-manager', 'defineSmAttachmentManager'],
  ['./define/sm-category-picker.js', 'sm-category-picker', 'defineSmCategoryPicker'],
  ['./define/sm-confirm-dialog.js', 'sm-confirm-dialog', 'defineSmConfirmDialog'],
  [
    './define/sm-connector-multi-picker.js',
    'sm-connector-multi-picker',
    'defineSmConnectorMultiPicker',
  ],
  ['./define/sm-connector-picker.js', 'sm-connector-picker', 'defineSmConnectorPicker'],
  ['./define/sm-interconnect-editor.js', 'sm-interconnect-editor', 'defineSmInterconnectEditor'],
  ['./define/sm-kit-picker.js', 'sm-kit-picker', 'defineSmKitPicker'],
  ['./define/sm-location-picker.js', 'sm-location-picker', 'defineSmLocationPicker'],
  ['./define/sm-manufacturer-picker.js', 'sm-manufacturer-picker', 'defineSmManufacturerPicker'],
  ['./define/sm-modal.js', 'sm-modal', 'defineSmModal'],
  ['./define/sm-model-picker.js', 'sm-model-picker', 'defineSmModelPicker'],
  ['./define/sm-money-input.js', 'sm-money-input', 'defineSmMoneyInput'],
  ['./define/sm-offline-banner.js', 'sm-offline-banner', 'defineSmOfflineBanner'],
  ['./define/sm-port-list-editor.js', 'sm-port-list-editor', 'defineSmPortListEditor'],
  ['./define/sm-signal-multi-picker.js', 'sm-signal-multi-picker', 'defineSmSignalMultiPicker'],
  [
    './define/sm-speaker-acoustics-card.js',
    'sm-speaker-acoustics-card',
    'defineSmSpeakerAcousticsCard',
  ],
  ['./define/sm-spec-filter-bar.js', 'sm-spec-filter-bar', 'defineSmSpecFilterBar'],
  ['./define/sm-supplier-picker.js', 'sm-supplier-picker', 'defineSmSupplierPicker'],
  ['./define/sm-tabs.js', 'sm-tabs', 'defineSmTabs'],
  ['./define/sm-tag-scanner-input.js', 'sm-tag-scanner-input', 'defineSmTagScannerInput'],
  ['./define/sm-thumbnail.js', 'sm-thumbnail', 'defineSmThumbnail'],
  ['./define/sm-toast.js', 'sm-toast', 'defineSmToast'],
  ['./define/sm-unit-picker.js', 'sm-unit-picker', 'defineSmUnitPicker'],
  ['./define/sm-unit-status-select.js', 'sm-unit-status-select', 'defineSmUnitStatusSelect'],
  ['./define/sm-weight-input.js', 'sm-weight-input', 'defineSmWeightInput'],
] as const;

describe('@stagemanifest/ui pure modules and idempotent define/*', () => {
  it('never calls customElements.define when importing pure sm-*.ts modules or barrel index', async () => {
    const defineSpy = vi.spyOn(customElements, 'define');
    try {
      await import('./index.js');
      await import('./sm-attachment-manager.js');
      await import('./sm-combobox.js');
      await import('./sm-confirm-dialog.js');
      await import('./sm-connector-multi-picker.js');
      await import('./sm-interconnect-editor.js');
      await import('./sm-modal.js');
      await import('./sm-money-input.js');
      await import('./sm-multi-combobox.js');
      await import('./sm-offline-banner.js');
      await import('./sm-pickers.js');
      await import('./sm-port-list-editor.js');
      await import('./sm-signal-multi-picker.js');
      await import('./sm-speaker-acoustics-card.js');
      await import('./sm-spec-filter-bar.js');
      await import('./sm-tabs.js');
      await import('./sm-tag-scanner-input.js');
      await import('./sm-thumbnail.js');
      await import('./sm-toast.js');
      await import('./sm-unit-status-select.js');
      await import('./sm-weight-input.js');
      expect(defineSpy).not.toHaveBeenCalled();
    } finally {
      defineSpy.mockRestore();
    }
  });

  it('registers every define/* tag and remains idempotent on double-import and repeated define calls', async () => {
    for (const [specifier, tag, fnName] of DEFINE_MODULES) {
      const mod1 = (await import(/* @vite-ignore */ specifier)) as Record<string, () => void>;
      expect(customElements.get(tag)).toBeDefined();

      const mod2 = (await import(/* @vite-ignore */ `${specifier}?reimport=1`)) as Record<
        string,
        () => void
      >;
      expect(() => mod1[fnName]?.()).not.toThrow();
      expect(() => mod2[fnName]?.()).not.toThrow();
      expect(customElements.get(tag)).toBeDefined();
    }
  });
});

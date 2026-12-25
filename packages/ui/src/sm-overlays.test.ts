// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * `happy-dom` unit tests for StageManifest overlay wrappers
 * (`<sm-modal>`, `<sm-toast>`, `<sm-offline-banner>`)
 * backed by scoped `stagebus/define/*` custom elements.
 */

import type { SbusModal } from 'stagebus/ui/modal';
import { afterEach, describe, expect, it, vi } from 'vitest';
import './define/sm-modal.js';
import type { SmModal } from './sm-modal.js';
import './define/sm-offline-banner.js';
import type { SmOfflineBanner } from './sm-offline-banner.js';
import './define/sm-toast.js';
import type { SmToast } from './sm-toast.js';

afterEach(() => {
  document.body.replaceChildren();
});

describe('<sm-modal>', () => {
  it('registers <sbus-modal>, emits sm-modal-open/sm-close, and delegates showInlineToast', async () => {
    expect(customElements.get('sbus-modal')).toBeDefined();
    const modal = document.createElement('sm-modal') as SmModal;
    modal.heading = 'Edit Item';
    document.body.append(modal);
    await modal.updateComplete;

    const opened = vi.fn();
    const closed = vi.fn();
    modal.addEventListener('sm-modal-open', opened);
    modal.addEventListener('sm-close', closed);

    modal.open = true;
    await modal.updateComplete;
    expect(opened).toHaveBeenCalledTimes(1);

    const inner = modal.renderRoot.querySelector<SbusModal>('sbus-modal')!;
    expect(inner).toBeTruthy();
    const inlineSpy = vi.spyOn(inner, 'showInlineToast');
    modal.showInlineToast('Saved changes', 'success');
    expect(inlineSpy).toHaveBeenCalledWith('Saved changes', 'success');

    inner.dispatchEvent(new CustomEvent('close-modal', { bubbles: true, composed: true }));
    await modal.updateComplete;
    expect(modal.open).toBe(false);
    expect(closed).toHaveBeenCalledTimes(1);
  });
});

describe('<sm-toast>', () => {
  it('renders <sbus-toast> and forwards dismiss-toast into sm-dismiss', async () => {
    expect(customElements.get('sbus-toast')).toBeDefined();
    const toast = document.createElement('sm-toast') as SmToast;
    toast.message = 'Patch saved';
    toast.variant = 'success';
    toast.seq = 1;
    document.body.append(toast);
    await toast.updateComplete;

    const dismissed = vi.fn();
    toast.addEventListener('sm-dismiss', dismissed);

    const inner = toast.renderRoot.querySelector('sbus-toast')!;
    expect(inner).toBeTruthy();
    inner.dispatchEvent(new CustomEvent('dismiss-toast', { bubbles: true, composed: true }));
    await toast.updateComplete;

    expect(toast.message).toBe('');
    expect(dismissed).toHaveBeenCalledTimes(1);
  });
});

describe('<sm-offline-banner>', () => {
  it('renders <sbus-status-banner> only when offline is true', async () => {
    expect(customElements.get('sbus-status-banner')).toBeDefined();
    const banner = document.createElement('sm-offline-banner') as SmOfflineBanner;
    document.body.append(banner);
    await banner.updateComplete;
    expect(banner.renderRoot.querySelector('sbus-status-banner')).toBeNull();

    banner.offline = true;
    banner.syncedAt = '2026-12-18 10:00';
    await banner.updateComplete;
    const inner = banner.renderRoot.querySelector('sbus-status-banner');
    expect(inner).toBeTruthy();
    expect(inner?.getAttribute('tone')).toBe('warning');
    expect(inner?.getAttribute('message')).toContain('Last synced: 2026-12-18 10:00');
  });
});

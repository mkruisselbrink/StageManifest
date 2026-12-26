// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Happy-DOM unit tests for `<sm-event-detail-header>`, `<sm-event-overview-card>`,
 * and `renderEventTabPanel` (`plan` tab) covering the compact 1-row header,
 * status/details/more popovers, responsive `Share Link` placement, `Acoustic Sim`
 * tab label, and overview summary card.
 */

import { DEFAULT_AUTO_TAG_FORMAT, type StageEvent } from '@stagemanifest/core';
import type { AppStateSnapshot, EventDetailResponse } from '@stagemanifest/state';
import type { SmTabs } from '@stagemanifest/ui/define/sm-tabs';
import { render } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatDateRange } from '../../../lib/format/datetime.js';
import { renderEventTabPanel } from './event-tab-panel.js';
import './sm-event-detail-header.js';
import type {
  EventDetailHeaderFlags,
  EventHeaderTab,
  SmEventDetailHeader,
} from './sm-event-detail-header.js';
import './sm-event-overview-card.js';
import type { SmEventOverviewCard } from './sm-event-overview-card.js';

function makeEvent(overrides: Partial<StageEvent> = {}): StageEvent {
  return {
    id: 'ev-1',
    name: 'Summer Mainstage',
    eventKind: 'gig',
    venue: 'Grand Pavilion',
    address: '100 Main St',
    client: 'City Arts',
    contactName: 'Alex Rivera',
    contactPhone: '555-0142',
    startAt: '2026-07-18T17:00:00.000Z',
    endAt: '2026-07-18T23:00:00.000Z',
    loadOutAt: null,
    returnAt: null,
    status: 'packing',
    packingSnapshotAt: null,
    notes: '',
    crewNotes: 'Dock B load-in at 2pm.',
    createdAt: '2026-07-01T00:00:00.000Z',
    updatedAt: '2026-07-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeFlags(overrides: Partial<EventDetailHeaderFlags> = {}): EventDetailHeaderFlags {
  return {
    isAdmin: true,
    isClosed: false,
    canEditPlan: true,
    offlineMode: false,
    isPinned: false,
    isCompactMobile: false,
    printDisabled: false,
    ...overrides,
  };
}

function makeSnapshot(): AppStateSnapshot {
  return {
    authLoading: false,
    authenticated: true,
    hasUsers: true,
    user: { id: 'u1', email: 'tech@example.com', name: 'Tech', role: 'admin' },
    instanceCurrency: 'USD',
    instanceTimezone: 'UTC',
    companyName: null,
    autoTagFormat: DEFAULT_AUTO_TAG_FORMAT,
    offlineMode: false,
    pinnedEventIds: [],
    categories: [],
    manufacturers: [],
    suppliers: [],
    locations: [],
    signalTypes: [],
    connectorTypes: [],
    standTypes: [],
    wirelessFamilies: [],
    models: [],
    allModels: [],
    units: [],
    bulkStock: [],
    kits: [],
    kitItems: [],
    issues: [],
    events: [],
    pendingEnrichmentCount: 0,
    unitSystem: 'imperial',
    theme: 'light',
    lastSyncedAt: null,
  };
}

async function mountHeader(
  opts: {
    event?: StageEvent;
    tab?: EventHeaderTab;
    flags?: Partial<EventDetailHeaderFlags>;
    instanceTimezone?: string;
  } = {},
): Promise<SmEventDetailHeader> {
  const el = document.createElement('sm-event-detail-header') as SmEventDetailHeader;
  el.event = opts.event ?? makeEvent();
  el.tab = opts.tab ?? 'plan';
  el.flags = makeFlags(opts.flags);
  el.instanceTimezone = opts.instanceTimezone ?? 'UTC';
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

function buttonsText(root: ParentNode, selector: string): string[] {
  return Array.from(root.querySelectorAll<HTMLButtonElement>(selector)).map(
    (b) => b.textContent?.trim() ?? '',
  );
}

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('<sm-event-detail-header>', () => {
  it('renders a compact 1-row header and workspace tabs including Acoustic Sim', async () => {
    const event = makeEvent();
    const header = await mountHeader({ event, tab: 'plan', instanceTimezone: 'UTC' });
    const root = header.renderRoot;

    const headerRow = root.querySelector('.header-row')!;
    const left = headerRow.querySelector('.header-left')!;
    const right = headerRow.querySelector('.header-right')!;
    expect(left).toBeTruthy();
    expect(right).toBeTruthy();

    expect(left.querySelector('.detail-back-btn')?.textContent?.trim()).toBe('← Events');
    expect(left.querySelector('h1.detail-title')?.textContent?.trim()).toBe('Summer Mainstage');
    expect(left.querySelector('.badge')?.textContent?.trim()).toBe('Gig');
    expect(left.querySelector('.detail-date-range')?.textContent?.trim()).toBe(
      formatDateRange(event.startAt, event.endAt, 'UTC'),
    );
    expect(left.querySelector('.status-pill-btn')?.textContent?.trim()).toContain('Packing');
    expect(left.querySelector('.detail-info-btn')?.textContent?.trim()).toContain('Details');

    // Desktop primary actions & Share Link button
    const rightDirectButtons = Array.from(right.children).filter(
      (n): n is HTMLButtonElement => n.tagName === 'BUTTON',
    );
    expect(rightDirectButtons.map((b) => b.textContent?.trim())).toEqual([
      'Print Pack Sheet',
      'Share',
    ]);
    const shareBtn = right.querySelector<HTMLButtonElement>('.header-share-btn')!;
    expect(shareBtn.getAttribute('aria-label')).toBe('Share Link');
    expect(right.querySelector('.ev-more-btn')?.textContent?.trim()).toBe('⋯');

    // Workspace tabs include Acoustic Sim
    const tabsEl = root.querySelector<SmTabs>('sm-tabs')!;
    await tabsEl.updateComplete;
    const tabLabels = Array.from(tabsEl.renderRoot.querySelectorAll('[role="tab"]')).map((t) =>
      t.textContent?.trim(),
    );
    expect(tabLabels).toEqual([
      'Plan & Readiness',
      'Stage Plot & Patch',
      'Acoustic Sim',
      'Pack & Return',
    ]);

    // Emits sm-back, sm-print, sm-open-share, and sm-tab-change
    const events: Array<{ type: string; detail: unknown }> = [];
    for (const type of ['sm-back', 'sm-print', 'sm-open-share', 'sm-tab-change']) {
      header.addEventListener(type, (e) =>
        events.push({ type, detail: (e as CustomEvent).detail }),
      );
    }
    left.querySelector<HTMLButtonElement>('.detail-back-btn')!.click();
    rightDirectButtons[0]!.click();
    shareBtn.click();
    tabsEl.renderRoot.querySelectorAll<HTMLButtonElement>('[role="tab"]')[2]!.click();

    expect(events).toEqual([
      { type: 'sm-back', detail: null },
      { type: 'sm-print', detail: null },
      { type: 'sm-open-share', detail: null },
      { type: 'sm-tab-change', detail: { tab: 'speakersim' } },
    ]);
  });

  it('tucks Share Link into #ev-more-popover on isCompactMobile and swaps primary action on embedded tabs', async () => {
    const header = await mountHeader({
      tab: 'speakersim',
      flags: { isAdmin: true, isCompactMobile: true, printDisabled: true },
    });
    const root = header.renderRoot;

    // Desktop Share button is absent on compact mobile; Advancing Packet is primary on embedded tab
    expect(root.querySelector('.header-right > .header-share-btn')).toBeNull();
    const primaryBtn = root.querySelector<HTMLButtonElement>('.header-right > button')!;
    expect(primaryBtn.textContent?.trim()).toBe('Advancing Packet');

    const moreBtn = root.querySelector<HTMLButtonElement>('.ev-more-btn')!;
    const morePop = root.querySelector<HTMLElement>('#ev-more-popover')!;
    moreBtn.click();
    expect(morePop.hasAttribute('data-open')).toBe(true);
    expect(moreBtn.getAttribute('aria-expanded')).toBe('true');

    expect(buttonsText(morePop, '.ev-more-list button')).toEqual([
      'Print Pack Sheet',
      'Share Link',
      'Edit Event',
      'Pin Offline',
    ]);
    const printItem = morePop.querySelector<HTMLButtonElement>('.ev-more-list button')!;
    expect(printItem.disabled).toBe(true);

    // Clicking Share Link closes popover and emits sm-open-share
    const shareEvents: number[] = [];
    header.addEventListener('sm-open-share', () => shareEvents.push(1));
    const shareMenuItem = Array.from(
      morePop.querySelectorAll<HTMLButtonElement>('.ev-more-list button'),
    ).find((b) => b.textContent?.trim() === 'Share Link')!;
    shareMenuItem.click();
    expect(morePop.hasAttribute('data-open')).toBe(false);
    expect(shareEvents).toHaveLength(1);

    // Primary Advancing Packet emits sm-open-advancing
    const advEvents: number[] = [];
    header.addEventListener('sm-open-advancing', () => advEvents.push(1));
    primaryBtn.click();
    expect(advEvents).toHaveLength(1);
  });

  it('opens #ev-status-popover with 5-step lifecycle stepper and Open Pack & Return CTA', async () => {
    const header = await mountHeader({
      event: makeEvent({ status: 'packed' }),
      tab: 'stage-plot',
    });
    const root = header.renderRoot;

    const statusBtn = root.querySelector<HTMLButtonElement>('.status-pill-btn')!;
    const statusPop = root.querySelector<HTMLElement>('#ev-status-popover')!;
    statusBtn.click();
    expect(statusPop.hasAttribute('data-open')).toBe(true);
    expect(statusBtn.getAttribute('aria-expanded')).toBe('true');

    const steps = Array.from(statusPop.querySelectorAll<HTMLElement>('.lc-step'));
    expect(steps.map((s) => s.textContent?.trim())).toEqual([
      '✓ Planned',
      '✓ Packing',
      'Packed',
      'On Site',
      'Returned',
    ]);
    expect(steps[0]?.classList.contains('done')).toBe(true);
    expect(steps[1]?.classList.contains('done')).toBe(true);
    expect(steps[2]?.classList.contains('active')).toBe(true);
    expect(steps[2]?.getAttribute('aria-current')).toBe('step');
    expect(steps[3]?.getAttribute('aria-current')).toBe('false');

    const tabChanges: unknown[] = [];
    header.addEventListener('sm-tab-change', (e) => tabChanges.push((e as CustomEvent).detail));

    const packCta = statusPop.querySelector<HTMLButtonElement>('.ev-popover-footer button')!;
    expect(packCta.textContent?.trim()).toBe('Open Pack & Return →');
    packCta.click();
    expect(statusPop.hasAttribute('data-open')).toBe(false);
    expect(tabChanges).toEqual([{ tab: 'pack' }]);

    // On pack tab, Open Pack & Return CTA is omitted; cancelled shows Cancelled badge
    header.tab = 'pack';
    header.event = makeEvent({ status: 'cancelled' });
    await header.updateComplete;
    expect(statusPop.querySelector('.ev-popover-footer')).toBeNull();
    expect(statusPop.querySelector('.badge-danger')?.textContent?.trim()).toBe('Cancelled');
  });

  it('opens #ev-details-popover with venue/contact/crew notes, blank fallback, and Edit Event action', async () => {
    const header = await mountHeader({
      event: makeEvent(),
      flags: { isAdmin: true, isClosed: false },
    });
    const root = header.renderRoot;

    const infoBtn = root.querySelector<HTMLButtonElement>('.detail-info-btn')!;
    const detailsPop = root.querySelector<HTMLElement>('#ev-details-popover')!;
    infoBtn.click();
    expect(detailsPop.hasAttribute('data-open')).toBe(true);

    const text = detailsPop.textContent ?? '';
    expect(text).toContain('Grand Pavilion · 100 Main St');
    expect(text).toContain('Client: City Arts');
    expect(text).toContain('Contact: Alex Rivera (555-0142)');
    expect(text).toContain('Crew notes: Dock B load-in at 2pm.');

    const editEvents: number[] = [];
    header.addEventListener('sm-edit', () => editEvents.push(1));
    const editBtn = detailsPop.querySelector<HTMLButtonElement>('.ev-popover-footer button')!;
    expect(editBtn.textContent?.trim()).toBe('Edit Event…');
    editBtn.click();
    expect(detailsPop.hasAttribute('data-open')).toBe(false);
    expect(editEvents).toHaveLength(1);

    // Closed event shows Edit Notes…; blank fields show empty message; non-admin hides edit button
    header.event = makeEvent({
      venue: '',
      address: '',
      client: '',
      contactName: '',
      contactPhone: '',
      crewNotes: '',
    });
    header.flags = makeFlags({ isAdmin: true, isClosed: true });
    await header.updateComplete;
    expect(detailsPop.textContent).toContain('No venue, contact, or crew notes recorded.');
    expect(detailsPop.querySelector('.ev-popover-footer button')?.textContent?.trim()).toBe(
      'Edit Notes…',
    );

    header.flags = makeFlags({ isAdmin: false });
    await header.updateComplete;
    expect(detailsPop.querySelector('.ev-popover-footer')).toBeNull();
  });

  it('handles #ev-more-popover offline pin/refresh, edit, and advancing actions', async () => {
    const header = await mountHeader({
      tab: 'plan',
      flags: { isAdmin: true, offlineMode: false, isPinned: true },
    });
    const root = header.renderRoot;
    const morePop = root.querySelector<HTMLElement>('#ev-more-popover')!;
    root.querySelector<HTMLButtonElement>('.ev-more-btn')!.click();

    expect(buttonsText(morePop, '.ev-more-list button')).toEqual([
      'Advancing Packet',
      'Edit Event',
      '✓ Pinned Offline',
      'Refresh Offline',
    ]);

    const fired: string[] = [];
    for (const evName of ['sm-open-advancing', 'sm-edit', 'sm-toggle-pin', 'sm-refresh-pin']) {
      header.addEventListener(evName, () => fired.push(evName));
    }
    for (const btn of morePop.querySelectorAll<HTMLButtonElement>('.ev-more-list button')) {
      btn.click();
    }
    expect(fired).toEqual(['sm-open-advancing', 'sm-edit', 'sm-toggle-pin', 'sm-refresh-pin']);

    // Offline mode hides pin/refresh, and non-admin hides edit
    header.flags = makeFlags({ isAdmin: false, offlineMode: true });
    await header.updateComplete;
    expect(buttonsText(morePop, '.ev-more-list button')).toEqual(['Advancing Packet']);
  });
});

describe('<sm-event-overview-card> & event-tab-panel plan tab', () => {
  it('renders Event Overview & Lifecycle card standalone and inside plan tab panel', async () => {
    const event = makeEvent({ status: 'on_site' });
    const card = document.createElement('sm-event-overview-card') as SmEventOverviewCard;
    card.event = event;
    card.instanceTimezone = 'UTC';
    document.body.appendChild(card);
    await card.updateComplete;

    const cardRoot = card.renderRoot;
    expect(cardRoot.querySelector('.overview-title')?.textContent?.trim()).toBe(
      'Event Overview & Lifecycle',
    );
    expect(cardRoot.querySelector('.lc-step.active')?.textContent?.trim()).toBe('On Site');
    expect(cardRoot.textContent).toContain('Grand Pavilion · 100 Main St');
    expect(cardRoot.textContent).toContain('City Arts');
    expect(cardRoot.textContent).toContain('Alex Rivera (555-0142)');
    expect(cardRoot.textContent).toContain('Dock B load-in at 2pm.');

    // Blank metadata fallback
    card.event = makeEvent({
      venue: '',
      address: '',
      client: '',
      contactName: '',
      contactPhone: '',
      crewNotes: '',
    });
    await card.updateComplete;
    expect(cardRoot.textContent).toContain('No venue, contact, or crew notes recorded.');
    expect(cardRoot.querySelector('.overview-notes')).toBeNull();

    // renderEventTabPanel renders <sm-event-overview-card> at the top of the plan tab
    const container = document.createElement('div');
    document.body.appendChild(container);
    const detail: EventDetailResponse = {
      event,
      items: [],
      assignments: [],
      containerOverrides: [],
      waivers: [],
    };
    const state = makeSnapshot();

    render(
      renderEventTabPanel({
        tab: 'plan',
        stagePlotMounted: false,
        speakersimMounted: false,
        store: {},
        state,
        detail,
        eventId: event.id,
        canEditPlan: true,
        canEditPlot: true,
        readiness: null,
        conflicts: [],
        offlineBundle: null,
        onRefresh: () => {},
        onRemoveItem: () => {},
        onOpenEmbeddedTab: () => {},
        onEmbeddedDocSaved: () => {},
      }),
      container,
    );

    const panelCard = container.querySelector<SmEventOverviewCard>('sm-event-overview-card')!;
    expect(panelCard).toBeTruthy();
    expect(panelCard.event).toEqual(event);
    expect(panelCard.instanceTimezone).toBe('UTC');
    await panelCard.updateComplete;
    expect(panelCard.renderRoot.querySelector('.overview-title')?.textContent?.trim()).toBe(
      'Event Overview & Lifecycle',
    );
    expect(container.querySelector('.split sm-event-gear-list')).toBeTruthy();
    expect(container.querySelector('.split sm-event-readiness-panel')).toBeTruthy();

    // Non-plan tab omits <sm-event-overview-card>
    render(
      renderEventTabPanel({
        tab: 'stage-plot',
        stagePlotMounted: true,
        speakersimMounted: false,
        store: {},
        state,
        detail,
        eventId: event.id,
        canEditPlan: true,
        canEditPlot: true,
        readiness: null,
        conflicts: [],
        offlineBundle: null,
        onRefresh: () => {},
        onRemoveItem: () => {},
        onOpenEmbeddedTab: () => {},
        onEmbeddedDocSaved: () => {},
      }),
      container,
    );
    expect(container.querySelector('sm-event-overview-card')).toBeNull();
  });
});

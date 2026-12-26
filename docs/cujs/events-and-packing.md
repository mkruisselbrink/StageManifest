<!-- Generated from co-located CUJ specs in docs/scripts/ via `npm run docs:cujs:render`. Do not edit by hand. -->

# Kits, Event Planning, Pack/Return & Offline Mode

Reusable gear kits, event creation/planning, embedded Acoustic Sim tab & readiness reconciliation, cable/RF readiness waivers, container child exclusions, active packing, print pack sheets, offline venue mode, and 409 lifecycle/return gates.

- **Back to index:** [CUJ Index](README.md)
- **Executable spec:** [`docs/scripts/cuj-events-and-packing.ts`](../../docs/scripts/cuj-events-and-packing.ts)
- **Coverage:** 3 journeys · 16 Retina screenshots

---

## CUJ-7 — Building & Managing Reusable Kits (`/kits`)

1. Displays saved gear templates with clickable model links, pinned-unit badges (`Pin: 00005`), item notes (`FOH`, `Mains`, `Main + mic runs`), **Edit**, and confirmed **Delete** (`<sm-confirm-dialog>`).
2. Clicking **Edit** opens the **Edit Gear Kit** modal preserving and editing `pinnedUnitId` and item notes (verified across save), alongside live **+ New Kit** creation and confirmed deletion.

![CUJ-7a Reusable Gear Kits List](images/cuj07-kits.png)

![CUJ-7b Edit Gear Kit Modal](images/cuj07-kit-edit-modal.png)

---

## CUJ-8 — Event Planning, Creation, Readiness, Waivers & Container Exclusions (`/events`, `/events/:id`)

1. **Events & Pack Lists** (`/events`) groups events into **Upcoming & Active** and **Past & Closed**, displays full `Start – End` windows, surfaces `Overlaps: Courtyard Jazz Quartet` warning pills on overlapping shows, and provides **Duplicate** and **+ New Event**.
2. Submitting **+ New Event** creates `Repair Bench: EW-D Ch 2` (`Repair` kind) live; applying `Small Acoustic PA` via the searchable `<sm-kit-picker>` merges kit items with pinned `00005`; **Back to Planned** confirmation and duplicating + confirmed **Cancel Event** (enforcing closed-event notes-only immutability) populate **Past & Closed**.
3. Opening **Civic Center Summer Gala** displays the compact 1-row Event header (status pill lifecycle popover, **ℹ Details** venue/crew notes popover, **Share**, and **⋯** actions menu) with the **Event Overview & Lifecycle** summary card at the top of **Plan & Readiness**, embedded **Acoustic Sim** tab (`?tab=speakersim`, `+ Create Acoustic Sim`, readiness reconciliation & offline fallback), humanized `Manually Added` source pills, inline unit pinning & line notes, unified inline `▸ Contains 2 units + 1 bulk pool` container disclosure with health badges, **Event & Stage Plot Readiness**, and **Availability & Conflicts**.
4. Opening **⋯ → Edit Event** (or **ℹ Details → Edit Event…**) opens the unified timezone-consistent event metadata & crew notes editor.
5. Clicking **House-Supplied** on `Speaker Stand` shows `2 needed · 2 waived (house)` + **Clear Waiver**, and expanding `▸ Contains 2 units + 1 bulk pool` directly under the Gear List lets admins **Exclude** broken `00012 (EW-D Ch 2)` (`Needs Repair`, `Blocking Issue`) cleanly without a duplicate side panel.

![CUJ-8a Events & Pack Lists Directory with Overlap Warnings](images/cuj08-events-list.png)

![CUJ-8b New Event Modal](images/cuj08-new-event-modal.png)

![CUJ-8c Live Repair Event with Applied Gear Kit](images/cuj08-repair-event.png)

![CUJ-8d Event Plan & Readiness](images/cuj08-event-plan.png)

![CUJ-8e Edit Event Modal](images/cuj08-event-edit-modal.png)

![CUJ-8f House Waiver Applied & Container Child Excluded](images/cuj08-event-overrides-waiver.png)

---

## CUJ-9 — Packing, Print Pack Sheet, Offline Mode, `409` Gates & Return Lifecycle (`/events/:id` → `Pack & Return`)

1. While an event is `planned`, **Pack & Return** presents **Start Packing** alongside an expanded **Planned Gear Preview** showing mounted/contained children (`00011`, excluded `00012`, and `Container Bulk` XLRs) and consumables (`Black Gaffer Tape 2"`).
2. Clicking **Start Packing** materializes the pack snapshot: scanning unplanned `00020` triggers the `409` **Unplanned Gear — Add to Event?** gate; scanning `00001` assigns & packs it (auto-nesting `↳ 00003`), then **`Pack + Contents`** on `00001` packs `00003` in one batch; `00010` offers both individual `Pack` and **`Pack + Contents`** (packed individually so `00011` stays unpacked); green `✓ Packed` states highlight progress while hiding dead `Return` buttons during Packing; and **Bulk & Consumable Items** distinguishes bound warehouse pools (`From Main Warehouse › Cable Bin A`, `Packed: 1/2`) from container contents (`In 00010 · RF Rack A`) with stock-capped quantities.
3. Switching to `@media print` renders the full-page 3-section fixed-column **Pack Sheet** (`<sm-event-pack-sheet>`): **1. Serialized Gear & Containers** (nested child units, container bulk, and struck-through `EXCLUDED` mounted children), **2. Unassigned Serialized Gear** (write-in blanks), and **3. Loose Bulk & Consumables** (resolved storage bin, `—` IN for consumables), plus effective unit weight, replacement value, and print timestamp.
4. Pinning offline via **⋯ → Pin Offline** caches the read-only venue bundle so switching offline displays the **Offline — Read-Only Venue Mode** banner while preserving accurate pack/return status badges.
5. Attempting **Mark Packed** with unchecked items triggers the server `409` **Incomplete Pack — Confirm Transition** modal enumerating both unpacked units (`00011`: `Not packed`) and unassigned serialized models (`EV Everse 8`: `1 of 2 assigned`, `SQ-5`: `0 of 1 assigned`) plus provenance-labeled bulk items.
6. Advancing to **Load Out (On Site)** shows static `Packed` badges on packed units, hides `Return` on never-packed units (`00011`, labeled `Not packed`), and provides individual `Return` plus **`Return + Contents`** shortcuts (`00001` + attached `00003` returned together via **`Return + Contents`**; `00010` and `1×` loose XLR left unreturned).
7. Attempting **Mark Returned** triggers the server `409` **Unreturned Items — Confirm Return** modal listing **only** packed-and-unreturned items (`00010` + `1× XLR Cable 25 ft`; already-returned `00003` and never-packed `00011` are programmatically verified absent), offering both **Mark unreturned serialized units as Missing** and **Deduct unreturned bulk items from stock (write off loss)**.
8. Confirming transitions the event to `Returned`: DB assertions verify `00010` is `Missing`, unpacked `00011` remains `Available`, consumable `Black Gaffer Tape 2"` auto-decremented `10 → 8`, and written-off `XLR Cable 25 ft` decremented `12 → 11` (sidebar total `26 → 23`).

![CUJ-9a Pack & Return in Planned State with Container Preview](images/cuj09-event-pack-planned.png)

![CUJ-9b Active Packing Mode with Serialized & Bulk Check-Off](images/cuj09-event-pack-active.png)

![CUJ-9c Dedicated Printable Pack Sheet (@media print)](images/cuj09-event-pack-sheet-print.png)

![CUJ-9d Offline Venue Mode](images/cuj09-event-offline.png)

![CUJ-9e 409 Incomplete Pack Confirmation Modal](images/cuj09-event-pack-confirm409.png)

![CUJ-9f On-Site Active Return Check-Off](images/cuj09-event-return-active.png)

![CUJ-9g 409 Unreturned Items Confirmation Modal](images/cuj09-event-return-confirm409.png)

![CUJ-9h Completed Returned Event State](images/cuj09-event-returned.png)

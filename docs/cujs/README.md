<!-- Generated from co-located CUJ specs in docs/scripts/ via `npm run docs:cujs:render`. Do not edit by hand. -->

# StageManifest Critical User Journeys (CUJ-1 – CUJ-25)

Reproducible end-to-end **mutating** verification and visual walkthrough of all **25** Critical User Journeys (**116** Retina screenshots). Each domain guide below is generated directly from its co-located Playwright runner in `docs/scripts/` so descriptions, shot lists, and assertions stay 1:1 synchronized.

Regenerate all Retina screenshots and Markdown guides locally at any time (`docs/cujs/images/` is gitignored):

```bash
npm run build:app && npm run docs:cujs
```

To re-render only the Markdown guides after editing journey prose (without launching Playwright):

```bash
npm run docs:cujs:render
```

## Domain Suites (1:1 Guide ↔ Script Map)

| Domain Guide                                                                                            | Journeys        | Screenshots | Executable Script                                                                                          |
| ------------------------------------------------------------------------------------------------------- | --------------- | ----------: | ---------------------------------------------------------------------------------------------------------- |
| [Inventory, Catalog, Cables, Assets & Containers](inventory.md)                                         | CUJ-1 – CUJ-6   |          32 | [`docs/scripts/cuj-inventory.ts`](../../docs/scripts/cuj-inventory.ts)                                     |
| [Kits, Event Planning, Pack/Return & Offline Mode](events-and-packing.md)                               | CUJ-7 – CUJ-9   |          16 | [`docs/scripts/cuj-events-and-packing.ts`](../../docs/scripts/cuj-events-and-packing.ts)                   |
| [RF Overview, Issues, Taxonomy, Valuation, Enrichment & Crew RBAC](admin-and-rbac.md)                   | CUJ-10 – CUJ-12 |          22 | [`docs/scripts/cuj-admin-and-rbac.ts`](../../docs/scripts/cuj-admin-and-rbac.ts)                           |
| [Embedded WebStagePlot Studio, Readiness Reconciliation & Advancing](embedded-stageplot.md)             | CUJ-13 – CUJ-14 |          15 | [`docs/scripts/cuj-embedded-stageplot.ts`](../../docs/scripts/cuj-embedded-stageplot.ts)                   |
| [Catalog Hygiene, Stand Types, Enrichment, Sharing & RF Overlaps](catalog-hygiene-and-sharing.md)       | CUJ-15 – CUJ-23 |          25 | [`docs/scripts/cuj-catalog-hygiene-and-sharing.ts`](../../docs/scripts/cuj-catalog-hygiene-and-sharing.ts) |
| [Embedded WebSpeakerSim Studio, Domain-Grouped Readiness & Model Speaker Cards](embedded-speakersim.md) | CUJ-24 – CUJ-25 |           6 | [`docs/scripts/cuj-embedded-speakersim.ts`](../../docs/scripts/cuj-embedded-speakersim.ts)                 |

## Journey Directory

### [Inventory, Catalog, Cables, Assets & Containers](inventory.md)

- **CUJ-1** — First-Run Bootstrap, Sign-In & Dashboard Triage (`/`) · 3 shots
- **CUJ-2** — Browsing, Filtering & Comparing Gear in Catalog (`/catalog`) · 6 shots
- **CUJ-3** — Onboarding, Inspecting & Documenting a Model (`/models/:id`) · 7 shots
- **CUJ-4** — Defining & Stocking Cables, Snakes & Bulk/Consumable Stock (`/models/:id`, `/bulk`) · 6 shots
- **CUJ-5** — Barcode Jump, Assets Power Table, Unit Detail, Report Issue & Spec Overrides (`/assets`, `/u/:tag`) · 6 shots
- **CUJ-6** — Organizing Containers, Racks & Configurable Code128 Labels (`/containers`) · 4 shots

### [Kits, Event Planning, Pack/Return & Offline Mode](events-and-packing.md)

- **CUJ-7** — Building & Managing Reusable Kits (`/kits`) · 2 shots
- **CUJ-8** — Event Planning, Creation, Readiness, Waivers & Container Exclusions (`/events`, `/events/:id`) · 6 shots
- **CUJ-9** — Packing, Print Pack Sheet, Offline Mode, `409` Gates & Return Lifecycle (`/events/:id` → `Pack & Return`) · 8 shots

### [RF Overview, Issues, Taxonomy, Valuation, Enrichment & Crew RBAC](admin-and-rbac.md)

- **CUJ-10** — RF Coordination & Maintenance Issues Resolution Loop (`/rf`, `/issues`) · 4 shots
- **CUJ-11** — Taxonomy CRUD, Insurance Valuation & AI Enrichment Review (`/taxonomy`, `/valuation`, `/enrichment`) · 7 shots
- **CUJ-12** — Settings, Real Sign-Out → Crew RBAC, Mobile Drawer & Dark Theme (`/settings`, `crew`) · 11 shots

### [Embedded WebStagePlot Studio, Readiness Reconciliation & Advancing](embedded-stageplot.md)

- **CUJ-13** — Embedded WebStagePlot Studio, In-Embed Multi-Stage Switching & Readiness Reconciliation (`/events/:id?tab=stage-plot` & `?tab=plan`) · 8 shots
- **CUJ-14** — Unified Advancing Packet, Mobile Layout & Crew Offline Stage Plot Preview (`/events/:id` (`Advancing Packet`, `@media print`, Crew Offline)) · 7 shots

### [Catalog Hygiene, Stand Types, Enrichment, Sharing & RF Overlaps](catalog-hygiene-and-sharing.md)

- **CUJ-15** — User-Editable Stand & Mount Types Taxonomy (`/taxonomy` → `/models/:id` (Stand Specs)) · 1 shot
- **CUJ-16** — Transactional Model Merge (`/models/:id` → `Merge…`) · 1 shot
- **CUJ-17** — Targeted Bulk Edit (`/assets` & `/catalog`) · 2 shots
- **CUJ-18** — Unit-Level & Batch AI Enrichment (`/enrichment` → `Units` & Batch Review) · 1 shot
- **CUJ-19** — Shareable & Revocable Read-Only Links (`/events/:id` → `/share/:token` → `/settings`) · 11 shots
- **CUJ-20** — Typed AV Specs, Hygiene Cleanup & Metadata Enrichment (`/models/:id`, `/enrichment`) · 3 shots
- **CUJ-21** — Numeric RF MHz Overlap Detection & Empty Bulk Pool / Model Deletion (`/rf`, `/models/:id`) · 3 shots
- **CUJ-22** — MCP Creation Proposals: New Models, Linked Units, Bulk Stock & Duplicate Retargeting (`/enrichment`) · 1 shot
- **CUJ-23** — Wireless Families Taxonomy & Cross-Family RF Role Grouping (`/taxonomy?tab=wireless_families`, `/rf`) · 2 shots

### [Embedded WebSpeakerSim Studio, Domain-Grouped Readiness & Model Speaker Cards](embedded-speakersim.md)

- **CUJ-24** — Event Detail Acoustic Sim Tab, `.gll` Streaming, `max()` PA/Sub Reconciliation & Offline Fallback (`/events/:id?tab=speakersim` & `?tab=plan`) · 3 shots
- **CUJ-25** — Model Detail Multi-Box `.gll` Speaker Card, Summary Caching & Mode 2 / Mode 3 Fallbacks (`/models/:id?tab=files`) · 3 shots

> **Non-Visual Automated Coverage:** Offline `401` cache preservation, cold-offline launch hydration, and offline embedded Stage Plot & patch-sheet hydration are verified in `@stagemanifest/state` unit tests; embedded model-demand aggregation, `domainGroup` max-pooling, length-aware cable run expansion, capability superseding, spec migration/hygiene auditing, and RF overlap math are verified in `@stagemanifest/core` unit tests; and server-side RBAC, attachment security, taxonomy/catalog, bulk deletion, enrichment, share links, event lifecycle, and embedded stage document / `stage-plot` API invariants are verified in `@stagemanifest/server` integration tests.

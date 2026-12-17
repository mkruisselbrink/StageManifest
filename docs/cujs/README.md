<!-- Generated from co-located CUJ specs in docs/scripts/ via `npm run docs:cujs:render`. Do not edit by hand. -->

# StageManifest Critical User Journeys (CUJ-1 – CUJ-23)

Reproducible end-to-end **mutating** verification and visual walkthrough of all **23** Critical User Journeys (**104** Retina screenshots). Each domain guide below is generated directly from its co-located Playwright runner in `docs/scripts/` so descriptions, shot lists, and assertions stay 1:1 synchronized.

Regenerate all Retina screenshots and Markdown guides locally at any time (`docs/cujs/images/` is gitignored):

```bash
npm run build:app && npm run docs:cujs
```

To re-render only the Markdown guides after editing journey prose (without launching Playwright):

```bash
npm run docs:cujs:render
```

## Domain Suites (1:1 Guide ↔ Script Map)

| Domain Guide                                                                                      | Journeys        | Screenshots | Executable Script                                                                                          |
| ------------------------------------------------------------------------------------------------- | --------------- | ----------: | ---------------------------------------------------------------------------------------------------------- |
| [Inventory, Catalog, Cables, Assets & Containers](inventory.md)                                   | CUJ-1 – CUJ-6   |          32 | [`docs/scripts/cuj-inventory.ts`](../../docs/scripts/cuj-inventory.ts)                                     |
| [Kits, Event Planning, Pack/Return & Offline Mode](events-and-packing.md)                         | CUJ-7 – CUJ-9   |          16 | [`docs/scripts/cuj-events-and-packing.ts`](../../docs/scripts/cuj-events-and-packing.ts)                   |
| [RF Overview, Issues, Taxonomy, Valuation, Enrichment & Crew RBAC](admin-and-rbac.md)             | CUJ-10 – CUJ-12 |          22 | [`docs/scripts/cuj-admin-and-rbac.ts`](../../docs/scripts/cuj-admin-and-rbac.ts)                           |
| [Event Patch Lists, Multi-Act Festival Base & Changeover Matrix](patch-lists.md)                  | CUJ-13          |           9 | [`docs/scripts/cuj-patch-lists.ts`](../../docs/scripts/cuj-patch-lists.ts)                                 |
| [Interactive 2D Stage Plots, 3D Verticality & AC Power Budgeting](stage-plots.md)                 | CUJ-14          |           8 | [`docs/scripts/cuj-stage-plots.ts`](../../docs/scripts/cuj-stage-plots.ts)                                 |
| [Catalog Hygiene, Stand Types, Enrichment, Sharing & RF Overlaps](catalog-hygiene-and-sharing.md) | CUJ-15 – CUJ-23 |          17 | [`docs/scripts/cuj-catalog-hygiene-and-sharing.ts`](../../docs/scripts/cuj-catalog-hygiene-and-sharing.ts) |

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

### [Event Patch Lists, Multi-Act Festival Base & Changeover Matrix](patch-lists.md)

- **CUJ-13** — Event Patch Lists, Multi-Hop Routing, Festival Changeover Matrix & Two-Tier Readiness (`/events/:id` → `Patch List`) · 9 shots

### [Interactive 2D Stage Plots, 3D Verticality & AC Power Budgeting](stage-plots.md)

- **CUJ-14** — Interactive 2D Stage Plot, 3D Verticality, AC Power Budgeting & Advancing Packet (`/events/:id` → `Stage Plot`) · 8 shots

### [Catalog Hygiene, Stand Types, Enrichment, Sharing & RF Overlaps](catalog-hygiene-and-sharing.md)

- **CUJ-15** — User-Editable Stand & Mount Types Taxonomy (`/taxonomy` → Patch List & Stage Plot) · 1 shot
- **CUJ-16** — Transactional Model Merge (`/models/:id` → `Merge…`) · 1 shot
- **CUJ-17** — Targeted Bulk Edit (`/assets` & `/catalog`) · 2 shots
- **CUJ-18** — Unit-Level & Batch AI Enrichment (`/enrichment` → `Units` & Batch Review) · 1 shot
- **CUJ-19** — Shareable & Revocable Read-Only Links (`/events/:id` → `/share/:token` → `/settings`) · 3 shots
- **CUJ-20** — Typed AV Specs, Hygiene Cleanup & Metadata Enrichment (`/models/:id`, `/enrichment`) · 3 shots
- **CUJ-21** — Numeric RF MHz Overlap Detection & Empty Bulk Pool / Model Deletion (`/rf`, `/models/:id`) · 3 shots
- **CUJ-22** — MCP Creation Proposals: New Models, Linked Units, Bulk Stock & Duplicate Retargeting (`/enrichment`) · 1 shot
- **CUJ-23** — Wireless Families Taxonomy & Cross-Family RF Role Grouping (`/taxonomy?tab=wireless_families`, `/rf`) · 2 shots

> **Non-Visual Automated Coverage:** Offline `401` cache preservation, cold-offline launch hydration, and offline pinned patch-sheet hydration are verified in `@stagemanifest/state` unit tests; multi-hop routing, rollup peak math, changeover diffing, spec migration/hygiene auditing, RF overlap math, and hardware validation invariants are verified in `@stagemanifest/core` unit tests; and server-side RBAC, attachment security, taxonomy/catalog, bulk deletion, enrichment, share links, event lifecycle, and event patch/stage-plot API invariants are verified in `@stagemanifest/server` integration tests.

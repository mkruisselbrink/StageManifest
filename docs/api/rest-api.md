# StageManifest REST API Reference

All API endpoints return JSON with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff` (except raw file downloads and `204 No Content`). Cookie-authenticated mutating requests require matching `Origin` and `X-StageManifest-Request: 1` headers. Bearer tokens (`Authorization: Bearer smt_...`) are authorized via `token.scopes ∩ owner.role`.

## Health & Authentication

| Method   | Path                 | Description                                                                       |
| -------- | -------------------- | --------------------------------------------------------------------------------- |
| `GET`    | `/healthz`           | Liveness and SQLite readiness probe.                                              |
| `POST`   | `/api/auth/login`    | Authenticate with email/password; sets 30-day sliding session cookie.             |
| `POST`   | `/api/auth/logout`   | Revoke active session and clear session cookie.                                   |
| `GET`    | `/api/auth/me`       | Return current principal, `hasUsers` flag, currency, timezone, and `companyName`. |
| `POST`   | `/api/auth/password` | Change the authenticated user's password.                                         |
| `PATCH`  | `/api/settings`      | Update instance-wide settings such as `companyName` for print footers (`admin`).  |
| `GET`    | `/api/tokens`        | List API tokens for the authenticated admin.                                      |
| `POST`   | `/api/tokens`        | Mint a new scoped Bearer API token (plaintext returned once).                     |
| `DELETE` | `/api/tokens/:id`    | Revoke an API token.                                                              |

## Taxonomy (Categories, Manufacturers, Suppliers, Locations)

| Method   | Path                                      | Description                                                                                   |
| -------- | ----------------------------------------- | --------------------------------------------------------------------------------------------- |
| `GET`    | `/api/categories`                         | List all equipment categories.                                                                |
| `POST`   | `/api/categories`                         | Create a category (`admin`).                                                                  |
| `PATCH`  | `/api/categories/:id`                     | Update a category, including `defaultPorts` (`admin`).                                        |
| `POST`   | `/api/categories/:id/apply-default-ports` | Copy a category's `defaultPorts` onto active models in that category with no ports (`admin`). |
| `DELETE` | `/api/categories/:id`                     | Delete an unreferenced category (`admin`).                                                    |
| `GET`    | `/api/manufacturers`                      | List all manufacturers.                                                                       |
| `POST`   | `/api/manufacturers`                      | Create a manufacturer (`admin`).                                                              |
| `PATCH`  | `/api/manufacturers/:id`                  | Update a manufacturer (`admin`).                                                              |
| `DELETE` | `/api/manufacturers/:id`                  | Delete an unreferenced manufacturer (`admin`).                                                |
| `GET`    | `/api/suppliers`                          | List all suppliers.                                                                           |
| `POST`   | `/api/suppliers`                          | Create a supplier (`admin`).                                                                  |
| `PATCH`  | `/api/suppliers/:id`                      | Update a supplier (`admin`).                                                                  |
| `DELETE` | `/api/suppliers/:id`                      | Delete an unreferenced supplier (`admin`).                                                    |
| `GET`    | `/api/locations`                          | List all storage locations.                                                                   |
| `POST`   | `/api/locations`                          | Create a location (`admin`).                                                                  |
| `PATCH`  | `/api/locations/:id`                      | Update a location (`admin`).                                                                  |
| `DELETE` | `/api/locations/:id`                      | Delete a location, optionally merging bulk stock via `?mergeBulkIntoLocationId=`.             |
| `GET`    | `/api/signal-types`                       | List all built-in and custom interconnect signal types.                                       |
| `POST`   | `/api/signal-types`                       | Create a custom signal type (`admin`).                                                        |
| `PATCH`  | `/api/signal-types/:id`                   | Update a signal type (`admin`).                                                               |
| `DELETE` | `/api/signal-types/:id`                   | Delete a signal type (`admin`).                                                               |
| `GET`    | `/api/connector-types`                    | List all built-in and custom connector types with mating rules.                               |
| `POST`   | `/api/connector-types`                    | Create a custom connector type (`admin`).                                                     |
| `PATCH`  | `/api/connector-types/:id`                | Update a connector type (`admin`).                                                            |
| `DELETE` | `/api/connector-types/:id`                | Delete a connector type (`admin`).                                                            |
| `GET`    | `/api/stand-types`                        | List all built-in and custom stand & mount types with default Stage Plot elevations.          |
| `POST`   | `/api/stand-types`                        | Create a custom stand or mount type (`admin`).                                                |
| `PATCH`  | `/api/stand-types/:id`                    | Update a stand or mount type (`admin`).                                                       |
| `DELETE` | `/api/stand-types/:id`                    | Delete an unreferenced stand or mount type (`admin`, `409 in_use` if referenced).             |
| `GET`    | `/api/wireless-families`                  | List all built-in and custom wireless system families with compatibility links.               |
| `POST`   | `/api/wireless-families`                  | Create a wireless system family and sync bidirectional compatibility (`admin`).               |
| `PATCH`  | `/api/wireless-families/:id`              | Update a wireless system family and sync bidirectional compatibility (`admin`).               |
| `DELETE` | `/api/wireless-families/:id`              | Delete an unreferenced wireless system family (`admin`, `409 in_use` if referenced).          |

## Catalog (Models & Serialized Units)

| Method   | Path                            | Description                                                                                                                                              |
| -------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`    | `/api/models`                   | List models with optional filters (`categoryId`, `manufacturerId`, `trackingMode`, `q`, `missingManual`, `missingSpeakerRole`, `includeArchived`).       |
| `GET`    | `/api/models/:id`               | Get model details, units, and attachments (costs redacted for `crew`).                                                                                   |
| `POST`   | `/api/models`                   | Create an item model (`admin`).                                                                                                                          |
| `PATCH`  | `/api/models/:id`               | Update an item model (`admin`).                                                                                                                          |
| `DELETE` | `/api/models/:id`               | Soft-archive referenced models or hard-delete unreferenced models (`admin`).                                                                             |
| `GET`    | `/api/models/:id/merge-preview` | Preview transactional merge impact (`?targetId=`) across units, bulk pools, kits, events, patch lists, stage plots, and blank spec fills (`admin`).      |
| `POST`   | `/api/models/:id/merge`         | Atomically merge a duplicate source model into `targetModelId`, repointing all references, summing co-located bulk pools, and deleting source (`admin`). |
| `POST`   | `/api/models/bulk-edit`         | Batch-update Category, Manufacturer, or apply Category Default Ports across selected unported models (`admin`).                                          |
| `GET`    | `/api/units/next-tag`           | Preview the next sequential asset tag.                                                                                                                   |
| `GET`    | `/api/units`                    | List serialized units with optional filters.                                                                                                             |
| `GET`    | `/api/units/:id`                | Get unit details by ID or asset tag, including derived location state, children, issues, attachments, and assignments.                                   |
| `POST`   | `/api/units`                    | Create a serialized unit with atomic tag allocation and container cycle/depth checks (`admin`).                                                          |
| `PATCH`  | `/api/units/:id`                | Update a serialized unit, container parent, status, or spec overrides (`admin`).                                                                         |
| `POST`   | `/api/units/bulk-edit`          | Batch-update Status, `specOverrides` keys, or append notes across selected serialized units (`admin`).                                                   |
| `DELETE` | `/api/units/:id`                | Delete an unreferenced unit (`admin`).                                                                                                                   |

## Bulk Stock, Kits, Issues, Activity, Attachments & Legacy Redirects

| Method   | Path                             | Description                                                                                    |
| -------- | -------------------------------- | ---------------------------------------------------------------------------------------------- |
| `GET`    | `/api/bulk-stock`                | List bulk and consumable stock pools.                                                          |
| `PUT`    | `/api/bulk-stock`                | Upsert a bulk stock pool quantity (`admin`).                                                   |
| `DELETE` | `/api/bulk-stock/:id`            | Delete an unreferenced bulk stock pool (`admin`, returns `409` if referenced by events).       |
| `POST`   | `/api/bulk-stock/transfer`       | Transfer bulk stock quantity between locations or containers (`admin`).                        |
| `POST`   | `/api/bulk-stock/merge`          | Merge two bulk stock pools of the same model, repointing historical event refs (`admin`).      |
| `GET`    | `/api/kits`                      | List reusable gear kits and kit items.                                                         |
| `GET`    | `/api/kits/:id`                  | Get a single kit and its items.                                                                |
| `POST`   | `/api/kits`                      | Create a kit (`admin`).                                                                        |
| `PATCH`  | `/api/kits/:id`                  | Update a kit and its items (`admin`).                                                          |
| `DELETE` | `/api/kits/:id`                  | Delete a kit (`admin`).                                                                        |
| `GET`    | `/api/issues`                    | List maintenance/repair issues (`status`, `unitId`).                                           |
| `POST`   | `/api/issues`                    | Report a unit issue (`admin` or `crew`).                                                       |
| `PATCH`  | `/api/issues/:id`                | Update or resolve a unit issue (`admin` or `crew`).                                            |
| `DELETE` | `/api/issues/:id`                | Delete an issue record (`admin`).                                                              |
| `GET`    | `/api/activity`                  | Query audit activity logs (`sensitiveDetails` omitted for `crew`).                             |
| `POST`   | `/api/models/:id/attachments`    | Upload raw-binary attachment on a model (`admin`).                                             |
| `POST`   | `/api/units/:id/attachments`     | Upload raw-binary attachment on a unit (`crew` permitted for `kind=photo`).                    |
| `POST`   | `/api/events/:id/attachments`    | Upload raw-binary attachment on an event (`admin`).                                            |
| `GET`    | `/api/attachments/:id/file`      | Download or inline-view an attachment with safe MIME/CSP headers.                              |
| `GET`    | `/api/attachments/:id/thumbnail` | Serve a cached aspect-ratio-preserving WebP thumbnail (`?size=sm\|md\|lg`, `ETag`, `304`).     |
| `PATCH`  | `/api/attachments/:id`           | Reclassify an attachment's `kind` with magic-byte re-validation and hero photo sync (`admin`). |
| `DELETE` | `/api/attachments/:id`           | Delete an attachment metadata row (`admin`).                                                   |
| `GET`    | `/hardware/:snipeitId`           | Legacy Snipe-IT QR code `302` redirect to `/u/:assetTag`.                                      |

## Events, Packing, Readiness, Conflicts, WebSpeakerSim & Offline Bundles

| Method   | Path                                              | Description                                                                                                                                                                                                                  |
| -------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`    | `/api/events`                                     | List events (`gig`, `loan`, `repair`) with optional `status`/`kind` filters.                                                                                                                                                 |
| `GET`    | `/api/events/:id`                                 | Get full event details, items, unit assignments, container overrides, and waivers.                                                                                                                                           |
| `POST`   | `/api/events`                                     | Create an event (`admin`).                                                                                                                                                                                                   |
| `PATCH`  | `/api/events/:id`                                 | Update event metadata (`admin`).                                                                                                                                                                                             |
| `DELETE` | `/api/events/:id`                                 | Delete an event (`admin`).                                                                                                                                                                                                   |
| `POST`   | `/api/events/:id/duplicate`                       | Duplicate an event's planned items, pinned units, and full patch lists (acts, multi-hop patch devices, input/output rows with remapped `basePatchId` & `sharedStandWithPatchId` links) into a new `planned` event (`admin`). |
| `POST`   | `/api/events/:id/transition`                      | Transition event status (`planned -> packing <-> packed -> on_site -> returned`, `on_site -> packing`, `cancelled`) with snapshot materialization, unreturned admin check, and consumable decrement.                         |
| `POST`   | `/api/events/:id/items`                           | Add a model/quantity line item to an event (`admin`).                                                                                                                                                                        |
| `PATCH`  | `/api/events/:id/items/:itemId`                   | Update event item quantity/notes (`admin`) or bulk packed/returned check-offs (`admin`/`crew`).                                                                                                                              |
| `DELETE` | `/api/events/:id/items/:itemId`                   | Remove an event item (`admin`).                                                                                                                                                                                              |
| `POST`   | `/api/events/:id/apply-kit`                       | Apply a kit's models and pinned units to an event (`admin`).                                                                                                                                                                 |
| `POST`   | `/api/events/:id/assignments`                     | Bind/scan a serialized unit onto an event (auto-growing quantity if extra-scanned).                                                                                                                                          |
| `PATCH`  | `/api/events/:id/assignments/:assignmentId`       | Toggle unit packed/returned check-offs within allowed status windows.                                                                                                                                                        |
| `DELETE` | `/api/events/:id/assignments/:assignmentId`       | Remove a unit assignment from an event.                                                                                                                                                                                      |
| `PUT`    | `/api/events/:id/container-overrides`             | Create or update an `exclude` or `swap` container child override.                                                                                                                                                            |
| `DELETE` | `/api/events/:id/container-overrides/:overrideId` | Remove a container child override.                                                                                                                                                                                           |
| `GET`    | `/api/events/:id/readiness`                       | Compute exact max-flow cable, accessory, power, and wireless RF readiness report with Two-Tier Cable Readiness suppression and `patchSummary` when Patch List cable runs exist.                                              |
| `PUT`    | `/api/events/:id/waivers/:kind`                   | Upsert a requirement waiver on an event (`admin`).                                                                                                                                                                           |
| `DELETE` | `/api/events/:id/waivers/:kind`                   | Delete a requirement waiver on an event (`admin`).                                                                                                                                                                           |
| `GET`    | `/api/events/:id/conflicts`                       | Evaluate sweep-line concurrency, double-bookings, overdue, blocking issues, and loose-bulk warnings.                                                                                                                         |
| `POST`   | `/api/events/:id/wss-import`                      | Import speaker quantities from a WebSpeakerSim `.wss-project.json` file (`admin`).                                                                                                                                           |
| `GET`    | `/api/events/:id/wss-export`                      | Export event speakers into a WebSpeakerSim `.wss-project.json` bundle.                                                                                                                                                       |
| `GET`    | `/api/offline/event-bundle/:eventId`              | Download a cost-free read-only venue bundle (including `acts`, `patchDevices`, `inputPatches`, `outputPatches`, `embeddedDocuments`, and patch/event-referenced attachments) for offline PWA pinning.                        |

## Embedded Stage Documents (`WebStagePlot` & `WebSpeakerSim`)

| Method   | Path                                       | Description                                                                                                                                                                                      |
| -------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET`    | `/api/events/:id/documents`                | List embedded documents (`stageplot`, `speakersim`) for an event with `summary` and `derivedExports` (`events:read`, optional `?appKind=`).                                                      |
| `POST`   | `/api/events/:id/documents`                | Create a new named embedded document for an event with validated `summary` and optional `derivedExports` (`admin`).                                                                              |
| `GET`    | `/api/events/:id/documents/:docId`         | Retrieve a single embedded document including opaque `documentJson`, `revision`, `summary`, and `derivedExports` (`events:read`).                                                                |
| `PUT`    | `/api/events/:id/documents/:docId`         | Atomically save `documentJson`, `summary`, and `derivedExports` with strict `baseRevision` (`409` on conflict), validated `stage_underlay` asset cleanup, and readiness recomputation (`admin`). |
| `PATCH`  | `/api/events/:id/documents/:docId/summary` | Refresh `summary` and `derivedExports` without mutating `documentJson` or incrementing `revision` (`admin`, `409` on `baseRevision` mismatch).                                                   |
| `DELETE` | `/api/events/:id/documents/:docId`         | Delete an embedded document from an event (`admin`).                                                                                                                                             |
| `GET`    | `/api/events/:id/embed-context`            | Fetch `stageplotAppUrl`, `eventContext`, `catalogContext` (packed gear + catalog models), event `stage_underlay` assets, and companion documents (`events:read`).                                |

## Event Patch Lists, Multi-Act / Festival Base & Rollups

All read routes require `events:read` (`admin` or `crew`). Patch-authoring mutations require `admin` and remain editable through `on_site` (`planned`, `packing`, `packed`, `on_site`), while `POST /patch-rollup/sync` is restricted to `planned` and `packing`.

| Method   | Path                                           | Description                                                                                                                                                                                                                                                                                        |
| -------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`    | `/api/events/:id/patch-sheet`                  | Load an event's acts, named multi-hop patch devices, input/output patch rows, cross-act peak rollup, and live hardware validation diagnostics (`events:read`).                                                                                                                                     |
| `GET`    | `/api/events/:id/patch-rollup`                 | Compute cross-act peak gear, stand, and cable demand rollup plus hardware validation diagnostics for an event (`events:read`).                                                                                                                                                                     |
| `POST`   | `/api/events/:id/patch-rollup/sync`            | Transactionally add checked peak gear, stand, and cable deltas from the Patch List onto the Event Pack List (`admin`, `planned`/`packing` only).                                                                                                                                                   |
| `POST`   | `/api/events/:id/acts`                         | Create an event act or enable the event's unique `festival_base` house-patch layer (`admin`, editable through `on_site`).                                                                                                                                                                          |
| `PATCH`  | `/api/events/:id/acts/:actId`                  | Rename, reorder, or update validated set-time windows/notes on an act (`admin`, editable through `on_site`).                                                                                                                                                                                       |
| `DELETE` | `/api/events/:id/acts/:actId`                  | Delete an act and cascade its input/output patch rows (`admin`, editable through `on_site`).                                                                                                                                                                                                       |
| `POST`   | `/api/events/:id/acts/:actId/clone`            | Clone an `act` (rejecting `festival_base` with `400`) and its patch rows—remapping `sharedStandWithPatchId` links and preserving `basePatchId` overrides—into a new act (`admin`, editable through `on_site`).                                                                                     |
| `POST`   | `/api/events/:id/patch-devices`                | Add a named mixer, stagebox, or subsnake/CAT-box with optional same-event upstream link, pinned unit (model-validated), and trunk length (`admin`, editable through `on_site`).                                                                                                                    |
| `PATCH`  | `/api/events/:id/patch-devices/:deviceId`      | Update a named patch device's label, model, unit pin, upstream link, or trunk length (`admin`, editable through `on_site`).                                                                                                                                                                        |
| `DELETE` | `/api/events/:id/patch-devices/:deviceId`      | Delete a named patch device (`ON DELETE SET NULL` + scrubs references from `routing_hops_json`; `admin`, editable through `on_site`).                                                                                                                                                              |
| `POST`   | `/api/events/:id/acts/:actId/inputs`           | Add a single input patch row (smart 48V auto-default from model specs/ports), stereo pair (`stereoPair: true`, optional `shareStandForStereo`), batch blank rows (`count`), or base override (`basePatchId` + `overrideAction`; `409` on duplicate override; `admin`, editable through `on_site`). |
| `PATCH`  | `/api/events/:id/acts/:actId/inputs/:patchId`  | Update an input patch row's source, mic/DI, 48V, stand/shared-stand, multi-hop routing, changeover mode, or cable length (`admin`, editable through `on_site`).                                                                                                                                    |
| `DELETE` | `/api/events/:id/acts/:actId/inputs/:patchId`  | Delete an input patch row or revert a `festival_base` override (`admin`, editable through `on_site`).                                                                                                                                                                                              |
| `POST`   | `/api/events/:id/acts/:actId/outputs`          | Add a single output mix/bus patch row, stereo output pair (`stereoPair: true`, auto-incrementing hops and bus labels), or base override (`basePatchId` + `overrideAction`; `admin`, editable through `on_site`).                                                                                   |
| `PATCH`  | `/api/events/:id/acts/:actId/outputs/:patchId` | Update an output patch row's bus name, console output, return hop, destination, changeover mode, or cable (`admin`, editable through `on_site`).                                                                                                                                                   |
| `DELETE` | `/api/events/:id/acts/:actId/outputs/:patchId` | Delete an output patch row or revert a `festival_base` override (`admin`, editable through `on_site`).                                                                                                                                                                                             |

## Event Stage Plots, AC Power Budgeting & Cable Verification

| Method   | Path                                                | Description                                                                                                                                                                                                    |
| -------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`    | `/api/events/:id/stage-plots`                       | Load all acts' Stage Plots, `festival_base`-resolved effective plots, and live AC power + cable run verification (`events:read`).                                                                              |
| `GET`    | `/api/events/:id/stage-plots/verify`                | Run cross-act Stage Plot electrical load, outlet, connector mating, multi-tap stringer, and inventory cable length verification (`events:read`).                                                               |
| `PUT`    | `/api/events/:id/acts/:actId/stage-plot`            | Upsert an act's 2D Stage Plot (nodes, venue power drops, signal/power runs, underlay config) and transactionally auto-sync 3D routed lengths back to linked Patch List rows and patch device trunks (`admin`). |
| `DELETE` | `/api/events/:id/acts/:actId/stage-plot`            | Delete an act's Stage Plot (`admin`).                                                                                                                                                                          |
| `POST`   | `/api/events/:id/acts/:actId/stage-plot/import-wss` | Import or update 2D speaker `(x, y)` positions and elevations on an act's Stage Plot from an uploaded or attached `.wss-project.json` bundle (`admin`).                                                        |

## AI Enrichment, RF Overview & Valuation

| Method | Path                                                            | Description                                                                                                                                               |
| ------ | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/api/enrichment/pending-count`                                 | Return lightweight pending proposal counts across model, unit, and creation queues (`admin`).                                                             |
| `GET`  | `/api/enrichment/proposals`                                     | List AI enrichment proposals with live 3-way diffs and staged attachments (`admin`).                                                                      |
| `POST` | `/api/models/:id/proposals`                                     | Submit an enrichment proposal for a model, superseding prior pending proposals.                                                                           |
| `POST` | `/api/models/:id/proposal-attachments`                          | Stage a model attachment (manual, datasheet, photo, speaker JSON, or other) for review (`catalog:enrich`).                                                |
| `GET`  | `/api/enrichment/attachments/:id/file`                          | Stream a staged enrichment attachment preview inline/download (`admin`).                                                                                  |
| `GET`  | `/api/unit-enrichment-proposals`                                | List unit-level AI enrichment proposals with live 3-way diffs and staged unit attachments (`admin`).                                                      |
| `POST` | `/api/unit-enrichment-proposals`                                | Submit a unit-level enrichment proposal (`specOverrides`, serial, weight, purchase metadata, notes), superseding prior pending (`catalog:enrich`).        |
| `POST` | `/api/unit-enrichment-proposals/:id/attachments`                | Stage a unit attachment (label photo, receipt/invoice, calibration doc, etc.) on a pending unit proposal (`catalog:enrich` + `attachments:write`).        |
| `POST` | `/api/units/:id/proposal-attachments`                           | Stage a unit attachment (including `receipt`) directly by `unitId`, attaching to or creating a pending proposal (`catalog:enrich` + `attachments:write`). |
| `GET`  | `/api/unit-enrichment-proposals/attachments/:attachmentId/file` | Stream a staged unit enrichment attachment preview (`admin`).                                                                                             |
| `POST` | `/api/unit-enrichment-proposals/:id/approve`                    | Selectively approve per-field unit overrides and staged attachments with 3-way stale check (`admin`).                                                     |
| `POST` | `/api/unit-enrichment-proposals/:id/reject`                     | Reject a unit enrichment proposal and clean up its staged blobs (`admin`).                                                                                |
| `POST` | `/api/enrichment-proposals/batch`                               | Submit up to 50 model and/or unit enrichment proposals in one batch request (`catalog:enrich`).                                                           |
| `POST` | `/api/enrichment-proposals/batch-review`                        | Batch-approve or batch-reject selected non-stale model/unit proposals, skipping stale ones (`admin`).                                                     |
| `POST` | `/api/enrichment/proposals/:id/approve`                         | Approve selected fields & staged attachments with 3-way `baseUpdatedAt` stale check (`admin`).                                                            |
| `POST` | `/api/enrichment/proposals/:id/reject`                          | Reject a pending enrichment proposal and delete its staged attachment blobs (`admin`).                                                                    |
| `GET`  | `/api/creation-proposals`                                       | List pending/all creation proposals (`modelProposals`, `unitProposals`, `bulkProposals`) with duplicate hints (`admin`).                                  |
| `POST` | `/api/creation-proposals/batch`                                 | Batch-submit up to 50 new model, linked unit, and bulk stock creation proposals using `clientRef` (`catalog:enrich`).                                     |
| `POST` | `/api/model-creation-proposals`                                 | Propose a brand-new catalog model for admin review (`catalog:enrich`).                                                                                    |
| `POST` | `/api/model-creation-proposals/:id/attachments`                 | Stage a model attachment on a pending model creation proposal (`catalog:enrich` + `attachments:write`).                                                   |
| `GET`  | `/api/model-creation-proposals/attachments/:attachmentId/file`  | Stream a staged model creation attachment preview (`admin`).                                                                                              |
| `POST` | `/api/model-creation-proposals/:id/approve`                     | Approve & create a new model (with optional inline overrides and `approveLinked` child approval) (`admin`).                                               |
| `POST` | `/api/model-creation-proposals/:id/retarget`                    | Reject a duplicate model creation proposal and re-point linked unit/bulk proposals to an existing `targetModelId` (`admin`).                              |
| `POST` | `/api/model-creation-proposals/:id/reject`                      | Reject a pending model creation proposal (`409` if linked children exist unless `cascadeReject: true`) (`admin`).                                         |
| `POST` | `/api/unit-creation-proposals`                                  | Propose new serialized unit(s) targeting an existing `modelId` or pending `modelCreationProposalId` (`catalog:enrich`).                                   |
| `POST` | `/api/unit-creation-proposals/:id/attachments`                  | Stage a unit attachment (including `receipt`) on a pending unit creation proposal (`catalog:enrich` + `attachments:write`).                               |
| `GET`  | `/api/unit-creation-proposals/attachments/:attachmentId/file`   | Stream a staged unit creation attachment preview (`admin`).                                                                                               |
| `POST` | `/api/unit-creation-proposals/:id/approve`                      | Approve & create unit(s) with sequential tag allocation, inline overrides, and shared-blob receipt promotion (`admin`).                                   |
| `POST` | `/api/unit-creation-proposals/:id/reject`                       | Reject a pending unit creation proposal and clean up staged blobs (`admin`).                                                                              |
| `POST` | `/api/bulk-stock-proposals`                                     | Propose a bulk/consumable stock addition (`add` or `set`) targeting a model or pending model proposal (`catalog:enrich`).                                 |
| `POST` | `/api/bulk-stock-proposals/:id/approve`                         | Approve & apply a bulk stock addition/set proposal with optional inline overrides (`admin`).                                                              |
| `POST` | `/api/bulk-stock-proposals/:id/reject`                          | Reject a pending bulk stock proposal (`admin`).                                                                                                           |
| `POST` | `/api/kit-proposals`                                            | Propose a new reusable kit or an update to an existing kit (`kitId`) for admin review (`catalog:enrich`).                                                 |
| `POST` | `/api/kit-proposals/:id/approve`                                | Approve a pending kit proposal, creating or updating the kit and its items transactionally (`admin`).                                                     |
| `POST` | `/api/kit-proposals/:id/reject`                                 | Reject a pending kit proposal (`admin`).                                                                                                                  |
| `GET`  | `/api/rf/overview`                                              | Group wireless inventory by `(systemFamily, normalizedBand)` and active events.                                                                           |
| `GET`  | `/api/valuation`                                                | Compute exact integer-cent inventory and optional per-event valuation (`admin`).                                                                          |

## Shareable & Revocable Read-Only Links

| Method   | Path                          | Description                                                                                                                                                      |
| -------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`    | `/api/share-links`            | List shareable read-only links with computed `active`/`expired`/`revoked` status and hit counts (`admin`, optional `?eventId=`).                                 |
| `POST`   | `/api/share-links`            | Create a live shareable read-only link (`filtered_catalog`, `filtered_assets`, or `event_advancing` for full event or single act) (`admin`).                     |
| `PATCH`  | `/api/share-links/:id`        | Update a share link's label, expiry, or redaction/section scope (`admin`).                                                                                       |
| `POST`   | `/api/share-links/:id/revoke` | Instantly revoke a share link (`admin`).                                                                                                                         |
| `DELETE` | `/api/share-links/:id`        | Delete a share link and its access logs (`admin`).                                                                                                               |
| `GET`    | `/api/share-links/:id/logs`   | Retrieve recent human and bot access log entries for a share link (`admin`).                                                                                     |
| `GET`    | `/api/share/:token`           | Public unauthenticated read-only share payload with `Cache-Control: no-store`, bot-aware hit tracking, strict server-side redaction, and `410` on revoke/expiry. |

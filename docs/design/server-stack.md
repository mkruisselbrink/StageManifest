# Design: Minimal Pure-TS Runtime Stack for `@stagemanifest/server`

## 1. Goal & Scope

Relax the zero-third-party-runtime-dependency rule **only inside `@stagemanifest/server`** to adopt three small, well-maintained, pure-TypeScript libraries—**Zod v4**, **Hono**, and **Drizzle ORM**—in order to:

1. Eliminate unchecked runtime JSON casts and ad-hoc input validation across API routes.
2. Replace hand-rolled HTTP routing, middleware plumbing, and static file serving with a battle-tested Web-standard layer that fixes subtle security/HTTP edge cases.
3. Replace scattered raw SQL queries, positional `?` inserts, and hand-maintained SQL DDL with a single TypeScript schema (`schema.ts`) and compile-time checked queries on top of Node 26’s built-in `node:sqlite`.

### Non-Goals & Preserved Invariants

- **Core & browser packages stay untouched:** `@stagemanifest/core`, `@stagemanifest/snipeit-import`, `@stagemanifest/state`, and `@stagemanifest/pwa` remain at `0` third-party runtime dependencies, and `app` keeps `lit` as its sole browser runtime dependency.
- **Zero native C++ addons:** No `better-sqlite3`, `argon2`, or `bcrypt`. Everything remains pure JS/TS on top of Node 26 built-ins (`node:sqlite`, `node:crypto`, `node:net`).
- **Node 26 native TypeScript execution:** No build-time client codegen, compatible with `erasableSyntaxOnly` and `verbatimModuleSyntax`.
- **No API contract changes:** All HTTP routes, status codes, `{ error: { code, message, details? } }` envelopes, cookies, and auth/CSRF semantics remain backward-compatible.

---

## 2. Dependency Footprint

| Layer                    | Package(s)                                  | Scope                             | Native Addons |  License   |
| :----------------------- | :------------------------------------------ | :-------------------------------- | :-----------: | :--------: |
| **Validation**           | `zod` (v4)                                  | runtime (`@stagemanifest/server`) |     None      |    MIT     |
| **HTTP / Routing**       | `hono`, `@hono/node-server`                 | runtime (`@stagemanifest/server`) |     None      |    MIT     |
| **SQLite ORM / Builder** | `drizzle-orm` (+ thin `node:sqlite` driver) | runtime (`@stagemanifest/server`) |     None      | Apache-2.0 |
| **Migration CLI**        | `drizzle-kit`                               | **devDependency only**            |     None      | Apache-2.0 |

---

## 3. Architecture

### 3.1 Server-Only Runtime Validation — Zod v4

- Keep Zod **server-only** (no browser bundle overhead).
- Author **explicit API DTO schemas** per route/domain (`CreateUnitSchema`, `PatchUnitSchema`, `CreateAssignmentSchema`, etc.) rather than coupling HTTP payloads directly to DB tables.
- Centralize `parseBody(schema, input)` / `parseQuery(schema, params)` helpers that format failures directly into StageManifest’s `{ error: { code: 'invalid_input', message, details } }` envelope.
- Validate `ServerConfig` environment variables in `config.ts`, plus unit statuses (`'available' | 'needs_repair' | 'missing' | 'retired'`), event statuses, binding modes, dates, and versioned JSON columns at write boundaries.

### 3.2 HTTP Routing, Middleware & Static Serving — Hono

- Build the HTTP app with `new Hono<{ Variables: AppVariables }>()` and mount it on Node’s `http.Server` via `@hono/node-server` (`createAdaptorServer`), preserving `AppServerHandle` (`start()`, `close()`, `server`, `db`, `config`).
- Composable middleware pipeline:
  1. Request ID (`X-Request-Id`) and structured JSON access logging (`ts`, `requestId`, `method`, `path`, `status`, `durationMs`).
  2. Security headers (`X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store` on `/api/*`, `SPA_CSP` + `Referrer-Policy` on HTML).
  3. Body size caps (`2 MB` default JSON cap, configurable `MAX_UPLOAD_MB` for binary uploads).
  4. Trusted-proxy IP resolution reusing `resolveClientIp` + `net.BlockList` from `auth/security.ts`.
  5. Declarative `requireAuth(action)` middleware enforcing session/Bearer resolution, sliding session refresh, CSRF checks for cookie mutations, and central `authorize(action, principal)` RBAC.
  6. Central `app.onError()` translating `HttpError` and SQLite `UNIQUE` / `FOREIGN KEY` constraint failures into the standard JSON error envelope.
  7. Safe static asset & SPA fallback serving with path-traversal protection, `HEAD`, `ETag`/`304`, and `sw.js` `no-cache` headers.

### 3.3 Typed SQLite Layer & Migrations — Drizzle ORM + `drizzle-kit`

- **Single source of truth (`packages/server/src/db/schema.ts`):** Define all SQLite tables once in Drizzle TypeScript with `camelCase` properties mapped to `snake_case` SQL columns and typed JSON columns.
- **Pure-TS Node 26 `node:sqlite` driver (`packages/server/src/db/node-sqlite-driver.ts`):** Adapts `drizzle-orm`’s synchronous `SQLiteSession` and `SQLiteSyncDialect` directly onto Node 26’s built-in `DatabaseSync` (`stmt.setReturnArrays(true)` + `BEGIN IMMEDIATE` / `SAVEPOINT`), with zero native addons.
  - **Planned Drizzle v1.0 follow-up:** Stable `drizzle-orm@0.45.x` does not yet ship an official `drizzle-orm/node-sqlite` export (currently only available in `1.0.0-beta`). Once Drizzle ORM v1.0 releases stable, replace `packages/server/src/db/node-sqlite-driver.ts` with the upstream `drizzle-orm/node-sqlite` driver in `packages/server/src/db/adapter.ts` without modifying schemas or queries.
- **Baseline migrations via `drizzle-kit` + idempotent seeding:**
  - Single generated baseline (`packages/server/drizzle/0000_initial.sql`) via `drizzle-kit generate`, bridged cleanly for pre-existing local databases so no data is lost.
  - Builtin data seeding (`DEFAULT_SIGNAL_TYPES`, `DEFAULT_CONNECTOR_TYPES`) extracted into an idempotent `seedBuiltins(orm)` startup step decoupled from schema DDL.

---

## 4. Phased Migration Plan

1. **Phase 1 — Zod v4:** Validate `ServerConfig` and all API request bodies via explicit domain DTO schemas + `parseBody()`, and cap `LoginRateLimiter` memory growth.
2. **Phase 2 — Hono:** Replace custom `Router` + `http.createServer` + `tryServeStatic` with Hono + `@hono/node-server`, keeping `AppServerHandle` and every HTTP contract identical.
3. **Phase 3 — Drizzle Schema & Baseline:** Author `db/schema.ts`, `db/node-sqlite-driver.ts`, `drizzle.config.ts`, baseline SQL migration, and `seedBuiltins(orm)` alongside existing `DatabaseAdapter`.
4. **Phase 4 — Incremental Route Query Migration:** Migrate server routes domain-by-domain to typed Drizzle queries, shrinking manual row mappers and eliminating positional `?` SQL assembly.

---

## 5. What Intentionally Stays Zero-Dep

- **Password hashing & tokens** (`auth/password.ts`): `node:crypto` `scrypt` (`N=131072, r=8, p=1`), `timingSafeEqual`, and `randomBytes(32)`.
- **Trusted-proxy CIDR matching** (`auth/security.ts`): `node:net` `BlockList` + `isIP`.
- **Attachment magic-byte verification** (`storage/attachments.ts`): Strict leading-byte checks for JPEG, PNG, WebP, GIF, and PDF.
- **Core, import, state, and PWA packages:** All remain dependency-free.

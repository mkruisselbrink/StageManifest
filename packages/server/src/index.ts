// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Public entrypoint for `@stagemanifest/server`. */

export { loadServerConfig, type ServerConfig } from './config.js';
export { openDatabase, type DatabaseAdapter, type StageManifestOrm } from './db/adapter.js';
export { MIGRATIONS_DIR, runMigrations } from './db/migrate.js';
export * as dbSchema from './db/schema.js';
export { seedBuiltins } from './db/seed.js';
export { applySnipeItImportPlan, type ApplySnipeItImportResult } from './db/import-snipeit.js';
export { createBackup, type BackupResult } from './db/backup.js';
export { generateOpaqueToken, hashPassword, hashToken, verifyPassword } from './auth/password.js';
export {
  authorize,
  canViewCosts,
  type AuthAction,
  type AuthPrincipal,
} from './auth/permissions.js';
export {
  LoginRateLimiter,
  SESSION_TTL_MS,
  buildClearSessionCookie,
  buildSessionSetCookie,
  buildTrustedProxyMatcher,
  getSessionCookieName,
  parseCookies,
  resolveClientIp,
  validateCsrfForCookieMutation,
} from './auth/security.js';
export {
  buildAttachmentResponseHeaders,
  gcOrphanBlobs,
  saveAttachment,
  type SaveAttachmentInput,
} from './storage/attachments.js';
export { HttpError } from './http/errors.js';
export {
  listAppRoutes,
  type AppContext,
  type AppEnv,
  type AppHono,
  type AppMiddleware,
  type AppVariables,
  type RegisteredRouteInfo,
} from './http/app-env.js';
export { buildApiApp, createAppServer, type AppServerHandle } from './server.js';
export { runCli } from './cli.js';

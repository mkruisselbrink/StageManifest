// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Public entrypoint for `@stagemanifest/server`. */

export { loadServerConfig, type ServerConfig } from './config.js';
export { openDatabase, type DatabaseAdapter } from './db/adapter.js';
export { SCHEMA_MIGRATIONS, runMigrations, type SchemaMigration } from './db/migrate.js';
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
export {
  HttpError,
  listAppRoutes,
  type AppContext,
  type AppEnv,
  type AppHono,
  type AppMiddleware,
  type AppVariables,
  type RegisteredRouteInfo,
} from './http/router.js';
export { buildApiApp, createAppServer, type AppServerHandle } from './server.js';
export { runCli } from './cli.js';

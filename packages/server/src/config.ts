// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Deployment-agnostic environment configuration parser for `@stagemanifest/server`.
 */

import fs from 'node:fs';
import path from 'node:path';

/** Runtime configuration for the StageManifest HTTP server. */
export interface ServerConfig {
  readonly host: string;
  readonly port: number;
  readonly dataDir: string;
  readonly dbPath: string;
  readonly uploadsDir: string;
  readonly publicOrigin: string;
  readonly isHttpsOrigin: boolean;
  readonly clientIpHeader: string | null;
  readonly trustedProxyCidrs: readonly string[];
  readonly instanceTimezone: string;
  readonly instanceCurrency: string;
  readonly turnaroundBufferHours: number;
  readonly maxUploadBytes: number;
  readonly staticDir: string | null;
  readonly scryptCostN: number;
}

function parseCidrSource(raw: string | undefined): string[] {
  if (!raw || !raw.trim()) return [];
  const trimmed = raw.trim();
  // If value points to an existing file on disk, read newline-delimited CIDRs from it.
  if (!trimmed.includes(',') && fs.existsSync(trimmed) && fs.statSync(trimmed).isFile()) {
    return fs
      .readFileSync(trimmed, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.replace(/#.*$/, '').trim())
      .filter(Boolean);
  }
  return trimmed
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Parses `ServerConfig` from environment variables (defaults suitable for local development).
 */
export function loadServerConfig(
  env: Readonly<Record<string, string | undefined>> = process.env,
): ServerConfig {
  const host = env.HOST?.trim() || '127.0.0.1';
  const port = Number.parseInt(env.PORT ?? '3100', 10);
  if (!Number.isFinite(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid PORT: "${env.PORT ?? ''}"`);
  }

  const dataDir = path.resolve(env.DATA_DIR?.trim() || './data');
  const dbPath = env.DB_PATH?.trim()
    ? path.resolve(env.DB_PATH.trim())
    : path.join(dataDir, 'stagemanifest.sqlite');
  const uploadsDir = env.UPLOADS_DIR?.trim()
    ? path.resolve(env.UPLOADS_DIR.trim())
    : path.join(dataDir, 'uploads');
  const publicOrigin = (
    env.PUBLIC_ORIGIN?.trim() || `http://${host === '0.0.0.0' ? 'localhost' : host}:${port || 3100}`
  ).replace(/\/+$/, '');

  const maxUploadMb = Math.max(1, Number.parseFloat(env.MAX_UPLOAD_MB ?? '50') || 50);
  const turnaroundBufferHours = Math.max(
    0,
    Number.parseFloat(env.TURNAROUND_BUFFER_HOURS ?? '0') || 0,
  );
  const scryptCostN = Number.parseInt(env.SCRYPT_COST_N ?? '131072', 10);

  const defaultStaticDir = path.resolve('./app/dist');
  const resolvedStaticDir = env.STATIC_DIR?.trim()
    ? path.resolve(env.STATIC_DIR.trim())
    : fs.existsSync(path.join(defaultStaticDir, 'index.html'))
      ? defaultStaticDir
      : null;

  return {
    host,
    port,
    dataDir,
    dbPath,
    uploadsDir,
    publicOrigin,
    isHttpsOrigin: publicOrigin.startsWith('https://'),
    clientIpHeader: env.CLIENT_IP_HEADER?.trim().toLowerCase() || null,
    trustedProxyCidrs: parseCidrSource(env.TRUSTED_PROXY_CIDRS),
    instanceTimezone:
      env.INSTANCE_TIMEZONE?.trim() || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    instanceCurrency: env.INSTANCE_CURRENCY?.trim() || 'USD',
    turnaroundBufferHours,
    maxUploadBytes: Math.round(maxUploadMb * 1024 * 1024),
    staticDir: resolvedStaticDir,
    scryptCostN: Number.isFinite(scryptCostN) && scryptCostN >= 16384 ? scryptCostN : 131072,
  };
}

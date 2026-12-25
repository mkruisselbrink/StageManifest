// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Deployment-agnostic environment configuration parser for `@stagemanifest/server`,
 * validated at startup with Zod v4.
 */

import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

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
  readonly stageplotAppUrl: string;
  readonly stageplotAppOrigin: string;
  readonly speakersimAppUrl: string;
  readonly speakersimAppOrigin: string;
}

const RawEnvSchema = z.object({
  HOST: z.string().optional(),
  PORT: z.string().optional(),
  DATA_DIR: z.string().optional(),
  DB_PATH: z.string().optional(),
  UPLOADS_DIR: z.string().optional(),
  PUBLIC_ORIGIN: z.string().optional(),
  CLIENT_IP_HEADER: z.string().optional(),
  TRUSTED_PROXY_CIDRS: z.string().optional(),
  INSTANCE_TIMEZONE: z.string().optional(),
  INSTANCE_CURRENCY: z.string().optional(),
  TURNAROUND_BUFFER_HOURS: z.string().optional(),
  MAX_UPLOAD_MB: z.string().optional(),
  STATIC_DIR: z.string().optional(),
  SCRYPT_COST_N: z.string().optional(),
  STAGEPLOT_APP_URL: z.string().optional(),
  SPEAKERSIM_APP_URL: z.string().optional(),
});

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

function parseOptionalHttpUrl(
  raw: string | undefined,
  envKey: string,
): { readonly url: string; readonly origin: string } {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) {
    return { url: '', origin: '' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Invalid ${envKey}: "${trimmed}"`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Invalid ${envKey} protocol "${parsed.protocol}": expected http: or https:`);
  }
  return {
    url: trimmed.replace(/\/+$/, ''),
    origin: parsed.origin,
  };
}

/**
 * Parses `ServerConfig` from environment variables (defaults suitable for local development).
 */
export function loadServerConfig(
  env: Readonly<Record<string, string | undefined>> = process.env,
): ServerConfig {
  const parsedEnv = RawEnvSchema.parse(env);

  const host = parsedEnv.HOST?.trim() || '127.0.0.1';
  const portRaw = parsedEnv.PORT ?? '3100';
  const port = Number.parseInt(portRaw, 10);
  if (!/^\d+$/.test(portRaw.trim()) || !Number.isFinite(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid PORT: "${parsedEnv.PORT ?? ''}"`);
  }

  const dataDir = path.resolve(parsedEnv.DATA_DIR?.trim() || './data');
  const dbPath = parsedEnv.DB_PATH?.trim()
    ? path.resolve(parsedEnv.DB_PATH.trim())
    : path.join(dataDir, 'stagemanifest.sqlite');
  const uploadsDir = parsedEnv.UPLOADS_DIR?.trim()
    ? path.resolve(parsedEnv.UPLOADS_DIR.trim())
    : path.join(dataDir, 'uploads');
  const publicOrigin = (
    parsedEnv.PUBLIC_ORIGIN?.trim() ||
    `http://${host === '0.0.0.0' ? 'localhost' : host}:${port || 3100}`
  ).replace(/\/+$/, '');

  const maxUploadMb = Math.max(1, Number.parseFloat(parsedEnv.MAX_UPLOAD_MB ?? '50') || 50);
  const turnaroundBufferHours = Math.max(
    0,
    Number.parseFloat(parsedEnv.TURNAROUND_BUFFER_HOURS ?? '0') || 0,
  );
  const scryptCostN = Number.parseInt(parsedEnv.SCRYPT_COST_N ?? '131072', 10);

  const defaultStaticDir = path.resolve('./app/dist');
  const resolvedStaticDir = parsedEnv.STATIC_DIR?.trim()
    ? path.resolve(parsedEnv.STATIC_DIR.trim())
    : fs.existsSync(path.join(defaultStaticDir, 'index.html'))
      ? defaultStaticDir
      : null;

  const stageplotApp = parseOptionalHttpUrl(parsedEnv.STAGEPLOT_APP_URL, 'STAGEPLOT_APP_URL');
  const speakersimApp = parseOptionalHttpUrl(parsedEnv.SPEAKERSIM_APP_URL, 'SPEAKERSIM_APP_URL');

  return {
    host,
    port,
    dataDir,
    dbPath,
    uploadsDir,
    publicOrigin,
    isHttpsOrigin: publicOrigin.startsWith('https://'),
    clientIpHeader: parsedEnv.CLIENT_IP_HEADER?.trim().toLowerCase() || null,
    trustedProxyCidrs: parseCidrSource(parsedEnv.TRUSTED_PROXY_CIDRS),
    instanceTimezone:
      parsedEnv.INSTANCE_TIMEZONE?.trim() ||
      Intl.DateTimeFormat().resolvedOptions().timeZone ||
      'UTC',
    instanceCurrency: parsedEnv.INSTANCE_CURRENCY?.trim() || 'USD',
    turnaroundBufferHours,
    maxUploadBytes: Math.round(maxUploadMb * 1024 * 1024),
    staticDir: resolvedStaticDir,
    scryptCostN: Number.isFinite(scryptCostN) && scryptCostN >= 16384 ? scryptCostN : 131072,
    stageplotAppUrl: stageplotApp.url,
    stageplotAppOrigin: stageplotApp.origin,
    speakersimAppUrl: speakersimApp.url,
    speakersimAppOrigin: speakersimApp.origin,
  };
}

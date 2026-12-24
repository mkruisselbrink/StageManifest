// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Resolves a live `WebStagePlot` origin for documentation and CUJ screenshot
 * generators: uses `STAGEPLOT_APP_URL` if set, otherwise boots Vite from
 * `WEBSTAGEPLOT_DIR` (or sibling `../WebStagePlot`) when present on disk, or
 * returns `null` so scripts fall back cleanly on standalone clones.
 */

import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const DEFAULT_WEBSTAGEPLOT_DIR = path.resolve(import.meta.dirname, '../../../WebStagePlot');

/** Handle to a resolved external or spawned `WebStagePlot` dev server. */
export interface DocsWebStagePlotHandle {
  readonly url: string;
  readonly origin: string;
  close(): Promise<void>;
}

async function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close();
        reject(new Error('Failed to bind free local TCP port'));
        return;
      }
      const { port } = addr;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
    srv.on('error', reject);
  });
}

async function waitForHttpReady(url: string, proc: ChildProcess, logs: string[]): Promise<void> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (proc.exitCode !== null) {
      throw new Error(
        `WebStagePlot Vite server exited early (${proc.exitCode}):\n${logs.join('')}`,
      );
    }
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server still booting.
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for WebStagePlot server at ${url}:\n${logs.join('')}`);
}

/**
 * Resolves a live `WebStagePlot` instance for `docs:screenshots` and `docs:cujs`.
 * Never throws if no local `WebStagePlot` checkout exists; returns `null` instead.
 */
export async function resolveDocsWebStagePlot(): Promise<DocsWebStagePlotHandle | null> {
  const envUrl = process.env.STAGEPLOT_APP_URL?.trim();
  if (envUrl) {
    const parsed = new URL(envUrl);
    return {
      url: parsed.toString(),
      origin: parsed.origin,
      close: async () => {},
    };
  }

  const candidateDir = process.env.WEBSTAGEPLOT_DIR?.trim()
    ? path.resolve(process.env.WEBSTAGEPLOT_DIR.trim())
    : DEFAULT_WEBSTAGEPLOT_DIR;
  const pkgPath = path.join(candidateDir, 'package.json');
  const viteBin = path.join(candidateDir, 'node_modules/vite/bin/vite.js');
  if (!fs.existsSync(pkgPath) || !fs.existsSync(viteBin)) {
    return null;
  }

  const port = await getFreePort();
  const origin = `http://127.0.0.1:${port}`;
  const url = `${origin}/`;
  const logs: string[] = [];
  const proc = spawn(
    process.execPath,
    [viteBin, '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    {
      cwd: candidateDir,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, BROWSER: 'none' },
    },
  );
  proc.stdout?.on('data', (d: Buffer) => logs.push(d.toString('utf8')));
  proc.stderr?.on('data', (d: Buffer) => logs.push(d.toString('utf8')));

  try {
    await waitForHttpReady(url, proc, logs);
  } catch (err) {
    if (proc.exitCode === null) proc.kill('SIGTERM');
    throw err;
  }

  return {
    url,
    origin,
    close: async () => {
      if (proc.exitCode !== null) return;
      proc.kill('SIGTERM');
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 2000);
        proc.once('exit', () => {
          clearTimeout(timer);
          resolve();
        });
      });
    },
  };
}

// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Operational CLI (`stagemanifest`) for serving the app, managing users/sessions/tokens,
 * importing Snipe-IT backups, running migrations, creating verified hot backups, and
 * garbage-collecting orphaned attachment blobs.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createId, normalizeInstant, type TokenScope, type UserRole } from '@stagemanifest/core';
import { parseSnipeItBackupZip } from '@stagemanifest/snipeit-import';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { generateOpaqueToken, hashPassword, hashToken } from './auth/password.js';
import { loadServerConfig } from './config.js';
import { openDatabase } from './db/adapter.js';
import { createBackup } from './db/backup.js';
import { applySnipeItImportPlan } from './db/import-snipeit.js';
import { runMigrations } from './db/migrate.js';
import { apiTokens, sessions, users } from './db/schema.js';
import { createAppServer } from './server.js';
import { gcOrphanBlobs } from './storage/attachments.js';

function getFlag(args: readonly string[], name: string): string | undefined {
  const idx = args.indexOf(name);
  if (idx === -1) return undefined;
  return args[idx + 1];
}

function hasFlag(args: readonly string[], name: string): boolean {
  return args.includes(name);
}

/** Executes a CLI invocation given `argv` (excluding node and script path). */
export async function runCli(argv: readonly string[]): Promise<number> {
  const config = loadServerConfig();
  const [cmd, sub, ...rest] = argv;

  if (!cmd || cmd === '--help' || cmd === '-h') {
    process.stdout.write(
      [
        'Usage: stagemanifest <command>',
        '  serve                                          Start the HTTP server',
        '  migrate                                        Apply pending SQLite migrations',
        '  user create --email E --name N --password P [--role admin|crew]',
        '  user reset-password --email E --password P',
        '  user list',
        '  user disable --email E',
        '  user set-role --email E --role admin|crew',
        '  user delete --email E',
        '  sessions revoke --email E',
        '  tokens create --email E --name N --scopes S1,S2 [--expires ISO]',
        '  tokens revoke --id ID',
        '  import snipeit <backup.zip>                    Import Snipe-IT backup into SQLite',
        '  backup --out <dir> [--verify]                  Create online SQLite hot backup',
        '  gc-blobs [--min-age-minutes 15]                Remove unreferenced blob files',
      ].join('\n') + '\n',
    );
    return 0;
  }

  if (cmd === 'serve') {
    const handle = createAppServer(config);
    const info = await handle.start();
    process.stdout.write(
      JSON.stringify({ ts: new Date().toISOString(), event: 'listening', ...info }) + '\n',
    );
    const shutdown = () => {
      void handle.close().then(() => process.exit(0));
    };
    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
    return 0;
  }

  fs.mkdirSync(config.dataDir, { recursive: true });
  fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
  const db = openDatabase(config.dbPath);
  try {
    const applied = runMigrations(db);

    if (cmd === 'migrate') {
      process.stdout.write(
        `Applied migrations: ${applied.length === 0 ? 'none' : applied.join(', ')}\n`,
      );
      return 0;
    }

    if (cmd === 'user') {
      const allArgs = [sub ?? '', ...rest];
      if (sub === 'create') {
        const email = getFlag(allArgs, '--email')?.trim().toLowerCase();
        const name = getFlag(allArgs, '--name')?.trim();
        const password = getFlag(allArgs, '--password');
        const role = (getFlag(allArgs, '--role') ?? 'crew') as UserRole;
        if (!email || !name || !password || (role !== 'admin' && role !== 'crew')) {
          process.stderr.write(
            'Error: --email, --name, --password, and valid --role (admin|crew) required.\n',
          );
          return 1;
        }
        const hash = await hashPassword(password, config.scryptCostN);
        const now = new Date().toISOString();
        const id = createId();
        db.orm
          .insert(users)
          .values({ id, email, name, passwordHash: hash, role, createdAt: now, updatedAt: now })
          .run();
        process.stdout.write(`Created ${role} user ${email} (${id})\n`);
        return 0;
      }

      if (sub === 'reset-password') {
        const email = getFlag(allArgs, '--email')?.trim().toLowerCase();
        const password = getFlag(allArgs, '--password');
        if (!email || !password) {
          process.stderr.write('Error: --email and --password required.\n');
          return 1;
        }
        const hash = await hashPassword(password, config.scryptCostN);
        const res = db.orm
          .update(users)
          .set({ passwordHash: hash, updatedAt: new Date().toISOString() })
          .where(sql`lower(${users.email}) = ${email}`)
          .run();
        if (res.changes === 0) {
          process.stderr.write(`User not found: ${email}\n`);
          return 1;
        }
        process.stdout.write(`Password updated for ${email}\n`);
        return 0;
      }

      if (sub === 'list') {
        const allUsers = db.orm
          .select({
            id: users.id,
            email: users.email,
            name: users.name,
            role: users.role,
            disabledAt: users.disabledAt,
          })
          .from(users)
          .orderBy(asc(users.createdAt))
          .all();
        for (const u of allUsers) {
          process.stdout.write(
            `${u.id}\t${u.role}\t${u.email}\t${u.name}${u.disabledAt ? '\t[disabled]' : ''}\n`,
          );
        }
        return 0;
      }

      if (sub === 'disable') {
        const email = getFlag(allArgs, '--email')?.trim().toLowerCase();
        if (!email) {
          process.stderr.write('Error: --email required.\n');
          return 1;
        }
        const now = new Date().toISOString();
        const res = db.orm
          .update(users)
          .set({ disabledAt: now, updatedAt: now })
          .where(sql`lower(${users.email}) = ${email}`)
          .run();
        if (res.changes === 0) {
          process.stderr.write(`User not found: ${email}\n`);
          return 1;
        }
        process.stdout.write(`Disabled user ${email}\n`);
        return 0;
      }

      if (sub === 'set-role') {
        const email = getFlag(allArgs, '--email')?.trim().toLowerCase();
        const role = getFlag(allArgs, '--role') as UserRole | undefined;
        if (!email || (role !== 'admin' && role !== 'crew')) {
          process.stderr.write('Error: --email and valid --role (admin|crew) required.\n');
          return 1;
        }
        const res = db.orm
          .update(users)
          .set({ role, updatedAt: new Date().toISOString() })
          .where(sql`lower(${users.email}) = ${email}`)
          .run();
        if (res.changes === 0) {
          process.stderr.write(`User not found: ${email}\n`);
          return 1;
        }
        process.stdout.write(`Updated role for ${email} to ${role}\n`);
        return 0;
      }

      if (sub === 'delete') {
        const email = getFlag(allArgs, '--email')?.trim().toLowerCase();
        if (!email) {
          process.stderr.write('Error: --email required.\n');
          return 1;
        }
        const res = db.orm
          .delete(users)
          .where(sql`lower(${users.email}) = ${email}`)
          .run();
        if (res.changes === 0) {
          process.stderr.write(`User not found: ${email}\n`);
          return 1;
        }
        process.stdout.write(`Deleted user ${email}\n`);
        return 0;
      }
    }

    if (cmd === 'sessions' && sub === 'revoke') {
      const email = getFlag(rest, '--email')?.trim().toLowerCase();
      if (!email) {
        process.stderr.write('Error: --email required.\n');
        return 1;
      }
      const matchedUserIds = db.orm
        .select({ id: users.id })
        .from(users)
        .where(sql`lower(${users.email}) = ${email}`)
        .all()
        .map((u) => u.id);
      const changes =
        matchedUserIds.length === 0
          ? 0
          : db.orm.delete(sessions).where(inArray(sessions.userId, matchedUserIds)).run().changes;
      process.stdout.write(`Revoked ${changes} session(s) for ${email}\n`);
      return 0;
    }

    if (cmd === 'tokens' && sub === 'create') {
      const allArgs = [sub, ...rest];
      const email = getFlag(allArgs, '--email')?.trim().toLowerCase();
      const name = getFlag(allArgs, '--name')?.trim();
      const scopesRaw = getFlag(allArgs, '--scopes')?.trim();
      const expiresRaw = getFlag(allArgs, '--expires')?.trim();
      const validScopes = new Set<TokenScope>([
        'catalog:read',
        'catalog:enrich',
        'catalog:write',
        'attachments:write',
        'events:read',
        'events:write',
        'admin',
      ]);
      const scopes = (scopesRaw ? scopesRaw.split(',') : [])
        .map((s) => s.trim())
        .filter((s): s is TokenScope => validScopes.has(s as TokenScope));
      if (!email || !name || scopes.length === 0) {
        process.stderr.write(
          'Error: --email, --name, and --scopes (comma-separated valid scopes) required.\n',
        );
        return 1;
      }
      const owner = db.orm
        .select({ id: users.id, role: users.role })
        .from(users)
        .where(sql`lower(${users.email}) = ${email}`)
        .get();
      if (!owner) {
        process.stderr.write(`User not found: ${email}\n`);
        return 1;
      }
      const rawToken = generateOpaqueToken('smt_');
      const tokenId = createId();
      const now = new Date().toISOString();
      const expiresAt = expiresRaw ? normalizeInstant(expiresRaw) : null;
      db.orm
        .insert(apiTokens)
        .values({
          id: tokenId,
          userId: owner.id,
          name,
          tokenPrefix: rawToken.slice(0, 12),
          tokenHash: hashToken(rawToken),
          scopes,
          expiresAt,
          createdAt: now,
        })
        .run();
      process.stdout.write(
        JSON.stringify({ id: tokenId, token: rawToken, scopes }, null, 2) + '\n',
      );
      return 0;
    }

    if (cmd === 'tokens' && sub === 'revoke') {
      const id = getFlag(rest, '--id');
      if (!id) {
        process.stderr.write('Error: --id required.\n');
        return 1;
      }
      const res = db.orm
        .update(apiTokens)
        .set({ revokedAt: new Date().toISOString() })
        .where(and(eq(apiTokens.id, id), isNull(apiTokens.revokedAt)))
        .run();
      process.stdout.write(`Revoked ${res.changes} token(s)\n`);
      return 0;
    }

    if (cmd === 'import' && sub === 'snipeit') {
      const zipPath = rest[0];
      if (!zipPath) {
        process.stderr.write('Error: path to Snipe-IT backup zip required.\n');
        return 1;
      }
      const bytes = new Uint8Array(fs.readFileSync(zipPath));
      const parsed = await parseSnipeItBackupZip(bytes);
      const summary = await applySnipeItImportPlan(
        db,
        config.uploadsDir,
        parsed,
        path.basename(zipPath),
      );
      process.stdout.write(JSON.stringify(summary, null, 2) + '\n');
      return 0;
    }

    if (cmd === 'backup') {
      const allArgs = [sub ?? '', ...rest];
      const outDir = getFlag(allArgs, '--out');
      if (!outDir) {
        process.stderr.write('Error: --out <dir> required.\n');
        return 1;
      }
      const verify = hasFlag(allArgs, '--verify');
      const result = await createBackup(db, config.uploadsDir, outDir, {
        verify,
      });
      process.stdout.write(JSON.stringify(result, null, 2) + '\n');
      return 0;
    }

    if (cmd === 'gc-blobs') {
      const allArgs = [sub ?? '', ...rest];
      const mins = Number(getFlag(allArgs, '--min-age-minutes') ?? 15);
      const res = gcOrphanBlobs(db, config.uploadsDir, mins * 60 * 1000);
      process.stdout.write(JSON.stringify(res) + '\n');
      return 0;
    }

    process.stderr.write(`Unknown command: ${argv.join(' ')}\n`);
    return 1;
  } finally {
    db.close();
  }
}

const isMain =
  typeof process.argv[1] === 'string' &&
  (process.argv[1].endsWith('/cli.ts') || process.argv[1].endsWith('/cli.js'));

if (isMain) {
  void runCli(process.argv.slice(2)).then((code) => {
    if (code !== 0) process.exit(code);
  });
}

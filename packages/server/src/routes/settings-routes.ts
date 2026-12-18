// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Instance-level settings routes (company name, auto-tag numbering format).
 */

import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { instanceSettings } from '../db/schema.js';
import { requireAuth } from '../http/auth-context.js';
import type { AppHono } from '../http/app-env.js';
import { readValidatedJsonBody } from '../http/validation.js';
import { loadAutoTagFormat, saveAutoTagFormat } from '../services/settings-queries.js';

const UpdateSettingsSchema = z.object({
  companyName: z.string().trim().max(120).nullable().optional(),
  autoTagFormat: z
    .object({
      prefix: z.string().trim().max(24).optional(),
      start: z.number().int().min(1).max(999_999_999).optional(),
      width: z.number().int().min(1).max(10).optional(),
    })
    .optional(),
});

/** Registers `/api/settings` routes on `app`. */
export function registerSettingsRoutes(app: AppHono): void {
  app.patch('/api/settings', async (c) => {
    requireAuth(c, 'tokens:manage');
    const body = await readValidatedJsonBody(c, UpdateSettingsSchema);
    const db = c.get('db');
    const nowIso = new Date().toISOString();
    let companyName: string | null;
    if (body.companyName !== undefined) {
      const cleaned = body.companyName?.trim() || '';
      if (cleaned) {
        db.orm
          .insert(instanceSettings)
          .values({ key: 'company_name', value: cleaned, updatedAt: nowIso })
          .onConflictDoUpdate({
            target: instanceSettings.key,
            set: { value: cleaned, updatedAt: nowIso },
          })
          .run();
        companyName = cleaned;
      } else {
        db.orm.delete(instanceSettings).where(eq(instanceSettings.key, 'company_name')).run();
        companyName = null;
      }
    } else {
      const existing = db.orm
        .select({ value: instanceSettings.value })
        .from(instanceSettings)
        .where(eq(instanceSettings.key, 'company_name'))
        .get();
      companyName = existing?.value.trim() || null;
    }
    const autoTagFormat =
      body.autoTagFormat !== undefined
        ? saveAutoTagFormat(db.orm, body.autoTagFormat, nowIso)
        : loadAutoTagFormat(db.orm);
    return c.json({ companyName, autoTagFormat }, 200);
  });
}
